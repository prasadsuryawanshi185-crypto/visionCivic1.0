import { Request, Response } from 'express';
import path from 'path';
import { getDb } from '../db/database.js';
import { AuthRequest, logAudit } from '../middleware/auth.middleware.js';
import { analyzeImageWithGemini, compareRepairImagesWithAI } from '../services/gemini.service.js';
import { calculatePublicImpactPriority, estimateCitizenImpact } from '../services/priority.service.js';
import { detectRepeatFailure, findDuplicateClusterCandidate, syncClustersToDb } from '../services/clustering.service.js';
import { getActiveWeather } from '../services/weather.service.js';
import {
  getComplaintById,
  loadAssets,
  loadWards,
  queryComplaints,
  sanitizeIssueForPublic,
} from '../services/issue.mapper.js';
import { computeWardHealthScores } from '../services/intelligence.service.js';
import { departmentForCategory, normalizeCategory, slaHoursForSeverity } from '../utils/geo.js';
import { DashboardStats, IssueSeverity, IssueStatus } from '../types/index.js';

function createNotification(params: {
  userId?: string | null;
  roleTarget?: string | null;
  complaintId?: string | null;
  title: string;
  message: string;
  type: string;
}) {
  const db = getDb();
  db.prepare(`
    INSERT INTO notifications (id, user_id, role_target, complaint_id, title, message, type, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    `ntf-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    params.userId || null,
    params.roleTarget || null,
    params.complaintId || null,
    params.title,
    params.message,
    params.type,
    new Date().toISOString()
  );
}

function awardCivicCredits(userId: string, complaintId: string, points: number, reason: string, badge?: string) {
  const db = getDb();
  const user = db.prepare('SELECT civic_credits, badges_json FROM users WHERE id = ?').get(userId) as
    | { civic_credits: number; badges_json: string }
    | undefined;
  if (!user) return;
  const newCredits = Number(user.civic_credits || 0) + points;
  let badges: string[] = [];
  try {
    badges = JSON.parse(user.badges_json || '[]');
  } catch {
    badges = [];
  }
  if (badge && !badges.includes(badge)) badges.push(badge);

  db.prepare('UPDATE users SET civic_credits = ?, badges_json = ? WHERE id = ?').run(
    newCredits,
    JSON.stringify(badges),
    userId
  );
  db.prepare(`
    INSERT INTO civic_credits_ledger (id, user_id, complaint_id, points, reason, badge_unlocked, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    `crd-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    userId,
    complaintId,
    points,
    reason,
    badge || null,
    new Date().toISOString()
  );
}

export const getAllIssues = (req: AuthRequest, res: Response) => {
  const { type, category, severity, status, wardId, contractorId, mine, search, includeDrafts } = req.query;
  const isAuthority = req.user?.role === 'AUTHORITY';
  const citizenFilter = mine === 'true' && req.user ? req.user.id : undefined;

  let issues = queryComplaints({
    includeDrafts: isAuthority && includeDrafts === 'true',
    category: (category || type) as string | undefined,
    severity: severity as string | undefined,
    status: status as string | undefined,
    wardId: wardId as string | undefined,
    contractorId: contractorId as string | undefined,
    citizenId: citizenFilter,
    search: search as string | undefined,
    includeDetails: true,
  });

  if (!req.user || req.user.role === 'PUBLIC') {
    issues = issues.map(sanitizeIssueForPublic);
  }

  res.json({ success: true, count: issues.length, data: issues });
};

export const getIssueById = (req: AuthRequest, res: Response) => {
  const issue = getComplaintById(req.params.id);
  if (!issue) {
    return res.status(404).json({ success: false, message: `Complaint ${req.params.id} not found` });
  }
  const result = !req.user || req.user.role === 'PUBLIC' ? sanitizeIssueForPublic(issue) : issue;
  res.json({ success: true, data: result });
};

export const uploadImage = (req: Request, res: Response) => {
  const files = (req.files as Express.Multer.File[]) || (req.file ? [req.file] : []);
  if (files.length === 0) {
    return res.status(400).json({ success: false, message: 'No image file uploaded.' });
  }
  const urls = files.map((f) => `/uploads/${f.filename}`);
  res.status(201).json({ success: true, data: { urls, url: urls[0] } });
};

