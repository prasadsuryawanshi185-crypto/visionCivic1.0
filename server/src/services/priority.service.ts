import {
  CitizenImpactEstimate,
  InfrastructureAsset,
  IssueCategory,
  IssueSeverity,
  PriorityBreakdownComponent,
  PriorityCalculationResult,
  PriorityLevel,
  Ward,
} from '../types/index.js';
import { findNearbyAssets } from '../utils/geo.js';

export interface PriorityInput {
  severity: IssueSeverity;
  category: IssueCategory;
  reportsCount: number;
  ageInDays: number;
  latitude: number;
  longitude: number;
  assets: InfrastructureAsset[];
  rainfallMmHr: number;
  isRepeatFailure: boolean;
  confidence?: number;
  ward?: Ward;
}

/**
 * Transparent 0–100 public impact priority scoring engine.
 * Bands: 80–100 Critical, 60–79 High, 35–59 Medium, 0–34 Low.
 */
export function calculatePublicImpactPriority(input: PriorityInput): PriorityCalculationResult {
  const {
    severity,
    category,
    reportsCount,
    ageInDays,
    latitude,
    longitude,
    assets,
    rainfallMmHr,
    isRepeatFailure,
  } = input;

  const nearbyAssets = findNearbyAssets(latitude, longitude, assets, 1500);
  const nearestHospital = nearbyAssets.find((a) => a.type === 'HOSPITAL');
  const nearestSchool = nearbyAssets.find((a) => a.type === 'SCHOOL');
  const nearestEmergency = nearbyAssets.find((a) => a.type === 'FIRE_STATION' || a.type === 'EMERGENCY_CORRIDOR');
  const nearestFlood = nearbyAssets.find((a) => a.type === 'FLOOD_ZONE');

  // 1. Severity (0-25)
  const severityMap: Record<IssueSeverity, number> = {
    CRITICAL: 25,
    HIGH: 19,
    MEDIUM: 13,
    LOW: 7,
  };
  const severityScore = severityMap[severity] ?? 13;

  // 2. Affected citizens / similar reports cluster (0-15)
  const reportsScore = Math.min(15, Math.round(2 + Math.log2(Math.max(1, reportsCount)) * 2.8));

  // 3. Hospital proximity (0-12)
  let hospitalScore = 2;
  let hospitalDetail = 'No hospital within 1.5km';
  if (nearestHospital) {
    if (nearestHospital.distanceMeters <= 350) hospitalScore = 12;
    else if (nearestHospital.distanceMeters <= 750) hospitalScore = 9;
    else if (nearestHospital.distanceMeters <= 1200) hospitalScore = 6;
    else hospitalScore = 4;
    hospitalDetail = `${nearestHospital.distanceMeters}m from ${nearestHospital.name}`;
  }

  // 4. School proximity (0-8)
  let schoolScore = 2;
  let schoolDetail = 'No school within 1.5km';
  if (nearestSchool) {
    if (nearestSchool.distanceMeters <= 300) schoolScore = 8;
    else if (nearestSchool.distanceMeters <= 700) schoolScore = 6;
    else schoolScore = 4;
    schoolDetail = `${nearestSchool.distanceMeters}m from ${nearestSchool.name}`;
  }

  // 5. Emergency route importance (0-12)
  let emergencyScore = 4;
  let emergencyDetail = 'Standard municipal road segment';
  if (nearestEmergency) {
    if (nearestEmergency.distanceMeters <= 350) emergencyScore = 12;
    else if (nearestEmergency.distanceMeters <= 750) emergencyScore = 9;
    else emergencyScore = 6;
    emergencyDetail = `${nearestEmergency.distanceMeters}m from ${nearestEmergency.name}`;
  }

  // 6. Weather conditions (0-10)
  const rainSensitive =
    category === 'Waterlogging' ||
    category === 'Drainage Problems' ||
    category === 'Potholes and Damaged Roads' ||
    category === 'Open Manholes' ||
    category === 'Garbage Accumulation';
  let weatherScore = 2;
  let weatherDetail = 'Dry/normal weather conditions';
  if (rainfallMmHr >= 30) {
    weatherScore = rainSensitive ? 10 : 6;
    weatherDetail = `Monsoon alert (${rainfallMmHr} mm/hr) amplifies risk`;
  } else if (rainfallMmHr >= 10) {
    weatherScore = rainSensitive ? 8 : 5;
    weatherDetail = `Heavy rain (${rainfallMmHr} mm/hr) affects this category`;
  } else if (rainfallMmHr > 1) {
    weatherScore = rainSensitive ? 5 : 3;
    weatherDetail = `Light rain (${rainfallMmHr} mm/hr)`;
  }
  if (nearestFlood && nearestFlood.distanceMeters <= 600 && rainSensitive) {
    weatherScore = Math.min(10, weatherScore + 2);
    weatherDetail += ` + inside ${nearestFlood.name}`;
  }

  // 7. Time unresolved (0-10)
  const ageScore = Math.min(10, Math.round(ageInDays * 0.7));
  const ageDetail = ageInDays === 0 ? 'Newly submitted today' : `Unresolved for ${ageInDays} day(s)`;

  // 8. Repeat-failure / infrastructure risk (0-8)
  let riskScore = 2;
  let riskDetail = 'No repeat-failure record at location';
  if (isRepeatFailure) {
    riskScore = 8;
    riskDetail = 'Confirmed repeat failure at previously repaired location';
  } else if (category === 'Open Manholes') {
    riskScore = 7;
    riskDetail = 'Immediate public safety fall hazard';
  } else if (nearestFlood && nearestFlood.distanceMeters <= 600) {
    riskScore = 5;
    riskDetail = 'Located in chronic flood-vulnerable basin';
  }

  const breakdown: PriorityBreakdownComponent[] = [
    { key: 'severity', label: 'Issue Severity', score: severityScore, maxScore: 25, detail: `${severity} severity classification` },
    { key: 'reports', label: 'Similar Reports', score: reportsScore, maxScore: 15, detail: `${reportsCount} citizen report(s)` },
    { key: 'hospital', label: 'Hospital Proximity', score: hospitalScore, maxScore: 12, detail: hospitalDetail },
    { key: 'school', label: 'School Proximity', score: schoolScore, maxScore: 8, detail: schoolDetail },
    { key: 'emergency', label: 'Emergency Route', score: emergencyScore, maxScore: 12, detail: emergencyDetail },
    { key: 'weather', label: 'Weather Risk', score: weatherScore, maxScore: 10, detail: weatherDetail },
    { key: 'age', label: 'Time Unresolved', score: ageScore, maxScore: 10, detail: ageDetail },
    { key: 'risk', label: 'Infrastructure Risk', score: riskScore, maxScore: 8, detail: riskDetail },
  ];

  const totalScore = Math.min(
    100,
    Math.max(0, breakdown.reduce((sum, item) => sum + item.score, 0))
  );

  let priorityLevel: PriorityLevel = 'LOW';
  if (totalScore >= 80) priorityLevel = 'CRITICAL';
  else if (totalScore >= 60) priorityLevel = 'HIGH';
  else if (totalScore >= 35) priorityLevel = 'MEDIUM';

  const highlights: string[] = [];
  if (severity === 'CRITICAL' || severity === 'HIGH') highlights.push(`${severity.toLowerCase()} severity`);
  if (nearestHospital && nearestHospital.distanceMeters <= 750) highlights.push(`${nearestHospital.distanceMeters}m from ${nearestHospital.name}`);
  if (reportsCount >= 3) highlights.push(`${reportsCount} supporting reports`);
  if (rainfallMmHr >= 10 && rainSensitive) highlights.push(`active rain (${rainfallMmHr} mm/hr)`);
  if (isRepeatFailure) highlights.push('repeat failure at prior repair site');
  if (ageInDays >= 7) highlights.push(`pending ${ageInDays} days`);

  const explanation =
    highlights.length > 0
      ? `Scored ${totalScore}/100 (${priorityLevel}) due to ${highlights.join(', ')}.`
      : `Scored ${totalScore}/100 (${priorityLevel}) based on standard municipal impact weights.`;

  const aiConf = Math.min(0.99, Math.max(0.5, input.confidence ?? 0.85));
  const dataRichness = (nearbyAssets.length > 0 ? 0.1 : 0) + (reportsCount >= 3 ? 0.05 : 0) + (rainfallMmHr > 0 ? 0.03 : 0);
  const scoreConfidence = Number(Math.min(0.97, aiConf * 0.85 + dataRichness).toFixed(2));
  const confidenceLevel: 'Low' | 'Medium' | 'High' =
    scoreConfidence >= 0.82 ? 'High' : scoreConfidence >= 0.65 ? 'Medium' : 'Low';
  const confidenceNote = `Based on AI classification confidence (${Math.round(aiConf * 100)}%), ${nearbyAssets.length} nearby asset lookup(s), and ${reportsCount} report(s).`;

  return {
    priorityScore: totalScore,
    priorityLevel,
    explanation,
    confidence: scoreConfidence,
    confidenceLevel,
    confidenceNote,
    breakdown,
    nearbyAssets: nearbyAssets.slice(0, 5),
  };
}

