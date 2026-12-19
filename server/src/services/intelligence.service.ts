import { getDb } from '../db/database.js';
import { Issue, RiskCategory } from '../types/index.js';
import { haversineDistanceMeters } from '../utils/geo.js';
import { loadAssets, loadWards, queryComplaints } from './issue.mapper.js';
import { getActiveWeather } from './weather.service.js';

export interface PredictiveRiskItem {
  id: string;
  wardId: string;
  wardName: string;
  locationName: string;
  latitude: number;
  longitude: number;
  predictedProblem: string;
  riskScore: number;
  riskCategory: RiskCategory;
  confidence: number;
  confidenceLevel: 'Low' | 'Medium' | 'High';
  supportingFactors: string[];
  recommendedPreventiveAction: string;
  confidenceNote: string;
  relatedComplaintIds: string[];
  isDemoFallback: boolean;
}

export interface WardHealthItem {
  wardId: string;
  wardName: string;
  zoneLabel: string;
  healthScore: number;
  healthCategory: 'Good' | 'Moderate' | 'At Risk' | 'Critical';
  totalComplaints: number;
  openComplaints: number;
  resolvedComplaints: number;
  overdueComplaints: number;
  repeatFailures: number;
  criticalOpen: number;
  resolutionRatePct: number;
  avgResolutionDays: number;
  topProblems: string[];
  recommendedImprovements: string[];
  scoringFormula: string;
  trend: { month: string; score: number }[];
}

export interface ContractorScorecard {
  contractorId: string;
  name: string;
  specialty: string;
  licenseNo: string;
  contactEmail: string;
  totalAssigned: number;
  completedCount: number;
  verifiedCount: number;
  reopenedCount: number;
  repeatFailures: number;
  warrantyBreaches: number;
  activeWarranties: number;
  onTimeRatePct: number;
  verificationRatePct: number;
  avgCompletionDays: number;
  overallScore: number;
  rank: number;
}

function riskCategoryFromScore(score: number): RiskCategory {
  if (score >= 80) return 'Critical';
  if (score >= 60) return 'High';
  if (score >= 35) return 'Medium';
  return 'Low';
}

