import { getDb } from '../db/database.js';
import {
  CitizenImpactEstimate,
  InfrastructureAsset,
  Issue,
  IssueCategory,
  IssueSeverity,
  IssueStatus,
  IssueTimelineEvent,
  PriorityBreakdownComponent,
  PriorityLevel,
  RepairVerificationInfo,
  RootCauseInfo,
  Ward,
} from '../types/index.js';
import { findNearbyAssets } from '../utils/geo.js';

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadWards(): Ward[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM wards ORDER BY name ASC').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    zoneLabel: String(r.zone_label),
    centerLat: Number(r.center_lat),
    centerLng: Number(r.center_lng),
    populationDensityPerKm2: Number(r.population_density),
    floodVulnerability: Number(r.flood_vulnerability),
    description: String(r.description || ''),
  }));
}

export function loadAssets(): InfrastructureAsset[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM infrastructure_assets').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    type: String(r.type) as InfrastructureAsset['type'],
    wardId: String(r.ward_id),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    importanceScore: Number(r.importance_score),
    radiusMeters: r.radius_meters ? Number(r.radius_meters) : undefined,
    details: String(r.details || ''),
  }));
}

export function mapComplaintRow(row: Record<string, unknown>, includeDetails = true, assetsCache?: InfrastructureAsset[]): Issue {
  const db = getDb();
  const id = String(row.id);
  const createdMs = new Date(String(row.created_at)).getTime();
  const ageInDays = Math.max(0, Math.floor((Date.now() - createdMs) / 86400000));
  const status = String(row.status) as IssueStatus;
  const slaMs = new Date(String(row.sla_deadline)).getTime();
  const isClosed = status === 'VERIFIED' || status === 'RESOLVED' || status === 'REJECTED';
  const isOverdue = !isClosed && Date.now() > slaMs;

  const images = safeJsonParse<string[]>(row.images_json, []);
  const primaryImage =
    images[0] ||
    'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80';

  const wardName = String(row.ward_name || row.ward_id);
  const zone = String(row.zone_label || wardName);
  const department = String(row.department_name || row.department_id);
  const contractorName = row.contractor_name ? String(row.contractor_name) : undefined;

  let timeline: IssueTimelineEvent[] = [];
  let verification: RepairVerificationInfo | undefined = undefined;

  if (includeDetails) {
    const histRows = db
      .prepare('SELECT * FROM complaint_status_history WHERE complaint_id = ? ORDER BY created_at ASC')
      .all(id) as Record<string, unknown>[];
    timeline = histRows.map((h) => ({
      id: String(h.id),
      date: new Date(String(h.created_at)).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      status: String(h.status),
      label: String(h.label),
      description: String(h.description),
      actor: String(h.actor),
      type: String(h.event_type) as IssueTimelineEvent['type'],
    }));

    const vRow = db
      .prepare('SELECT * FROM repair_verifications WHERE complaint_id = ? LIMIT 1')
      .get(id) as Record<string, unknown> | undefined;
    if (vRow) {
      verification = {
        id: String(vRow.id),
        status: String(vRow.status) as RepairVerificationInfo['status'],
        aiConfidence: Number(vRow.ai_confidence),
        aiSummary: String(vRow.ai_summary),
        remainingConcerns: safeJsonParse<string[]>(vRow.remaining_concerns_json, []),
        humanReviewRequired: Number(vRow.human_review_required) === 1,
        approvedBy: vRow.approved_by ? String(vRow.approved_by) : undefined,
        approvedAt: vRow.approved_at ? String(vRow.approved_at) : undefined,
        isDemoMode: Number(vRow.is_demo_mode) === 1,
        beforeImage: vRow.before_image ? String(vRow.before_image) : undefined,
        afterImage: vRow.after_image ? String(vRow.after_image) : undefined,
        repairNotes: vRow.repair_notes ? String(vRow.repair_notes) : undefined,
      };
    }
  }

  const assets = assetsCache ?? loadAssets();
  const nearbyAssets = findNearbyAssets(Number(row.latitude), Number(row.longitude), assets, 1200).slice(0, 4);

  return {
    id,
    title: String(row.title),
    type: String(row.category) as IssueCategory,
    category: String(row.category) as IssueCategory,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    locationName: String(row.location_name),
    address: String(row.address),
    wardId: String(row.ward_id),
    wardName,
    zone,
    severity: String(row.severity) as IssueSeverity,
    confidence: Number(row.confidence),
    priorityScore: Number(row.priority_score),
    priorityLevel: String(row.priority_level) as PriorityLevel,
    priorityExplanation: String(row.priority_explanation),
    priorityBreakdown: safeJsonParse<PriorityBreakdownComponent[]>(row.priority_breakdown_json, []),
    status,
    reports: Number(row.reports),
    ageInDays,
    department,
    departmentId: String(row.department_id),
    contractorId: row.contractor_id ? String(row.contractor_id) : undefined,
    contractorName,
    assignedOfficer: row.assigned_officer ? String(row.assigned_officer) : undefined,
    clusterId: row.cluster_id ? String(row.cluster_id) : undefined,
    isRepeatFailure: Number(row.is_repeat_failure) === 1,
    previousRepairId: row.previous_repair_id ? String(row.previous_repair_id) : undefined,
    warrantyFlag: Number(row.warranty_flag) === 1,
    escalationLevel: Number(row.escalation_level),
    slaDeadline: String(row.sla_deadline),
    isOverdue,
    citizenId: row.citizen_id ? String(row.citizen_id) : undefined,
    citizenName: row.citizen_name ? String(row.citizen_name) : undefined,
    description: String(row.description),
    recommendedAction: String(row.recommended_action),
    riskFactors: safeJsonParse<string[]>(row.risk_factors_json, []),
    visibleDamage: safeJsonParse<string[]>(row.visible_damage_json, []),
    image: primaryImage,
    images: images.length > 0 ? images : [primaryImage],
    afterImage: row.after_image ? String(row.after_image) : undefined,
    voiceTranscript: row.voice_transcript ? String(row.voice_transcript) : undefined,
    language: row.language ? String(row.language) : 'en',
    verificationConfidence: row.verification_confidence ? Number(row.verification_confidence) : undefined,
    verificationStatus: row.verification_status ? String(row.verification_status) : undefined,
    verificationNotes: row.verification_notes ? String(row.verification_notes) : undefined,
    verification,
    citizenImpact: safeJsonParse<CitizenImpactEstimate | undefined>(row.affected_estimate_json, undefined),
    rootCause: safeJsonParse<RootCauseInfo | undefined>(row.root_cause_json, undefined),
    nearbyAssets,
    isDraft: Number(row.is_draft) === 1,
    sourceType: String(row.source_type || 'CITIZEN') as Issue['sourceType'],
    isDemo: Number(row.is_demo) === 1,
    scheduledDate: row.scheduled_date ? String(row.scheduled_date) : undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    resolvedAt: row.resolved_at ? String(row.resolved_at) : undefined,
    timeline,
  };
}