export const analyzeImage = async (req: Request, res: Response) => {
  try {
    const file = req.file;
    const hintText = String(req.body?.hint || req.body?.description || '');
    const aiResult = await analyzeImageWithGemini(file?.path, file?.mimetype || 'image/jpeg', hintText);
    const uploadedUrl = file ? `/uploads/${file.filename}` : undefined;
    res.json({
      success: true,
      data: {
        ...aiResult,
        uploadedUrl,
      },
    });
  } catch (error) {
    console.error('Error analyzing image:', error);
    res.status(500).json({ success: false, message: 'Failed to analyze image' });
  }
};

export const previewPriority = (req: Request, res: Response) => {
  const category = normalizeCategory(req.body?.category || req.body?.type);
  const severity = (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(req.body?.severity)
    ? req.body.severity
    : 'HIGH') as IssueSeverity;
  const lat = Number(req.body?.latitude ?? 12.9716);
  const lng = Number(req.body?.longitude ?? 77.5946);
  const weather = getActiveWeather();
  const assets = loadAssets();
  const wards = loadWards();
  const ward = wards.find((w) => w.id === req.body?.wardId) || wards[0];

  const repeat = detectRepeatFailure({ category, latitude: lat, longitude: lng });
  const duplicate = findDuplicateClusterCandidate({
    category,
    latitude: lat,
    longitude: lng,
    title: String(req.body?.title || ''),
    description: String(req.body?.description || ''),
  });

  const priority = calculatePublicImpactPriority({
    severity,
    category,
    reportsCount: duplicate ? duplicate.currentReports + 1 : 1,
    ageInDays: 0,
    latitude: lat,
    longitude: lng,
    assets,
    rainfallMmHr: weather.rainfallMmHr,
    isRepeatFailure: repeat.isRepeatFailure,
    ward,
  });

  const impact = estimateCitizenImpact({
    category,
    severity,
    reportsCount: duplicate ? duplicate.currentReports + 1 : 1,
    ward,
    nearbyAssets: priority.nearbyAssets,
  });

  res.json({
    success: true,
    data: { priority, impact, duplicate, repeat, activeWeather: weather },
  });
};

