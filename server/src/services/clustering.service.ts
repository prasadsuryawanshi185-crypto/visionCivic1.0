import { getDb } from '../db/database.js';
import { IssueCategory } from '../types/index.js';
import { haversineDistanceMeters, textSimilarityJaccard } from '../utils/geo.js';

export interface DuplicateMatch {
  complaintId: string;
  title: string;
  clusterId: string;
  distanceMeters: number;
  textSimilarity: number;
  currentReports: number;
  confidence: number;
  reason: string;
}

export interface RepeatFailureMatch {
  isRepeatFailure: boolean;
  matchSource?: 'WARRANTY' | 'RESOLVED_COMPLAINT';
  previousRepairId?: string;
  previousComplaintId?: string;
  warrantyId?: string;
  warrantyBreached: boolean;
  contractorId?: string;
  daysSinceRepair?: number;
  confidence: number;
  detail?: string;
}

export interface PersistedCluster {
  clusterId: string;
  category: string;
  wardId: string | null;
  centroidLat: number;
  centroidLng: number;
  complaintIds: string[];
  totalReports: number;
  confidence: number;
  explanation: string;
  updatedAt: string;
}

/**
 * Duplicate & cluster detection:
 * Checks same category, geographic proximity (<= 300m), active/open within 45 days,
 * and either very close proximity (<= 150m) OR meaningful text similarity (>= 0.2).
 * Never merges unrelated nearby issues of different categories.
 */
