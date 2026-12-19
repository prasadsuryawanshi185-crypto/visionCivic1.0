import assert from 'node:assert/strict';
import { getDb, resetDemoDatabase } from '../db/database.js';
import { getFallbackAIAnalysis } from '../services/gemini.service.js';
import { calculatePublicImpactPriority, estimateCitizenImpact } from '../services/priority.service.js';
import { detectRepeatFailure, findDuplicateClusterCandidate, syncClustersToDb } from '../services/clustering.service.js';
import {
  computeDependencyGraph,
  computePredictiveRisks,
  computeRootCauseRecords,
  computeSeasonalForecast,
} from '../services/intelligence.service.js';
import { loadAssets, loadWards, queryComplaints } from '../services/issue.mapper.js';
import { setWeatherScenario } from '../services/weather.service.js';

function testGeminiFallback() {
  const hints: Array<[string, string]> = [
    ['deep pothole on road', 'Potholes and Damaged Roads'],
    ['blocked stormwater drain', 'Drainage Problems'],
    ['road waterlogging flood', 'Waterlogging'],
    ['broken streetlight dark', 'Damaged Streetlights'],
    ['garbage waste dump', 'Garbage Accumulation'],
    ['open manhole cover', 'Open Manholes'],
    ['broken footpath slab', 'Broken Footpaths'],
    ['water supply pipe leak', 'Water Supply Problems'],
  ];

  for (const [hint, expectedCategory] of hints) {
    const res = getFallbackAIAnalysis(hint);
    assert.equal(res.issueType, expectedCategory, `Expected ${expectedCategory} for "${hint}", got ${res.issueType}`);
    assert.equal(res.isDemoMode, true, 'Fallback must explicitly mark isDemoMode=true');
    assert.equal(res.provider, 'demo-fallback');
    assert.ok(res.confidence >= 0.5 && res.confidence <= 1, 'Confidence must be valid 0..1');
    assert.ok(res.visibleDamage.length > 0 && res.riskFactors.length > 0, 'Explainable arrays must be populated');
  }
  console.log('✓ 1. Gemini Image Classification Fallback (8 category hints + structured schema + demo flag)');
}

function testPublicImpactPriority() {
  const assets = loadAssets();
  const wards = loadWards();
  const central = wards.find((w) => w.id === 'ward-central')!;

  const highImpact = calculatePublicImpactPriority({
    severity: 'CRITICAL',
    category: 'Potholes and Damaged Roads',
    reportsCount: 15,
    ageInDays: 10,
    latitude: 12.9718,
    longitude: 77.5941, // near St. Martha's Hospital
    assets,
    rainfallMmHr: 32,
    isRepeatFailure: true,
    confidence: 0.94,
    ward: central,
  });

  const breakdownSum = Math.min(100, highImpact.breakdown.reduce((s, b) => s + b.score, 0));
  assert.equal(highImpact.priorityScore, breakdownSum, 'Total priorityScore must equal exact sum of breakdown factors');
  assert.equal(highImpact.breakdown.length, 8, 'Must include all 8 transparent factors');
  assert.equal(highImpact.priorityLevel, 'CRITICAL', 'Expected CRITICAL band (>=80)');
  assert.ok(highImpact.nearbyAssets.some((a) => a.type === 'HOSPITAL'), 'Must detect St. Martha Hospital nearby');
  assert.ok(highImpact.confidence > 0.8 && highImpact.confidenceLevel === 'High', 'Expected high confidence indicator');

  const lowImpact = calculatePublicImpactPriority({
    severity: 'LOW',
    category: 'Other Infrastructure Problems',
    reportsCount: 1,
    ageInDays: 0,
    latitude: 12.90,
    longitude: 77.50,
    assets,
    rainfallMmHr: 0,
    isRepeatFailure: false,
    confidence: 0.8,
  });
  assert.ok(lowImpact.priorityScore < highImpact.priorityScore, 'Low impact must score lower than high impact');
  assert.ok(lowImpact.priorityScore <= 34 && lowImpact.priorityLevel === 'LOW', `Expected LOW band (<=34), got ${lowImpact.priorityScore}`);

  const estimate = estimateCitizenImpact({
    category: 'Potholes and Damaged Roads',
    severity: 'CRITICAL',
    reportsCount: 15,
    ward: central,
    nearbyAssets: highImpact.nearbyAssets,
  });
  assert.ok(estimate.estimatedAffectedMin < estimate.midpoint && estimate.midpoint < estimate.estimatedAffectedMax);
  assert.ok(estimate.uncertaintyNote.includes('uncertainty'), 'Must state uncertainty note');
  console.log(`✓ 2. Transparent 8-Factor Public Impact Scoring (High=${highImpact.priorityScore} ${highImpact.priorityLevel}, Low=${lowImpact.priorityScore} ${lowImpact.priorityLevel}, Impact=${estimate.estimatedAffectedMin}-${estimate.estimatedAffectedMax})`);
}