export const createIssue = (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const body = req.body || {};
    const clientSubmissionId = body.clientSubmissionId ? String(body.clientSubmissionId).trim() : null;

    // Idempotency guard for offline retry synchronization
    if (clientSubmissionId) {
      const existingRow = db
        .prepare('SELECT id FROM complaints WHERE client_submission_id = ? LIMIT 1')
        .get(clientSubmissionId) as { id: string } | undefined;
      if (existingRow) {
        const existingIssue = getComplaintById(existingRow.id)!;
        return res.status(200).json({
          success: true,
          deduplicated: true,
          data: existingIssue,
          clustering: null,
          repeatFailure: { isRepeatFailure: existingIssue.isRepeatFailure, warrantyBreached: existingIssue.warrantyFlag },
          creditsAwarded: 0,
          message: 'This report was already synchronized earlier (duplicate submission prevented).',
        });
      }
    }
    const category = normalizeCategory(body.category || body.type);
    const severity = (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(body.severity)
      ? body.severity
      : 'HIGH') as IssueSeverity;
    const lat = Number(body.latitude ?? 12.9716);
    const lng = Number(body.longitude ?? 77.5946);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      return res.status(400).json({ success: false, message: 'Invalid GPS coordinates (latitude must be -90..90, longitude -180..180).' });
    }
    const wardId = String(body.wardId || 'ward-central');
    const title = String(body.title || `${category} near ${body.locationName || 'Reported Location'}`).trim();
    const description = String(body.description || 'Citizen-submitted infrastructure issue report.').trim();
    const locationName = String(body.locationName || body.address || 'MG Road Junction, Central Ward').trim();
    const address = String(body.address || locationName).trim();

    const dept = departmentForCategory(category);
    const weather = getActiveWeather();
    const assets = loadAssets();
    const wards = loadWards();
    const ward = wards.find((w) => w.id === wardId) || wards[0];

    const duplicate = findDuplicateClusterCandidate({
      category,
      latitude: lat,
      longitude: lng,
      title,
      description,
    });
    const repeat = detectRepeatFailure({ category, latitude: lat, longitude: lng });

    const clusterId = duplicate ? duplicate.clusterId : `CLU-${Math.floor(100 + Math.random() * 900)}`;
    const reportsCount = duplicate ? duplicate.currentReports + 1 : 1;

    const priority = calculatePublicImpactPriority({
      severity,
      category,
      reportsCount,
      ageInDays: 0,
      latitude: lat,
      longitude: lng,
      assets,
      rainfallMmHr: weather.rainfallMmHr,
      isRepeatFailure: repeat.isRepeatFailure,
      confidence: Number(body.confidence || 0.9),
      ward,
    });

    const impact = estimateCitizenImpact({
      category,
      severity,
      reportsCount,
      ward,
      nearbyAssets: priority.nearbyAssets,
    });

    const newId = `CIV-${Math.floor(1200 + Math.random() * 8700)}`;
    const now = new Date().toISOString();
    const slaDeadline = new Date(Date.now() + slaHoursForSeverity(severity) * 3600 * 1000).toISOString();

    const images: string[] = Array.isArray(body.images) && body.images.length > 0
      ? body.images
      : body.image
      ? [body.image]
      : ['https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80'];

    const rootCause = repeat.isRepeatFailure || category === 'Waterlogging' || category === 'Drainage Problems'
      ? {
          suspectedCause:
            category === 'Potholes and Damaged Roads'
              ? 'Possible sub-surface drainage leakage or poor compaction under traffic load'
              : category === 'Waterlogging'
              ? 'Possible blocked drainage inlet or undersized culvert'
              : 'Possible debris buildup / irregular maintenance cycle',
          status: 'Suspected',
          confidence: 0.78,
          supportingComplaintIds: duplicate ? [duplicate.complaintId, newId] : [newId],
          suggestedInspection: 'Inspect adjacent drainage network and sub-base integrity before sealing.',
          preventiveRecommendation: 'Address root hydrological or structural fault to avoid repeat failure.',
        }
      : null;

    const citizenId = req.user?.id || null;
    const citizenName = req.user?.name || String(body.citizenName || 'Anonymous Citizen');
    const deptOfficerRow = db.prepare('SELECT head_officer FROM departments WHERE id = ?').get(dept.id) as
      | { head_officer: string }
      | undefined;

    db.prepare(`
      INSERT INTO complaints (
        id, title, category, latitude, longitude, location_name, address, ward_id,
        severity, confidence, priority_score, priority_level, priority_explanation, priority_breakdown_json,
        status, reports, department_id, contractor_id, assigned_officer, cluster_id,
        is_repeat_failure, previous_repair_id, warranty_flag, escalation_level, sla_deadline,
        citizen_id, citizen_name, description, recommended_action, risk_factors_json, visible_damage_json,
        images_json, after_image, verification_confidence, verification_status, verification_notes,
        root_cause_json, affected_estimate_json, voice_transcript, language,
        is_draft, source_type, is_demo, client_submission_id, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, NULL, ?, ?,
        ?, ?, ?, 1, ?,
        ?, ?, ?, ?, ?, ?,
        ?, NULL, NULL, NULL, NULL,
        ?, ?, ?, ?,
        0, 'CITIZEN', 0, ?, ?, ?
      )
    `).run(
      newId,
      title,
      category,
      lat,
      lng,
      locationName,
      address,
      ward.id,
      severity,
      Number(body.confidence || 0.9),
      priority.priorityScore,
      priority.priorityLevel,
      priority.explanation,
      JSON.stringify(priority.breakdown),
      body.aiAnalyzed ? 'AI_ANALYSED' : 'SUBMITTED',
      reportsCount,
      dept.id,
      deptOfficerRow?.head_officer || 'Duty Municipal Engineer',
      duplicate ? clusterId : null,
      repeat.isRepeatFailure ? 1 : 0,
      repeat.previousRepairId || null,
      repeat.warrantyBreached ? 1 : 0,
      slaDeadline,
      citizenId,
      citizenName,
      description,
      String(body.recommendedAction || 'Dispatch field engineer for assessment and work order sizing.'),
      JSON.stringify(Array.isArray(body.riskFactors) ? body.riskFactors : ['Public safety hazard']),
      JSON.stringify(Array.isArray(body.visibleDamage) ? body.visibleDamage : []),
      JSON.stringify(images),
      rootCause ? JSON.stringify(rootCause) : null,
      JSON.stringify(impact),
      body.voiceTranscript ? String(body.voiceTranscript) : null,
      String(body.language || 'en'),
      clientSubmissionId,
      now,
      now
    );

    // Update parent clustered complaint & work order while preserving individual citizen report!
    if (duplicate) {
      db.prepare('UPDATE complaints SET reports = reports + 1, cluster_id = ?, updated_at = ? WHERE id = ?').run(
        clusterId,
        now,
        duplicate.complaintId
      );
      const existingWO = db.prepare('SELECT id, complaint_ids_json, total_reports FROM work_orders WHERE cluster_id = ?').get(clusterId) as
        | { id: string; complaint_ids_json: string; total_reports: number }
        | undefined;
      if (existingWO) {
        const ids: string[] = JSON.parse(existingWO.complaint_ids_json || '[]');
        if (!ids.includes(newId)) ids.push(newId);
        db.prepare('UPDATE work_orders SET complaint_ids_json = ?, total_reports = ?, priority_score = MAX(priority_score, ?), updated_at = ? WHERE id = ?').run(
          JSON.stringify(ids),
          existingWO.total_reports + 1,
          priority.priorityScore,
          now,
          existingWO.id
        );
      } else {
        db.prepare(`
          INSERT INTO work_orders (id, cluster_id, title, category, ward_id, department_id, contractor_id, status, priority_score, complaint_ids_json, total_reports, contractor_response, progress_percent, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, NULL, 'PENDING', ?, ?, ?, 'PENDING', 0, ?, ?)
        `).run(
          `WO-${Math.floor(9000 + Math.random() * 999)}`,
          clusterId,
          `${category} Cluster — ${locationName}`,
          category,
          ward.id,
          dept.id,
          priority.priorityScore,
          JSON.stringify([duplicate.complaintId, newId]),
          reportsCount,
          now,
          now
        );
      }
      syncClustersToDb();
    }

    // Warranty breach update
    if (repeat.warrantyBreached && repeat.warrantyId) {
      db.prepare("UPDATE warranties SET status = 'BREACHED', breach_complaint_id = ? WHERE id = ?").run(
        newId,
        repeat.warrantyId
      );
      createNotification({
        roleTarget: 'AUTHORITY',
        complaintId: newId,
        title: `Warranty Breach Detected (#${newId})`,
        message: repeat.detail || 'Repeat failure occurred within active contractor warranty period.',
        type: 'escalation',
      });
    }

    // Status history
    db.prepare(`
      INSERT INTO complaint_status_history (id, complaint_id, status, label, description, actor, event_type, created_at)
      VALUES (?, ?, 'SUBMITTED', 'Citizen Report Submitted', ?, ?, 'report', ?)
    `).run(
      `hist-${newId}-0`,
      newId,
      `Report logged via CivicSense Portal (${body.voiceTranscript ? 'Voice + ' : ''}GPS locked).`,
      citizenName,
      now
    );

    if (duplicate) {
      db.prepare(`
        INSERT INTO complaint_status_history (id, complaint_id, status, label, description, actor, event_type, created_at)
        VALUES (?, ?, 'AI_ANALYSED', 'Clustered With Related Report', ?, 'Clustering Engine', 'ai', ?)
      `).run(
        `hist-${newId}-1`,
        newId,
        `Linked to cluster ${clusterId} with ${duplicate.complaintId} (${duplicate.distanceMeters}m away). Individual citizen ID preserved.`,
        now
      );
    }

    // Notifications & Civic Credits (no credits for exact duplicate spam; reduced corroboration bonus or full for new)
    createNotification({
      userId: citizenId,
      roleTarget: 'CITIZEN',
      complaintId: newId,
      title: `Complaint Submitted (#${newId})`,
      message: duplicate
        ? `Your report has been linked to cluster ${clusterId} and prioritized (${priority.priorityScore}/100).`
        : `Registered with ${dept.name}. Initial AI Priority Score: ${priority.priorityScore}/100 (${priority.priorityLevel}).`,
      type: 'report',
    });

    createNotification({
      roleTarget: 'AUTHORITY',
      complaintId: newId,
      title: `${priority.priorityLevel} Complaint #${newId}`,
      message: `${title} in ${ward.name} — Score ${priority.priorityScore}/100.`,
      type: priority.priorityLevel === 'CRITICAL' ? 'alert' : 'report',
    });

    // Only award Civic Credits to authenticated citizens on non-duplicate new reports
    if (req.user?.role === 'CITIZEN' && !duplicate) {
      awardCivicCredits(req.user.id, newId, 25, `Submitted verified civic report #${newId}`, 'First Responder');
    }

    logAudit(req.user?.id, req.user?.role, 'CREATE_COMPLAINT', 'COMPLAINT', newId, `${category} in ${ward.name} (score ${priority.priorityScore})`);

    const created = getComplaintById(newId)!;
    res.status(201).json({
      success: true,
      data: created,
      clustering: duplicate,
      repeatFailure: repeat,
      creditsAwarded: req.user?.role === 'CITIZEN' && !duplicate ? 25 : 0,
      message: 'Complaint submitted successfully!',
    });
  } catch (error) {
    console.error('Error creating complaint:', error);
    res.status(500).json({ success: false, message: 'Failed to submit complaint' });
  }
};