/**
 * Legacy compatibility signature used by original CivicAI code paths.
 */
export function calculatePriority(
  severity: IssueSeverity,
  reportsCount: number,
  ageInDays: number,
  isHighTrafficLocation: boolean = false,
  confidence: number = 0.9
): PriorityCalculationResult {
  const lat = isHighTrafficLocation ? 12.9716 : 12.925;
  const lng = isHighTrafficLocation ? 77.5946 : 77.5897;
  return calculatePublicImpactPriority({
    severity,
    category: 'Potholes and Damaged Roads',
    reportsCount,
    ageInDays,
    latitude: lat,
    longitude: lng,
    assets: [],
    rainfallMmHr: 0,
    isRepeatFailure: false,
    confidence,
  });
}

export function estimateCitizenImpact(params: {
  category: IssueCategory;
  severity: IssueSeverity;
  reportsCount: number;
  ward?: Ward;
  nearbyAssets: { name: string; type: string; distanceMeters: number }[];
}): CitizenImpactEstimate {
  const density = params.ward?.populationDensityPerKm2 ?? 12000;
  const sevFactor =
    params.severity === 'CRITICAL' ? 1.0 : params.severity === 'HIGH' ? 0.65 : params.severity === 'MEDIUM' ? 0.35 : 0.15;
  const catFactor =
    params.category === 'Waterlogging' || params.category === 'Potholes and Damaged Roads'
      ? 1.15
      : params.category === 'Water Supply Problems'
      ? 0.9
      : params.category === 'Open Manholes'
      ? 0.75
      : 0.55;

  const hasHospital = params.nearbyAssets.some((a) => a.type === 'HOSPITAL' && a.distanceMeters <= 800);
  const hasSchool = params.nearbyAssets.some((a) => a.type === 'SCHOOL' && a.distanceMeters <= 600);
  const hasCorridor = params.nearbyAssets.some((a) => a.type === 'EMERGENCY_CORRIDOR' && a.distanceMeters <= 500);

  let base = density * 0.45 * sevFactor * catFactor;
  base += params.reportsCount * 180;
  if (hasHospital) base += 2800;
  if (hasSchool) base += 1600;
  if (hasCorridor) base += 4200;

  const midpoint = Math.round(base / 50) * 50;
  const min = Math.max(150, Math.round((midpoint * 0.75) / 50) * 50);
  const max = Math.round((midpoint * 1.25) / 50) * 50;

  const factors = [
    `Ward density proxy: ${density.toLocaleString()} people/km²`,
    `Severity multiplier: ${params.severity}`,
    `${params.reportsCount} corroborating report(s)`,
  ];
  if (hasHospital) factors.push('Adjacent hospital visitor & ambulance footfall');
  if (hasSchool) factors.push('Nearby school commute exposure');
  if (hasCorridor) factors.push('Major arterial corridor multiplier');

  return {
    estimatedAffectedMin: min,
    estimatedAffectedMax: max,
    midpoint,
    confidence: hasHospital || hasCorridor || params.reportsCount >= 5 ? 'Medium' : 'Low',
    methodology: 'Proxy model using ward population density, category exposure weight, nearby critical facilities, and report volume.',
    factors,
    uncertaintyNote: 'Modeled estimate with ±25% uncertainty band; not an exact census headcount.',
  };
}