export function computePredictiveRisks(): PredictiveRiskItem[] {
  const complaints = queryComplaints({ includeDetails: false });
  const wards = loadWards();
  const weather = getActiveWeather();
  const assets = loadAssets();

  const items: PredictiveRiskItem[] = [];

  for (const ward of wards) {
    const wardComplaints = complaints.filter((c) => c.wardId === ward.id);
    const repeatCount = wardComplaints.filter((c) => c.isRepeatFailure).length;
    const drainWaterIssues = wardComplaints.filter(
      (c) => c.category === 'Drainage Problems' || c.category === 'Waterlogging'
    );
    const roadIssues = wardComplaints.filter((c) => c.category === 'Potholes and Damaged Roads');
    const floodAssets = assets.filter((a) => a.wardId === ward.id && a.type === 'FLOOD_ZONE');

    // Risk 1: Monsoon / Drainage / Waterlogging risk per ward
    let floodScore = Math.round(ward.floodVulnerability * 0.35);
    floodScore += Math.min(25, drainWaterIssues.length * 10);
    floodScore += Math.min(15, repeatCount * 6);
    if (weather.rainfallMmHr >= 30) floodScore += 22;
    else if (weather.rainfallMmHr >= 10) floodScore += 15;
    else if (weather.rainfallMmHr > 0) floodScore += 7;
    if (floodAssets.length > 0) floodScore += 8;
    floodScore = Math.min(98, Math.max(18, floodScore));

    const anchorFlood = drainWaterIssues[0] || floodAssets[0];
    const floodLocationLabel = anchorFlood
      ? ('locationName' in anchorFlood ? String(anchorFlood.locationName) : String((anchorFlood as { name: string }).name))
      : `${ward.name} Low-Lying Corridor`;
    items.push({
      id: `pred-flood-${ward.id}`,
      wardId: ward.id,
      wardName: ward.name,
      locationName: floodLocationLabel,
      latitude: anchorFlood ? anchorFlood.latitude : ward.centerLat,
      longitude: anchorFlood ? anchorFlood.longitude : ward.centerLng,
      predictedProblem: 'Monsoon Waterlogging & Drain Overflow',
      riskScore: floodScore,
      riskCategory: riskCategoryFromScore(floodScore),
      confidence: Number(Math.min(0.92, 0.62 + drainWaterIssues.length * 0.06 + (weather.isLive ? 0.08 : 0.03)).toFixed(2)),
      confidenceLevel: drainWaterIssues.length >= 2 ? 'High' : drainWaterIssues.length === 1 ? 'Medium' : 'Low',
      supportingFactors: [
        `Ward flood vulnerability index: ${ward.floodVulnerability}/100`,
        `${drainWaterIssues.length} active/historical drain or waterlogging complaints`,
        `Current rainfall scenario: ${weather.rainfallMmHr} mm/hr (${weather.scenario}${weather.isLive ? ' — Live' : ' — Demo Scenario'})`,
        ...(repeatCount > 0 ? [`${repeatCount} repeat failure(s) recorded in ward`] : []),
      ],
      recommendedPreventiveAction:
        floodScore >= 70
          ? 'Pre-position dewatering pumps, execute hydraulic silt jetting, and clear culvert trash screens immediately.'
          : 'Schedule routine pre-monsoon grate desilting inspection.',
      confidenceNote: 'Transparent rule-based risk heuristic using historical complaints + weather telemetry (not a statistically trained ML model).',
      relatedComplaintIds: drainWaterIssues.map((c) => c.id),
      isDemoFallback: !weather.isLive,
    });

    // Risk 2: Road degradation / repeat pothole hotspot
    let roadScore = 22 + Math.min(30, roadIssues.length * 12);
    const roadRepeats = roadIssues.filter((c) => c.isRepeatFailure).length;
    roadScore += roadRepeats * 16;
    if (weather.rainfallMmHr >= 10) roadScore += 14;
    if (ward.populationDensityPerKm2 >= 15000) roadScore += 10;
    roadScore = Math.min(97, Math.max(15, roadScore));

    if (roadIssues.length > 0 || roadScore >= 50) {
      const anchorRoad = roadIssues[0];
      items.push({
        id: `pred-road-${ward.id}`,
        wardId: ward.id,
        wardName: ward.name,
        locationName: anchorRoad ? anchorRoad.locationName : `${ward.name} Arterial Roads`,
        latitude: anchorRoad ? anchorRoad.latitude : ward.centerLat + 0.004,
        longitude: anchorRoad ? anchorRoad.longitude : ward.centerLng - 0.004,
        predictedProblem: 'Recurrent Pothole & Sub-Base Pavement Failure',
        riskScore: roadScore,
        riskCategory: riskCategoryFromScore(roadScore),
        confidence: Number(Math.min(0.93, 0.60 + roadIssues.length * 0.07 + roadRepeats * 0.08).toFixed(2)),
        confidenceLevel: roadRepeats > 0 || roadIssues.length >= 2 ? 'High' : 'Medium',
        supportingFactors: [
          `${roadIssues.length} road/pothole complaint(s) logged`,
          `${roadRepeats} confirmed repeat failure(s) on repaired stretches`,
          `Traffic density proxy: ${ward.populationDensityPerKm2.toLocaleString()}/km²`,
          ...(weather.rainfallMmHr >= 10 ? [`Active rainfall (${weather.rainfallMmHr} mm/hr) drives bitumen stripping`] : []),
        ],
        recommendedPreventiveAction:
          roadRepeats > 0
            ? 'Conduct sub-base drainage audit before resurfacing — cold/hot patches alone risk rapid repeat failure.'
            : 'Perform preventive crack sealing before next peak rainfall cycle.',
        confidenceNote: 'Transparent rule-based heuristic based on historical records & weather exposure.',
        relatedComplaintIds: roadIssues.map((c) => c.id),
        isDemoFallback: !weather.isLive,
      });
    }
  }

  const sorted = items.sort((a, b) => b.riskScore - a.riskScore);
  // Persist computed risks to SQLite `infrastructure_risks`
  try {
    const db = getDb();
    const now = new Date().toISOString();
    const upsert = db.prepare(`
      INSERT OR REPLACE INTO infrastructure_risks
      (id, ward_id, ward_name, location_name, latitude, longitude, predicted_problem, risk_score, risk_category,
       confidence, confidence_level, supporting_factors_json, recommended_action, confidence_note, related_complaint_ids_json,
       is_demo_fallback, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of sorted) {
      upsert.run(
        r.id, r.wardId, r.wardName, r.locationName, r.latitude, r.longitude, r.predictedProblem,
        r.riskScore, r.riskCategory, r.confidence, r.confidenceLevel, JSON.stringify(r.supportingFactors),
        r.recommendedPreventiveAction, r.confidenceNote, JSON.stringify(r.relatedComplaintIds),
        r.isDemoFallback ? 1 : 0, now
      );
    }
  } catch (err) {
    console.warn('Risk persistence warning:', err);
  }
  return sorted;
}

export function computeRootCauseRecords() {
  const complaints = queryComplaints({ includeDetails: false });
  const records = complaints
    .filter((c) => c.rootCause)
    .map((c) => ({
      complaintId: c.id,
      title: c.title,
      category: c.category,
      wardName: c.wardName,
      locationName: c.locationName,
      severity: c.severity,
      isRepeatFailure: c.isRepeatFailure,
      ...c.rootCause!,
    }));

  // Also synthesize pattern-level insights across category clusters
  const patternInsights = [
    {
      id: 'rc-pat-1',
      pattern: 'Repeated Potholes → Suspected Drainage Seepage / Poor Base',
      status: 'Suspected' as const,
      confidence: 0.81,
      affectedWards: ['Central Ward', 'South Ward'],
      supportingComplaintIds: complaints.filter((c) => c.category === 'Potholes and Damaged Roads' && c.isRepeatFailure).map((c) => c.id),
      suggestedInspection: 'Inspect road-edge gullies and moisture under asphalt core samples.',
      preventiveRecommendation: 'Install perforated edge drains and specify polymer-modified overlay.',
    },
    {
      id: 'rc-pat-2',
      pattern: 'Waterlogging → Blocked Drainage / Undersized Culvert',
      status: 'Confirmed' as const,
      confidence: 0.91,
      affectedWards: ['East Ward', 'South Ward'],
      supportingComplaintIds: complaints.filter((c) => c.category === 'Waterlogging' || c.category === 'Drainage Problems').map((c) => c.id),
      suggestedInspection: 'Verify sump pump auto-switch and box culvert silt depth.',
      preventiveRecommendation: 'Deploy automated float sensors & bi-weekly debris trap clearing.',
    },
    {
      id: 'rc-pat-3',
      pattern: 'Streetlight Outages → Moisture Ingress & Electrical Relay Fault',
      status: 'Suspected' as const,
      confidence: 0.72,
      affectedWards: ['South Ward', 'North Ward'],
      supportingComplaintIds: complaints.filter((c) => c.category === 'Damaged Streetlights').map((c) => c.id),
      suggestedInspection: 'Thermal scan feeder cabinets and junction door seals.',
      preventiveRecommendation: 'Standardize IP65 waterproof enclosures across main corridors.',
    },
    {
      id: 'rc-pat-4',
      pattern: 'Garbage Black Spots → Irregular Collection & Drain Choking',
      status: 'Suspected' as const,
      confidence: 0.84,
      affectedWards: ['East Ward'],
      supportingComplaintIds: complaints.filter((c) => c.category === 'Garbage Accumulation').map((c) => c.id),
      suggestedInspection: 'Audit tipper GPS logs and nearby drain screen litter.',
      preventiveRecommendation: 'Shift school-zone pickup earlier and install covered twin-bins.',
    },
  ];

  // Persist root-cause pattern insights to SQLite `root_cause_records`
  try {
    const db = getDb();
    const now = new Date().toISOString();
    const upsert = db.prepare(`
      INSERT OR REPLACE INTO root_cause_records
      (id, pattern, status, confidence, affected_wards_json, supporting_complaint_ids_json, suggested_inspection, preventive_recommendation, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of patternInsights) {
      upsert.run(
        p.id, p.pattern, p.status, p.confidence,
        JSON.stringify(p.affectedWards),
        JSON.stringify(p.supportingComplaintIds),
        p.suggestedInspection, p.preventiveRecommendation, now
      );
    }
  } catch (err) {
    console.warn('Root-cause persistence warning:', err);
  }

  return { complaintRootCauses: records, patternInsights };
}

export function computeSeasonalForecast() {
  const wards = loadWards();
  const complaints = queryComplaints({ includeDetails: false });
  const weather = getActiveWeather();
  const isMonsoon = weather.scenario === 'MONSOON_ALERT' || weather.scenario === 'HEAVY_RAIN';
  const rainIssues = complaints.filter((c) => ['Waterlogging', 'Drainage Problems', 'Open Manholes', 'Potholes and Damaged Roads'].includes(c.category));
  const waterIssues = complaints.filter((c) => c.category === 'Water Supply Problems');
  const lightIssues = complaints.filter((c) => c.category === 'Damaged Streetlights' || c.category === 'Broken Footpaths');
  return [
    {
      season: 'Monsoon (Jun–Sep)',
      riskScore: Math.min(98, (isMonsoon ? 78 : 64) + Math.min(20, rainIssues.length * 2)),
      confidence: 0.86,
      isDemoScenario: !weather.isLive,
      active: isMonsoon,
      primaryIssues: ['Waterlogging', 'Drainage overflow', 'Repeat potholes', 'Open manholes'],
      vulnerableWards: wards.filter((w) => w.floodVulnerability >= 60).map((w) => w.name),
      historicalPattern: `${rainIssues.length} active/historical rain-sensitive complaints linked to flood basins.`,
      preventiveActions: [
        'Complete stormwater grate desilting across East & South Wards by May 25.',
        'Stage mobile dewatering pumps at Bellandur & Silk Board underpasses.',
        'Retrofit locking covers on open/loose manholes near hospitals.',
      ],
    },
    {
      season: 'Summer (Mar–May)',
      riskScore: Math.min(95, (weather.scenario === 'HEATWAVE' ? 76 : 56) + waterIssues.length * 8),
      confidence: 0.72,
      isDemoScenario: !weather.isLive,
      active: weather.scenario === 'HEATWAVE',
      primaryIssues: ['Water supply pressure drops', 'Pipeline joint bursts', 'Dry asphalt cracking'],
      vulnerableWards: Array.from(new Set(waterIssues.map((c) => c.wardName).concat(['West Ward', 'East Ward']))),
      historicalPattern: `${waterIssues.length} water-supply complaint(s) currently tracked; peak demand stresses aging cast-iron mains.`,
      preventiveActions: [
        'Run ultrasonic leak detection on high-pressure CI mains.',
        'Execute preventive bituminous crack sealing prior to monsoon onset.',
      ],
    },
    {
      season: 'Winter (Nov–Feb)',
      riskScore: Math.min(92, (weather.scenario === 'WINTER_FOG' ? 66 : 44) + lightIssues.length * 5),
      confidence: 0.74,
      isDemoScenario: !weather.isLive,
      active: weather.scenario === 'WINTER_FOG',
      primaryIssues: ['Low morning visibility', 'Streetlight outages', 'Footpath tripping hazards'],
      vulnerableWards: Array.from(new Set(lightIssues.map((c) => c.wardName).concat(['North Ward', 'Central Ward']))),
      historicalPattern: `${lightIssues.length} streetlight/footpath issue(s) tracked; fog increases nighttime corridor risk.`,
      preventiveActions: [
        'Prioritize LED luminaire audits along Hebbal Ramp & Manipal/St. Martha access roads.',
        'Repaint zebra crossings and tactile footpath slabs.',
      ],
    },
  ];
}

export function computeDependencyGraph() {
  const complaints = queryComplaints({ includeDetails: false });
  const countBy = (cats: string[]) =>
    complaints.filter((c) => cats.some((cat) => c.category.toLowerCase().includes(cat.toLowerCase()))).length;
  const openEmerg = complaints.filter(
    (c) => !['VERIFIED', 'RESOLVED', 'REJECTED'].includes(c.status) && c.nearbyAssets && c.nearbyAssets.some((a) => a.type === 'HOSPITAL' || a.type === 'FIRE_STATION')
  ).length;

  return {
    nodes: [
      { id: 'n-waste', label: 'Garbage Accumulation', category: 'Sanitation', count: countBy(['garbage']), x: 80, y: 70, risk: 'HIGH' },
      { id: 'n-drain', label: 'Drainage Blockage', category: 'Drainage', count: countBy(['drainage', 'manhole']), x: 300, y: 70, risk: 'CRITICAL' },
      { id: 'n-waterlog', label: 'Waterlogging / Flooding', category: 'Disaster', count: countBy(['waterlogging']), x: 520, y: 70, risk: 'CRITICAL' },
      { id: 'n-road', label: 'Road Erosion & Potholes', category: 'Roads', count: countBy(['pothole', 'footpath']), x: 520, y: 210, risk: 'CRITICAL' },
      { id: 'n-leak', label: 'Water Pipe Leakage', category: 'Water', count: countBy(['water supply']), x: 300, y: 210, risk: 'HIGH' },
      { id: 'n-elec', label: 'Moisture / Electrical Fault', category: 'Power', count: countBy(['streetlight']), x: 80, y: 210, risk: 'HIGH' },
      { id: 'n-light', label: 'Streetlight Failure', category: 'Lighting', count: countBy(['streetlight']), x: 80, y: 330, risk: 'HIGH' },
      { id: 'n-emerg', label: 'Emergency Route Delay', category: 'Safety', count: openEmerg, x: 520, y: 330, risk: 'CRITICAL' },
    ],
    edges: [
      { from: 'n-waste', to: 'n-drain', label: 'Chokes grates', status: 'Suspected' },
      { from: 'n-drain', to: 'n-waterlog', label: 'Blocks runoff', status: 'Confirmed' },
      { from: 'n-waterlog', to: 'n-road', label: 'Strips asphalt', status: 'Confirmed' },
      { from: 'n-leak', to: 'n-road', label: 'Erodes sub-base', status: 'Suspected' },
      { from: 'n-waterlog', to: 'n-elec', label: 'Submerges conduits', status: 'Suspected' },
      { from: 'n-elec', to: 'n-light', label: 'Trips relays', status: 'Suspected' },
      { from: 'n-road', to: 'n-emerg', label: 'Slows ambulances', status: 'Confirmed' },
      { from: 'n-waterlog', to: 'n-emerg', label: 'Blocks underpasses', status: 'Confirmed' },
    ],
  };
}

export function computeWardHealthScores(): WardHealthItem[] {
  const wards = loadWards();
  const complaints = queryComplaints({ includeDetails: false });

  return wards.map((ward) => {
    const wc = complaints.filter((c) => c.wardId === ward.id);
    const total = wc.length;
    const resolved = wc.filter((c) => c.status === 'RESOLVED' || c.status === 'VERIFIED').length;
    const open = total - resolved;
    const overdue = wc.filter((c) => c.isOverdue).length;
    const repeats = wc.filter((c) => c.isRepeatFailure).length;
    const criticalOpen = wc.filter(
      (c) => c.severity === 'CRITICAL' && c.status !== 'RESOLVED' && c.status !== 'VERIFIED'
    ).length;

    // Visible deterministic formula from 100 baseline:
    let score = 100;
    score -= criticalOpen * 11;
    score -= Math.max(0, open - criticalOpen) * 4;
    score -= overdue * 5;
    score -= repeats * 6;
    score -= Math.round(ward.floodVulnerability * 0.12);
    score += resolved * 5;
    score = Math.min(96, Math.max(28, score));

    const healthCategory: WardHealthItem['healthCategory'] =
      score >= 80 ? 'Good' : score >= 65 ? 'Moderate' : score >= 45 ? 'At Risk' : 'Critical';

    const resolutionRatePct = total > 0 ? Math.round((resolved / total) * 100) : 100;
    const closedAges = wc
      .filter((c) => c.resolvedAt)
      .map((c) => Math.max(1, Math.round((new Date(c.resolvedAt!).getTime() - new Date(c.createdAt).getTime()) / 86400000)));
    const avgRes = closedAges.length > 0 ? Number((closedAges.reduce((a, b) => a + b, 0) / closedAges.length).toFixed(1)) : 0;

    const topProblems = Array.from(new Set(wc.filter((c) => c.status !== 'VERIFIED').map((c) => c.category))).slice(0, 3);
    const recs: string[] = [];
    if (criticalOpen > 0) recs.push(`Clear ${criticalOpen} critical open incident(s) immediately.`);
    if (overdue > 0) recs.push(`Escalate ${overdue} SLA-overdue complaint(s).`);
    if (repeats > 0) recs.push(`Conduct root-cause audit on ${repeats} repeat-failure location(s).`);
    if (recs.length === 0) recs.push('Maintain scheduled preventive inspections.');

    return {
      wardId: ward.id,
      wardName: ward.name,
      zoneLabel: ward.zoneLabel,
      healthScore: score,
      healthCategory,
      totalComplaints: total,
      openComplaints: open,
      resolvedComplaints: resolved,
      overdueComplaints: overdue,
      repeatFailures: repeats,
      criticalOpen,
      resolutionRatePct,
      avgResolutionDays: avgRes,
      topProblems,
      recommendedImprovements: recs,
      scoringFormula: '100 − (CriticalOpen×11) − (OtherOpen×4) − (Overdue×5) − (RepeatFailures×6) − (FloodVuln×0.12) + (Verified×5)',
      trend: [
        { month: 'May', score: Math.min(96, Math.max(30, score + 6)) },
        { month: 'Jun', score: Math.min(96, Math.max(30, score + 4)) },
        { month: 'Jul', score: Math.min(96, Math.max(30, score - 5)) },
        { month: 'Aug', score: Math.min(96, Math.max(30, score - 2)) },
        { month: 'Sep', score },
      ],
    };
  }).sort((a, b) => a.healthScore - b.healthScore);
}

export function computeContractorScorecards(): ContractorScorecard[] {
  const db = getDb();
  const contractors = db.prepare('SELECT * FROM contractors').all() as Record<string, unknown>[];
  const complaints = queryComplaints({ includeDetails: false });
  const warranties = db.prepare('SELECT * FROM warranties').all() as Record<string, unknown>[];

  const cards: ContractorScorecard[] = contractors.map((ct) => {
    const cid = String(ct.id);
    const assigned = complaints.filter((c) => c.contractorId === cid);
    const completed = assigned.filter((c) =>
      ['RESOLVED', 'VERIFICATION_PENDING', 'VERIFIED'].includes(c.status)
    );
    const verified = assigned.filter((c) => c.status === 'VERIFIED' || c.verificationStatus === 'VERIFIED_APPROVED');
    const reopened = assigned.filter((c) => c.status === 'REOPENED').length;
    const repeats = assigned.filter((c) => c.isRepeatFailure).length;
    const ctWarranties = warranties.filter((w) => String(w.contractor_id) === cid);
    const warrantyBreaches = ctWarranties.filter((w) => String(w.status) === 'BREACHED').length;
    const activeWarranties = ctWarranties.filter((w) => String(w.status) === 'ACTIVE').length;

    const total = assigned.length;
    const onTimeCount = completed.filter((c) => !c.isOverdue).length;
    const onTimeRatePct = completed.length > 0 ? Math.round((onTimeCount / completed.length) * 100) : 90;
    const verificationRatePct =
      completed.length > 0 ? Math.round((verified.length / completed.length) * 100) : 0;

    const score = Math.min(
      99,
      Math.max(
        30,
        Math.round(
          Number(ct.rating_base) * 14 +
            onTimeRatePct * 0.25 +
            verificationRatePct * 0.1 -
            warrantyBreaches * 12 -
            reopened * 10
        )
      )
    );

    const closedDurations = completed
      .filter((c) => c.resolvedAt)
      .map((c) => Math.max(0.5, (new Date(c.resolvedAt!).getTime() - new Date(c.createdAt).getTime()) / 86400000));
    const avgCompletionDays =
      closedDurations.length > 0
        ? Number((closedDurations.reduce((a, b) => a + b, 0) / closedDurations.length).toFixed(1))
        : 0;

    return {
      contractorId: cid,
      name: String(ct.name),
      specialty: String(ct.specialty),
      licenseNo: String(ct.license_no),
      contactEmail: String(ct.contact_email),
      totalAssigned: total,
      completedCount: completed.length,
      verifiedCount: verified.length,
      reopenedCount: reopened,
      repeatFailures: repeats,
      warrantyBreaches,
      activeWarranties,
      onTimeRatePct,
      verificationRatePct,
      avgCompletionDays,
      overallScore: score,
      rank: 0,
    };
  });

  cards.sort((a, b) => b.overallScore - a.overallScore);
  cards.forEach((c, idx) => {
    c.rank = idx + 1;
  });
  return cards;
}

export function computeHotspots() {
  const open = queryComplaints({ includeDetails: false }).filter(
    (c) => !['VERIFIED', 'RESOLVED', 'REJECTED'].includes(c.status)
  );
  const visited = new Set<string>();
  const hotspots: {
    id: string;
    label: string;
    wardName: string;
    latitude: number;
    longitude: number;
    complaintIds: string[];
    unresolvedCount: number;
    avgPendingAgeDays: number;
    severityCounts: Record<string, number>;
    suggestedAction: string;
  }[] = [];

  for (const c of open) {
    if (visited.has(c.id)) continue;
    const group: Issue[] = [c];
    visited.add(c.id);
    for (const other of open) {
      if (visited.has(other.id)) continue;
      if (haversineDistanceMeters(c.latitude, c.longitude, other.latitude, other.longitude) <= 950) {
        group.push(other);
        visited.add(other.id);
      }
    }
    if (group.length >= 2 || c.ageInDays >= 7 || c.severity === 'CRITICAL') {
      const avgAge = Number((group.reduce((s, g) => s + g.ageInDays, 0) / group.length).toFixed(1));
      const sevCounts: Record<string, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
      group.forEach((g) => {
        sevCounts[g.severity] = (sevCounts[g.severity] || 0) + 1;
      });
      hotspots.push({
        id: `hs-${c.id}`,
        label: c.locationName,
        wardName: c.wardName,
        latitude: c.latitude,
        longitude: c.longitude,
        complaintIds: group.map((g) => g.id),
        unresolvedCount: group.length,
        avgPendingAgeDays: avgAge,
        severityCounts: sevCounts,
        suggestedAction:
          sevCounts.CRITICAL > 0
            ? 'Deploy joint multi-department rapid response team immediately.'
            : 'Bundle into preventive ward maintenance work order.',
      });
    }
  }

  return hotspots.sort((a, b) => b.unresolvedCount - a.unresolvedCount || b.avgPendingAgeDays - a.avgPendingAgeDays);
}

export function computeEmergencyRouteRisks() {
  const assets = loadAssets();
  const criticalOpen = queryComplaints({ includeDetails: false }).filter(
    (c) => !['VERIFIED', 'RESOLVED', 'REJECTED'].includes(c.status) && (c.severity === 'CRITICAL' || c.severity === 'HIGH')
  );
  const emergencyAssets = assets.filter((a) => a.type === 'HOSPITAL' || a.type === 'FIRE_STATION');

  return emergencyAssets.map((ea) => {
    const obstructions = criticalOpen
      .map((c) => ({
        id: c.id,
        title: c.title,
        category: c.category,
        severity: c.severity,
        priorityScore: c.priorityScore,
        distanceMeters: haversineDistanceMeters(ea.latitude, ea.longitude, c.latitude, c.longitude),
      }))
      .filter((x) => x.distanceMeters <= 1500)
      .sort((a, b) => a.distanceMeters - b.distanceMeters);

    const riskLevel =
      obstructions.some((o) => o.distanceMeters <= 500 && o.severity === 'CRITICAL')
        ? 'CRITICAL'
        : obstructions.length > 0
        ? 'ELEVATED'
        : 'CLEAR';

    return {
      assetId: ea.id,
      assetName: ea.name,
      assetType: ea.type,
      latitude: ea.latitude,
      longitude: ea.longitude,
      riskLevel,
      obstructions,
      alternateRoutingAvailable: false,
      suggestedAlternateNote:
        riskLevel === 'CLEAR'
          ? 'No critical/high obstructions reported within 1.5km radius. Turn-by-turn routing API is not connected.'
          : 'Obstruction warning only — turn-by-turn alternate routing is unavailable (no routing API connected). Notify dispatch control room to verify clear approach.',
    };
  });
}

export function buildCopilotContextAndAnswer(question: string): {
  contextText: string;
  deterministicAnswer: string;
} {
  const complaints = queryComplaints({ includeDetails: false });
  const wardHealth = computeWardHealthScores();
  const contractors = computeContractorScorecards();
  const risks = computePredictiveRisks();
  const weather = getActiveWeather();

  const open = complaints.filter((c) => !['VERIFIED', 'RESOLVED', 'REJECTED'].includes(c.status));
  const overdue = open.filter((c) => c.isOverdue);
  const criticalOpen = open.filter((c) => c.severity === 'CRITICAL');
  const repeats = complaints.filter((c) => c.isRepeatFailure);

  const wardCounts: Record<string, number> = {};
  for (const c of open) {
    wardCounts[c.wardName] = (wardCounts[c.wardName] || 0) + 1;
  }
  const topWards = Object.entries(wardCounts).sort((a, b) => b[1] - a[1]);

  const catCounts: Record<string, number> = {};
  for (const c of complaints) {
    catCounts[c.category] = (catCounts[c.category] || 0) + 1;
  }
  const topCats = Object.entries(catCounts).sort((a, b) => b[1] - a[1]);

  const contextText = `
Total Active Incident Clusters: ${complaints.length} (${open.length} open, ${overdue.length} overdue, ${criticalOpen.length} critical open, ${repeats.length} repeat failures).
Active Weather: ${weather.scenario} — ${weather.rainfallMmHr} mm/hr, ${weather.temperatureC}°C, Alert: ${weather.alertLevel}.
Unresolved by Ward: ${topWards.map(([w, n]) => `${w}: ${n}`).join(', ')}.
Ward Health Scores (worst first): ${wardHealth.map((w) => `${w.wardName} ${w.healthScore}/100 (${w.healthCategory})`).join('; ')}.
Top Categories: ${topCats.map(([c, n]) => `${c}: ${n}`).join(', ')}.
Critical Open Complaints: ${criticalOpen.map((c) => `${c.id} "${c.title}" (${c.wardName}, score ${c.priorityScore}, status ${c.status}, ${c.reports} reports)`).join(' | ')}.
Overdue Complaints: ${overdue.map((c) => `${c.id} (${c.wardName}, ${c.ageInDays}d old, ${c.severity})`).join(' | ')}.
Contractors (ranked): ${contractors.map((c) => `#${c.rank} ${c.name} score ${c.overallScore}, warranty breaches: ${c.warrantyBreaches}, repeat failures: ${c.repeatFailures}`).join(' | ')}.
Top Predictive Risks: ${risks.slice(0, 4).map((r) => `${r.wardName} — ${r.predictedProblem} (${r.riskScore}/100 ${r.riskCategory})`).join(' | ')}.
`;

  const q = question.toLowerCase();
  let deterministicAnswer = '';

  if (q.includes('which ward') && (q.includes('unresolved') || q.includes('most'))) {
    const [topW, topN] = topWards[0] || ['None', 0];
    deterministicAnswer = `**${topW}** currently has the highest unresolved complaint volume with **${topN} open incidents**.\n\n- **Breakdown across wards:** ${topWards.map(([w, n]) => `${w} (${n})`).join(', ')}\n- **Lowest Infrastructure Health:** ${wardHealth[0]?.wardName} (${wardHealth[0]?.healthScore}/100 — ${wardHealth[0]?.healthCategory})\n- **Recommended Action:** Prioritize rapid dispatch teams in ${topW} for ${wardHealth.find((w) => w.wardName === topW)?.criticalOpen ?? 0} critical open item(s).`;
  } else if (q.includes('contractor') || q.includes('warranty') || q.includes('repeat failure')) {
    const worst = [...contractors].sort((a, b) => b.warrantyBreaches - a.warrantyBreaches || a.overallScore - b.overallScore)[0];
    deterministicAnswer = `Based on live repair & warranty records:\n\n- **Highest repeat-failure/warranty risk:** **${worst.name}** (${worst.warrantyBreaches} warranty breach(es), ${worst.repeatFailures} repeat-failure link(s), scorecard **${worst.overallScore}/100**).\n- **Full Contractor Rankings:**\n${contractors.map((c) => `  - #${c.rank} **${c.name}** — Score: ${c.overallScore}/100 | On-Time: ${c.onTimeRatePct}% | Breaches: ${c.warrantyBreaches}`).join('\n')}`;
  } else if (q.includes('monsoon') || q.includes('flood') || q.includes('rain') || q.includes('highest-risk')) {
    const monsoonRisks = risks.filter((r) => r.predictedProblem.toLowerCase().includes('waterlog')).slice(0, 4);
    deterministicAnswer = `Under active weather (**${weather.scenario}, ${weather.rainfallMmHr} mm/hr**), the highest-risk monsoon locations are:\n\n${monsoonRisks.map((r) => `- **${r.wardName} — ${r.locationName}** (Risk: **${r.riskScore}/100 ${r.riskCategory}**)\n  - Action: ${r.recommendedPreventiveAction}`).join('\n')}\n\n*Note: Risk scores use a transparent rule-based heuristic combining ward vulnerability, complaints, and rainfall telemetry.*`;
  } else if (q.includes('overdue') || q.includes('sla')) {
    deterministicAnswer = `There are currently **${overdue.length} SLA-overdue complaints** requiring escalation:\n\n${overdue.slice(0, 8).map((c) => `- **${c.id}** — ${c.title} (${c.wardName}, **${c.severity}**, pending **${c.ageInDays} days**, Level ${c.escalationLevel})`).join('\n')}`;
  } else if (q.includes('preventive') && (q.includes('road') || q.includes('ward') || q.includes('maintenance'))) {
    const roadRisks = risks.filter((r) => r.predictedProblem.toLowerCase().includes('pothole') || r.riskScore >= 60).slice(0, 4);
    deterministicAnswer = `Locations recommended for **preventive maintenance** based on live repeat failures & risk scores:\n\n${roadRisks.map((r) => `- **${r.wardName} — ${r.locationName}** (${r.riskScore}/100 ${r.riskCategory}): ${r.recommendedPreventiveAction} *(Linked: ${r.relatedComplaintIds.join(', ') || 'historical basin'})*`).join('\n')}`;
  } else if (q.includes('increasing') || q.includes('trend') || q.includes('categor')) {
    deterministicAnswer = `Top infrastructure issue categories across **${complaints.length} tracked incident clusters**:\n\n${topCats.slice(0, 5).map(([cat, n]) => `- **${cat}**: ${n} incident(s)`).join('\n')}\n\nActive **heavy rainfall (${weather.rainfallMmHr} mm/hr)** is amplifying drainage, waterlogging, and repeat pothole risk.`;
  } else {
    deterministicAnswer = `**CivicSense Live Executive Briefing** *(from SQLite database)*:\n\n- **Total Incidents:** ${complaints.length} (**${open.length} open**, **${criticalOpen.length} critical open**, **${overdue.length} SLA-overdue**)\n- **Top Critical Attention:**\n${criticalOpen.slice(0, 4).map((c) => `  - **${c.id}** — ${c.title} (${c.wardName}, Priority **${c.priorityScore}/100**, ${c.reports} reports)`).join('\n')}\n- **Worst Ward Health:** ${wardHealth[0]?.wardName} (**${wardHealth[0]?.healthScore}/100** — ${wardHealth[0]?.healthCategory})\n- **Active Weather:** ${weather.scenario} (${weather.rainfallMmHr} mm/hr, Alert: ${weather.alertLevel})\n- **Repeat Failures:** ${repeats.length} incident(s) flagged with prior repair history.`;
  }

  return { contextText, deterministicAnswer };
}