export const updateIssueStatus = async (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const { id } = req.params;
    const issue = getComplaintById(id);
    if (!issue) {
      return res.status(404).json({ success: false, message: 'Complaint not found' });
    }

    const { status, afterImage, notes, departmentId, contractorId, scheduledDate, escalationLevel } = req.body || {};
    const now = new Date().toISOString();

    // Strict RBAC ownership & workflow guards for Contractors
    if (req.user?.role === 'CONTRACTOR') {
      if (issue.contractorId && issue.contractorId !== req.user.contractorId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only update complaints assigned to your contractor firm.',
        });
      }
      if (status === 'VERIFIED' || status === 'REJECTED') {
        return res.status(403).json({
          success: false,
          message: 'Contractors cannot self-verify or reject complaints. Official human authority review is required.',
        });
      }
      if (departmentId !== undefined || contractorId !== undefined || escalationLevel !== undefined) {
        return res.status(403).json({
          success: false,
          message: 'Only municipal authorities can reassign departments, contractors, or escalation levels.',
        });
      }
    }

    let newStatus = (status as IssueStatus) || issue.status;
    if (newStatus === 'PENDING') newStatus = 'UNDER_REVIEW';

    const updates: string[] = ['updated_at = ?'];
    const params: unknown[] = [now];

    if (newStatus) {
      updates.push('status = ?');
      params.push(newStatus);
    }
    if (afterImage) {
      updates.push('after_image = ?');
      params.push(afterImage);
    }
    if (departmentId) {
      updates.push('department_id = ?');
      params.push(departmentId);
    }
    if (contractorId !== undefined) {
      updates.push('contractor_id = ?');
      params.push(contractorId || null);
    }
    if (scheduledDate !== undefined) {
      updates.push('scheduled_date = ?');
      params.push(scheduledDate || null);
    }
    if (escalationLevel) {
      updates.push('escalation_level = ?');
      params.push(Number(escalationLevel));
    }
    if (newStatus === 'RESOLVED' || newStatus === 'VERIFIED') {
      updates.push('resolved_at = ?');
      params.push(now);
    }
    if (req.body?.isDraft === false) {
      updates.push('is_draft = 0');
    }

    // If an afterImage is attached and moving to VERIFICATION_PENDING or RESOLVED, run AI comparison
    if (afterImage && (newStatus === 'VERIFICATION_PENDING' || newStatus === 'RESOLVED')) {
      const uploadsBase = process.env.UPLOADS_DIR ? path.resolve(process.env.UPLOADS_DIR) : path.join(process.cwd(), 'uploads');
      const localAfter =
        afterImage.startsWith('/uploads/')
          ? path.join(uploadsBase, path.basename(afterImage))
          : undefined;
      const localBefore =
        issue.image.startsWith('/uploads/')
          ? path.join(uploadsBase, path.basename(issue.image))
          : undefined;

      const aiCheck = await compareRepairImagesWithAI({
        category: issue.category,
        beforePath: localBefore,
        afterPath: localAfter,
        repairNotes: notes,
      });

      updates.push('verification_confidence = ?', 'verification_status = ?', 'verification_notes = ?');
      params.push(aiCheck.aiConfidence, aiCheck.status, aiCheck.aiSummary);

      db.prepare(`
        INSERT OR REPLACE INTO repair_verifications (
          id, complaint_id, repair_id, status, ai_confidence, ai_summary, remaining_concerns_json,
          human_review_required, approved_by, approved_at, is_demo_mode, before_image, after_image, repair_notes, created_at
        ) VALUES (?, ?, NULL, ?, ?, ?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?)
      `).run(
        `VER-${issue.id.replace('CIV-', '')}`,
        issue.id,
        aiCheck.status,
        aiCheck.aiConfidence,
        aiCheck.aiSummary,
        JSON.stringify(aiCheck.remainingConcerns),
        aiCheck.isDemoMode ? 1 : 0,
        issue.image,
        afterImage,
        notes || 'Completion evidence uploaded.',
        now
      );

      // Update / create warranty record when contractor finishes repair
      if (issue.contractorId || contractorId) {
        const ctrId = contractorId || issue.contractorId;
        const repId = `REP-${Date.now().toString().slice(-6)}`;
        db.prepare(`
          INSERT INTO repair_records (id, complaint_id, work_order_id, contractor_id, repair_type, notes, before_image, after_image, cost_inr, completed_at)
          VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
        `).run(repId, issue.id, ctrId, `${issue.category} Repair`, notes || 'Standard repair executed', issue.image, afterImage, 65000, now);

        const endDate = new Date(Date.now() + 180 * 86400 * 1000).toISOString();
        db.prepare(`
          INSERT INTO warranties (id, repair_id, complaint_id, contractor_id, ward_id, location_name, latitude, longitude, repair_type, repair_date, start_date, end_date, status, breach_complaint_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', NULL)
        `).run(`WAR-${Date.now().toString().slice(-6)}`, repId, issue.id, ctrId, issue.wardId, issue.locationName, issue.latitude, issue.longitude, `${issue.category} Repair`, now, now, endDate);
      }
    }

    params.push(issue.id);
    db.prepare(`UPDATE complaints SET ${updates.join(', ')} WHERE id = ?`).run(...(params as (string | number | null)[]));

    // Log status timeline event
    const actor = req.user?.name || 'System';
    const labelMap: Record<string, string> = {
      UNDER_REVIEW: 'Accepted for Review',
      ASSIGNED: 'Department / Contractor Assigned',
      WORK_SCHEDULED: 'Repair Work Scheduled',
      IN_PROGRESS: 'Field Repair In Progress',
      RESOLVED: 'Repair Marked Completed',
      VERIFICATION_PENDING: 'Completion Evidence Uploaded',
      VERIFIED: 'Official Human Verification Approved',
      REOPENED: 'Complaint Reopened for Rework',
      REJECTED: 'Complaint Rejected',
    };
    db.prepare(`
      INSERT INTO complaint_status_history (id, complaint_id, status, label, description, actor, event_type, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `hist-${issue.id}-${Date.now()}`,
      issue.id,
      newStatus,
      labelMap[newStatus] || `Status updated to ${newStatus}`,
      notes || `Updated by ${actor}${escalationLevel ? ` (Escalated to Level ${escalationLevel})` : ''}.`,
      actor,
      newStatus === 'VERIFIED' ? 'verification' : escalationLevel ? 'escalation' : 'status',
      now
    );

    // Notify citizen & reward credits on human verification
    if (issue.citizenId) {
      createNotification({
        userId: issue.citizenId,
        roleTarget: 'CITIZEN',
        complaintId: issue.id,
        title: `Update on #${issue.id}: ${labelMap[newStatus] || newStatus}`,
        message: notes || `Your complaint "${issue.title}" moved to ${newStatus.replace(/_/g, ' ')}.`,
        type: newStatus === 'VERIFIED' ? 'credit' : 'status',
      });
    }

    if (newStatus === 'VERIFIED' && issue.status !== 'VERIFIED') {
      db.prepare(`
        UPDATE repair_verifications
        SET status = 'VERIFIED_APPROVED', human_review_required = 0, approved_by = ?, approved_at = ?
        WHERE complaint_id = ?
      `).run(actor, now, issue.id);

      if (issue.citizenId) {
        awardCivicCredits(issue.citizenId, issue.id, 50, `Report #${issue.id} verified resolved!`, 'Verified Reporter');
      }
    }

    if (newStatus === 'REOPENED') {
      db.prepare(`UPDATE repair_verifications SET status = 'REJECTED_REOPEN', human_review_required = 1 WHERE complaint_id = ?`).run(
        issue.id
      );
    }

    // Keep linked work order in sync
    if (issue.clusterId) {
      db.prepare('UPDATE work_orders SET status = ?, updated_at = ? WHERE cluster_id = ?').run(newStatus, now, issue.clusterId);
    }

    logAudit(req.user?.id, req.user?.role, 'UPDATE_COMPLAINT', 'COMPLAINT', issue.id, `Status=${newStatus} ${contractorId ? `Contractor=${contractorId}` : ''}`);

    const updated = getComplaintById(issue.id)!;
    res.json({ success: true, data: updated });
  } catch (err) {
    console.error('Error updating issue:', err);
    res.status(500).json({ success: false, message: 'Failed to update complaint' });
  }
};