export function queryComplaints(options?: {
  includeDrafts?: boolean;
  wardId?: string;
  category?: string;
  severity?: string;
  status?: string;
  contractorId?: string;
  citizenId?: string;
  search?: string;
  includeDetails?: boolean;
}): Issue[] {
  const db = getDb();
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (!options?.includeDrafts) {
    clauses.push('c.is_draft = 0');
  }
  if (options?.wardId) {
    clauses.push('c.ward_id = ?');
    params.push(options.wardId);
  }
  if (options?.category && options.category !== 'ALL') {
    clauses.push('LOWER(c.category) LIKE ?');
    params.push(`%${options.category.toLowerCase()}%`);
  }
  if (options?.severity && options.severity !== 'ALL') {
    clauses.push('UPPER(c.severity) = ?');
    params.push(options.severity.toUpperCase());
  }
  if (options?.status && options.status !== 'ALL') {
    clauses.push('UPPER(c.status) = ?');
    params.push(options.status.toUpperCase());
  }
  if (options?.contractorId) {
    clauses.push('c.contractor_id = ?');
    params.push(options.contractorId);
  }
  if (options?.citizenId) {
    clauses.push('c.citizen_id = ?');
    params.push(options.citizenId);
  }
  if (options?.search) {
    clauses.push('(LOWER(c.id) LIKE ? OR LOWER(c.title) LIKE ? OR LOWER(c.location_name) LIKE ? OR LOWER(c.category) LIKE ?)');
    const q = `%${options.search.toLowerCase()}%`;
    params.push(q, q, q, q);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const sql = `
    SELECT c.*,
           w.name as ward_name,
           w.zone_label,
           d.name as department_name,
           ct.name as contractor_name
    FROM complaints c
    LEFT JOIN wards w ON w.id = c.ward_id
    LEFT JOIN departments d ON d.id = c.department_id
    LEFT JOIN contractors ct ON ct.id = c.contractor_id
    ${where}
    ORDER BY c.priority_score DESC, c.created_at DESC
  `;
  const rows = db.prepare(sql).all(...(params as (string | number | null)[])) as Record<string, unknown>[];
  const assets = loadAssets();
  return rows.map((r) => mapComplaintRow(r, options?.includeDetails ?? true, assets));
}

export function getComplaintById(id: string): Issue | null {
  const db = getDb();
  const sql = `
    SELECT c.*,
           w.name as ward_name,
           w.zone_label,
           d.name as department_name,
           ct.name as contractor_name
    FROM complaints c
    LEFT JOIN wards w ON w.id = c.ward_id
    LEFT JOIN departments d ON d.id = c.department_id
    LEFT JOIN contractors ct ON ct.id = c.contractor_id
    WHERE UPPER(c.id) = UPPER(?)
    LIMIT 1
  `;
  const row = db.prepare(sql).get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return mapComplaintRow(row, true);
}

/**
 * Strips citizen personal details for public transparency endpoints.
 */
export function sanitizeIssueForPublic(issue: Issue): Issue {
  return {
    ...issue,
    citizenId: undefined,
    citizenName: undefined,
  };
}
