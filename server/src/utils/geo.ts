import { InfrastructureAsset, IssueCategory, IssueSeverity } from '../types/index.js';

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function normalizeCategory(input?: string): IssueCategory {
  if (!input) return 'Potholes and Damaged Roads';
  const low = input.toLowerCase();
  if (low.includes('pothole') || low.includes('damaged road') || low.includes('asphalt') || low.includes('crater')) {
    return 'Potholes and Damaged Roads';
  }
  if (low.includes('garbage') || low.includes('waste') || low.includes('trash') || low.includes('litter')) {
    return 'Garbage Accumulation';
  }
  if (low.includes('waterlog') || low.includes('flood') || low.includes('stagnat')) {
    return 'Waterlogging';
  }
  if (low.includes('drain') || low.includes('sewer') || low.includes('culvert') || low.includes('gully')) {
    return 'Drainage Problems';
  }
  if (low.includes('streetlight') || low.includes('light') || low.includes('lamp') || low.includes('dark')) {
    return 'Damaged Streetlights';
  }
  if (low.includes('water supply') || low.includes('pipe') || low.includes('leak') || low.includes('tap')) {
    return 'Water Supply Problems';
  }
  if (low.includes('footpath') || low.includes('sidewalk') || low.includes('pavement') || low.includes('curb')) {
    return 'Broken Footpaths';
  }
  if (low.includes('manhole')) {
    return 'Open Manholes';
  }
  if (low.includes('property') || low.includes('bench') || low.includes('sign') || low.includes('guardrail') || low.includes('bus shelter')) {
    return 'Public Property Damage';
  }
  return 'Other Infrastructure Problems';
}

export function departmentForCategory(category: IssueCategory): { id: string; name: string } {
  switch (category) {
    case 'Potholes and Damaged Roads':
    case 'Broken Footpaths':
      return { id: 'dept-pwd', name: 'Public Works Department (PWD)' };
    case 'Drainage Problems':
    case 'Open Manholes':
      return { id: 'dept-drain', name: 'Stormwater & Drainage Board' };
    case 'Waterlogging':
      return { id: 'dept-flood', name: 'Disaster & Flood Response Cell' };
    case 'Damaged Streetlights':
      return { id: 'dept-elec', name: 'Electrical Utilities Department' };
    case 'Garbage Accumulation':
      return { id: 'dept-waste', name: 'Solid Waste Management Dept' };
    case 'Water Supply Problems':
      return { id: 'dept-water', name: 'Water Supply & Sewerage Board' };
    case 'Public Property Damage':
    default:
      return { id: 'dept-civic', name: 'Civic Assets & Maintenance Dept' };
  }
}

export function slaHoursForSeverity(severity: IssueSeverity): number {
  switch (severity) {
    case 'CRITICAL':
      return 24;
    case 'HIGH':
      return 72;
    case 'MEDIUM':
      return 120;
    case 'LOW':
    default:
      return 240;
  }
}

export function findNearbyAssets(
  lat: number,
  lng: number,
  assets: InfrastructureAsset[],
  maxDistanceMeters = 1200
): { name: string; type: string; distanceMeters: number }[] {
  return assets
    .map((asset) => ({
      name: asset.name,
      type: asset.type,
      distanceMeters: haversineDistanceMeters(lat, lng, asset.latitude, asset.longitude),
    }))
    .filter((a) => a.distanceMeters <= maxDistanceMeters)
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

export function textSimilarityJaccard(a: string, b: string): number {
  const tokenize = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .split(/\s+/)
        .filter((w) => w.length > 2)
    );
  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}