export const verifyRepairDecision = (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { decision, notes } = req.body || {}; // 'APPROVE' | 'REOPEN'
  const db = getDb();
  const issue = getComplaintById(id);
  if (!issue) return res.status(404).json({ success: false, message: 'Complaint not found' });

  const now = new Date().toISOString();
  const actor = req.user?.name || 'Municipal Officer';

  if (decision === 'APPROVE') {
    db.prepare(`
      UPDATE complaints SET status = 'VERIFIED', verification_status = 'VERIFIED_APPROVED', resolved_at = ?, updated_at = ?
      WHERE id = ?
    `).run(now, now, issue.id);
    db.prepare(`
      UPDATE repair_verifications SET status = 'VERIFIED_APPROVED', human_review_required = 0, approved_by = ?, approved_at = ?
      WHERE complaint_id = ?
    `).run(actor, now, issue.id);
    db.prepare(`
      INSERT INTO complaint_status_history (id, complaint_id, status, label, description, actor, event_type, created_at)
      VALUES (?, ?, 'VERIFIED', 'Repair Verified & Approved', ?, ?, 'verification', ?)
    `).run(`hist-${issue.id}-${Date.now()}`, issue.id, notes || 'Official human review confirmed repair completion.', actor, now);

    if (issue.citizenId) {
      awardCivicCredits(issue.citizenId, issue.id, 50, `Verified completion bonus for #${issue.id}`, 'Verified Reporter');
      createNotification({
        userId: issue.citizenId,
        roleTarget: 'CITIZEN',
        complaintId: issue.id,
        title: `Repair Verified! +50 Civic Credits (#${issue.id})`,
        message: `${actor} verified the repair for "${issue.title}". Thank you for improving our city!`,
        type: 'credit',
      });
    }
  } else {
    db.prepare(`
      UPDATE complaints SET status = 'REOPENED', verification_status = 'REJECTED_REOPEN', updated_at = ?
      WHERE id = ?
    `).run(now, issue.id);
    db.prepare(`
      UPDATE repair_verifications SET status = 'REJECTED_REOPEN', human_review_required = 1 WHERE complaint_id = ?
    `).run(issue.id);
    db.prepare(`
      INSERT INTO complaint_status_history (id, complaint_id, status, label, description, actor, event_type, created_at)
      VALUES (?, ?, 'REOPENED', 'Repair Rejected — Reopened', ?, ?, 'escalation', ?)
    `).run(`hist-${issue.id}-${Date.now()}`, issue.id, notes || 'Insufficient repair quality during human review; reassigned for rework.', actor, now);

    if (issue.citizenId) {
      createNotification({
        userId: issue.citizenId,
        roleTarget: 'CITIZEN',
        complaintId: issue.id,
        title: `Complaint Reopened (#${issue.id})`,
        message: notes || 'Quality check flagged remaining issues. Contractor asked to rework.',
        type: 'escalation',
      });
    }
  }

  logAudit(req.user?.id, req.user?.role, `VERIFY_${decision}`, 'COMPLAINT', issue.id, notes || '');
  res.json({ success: true, data: getComplaintById(issue.id) });
};