function testDuplicateClustering() {
  // Same category, very close to CIV-1042
  const match = findDuplicateClusterCandidate({
    category: 'Potholes and Damaged Roads',
    latitude: 12.9718,
    longitude: 77.5944,
    title: 'Huge pothole at MG Road Junction',
    description: 'Deep pothole near hospital gate',
  });
  assert.ok(match !== null, 'Should match CIV-1042 cluster');
  assert.equal(match!.complaintId, 'CIV-1042');
  assert.ok(match!.confidence >= 0.7 && match!.reason.includes('Same category'));

  // Different category at EXACT SAME coordinates — must NOT merge!
  const nonMatch = findDuplicateClusterCandidate({
    category: 'Damaged Streetlights',
    latitude: 12.9716,
    longitude: 77.5946,
    title: 'Dark lamp post at MG Road',
    description: 'Bulb broken',
  });
  assert.equal(nonMatch, null, 'Must never merge unrelated nearby categories');

  const persisted = syncClustersToDb();
  const dbCount = (getDb().prepare('SELECT COUNT(*) as c FROM complaint_clusters').get() as { c: number }).c;
  assert.ok(persisted.length > 0 && dbCount === persisted.length, 'Clusters must persist in SQLite complaint_clusters');
  console.log(`✓ 3. Geospatial Duplicate Clustering (matched ${match!.complaintId} at ${match!.distanceMeters}m, blocked cross-category merge, ${dbCount} clusters persisted)`);
}

function testRepeatFailureDetection() {
  // Case A: Warranty breach at MG Road (REP-2025-88)
  const breach = detectRepeatFailure({
    category: 'Potholes and Damaged Roads',
    latitude: 12.9718,
    longitude: 77.5942,
  });
  assert.equal(breach.isRepeatFailure, true);
  assert.equal(breach.matchSource, 'WARRANTY');
  assert.equal(breach.warrantyBreached, true);
  assert.equal(breach.previousRepairId, 'REP-2025-88');
  assert.ok(breach.confidence >= 0.9);

  // Case B: Synthetic RESOLVED complaint WITHOUT a warranty record (testing Pass 2)
  getDb().prepare(`
    INSERT INTO complaints (
      id, title, category, latitude, longitude, location_name, address, ward_id,
      severity, confidence, priority_score, priority_level, priority_explanation, priority_breakdown_json,
      status, reports, department_id, is_repeat_failure, warranty_flag, escalation_level, sla_deadline,
      description, recommended_action, is_draft, source_type, is_demo, created_at, updated_at, resolved_at
    ) VALUES (
      'CIV-TEST-RES', 'Prior closed pothole', 'Potholes and Damaged Roads', 12.9501, 77.5401, 'Test Rd', 'Test Rd', 'ward-west',
      'MEDIUM', 0.9, 50, 'MEDIUM', 'test', '[]',
      'VERIFIED', 1, 'dept-pwd', 0, 0, 1, '2026-10-01T00:00:00Z',
      'Closed test issue', 'Patched', 0, 'CITIZEN', 1, '2026-09-01T00:00:00Z', '2026-09-10T00:00:00Z', '2026-09-10T00:00:00Z'
    )
  `).run();
  const resolvedCheck = detectRepeatFailure({
    category: 'Potholes and Damaged Roads',
    latitude: 12.9503,
    longitude: 77.5402,
  });
  assert.equal(resolvedCheck.isRepeatFailure, true);
  assert.equal(resolvedCheck.matchSource, 'RESOLVED_COMPLAINT');
  assert.equal(resolvedCheck.previousComplaintId, 'CIV-TEST-RES');
  assert.equal(resolvedCheck.warrantyBreached, false);

  // Case C: Remote unrelated location
  const clean = detectRepeatFailure({
    category: 'Garbage Accumulation',
    latitude: 12.80,
    longitude: 77.45,
  });
  assert.equal(clean.isRepeatFailure, false);
  console.log(`✓ 4. Repeat-Failure Detection (warranty breach=${breach.previousRepairId}, resolved match=${resolvedCheck.previousComplaintId}, clean=false)`);
}