export function findDuplicateClusterCandidate(params: {
  category: IssueCategory;
  latitude: number;
  longitude: number;
  title: string;
  description: string;
  excludeId?: string;
}): DuplicateMatch | null {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT id, title, description, category, latitude, longitude, cluster_id, reports, status, created_at
      FROM complaints
      WHERE category = ? AND is_draft = 0 AND status NOT IN ('VERIFIED', 'REJECTED')
    `)
    .all(params.category) as Record<string, unknown>[];

  const cutoffMs = Date.now() - 45 * 86400 * 1000;
  let best: DuplicateMatch | null = null;

  for (const row of rows) {
    if (params.excludeId && row.id === params.excludeId) continue;
    const createdMs = new Date(String(row.created_at)).getTime();
    if (createdMs < cutoffMs) continue;

    const dist = haversineDistanceMeters(
      params.latitude,
      params.longitude,
      Number(row.latitude),
      Number(row.longitude)
    );
    if (dist > 300) continue;

    const sim = textSimilarityJaccard(
      `${params.title} ${params.description}`,
      `${String(row.title)} ${String(row.description)}`
    );

    if (dist <= 150 || sim >= 0.2) {
      const clusterId = String(row.cluster_id || `CLU-${String(row.id).replace('CIV-', '')}`);
      const proximityScore = Math.max(0, 1 - dist / 300);
      const confidence = Number(Math.min(0.98, 0.55 + proximityScore * 0.3 + sim * 0.15).toFixed(2));
      const candidate: DuplicateMatch = {
        complaintId: String(row.id),
        title: String(row.title),
        clusterId,
        distanceMeters: dist,
        textSimilarity: Number(sim.toFixed(2)),
        currentReports: Number(row.reports),
        confidence,
        reason: `Same category (${params.category}), ${dist}m away, ${Math.round(sim * 100)}% text overlap.`,
      };
      if (!best || dist < best.distanceMeters) {
        best = candidate;
      }
    }
  }

  return best;
}

/**
 * Rebuilds and persists spatial duplicate clusters in SQLite `complaint_clusters`.
 */
export function syncClustersToDb(): PersistedCluster[] {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT id, title, description, category, ward_id, latitude, longitude, cluster_id, reports, created_at
      FROM complaints
      WHERE is_draft = 0
      ORDER BY created_at ASC
    `)
    .all() as Record<string, unknown>[];

  const grouped: Record<string, Record<string, unknown>[]> = {};
  for (const r of rows) {
    const cid = r.cluster_id ? String(r.cluster_id) : null;
    if (cid) {
      if (!grouped[cid]) grouped[cid] = [];
      grouped[cid].push(r);
    } else if (Number(r.reports) >= 5) {
      const autoId = `CLU-${String(r.id).replace('CIV-', '')}`;
      grouped[autoId] = [r];
    }
  }

  const now = new Date().toISOString();
  const upsert = db.prepare(`
    INSERT OR REPLACE INTO complaint_clusters
    (cluster_id, category, ward_id, centroid_lat, centroid_lng, complaint_ids_json, total_reports, confidence, explanation, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const results: PersistedCluster[] = [];
  for (const [clusterId, members] of Object.entries(grouped)) {
    const centroidLat = Number(
      (members.reduce((s, m) => s + Number(m.latitude), 0) / members.length).toFixed(6)
    );
    const centroidLng = Number(
      (members.reduce((s, m) => s + Number(m.longitude), 0) / members.length).toFixed(6)
    );
    const complaintIds = members.map((m) => String(m.id));
    const totalReports = Math.max(
      members.length,
      members.reduce((s, m) => Math.max(s, Number(m.reports)), 0)
    );
    const category = String(members[0].category);
    const wardId = members[0].ward_id ? String(members[0].ward_id) : null;
    const confidence = members.length > 1 ? 0.91 : 0.84;
    const explanation =
      members.length > 1
        ? `Merged ${members.length} linked complaint record(s) (${complaintIds.join(', ')}) representing ${totalReports} total citizen submissions while preserving individual IDs.`
        : `Consolidated ${totalReports} citizen reports for ${category} at ${complaintIds[0]}.`;

    upsert.run(
      clusterId,
      category,
      wardId,
      centroidLat,
      centroidLng,
      JSON.stringify(complaintIds),
      totalReports,
      confidence,
      explanation,
      now
    );

    results.push({
      clusterId,
      category,
      wardId,
      centroidLat,
      centroidLng,
      complaintIds,
      totalReports,
      confidence,
      explanation,
      updatedAt: now,
    });
  }

  return results.sort((a, b) => b.totalReports - a.totalReports);
}

/**
 * Repeat-failure & active warranty breach check against both:
 * 1) historical repair warranties, and
 * 2) previously RESOLVED / VERIFIED complaints within 250m & matching category.
 */
export function detectRepeatFailure(params: {
  category: IssueCategory;
  latitude: number;
  longitude: number;
  excludeId?: string;
}): RepeatFailureMatch {
  const db = getDb();
  const nowMs = Date.now();

  // Pass 1: Warranties (highest confidence — includes breach detection)
  const warranties = db
    .prepare(`
      SELECT w.*, c.category as prev_category
      FROM warranties w
      LEFT JOIN complaints c ON c.id = w.complaint_id
    `)
    .all() as Record<string, unknown>[];

  for (const w of warranties) {
    if (params.excludeId && String(w.complaint_id) === params.excludeId) continue;
    const dist = haversineDistanceMeters(
      params.latitude,
      params.longitude,
      Number(w.latitude),
      Number(w.longitude)
    );
    if (dist > 250) continue;

    const prevCat = String(w.prev_category || '').toLowerCase();
    const repairType = String(w.repair_type || '').toLowerCase();
    const curCat = params.category.toLowerCase();
    const matchesRoad =
      curCat.includes('pothole') && (prevCat.includes('pothole') || repairType.includes('asphalt') || repairType.includes('patch'));
    const matchesDrain =
      (curCat.includes('drain') || curCat.includes('waterlog')) &&
      (prevCat.includes('drain') || prevCat.includes('waterlog') || repairType.includes('culvert') || repairType.includes('desilt'));
    const matchesLight = curCat.includes('streetlight') && (prevCat.includes('streetlight') || repairType.includes('led'));

    if (matchesRoad || matchesDrain || matchesLight || prevCat === curCat) {
      const repairMs = new Date(String(w.repair_date)).getTime();
      const endMs = new Date(String(w.end_date)).getTime();
      const daysSince = Math.max(0, Math.round((nowMs - repairMs) / 86400000));
      const warrantyBreached = endMs > nowMs;

      return {
        isRepeatFailure: true,
        matchSource: 'WARRANTY',
        previousRepairId: String(w.repair_id),
        previousComplaintId: String(w.complaint_id),
        warrantyId: String(w.id),
        warrantyBreached,
        contractorId: String(w.contractor_id),
        daysSinceRepair: daysSince,
        confidence: 0.95,
        detail: `Location repaired ${daysSince} days ago (${String(w.repair_id)}, ${dist}m away). ${
          warrantyBreached ? 'ACTIVE WARRANTY BREACH — contractor remediation required.' : 'Outside warranty window.'
        }`,
      };
    }
  }

  // Pass 2: Prior RESOLVED / VERIFIED complaints without warranty entry
  const resolvedRows = db
    .prepare(`
      SELECT id, category, latitude, longitude, contractor_id, resolved_at, updated_at
      FROM complaints
      WHERE category = ? AND status IN ('RESOLVED', 'VERIFIED') AND is_draft = 0
    `)
    .all(params.category) as Record<string, unknown>[];

  for (const r of resolvedRows) {
    if (params.excludeId && String(r.id) === params.excludeId) continue;
    const dist = haversineDistanceMeters(
      params.latitude,
      params.longitude,
      Number(r.latitude),
      Number(r.longitude)
    );
    if (dist <= 250) {
      const resolvedMs = new Date(String(r.resolved_at || r.updated_at)).getTime();
      const daysSince = Math.max(0, Math.round((nowMs - resolvedMs) / 86400000));
      return {
        isRepeatFailure: true,
        matchSource: 'RESOLVED_COMPLAINT',
        previousComplaintId: String(r.id),
        contractorId: r.contractor_id ? String(r.contractor_id) : undefined,
        warrantyBreached: false,
        daysSinceRepair: daysSince,
        confidence: 0.85,
        detail: `Matches previously closed complaint ${String(r.id)} (${dist}m away, resolved ${daysSince} days ago). Flagged as recurring failure.`,
      };
    }
  }

  return { isRepeatFailure: false, warrantyBreached: false, confidence: 0.9 };
}