export const getDashboardStats = (_req: Request, res: Response) => {
  const issues = queryComplaints({ includeDetails: false });
  const wardHealth = computeWardHealthScores();

  const totalIssues = issues.length;
  const totalCitizenReports = issues.reduce((sum, i) => sum + i.reports, 0);
  const criticalIssues = issues.filter((i) => i.severity === 'CRITICAL').length;
  const verifiedIssues = issues.filter((i) => i.status === 'VERIFIED').length;
  const resolvedIssues = issues.filter((i) => i.status === 'RESOLVED' || i.status === 'VERIFIED').length;
  const inProgressIssues = issues.filter((i) => ['IN_PROGRESS', 'ASSIGNED', 'WORK_SCHEDULED'].includes(i.status)).length;
  const pendingIssues = totalIssues - resolvedIssues - inProgressIssues;
  const overdueIssues = issues.filter((i) => i.isOverdue).length;
  const repeatFailuresCount = issues.filter((i) => i.isRepeatFailure).length;
  const duplicateReportsClustered = Math.max(0, totalCitizenReports - totalIssues);

  const byCatMap: Record<string, number> = {};
  for (const i of issues) {
    const shortName = i.category
      .replace('Potholes and Damaged Roads', 'Roads/Potholes')
      .replace('Damaged Streetlights', 'Streetlights')
      .replace('Drainage Problems', 'Drainage')
      .replace('Garbage Accumulation', 'Garbage')
      .replace('Water Supply Problems', 'Water Supply')
      .replace('Broken Footpaths', 'Footpaths')
      .replace('Public Property Damage', 'Public Property')
      .replace('Other Infrastructure Problems', 'Other');
    byCatMap[shortName] = (byCatMap[shortName] || 0) + 1;
  }

  const byStatusMap: Record<string, number> = {};
  for (const i of issues) {
    const k = i.status.replace(/_/g, ' ');
    byStatusMap[k] = (byStatusMap[k] || 0) + 1;
  }

  const avgSector = (cats: string[]) => {
    const relevant = issues.filter((i) => cats.some((c) => i.category.toLowerCase().includes(c)));
    const openRel = relevant.filter((i) => !['RESOLVED', 'VERIFIED'].includes(i.status));
    const critRel = openRel.filter((i) => i.severity === 'CRITICAL').length;
    return Math.min(95, Math.max(38, 92 - openRel.length * 7 - critRel * 9));
  };

  const roadsScore = avgSector(['pothole', 'footpath']);
  const lightScore = avgSector(['streetlight']);
  const drainScore = avgSector(['drain', 'waterlog', 'manhole']);
  const waterScore = avgSector(['water supply']);
  const sanitationScore = avgSector(['garbage']);
  const overallHealth = wardHealth.length > 0
    ? Math.round(wardHealth.reduce((s, w) => s + w.healthScore, 0) / wardHealth.length)
    : 70;
  const worstWard = wardHealth[0] || {
    wardName: 'East Ward',
    healthScore: 48,
    criticalOpen: 2,
  };

  const resolvedDurations = issues
    .filter((i) => i.resolvedAt)
    .map((i) => Math.max(0.5, (new Date(i.resolvedAt!).getTime() - new Date(i.createdAt).getTime()) / 86400000));
  const avgResolutionDays =
    resolvedDurations.length > 0
      ? Number((resolvedDurations.reduce((a, b) => a + b, 0) / resolvedDurations.length).toFixed(1))
      : 0;

  const stats: DashboardStats = {
    totalIssues,
    totalCitizenReports,
    criticalIssues,
    pendingIssues,
    resolvedIssues,
    verifiedIssues,
    inProgressIssues,
    overdueIssues,
    avgResolutionDays,
    duplicateReportsClustered,
    duplicateIncidentsSaved: duplicateReportsClustered,
    repeatFailuresCount,
    infrastructureHealth: {
      overall: overallHealth,
      roads: roadsScore,
      streetlights: lightScore,
      drainage: drainScore,
      waterManagement: waterScore,
      sanitation: sanitationScore,
      mostAffectedZone: {
        name: worstWard.wardName,
        healthScore: worstWard.healthScore,
        criticalCount: worstWard.criticalOpen,
      },
    },
    analytics: {
      byCategory: Object.entries(byCatMap).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      bySeverity: [
        { name: 'Critical', count: issues.filter((i) => i.severity === 'CRITICAL').length, color: '#DC2626' },
        { name: 'High', count: issues.filter((i) => i.severity === 'HIGH').length, color: '#D97706' },
        { name: 'Medium', count: issues.filter((i) => i.severity === 'MEDIUM').length, color: '#2563EB' },
        { name: 'Low', count: issues.filter((i) => i.severity === 'LOW').length, color: '#16A34A' },
      ],
      byStatus: Object.entries(byStatusMap).map(([name, count]) => ({ name, count })),
      resolutionTrend: [
        { month: 'May', reported: 48, resolved: 43 },
        { month: 'Jun', reported: 62, resolved: 55 },
        { month: 'Jul', reported: 88, resolved: 71 },
        { month: 'Aug', reported: 76, resolved: 69 },
        { month: 'Sep', reported: totalCitizenReports, resolved: Math.round(totalCitizenReports * 0.68) },
      ],
    },
    dataLabel: 'Demo Municipal Dataset (Bengaluru — Live SQLite)',
  };

  res.json({ success: true, data: stats });
};