function testRootCauseTagging() {
  const rc = computeRootCauseRecords();
  assert.ok(rc.patternInsights.length >= 4, 'Expected pattern insights');
  assert.ok(rc.patternInsights.some((p) => p.status === 'Confirmed'), 'Must include Confirmed status');
  assert.ok(rc.patternInsights.some((p) => p.status === 'Suspected'), 'Must include Suspected status');
  const dbCount = (getDb().prepare('SELECT COUNT(*) as c FROM root_cause_records').get() as { c: number }).c;
  assert.equal(dbCount, rc.patternInsights.length, 'Root-cause insights must persist in SQLite root_cause_records');
  console.log(`✓ 5. Root-Cause Tagging (${rc.complaintRootCauses.length} complaint tags, ${dbCount} patterns persisted)`);
}

function testDependencyGraph() {
  const graph = computeDependencyGraph();
  const complaints = queryComplaints({ includeDetails: false });
  const actualWaterlog = complaints.filter((c) => c.category === 'Waterlogging').length;
  const waterlogNode = graph.nodes.find((n) => n.id === 'n-waterlog')!;
  assert.equal(waterlogNode.count, actualWaterlog, 'Dependency graph node count must match live SQLite rows');
  assert.ok(graph.edges.some((e) => e.status === 'Confirmed') && graph.edges.some((e) => e.status === 'Suspected'));
  console.log(`✓ 6. Infrastructure Dependency Mapping (${graph.nodes.length} live nodes, ${graph.edges.length} edges, waterlog=${actualWaterlog})`);
}

function testPredictiveRiskScoring() {
  setWeatherScenario('NORMAL');
  const normalRisks = computePredictiveRisks();
  const normalEastFlood = normalRisks.find((r) => r.id === 'pred-flood-ward-east')!;

  setWeatherScenario('MONSOON_ALERT');
  const monsoonRisks = computePredictiveRisks();
  const monsoonEastFlood = monsoonRisks.find((r) => r.id === 'pred-flood-ward-east')!;

  assert.ok(
    monsoonEastFlood.riskScore > normalEastFlood.riskScore,
    `Monsoon alert (${monsoonEastFlood.riskScore}) must elevate flood risk above Normal (${normalEastFlood.riskScore})`
  );
  assert.ok(monsoonEastFlood.confidence > 0 && monsoonEastFlood.confidenceLevel);
  assert.equal(monsoonEastFlood.isDemoFallback, true, 'Demo scenario weather must mark isDemoFallback=true');
  const dbCount = (getDb().prepare('SELECT COUNT(*) as c FROM infrastructure_risks').get() as { c: number }).c;
  assert.equal(dbCount, monsoonRisks.length, 'Predictive risks must persist in SQLite infrastructure_risks');
  console.log(`✓ 7. Predictive Risk Scoring (East flood: NORMAL=${normalEastFlood.riskScore} → MONSOON=${monsoonEastFlood.riskScore}, ${dbCount} persisted)`);
}

function testSeasonalForecast() {
  setWeatherScenario('MONSOON_ALERT');
  const seasons = computeSeasonalForecast();
  assert.equal(seasons.length, 3);
  const monsoon = seasons.find((s) => s.season.startsWith('Monsoon'))!;
  assert.equal(monsoon.active, true);
  assert.ok(monsoon.confidence > 0.7 && monsoon.vulnerableWards.length > 0 && monsoon.preventiveActions.length > 0);
  // Restore default demo weather
  setWeatherScenario('HEAVY_RAIN');
  console.log(`✓ 8. Seasonal Forecasting (Monsoon risk=${monsoon.riskScore}/100, conf=${monsoon.confidence}, wards=${monsoon.vulnerableWards.join(', ')})`);
}

function main() {
  console.log('\n=== CivicSense Intelligence Layer Automated Verification ===');
  resetDemoDatabase();
  testGeminiFallback();
  testPublicImpactPriority();
  testDuplicateClustering();
  testRepeatFailureDetection();
  testRootCauseTagging();
  testDependencyGraph();
  testPredictiveRiskScoring();
  testSeasonalForecast();
  resetDemoDatabase();
  console.log('=== ALL 8 INTELLIGENCE MODULES PASSED & DB RESTORED ===\n');
}

main();
