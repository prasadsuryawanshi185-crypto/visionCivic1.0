import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';

const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'civicsense.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    dbInstance = new DatabaseSync(DB_PATH);
    dbInstance.exec('PRAGMA journal_mode = WAL;');
    dbInstance.exec('PRAGMA foreign_keys = ON;');
    initSchema(dbInstance);
    ensureSeedData(dbInstance);
  }
  return dbInstance;
}

export function resetDemoDatabase(): void {
  const db = getDb();
  db.exec(`
    PRAGMA foreign_keys = OFF;
    DELETE FROM audit_logs;
    DELETE FROM password_resets;
    DELETE FROM root_cause_records;
    DELETE FROM infrastructure_risks;
    DELETE FROM complaint_clusters;
    DELETE FROM civic_credits_ledger;
    DELETE FROM notifications;
    DELETE FROM warranties;
    DELETE FROM repair_verifications;
    DELETE FROM repair_records;
    DELETE FROM complaint_status_history;
    DELETE FROM work_orders;
    DELETE FROM complaints;
    DELETE FROM maintenance_schedules;
    DELETE FROM budgets;
    DELETE FROM social_signals;
    DELETE FROM weather_records;
    DELETE FROM infrastructure_assets;
    DELETE FROM contractors;
    DELETE FROM departments;
    DELETE FROM wards;
    DELETE FROM users;
    PRAGMA foreign_keys = ON;
  `);
  seedAll(db);
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS wards (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      zone_label TEXT NOT NULL,
      center_lat REAL NOT NULL,
      center_lng REAL NOT NULL,
      population_density INTEGER NOT NULL,
      flood_vulnerability INTEGER NOT NULL,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      head_officer TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      sla_hours_critical INTEGER NOT NULL DEFAULT 24,
      sla_hours_high INTEGER NOT NULL DEFAULT 72,
      sla_hours_medium INTEGER NOT NULL DEFAULT 120,
      sla_hours_low INTEGER NOT NULL DEFAULT 240
    );

    CREATE TABLE IF NOT EXISTS contractors (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      specialty TEXT NOT NULL,
      license_no TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      active_since TEXT NOT NULL,
      rating_base REAL NOT NULL DEFAULT 4.2
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('CITIZEN', 'AUTHORITY', 'CONTRACTOR', 'PUBLIC')),
      ward_id TEXT,
      department_id TEXT,
      contractor_id TEXT,
      phone TEXT,
      civic_credits INTEGER NOT NULL DEFAULT 0,
      badges_json TEXT NOT NULL DEFAULT '[]',
      preferred_language TEXT NOT NULL DEFAULT 'en',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS infrastructure_assets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      ward_id TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      importance_score INTEGER NOT NULL,
      radius_meters INTEGER,
      details TEXT
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      location_name TEXT NOT NULL,
      address TEXT NOT NULL,
      ward_id TEXT NOT NULL,
      severity TEXT NOT NULL,
      confidence REAL NOT NULL,
      priority_score INTEGER NOT NULL,
      priority_level TEXT NOT NULL,
      priority_explanation TEXT NOT NULL,
      priority_breakdown_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL,
      reports INTEGER NOT NULL DEFAULT 1,
      department_id TEXT NOT NULL,
      contractor_id TEXT,
      assigned_officer TEXT,
      cluster_id TEXT,
      is_repeat_failure INTEGER NOT NULL DEFAULT 0,
      previous_repair_id TEXT,
      warranty_flag INTEGER NOT NULL DEFAULT 0,
      escalation_level INTEGER NOT NULL DEFAULT 1,
      sla_deadline TEXT NOT NULL,
      citizen_id TEXT,
      citizen_name TEXT,
      description TEXT NOT NULL,
      recommended_action TEXT NOT NULL,
      risk_factors_json TEXT NOT NULL DEFAULT '[]',
      visible_damage_json TEXT NOT NULL DEFAULT '[]',
      images_json TEXT NOT NULL DEFAULT '[]',
      after_image TEXT,
      voice_transcript TEXT,
      language TEXT DEFAULT 'en',
      verification_confidence REAL,
      verification_status TEXT,
      verification_notes TEXT,
      root_cause_json TEXT,
      affected_estimate_json TEXT,
      is_draft INTEGER NOT NULL DEFAULT 0,
      source_type TEXT NOT NULL DEFAULT 'CITIZEN',
      is_demo INTEGER NOT NULL DEFAULT 1,
      client_submission_id TEXT UNIQUE,
      scheduled_date TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_complaints_ward ON complaints(ward_id);
    CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
    CREATE INDEX IF NOT EXISTS idx_complaints_category ON complaints(category);
    CREATE INDEX IF NOT EXISTS idx_complaints_priority ON complaints(priority_score DESC);
    CREATE INDEX IF NOT EXISTS idx_complaints_cluster ON complaints(cluster_id);
    CREATE INDEX IF NOT EXISTS idx_complaints_contractor ON complaints(contractor_id);

    CREATE TABLE IF NOT EXISTS complaint_status_history (
      id TEXT PRIMARY KEY,
      complaint_id TEXT NOT NULL,
      status TEXT NOT NULL,
      label TEXT NOT NULL,
      description TEXT NOT NULL,
      actor TEXT NOT NULL,
      event_type TEXT NOT NULL DEFAULT 'status',
      created_at TEXT NOT NULL,
      FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS work_orders (
      id TEXT PRIMARY KEY,
      cluster_id TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      ward_id TEXT NOT NULL,
      department_id TEXT NOT NULL,
      contractor_id TEXT,
      status TEXT NOT NULL,
      priority_score INTEGER NOT NULL,
      complaint_ids_json TEXT NOT NULL DEFAULT '[]',
      total_reports INTEGER NOT NULL DEFAULT 1,
      scheduled_date TEXT,
      contractor_response TEXT NOT NULL DEFAULT 'PENDING',
      rejection_reason TEXT,
      progress_percent INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS repair_records (
      id TEXT PRIMARY KEY,
      complaint_id TEXT NOT NULL,
      work_order_id TEXT,
      contractor_id TEXT NOT NULL,
      repair_type TEXT NOT NULL,
      notes TEXT NOT NULL,
      before_image TEXT,
      after_image TEXT,
      cost_inr INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS repair_verifications (
      id TEXT PRIMARY KEY,
      complaint_id TEXT UNIQUE NOT NULL,
      repair_id TEXT,
      status TEXT NOT NULL,
      ai_confidence REAL NOT NULL,
      ai_summary TEXT NOT NULL,
      remaining_concerns_json TEXT NOT NULL DEFAULT '[]',
      human_review_required INTEGER NOT NULL DEFAULT 1,
      approved_by TEXT,
      approved_at TEXT,
      is_demo_mode INTEGER NOT NULL DEFAULT 1,
      before_image TEXT,
      after_image TEXT,
      repair_notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS warranties (
      id TEXT PRIMARY KEY,
      repair_id TEXT NOT NULL,
      complaint_id TEXT NOT NULL,
      contractor_id TEXT NOT NULL,
      ward_id TEXT NOT NULL,
      location_name TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      repair_type TEXT NOT NULL,
      repair_date TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      breach_complaint_id TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      role_target TEXT,
      complaint_id TEXT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS civic_credits_ledger (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      complaint_id TEXT,
      points INTEGER NOT NULL,
      reason TEXT NOT NULL,
      badge_unlocked TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      fiscal_year TEXT NOT NULL,
      department_id TEXT,
      ward_id TEXT,
      project_name TEXT NOT NULL,
      allocated_inr INTEGER NOT NULL,
      utilized_inr INTEGER NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS maintenance_schedules (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      ward_id TEXT NOT NULL,
      department_id TEXT NOT NULL,
      contractor_id TEXT,
      complaint_id TEXT,
      scheduled_date TEXT NOT NULL,
      status TEXT NOT NULL,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS weather_records (
      id TEXT PRIMARY KEY,
      scenario TEXT NOT NULL,
      temperature_c REAL NOT NULL,
      rainfall_mm_hr REAL NOT NULL,
      humidity_pct INTEGER NOT NULL,
      wind_kmh REAL NOT NULL,
      condition_text TEXT NOT NULL,
      alert_level TEXT NOT NULL,
      is_live INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 0,
      recorded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS social_signals (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      source_label TEXT NOT NULL,
      raw_text TEXT NOT NULL,
      category TEXT NOT NULL,
      location_text TEXT NOT NULL,
      ward_id TEXT,
      latitude REAL,
      longitude REAL,
      confidence REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
      reported_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      user_role TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      token TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS complaint_clusters (
      cluster_id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      ward_id TEXT,
      centroid_lat REAL NOT NULL,
      centroid_lng REAL NOT NULL,
      complaint_ids_json TEXT NOT NULL DEFAULT '[]',
      total_reports INTEGER NOT NULL DEFAULT 1,
      confidence REAL NOT NULL DEFAULT 0.85,
      explanation TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS infrastructure_risks (
      id TEXT PRIMARY KEY,
      ward_id TEXT NOT NULL,
      ward_name TEXT NOT NULL,
      location_name TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      predicted_problem TEXT NOT NULL,
      risk_score INTEGER NOT NULL,
      risk_category TEXT NOT NULL,
      confidence REAL NOT NULL,
      confidence_level TEXT NOT NULL,
      supporting_factors_json TEXT NOT NULL DEFAULT '[]',
      recommended_action TEXT NOT NULL,
      confidence_note TEXT NOT NULL,
      related_complaint_ids_json TEXT NOT NULL DEFAULT '[]',
      is_demo_fallback INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS root_cause_records (
      id TEXT PRIMARY KEY,
      pattern TEXT NOT NULL,
      status TEXT NOT NULL,
      confidence REAL NOT NULL,
      affected_wards_json TEXT NOT NULL DEFAULT '[]',
      supporting_complaint_ids_json TEXT NOT NULL DEFAULT '[]',
      suggested_inspection TEXT NOT NULL,
      preventive_recommendation TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Safe migration for existing SQLite databases created before client_submission_id
  const cols = db.prepare('PRAGMA table_info(complaints)').all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'client_submission_id')) {
    db.exec('ALTER TABLE complaints ADD COLUMN client_submission_id TEXT;');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_complaints_client_sub ON complaints(client_submission_id);');
  }
}

function ensureSeedData(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) as count FROM wards').get() as { count: number };
  if (row.count === 0) {
    seedAll(db);
  }
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86400 * 1000).toISOString();
}

function daysFromNowIso(days: number): string {
  return new Date(Date.now() + days * 86400 * 1000).toISOString();
}

function hoursFromNowIso(hours: number): string {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

function seedAll(db: DatabaseSync): void {
  // 1. Wards (5 clearly structured municipal wards across Bengaluru demo city)
  const insertWard = db.prepare(`
    INSERT INTO wards (id, name, zone_label, center_lat, center_lng, population_density, flood_vulnerability, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const wards = [
    ['ward-central', 'Central Ward', 'Zone 1 (CBD & MG Road)', 12.9716, 77.5946, 18500, 58, 'High-density commercial core with arterial corridors and heritage drains.'],
    ['ward-north', 'North Ward', 'Zone 2 (Hebbal & Yelahanka)', 13.0358, 77.5970, 9800, 62, 'Highway ramps, transit flyovers, and airport access roads.'],
    ['ward-south', 'South Ward', 'Zone 3 (Koramangala, HSR & Silk Board)', 12.9250, 77.6245, 16200, 81, 'Low-lying residential & IT hub with recurrent monsoon waterlogging.'],
    ['ward-east', 'East Ward', 'Zone 4 (Indiranagar, Bellandur & Whitefield)', 12.9610, 77.6690, 14800, 86, 'Fast-growing tech corridor with heavy stormwater load near lakes.'],
    ['ward-west', 'West Ward', 'Zone 5 (Jayanagar, Malleswaram & Vijayanagar)', 12.9480, 77.5680, 12400, 44, 'Established residential wards with aging water mains and footpaths.'],
  ];
  for (const w of wards) insertWard.run(...w);

  // 2. Departments
  const insertDept = db.prepare(`
    INSERT INTO departments (id, name, code, head_officer, contact_email, sla_hours_critical, sla_hours_high, sla_hours_medium, sla_hours_low)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const depts = [
    ['dept-pwd', 'Public Works Department (PWD)', 'PWD', 'Er. Rajesh Kulkarni', 'pwd@civicsense.demo', 24, 72, 120, 240],
    ['dept-drain', 'Stormwater & Drainage Board', 'SWD', 'Er. Meena Iyer', 'swd@civicsense.demo', 24, 48, 96, 192],
    ['dept-flood', 'Disaster & Flood Response Cell', 'DFR', 'Capt. Suresh Nair', 'flood@civicsense.demo', 12, 36, 72, 144],
    ['dept-elec', 'Electrical Utilities Department', 'ELEC', 'Er. Anil Deshmukh', 'elec@civicsense.demo', 24, 72, 120, 240],
    ['dept-waste', 'Solid Waste Management Dept', 'SWM', 'Dr. Kavita Rao', 'swm@civicsense.demo', 18, 48, 72, 120],
    ['dept-water', 'Water Supply & Sewerage Board', 'WSB', 'Er. Prakash Gowda', 'water@civicsense.demo', 24, 60, 96, 168],
    ['dept-civic', 'Civic Assets & Maintenance Dept', 'CAM', 'Smt. Rekha Menon', 'assets@civicsense.demo', 48, 96, 168, 240],
  ];
  for (const d of depts) insertDept.run(...d);

  // 3. Contractors
  const insertContractor = db.prepare(`
    INSERT INTO contractors (id, name, specialty, license_no, contact_phone, contact_email, active_since, rating_base)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const contractors = [
    ['ctr-apex', 'Apex RoadTech Infra Pvt Ltd', 'Asphalt Paving & Pothole Rehabilitation', 'KA-PWD-2021-409', '+91-80-4120-1101', 'ops@apexroadtech.demo', '2021-04-12', 4.6],
    ['ctr-metro', 'MetroDrain Hydro Services', 'Stormwater Jetting & Culvert Repair', 'KA-SWD-2020-218', '+91-80-4120-2204', 'dispatch@metrodrain.demo', '2020-08-03', 4.1],
    ['ctr-lumen', 'LumenGrid Urban Electricals', 'LED Streetlighting & High-Mast Maintenance', 'KA-ELC-2022-512', '+91-80-4120-3309', 'support@lumengrid.demo', '2022-01-19', 4.8],
    ['ctr-deccan', 'Deccan Civil Builders', 'Road Surfacing, Footpaths & Curbs', 'KA-PWD-2019-104', '+91-80-4120-4412', 'projects@deccancivil.demo', '2019-11-27', 3.4],
    ['ctr-green', 'GreenCycle Waste Logistics', 'Solid Waste Collection & Spot Clearance', 'KA-SWM-2021-603', '+91-80-4120-5518', 'fleet@greencycle.demo', '2021-06-15', 4.3],
  ];
  for (const c of contractors) insertContractor.run(...c);

  // 4. Demo Users (all 4 roles with real bcrypt hashes)
  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, ward_id, department_id, contractor_id, phone, civic_credits, badges_json, preferred_language, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const hashCitizen = bcrypt.hashSync('Citizen@123', 10);
  const hashAuth = bcrypt.hashSync('Authority@123', 10);
  const hashCtr = bcrypt.hashSync('Contractor@123', 10);
  const hashPub = bcrypt.hashSync('Public@123', 10);

  insertUser.run('usr-citizen-1', 'Aarav Sharma', 'citizen@civicsense.demo', hashCitizen, 'CITIZEN', 'ward-central', null, null, '+91-98450-11223', 420, JSON.stringify(['First Responder', 'Verified Reporter', 'Monsoon Sentinel']), 'en', daysAgoIso(120));
  insertUser.run('usr-citizen-2', 'Priya Nair', 'priya@civicsense.demo', hashCitizen, 'CITIZEN', 'ward-east', null, null, '+91-98450-33445', 310, JSON.stringify(['Verified Reporter', 'Community Voice']), 'en', daysAgoIso(95));
  insertUser.run('usr-citizen-3', 'Rohan Kulkarni', 'rohan@civicsense.demo', hashCitizen, 'CITIZEN', 'ward-south', null, null, '+91-98450-55667', 265, JSON.stringify(['First Responder', 'Pothole Hunter']), 'hi', daysAgoIso(78));
  insertUser.run('usr-citizen-4', 'Sneha Patil', 'sneha@civicsense.demo', hashCitizen, 'CITIZEN', 'ward-west', null, null, '+91-98450-77889', 180, JSON.stringify(['Civic Ally']), 'mr', daysAgoIso(60));
  insertUser.run('usr-authority-1', 'Vikramaditya Rao (IAS)', 'authority@civicsense.demo', hashAuth, 'AUTHORITY', 'ward-central', 'dept-pwd', null, '+91-80-2222-1000', 0, JSON.stringify(['Municipal Commissioner']), 'en', daysAgoIso(365));
  insertUser.run('usr-contractor-1', 'Apex RoadTech Manager', 'contractor@civicsense.demo', hashCtr, 'CONTRACTOR', null, 'dept-pwd', 'ctr-apex', '+91-80-4120-1101', 0, JSON.stringify(['Empaneled Contractor']), 'en', daysAgoIso(240));
  insertUser.run('usr-contractor-2', 'Deccan Civil Supervisor', 'deccan@civicsense.demo', hashCtr, 'CONTRACTOR', null, 'dept-pwd', 'ctr-deccan', '+91-80-4120-4412', 0, JSON.stringify(['Empaneled Contractor']), 'en', daysAgoIso(220));
  insertUser.run('usr-public-1', 'Public Transparency Guest', 'public@civicsense.demo', hashPub, 'PUBLIC', null, null, null, null, 0, JSON.stringify([]), 'en', daysAgoIso(30));

  // 5. Critical Infrastructure Assets (Hospitals, Fire Stations, Schools, Emergency Corridors, Flood Zones)
  const insertAsset = db.prepare(`
    INSERT INTO infrastructure_assets (id, name, type, ward_id, latitude, longitude, importance_score, radius_meters, details)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const assets = [
    ['ast-hosp-1', "St. Martha's Hospital", 'HOSPITAL', 'ward-central', 12.9735, 77.5892, 100, 500, 'Major tertiary trauma & ambulance hub (600 beds)'],
    ['ast-hosp-2', 'Manipal Hospital HAL', 'HOSPITAL', 'ward-east', 12.9592, 77.6480, 100, 500, '24x7 Emergency & cardiac care corridor'],
    ['ast-hosp-3', 'St. Johns Medical College Hospital', 'HOSPITAL', 'ward-south', 12.9298, 77.6203, 98, 500, 'Primary emergency hospital serving South Ward'],
    ['ast-hosp-4', 'Baptist Hospital Hebbal', 'HOSPITAL', 'ward-north', 13.0350, 77.5890, 92, 450, 'Regional highway trauma center'],
    ['ast-hosp-5', 'Jayadeva Cardiology Institute', 'HOSPITAL', 'ward-west', 12.9184, 77.5996, 95, 500, 'Critical cardiac ambulance corridor'],
    ['ast-fire-1', 'MG Road Fire Station', 'FIRE_STATION', 'ward-central', 12.9756, 77.6012, 95, 450, 'Central rapid fire & rescue response unit'],
    ['ast-fire-2', 'Koramangala Fire Station', 'FIRE_STATION', 'ward-south', 12.9369, 77.6194, 92, 450, 'South-East emergency dispatch depot'],
    ['ast-fire-3', 'Whitefield Fire & Rescue', 'FIRE_STATION', 'ward-east', 12.9675, 77.7420, 90, 450, 'IT corridor fire response base'],
    ['ast-sch-1', 'Bishop Cotton Boys School', 'SCHOOL', 'ward-central', 12.9670, 77.5995, 85, 350, '2,400+ students daily peak crossing'],
    ['ast-sch-2', 'National Public School Indiranagar', 'SCHOOL', 'ward-east', 12.9742, 77.6435, 84, 350, 'Major school bus pickup zone'],
    ['ast-sch-3', 'JSS Public School HSR', 'SCHOOL', 'ward-south', 12.9130, 77.6410, 80, 350, 'Residential school zone'],
    ['ast-sch-4', 'Kendriya Vidyalaya Hebbal', 'SCHOOL', 'ward-north', 13.0315, 77.5940, 80, 350, 'Service road school access'],
    ['ast-flood-1', 'Bellandur Underpass Flood Basin', 'FLOOD_ZONE', 'ward-east', 12.9279, 77.6811, 95, 650, 'Historical low-elevation runoff convergence basin'],
    ['ast-flood-2', 'Silk Board Junction Basin', 'FLOOD_ZONE', 'ward-south', 12.9172, 77.6228, 92, 550, 'Chronic monsoon pooling & bottleneck'],
    ['ast-flood-3', 'Marathahalli Bridge Sump', 'FLOOD_ZONE', 'ward-east', 12.9344, 77.6912, 88, 500, 'Pump-dependent underpass drainage zone'],
    ['ast-corr-1', 'MG Road – Residency Emergency Corridor', 'EMERGENCY_CORRIDOR', 'ward-central', 12.9720, 77.5950, 95, 400, 'Primary arterial ambulance route'],
    ['ast-corr-2', 'Outer Ring Road IT Transit Spine', 'EMERGENCY_CORRIDOR', 'ward-east', 12.9310, 77.6850, 92, 400, 'High-volume emergency & transit corridor'],
  ];
  for (const a of assets) insertAsset.run(...a);

  // 6. Seed Weather Scenarios
  const insertWeather = db.prepare(`
    INSERT INTO weather_records (id, scenario, temperature_c, rainfall_mm_hr, humidity_pct, wind_kmh, condition_text, alert_level, is_live, is_active, recorded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertWeather.run('wx-normal', 'NORMAL', 26.5, 0.0, 58, 12, 'Partly cloudy, dry road conditions (Demo Scenario)', 'LOW', 0, 0, new Date().toISOString());
  insertWeather.run('wx-heavy', 'HEAVY_RAIN', 22.8, 18.4, 88, 24, 'Heavy evening showers with localized runoff (Demo Scenario)', 'HIGH', 0, 1, new Date().toISOString());
  insertWeather.run('wx-monsoon', 'MONSOON_ALERT', 21.0, 42.5, 96, 36, 'Orange Monsoon Alert — Severe waterlogging risk (Demo Scenario)', 'CRITICAL', 0, 0, new Date().toISOString());
  insertWeather.run('wx-heat', 'HEATWAVE', 37.2, 0.0, 32, 9, 'Peak summer demand — Water supply stress risk (Demo Scenario)', 'MEDIUM', 0, 0, new Date().toISOString());
  insertWeather.run('wx-fog', 'WINTER_FOG', 14.8, 0.2, 91, 6, 'Low morning visibility — Streetlight priority elevated (Demo Scenario)', 'MEDIUM', 0, 0, new Date().toISOString());

  // 7. Historical Repair Records & Warranties (enables Repeat-Failure + Warranty Breach Detection!)
  const insertRepair = db.prepare(`
    INSERT INTO repair_records (id, complaint_id, work_order_id, contractor_id, repair_type, notes, before_image, after_image, cost_inr, completed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertWarranty = db.prepare(`
    INSERT INTO warranties (id, repair_id, complaint_id, contractor_id, ward_id, location_name, latitude, longitude, repair_type, repair_date, start_date, end_date, status, breach_complaint_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertRepair.run('REP-2026-01', 'CIV-611', 'WO-611', 'ctr-apex', 'Cold-mix Asphalt Patch', 'Standard patch fill completed flush with road grade.', 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80', 'https://images.unsplash.com/photo-1584467735871-8e85353a8413?auto=format&fit=crop&w=800&q=80', 48000, daysAgoIso(4));
  insertWarranty.run('WAR-2026-01', 'REP-2026-01', 'CIV-611', 'ctr-apex', 'ward-south', 'HSR Layout Sector 1, 27th Main', 12.9116, 77.6444, 'Cold-mix Asphalt Patch', daysAgoIso(4), daysAgoIso(4), daysFromNowIso(176), 'ACTIVE', null);

  insertRepair.run('REP-2026-02', 'CIV-993', 'WO-993', 'ctr-deccan', 'Curb Stone Reset & Sealing', 'Reset 8m damaged curb line.', 'https://images.unsplash.com/photo-1578991624414-276ef23a534f?auto=format&fit=crop&w=800&q=80', 'https://images.unsplash.com/photo-1584467735871-8e85353a8413?auto=format&fit=crop&w=800&q=80', 62000, daysAgoIso(5));
  insertWarranty.run('WAR-2026-02', 'REP-2026-02', 'CIV-993', 'ctr-deccan', 'ward-west', 'Jayanagar 4th Block Complex Road', 12.9250, 77.5897, 'Curb Stone Reset & Sealing', daysAgoIso(5), daysAgoIso(5), daysFromNowIso(175), 'ACTIVE', null);

  // Prior repair at MG Road Junction by Deccan Civil — breached by repeat failure CIV-1042!
  insertRepair.run('REP-2025-88', 'CIV-0988', 'WO-0988', 'ctr-deccan', 'Hot-mix Patch Fill (Prior)', 'Surface patch applied on MG Road Junction 5 months ago; failed under monsoon drainage seepage.', 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80', 'https://images.unsplash.com/photo-1584467735871-8e85353a8413?auto=format&fit=crop&w=800&q=80', 115000, daysAgoIso(148));
  insertWarranty.run('WAR-2025-88', 'REP-2025-88', 'CIV-0988', 'ctr-deccan', 'ward-central', 'MG Road Junction near St. Martha Hospital', 12.9718, 77.5942, 'Hot-mix Patch Fill', daysAgoIso(148), daysAgoIso(148), daysFromNowIso(217), 'BREACHED', 'CIV-1042');

  // Prior repair at Bellandur Flyover
  insertRepair.run('REP-2025-91', 'CIV-0910', 'WO-0910', 'ctr-metro', 'Culvert Desilting (Prior)', 'Cleared silt from Bellandur box culvert.', 'https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=800&q=80', 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=800&q=80', 195000, daysAgoIso(112));
  insertWarranty.run('WAR-2025-91', 'REP-2025-91', 'CIV-0910', 'ctr-metro', 'ward-east', 'Outer Ring Road, Bellandur Flyover Underpass', 12.9279, 77.6811, 'Culvert Desilting', daysAgoIso(112), daysAgoIso(112), daysFromNowIso(68), 'BREACHED', 'CIV-409');

  // Prior streetlight repair
  insertRepair.run('REP-2026-03', 'CIV-331', 'WO-331', 'ctr-lumen', 'LED Luminaire Replacement', '150W LED module & junction door replaced.', 'https://images.unsplash.com/photo-1509114397022-ed747cca3f65?auto=format&fit=crop&w=800&q=80', 'https://images.unsplash.com/photo-1517420704952-d9f39e95b43e?auto=format&fit=crop&w=800&q=80', 34000, daysAgoIso(1));
  insertWarranty.run('WAR-2026-03', 'REP-2026-03', 'CIV-331', 'ctr-lumen', 'ward-south', 'Koramangala 5th Block, 8th Main', 12.9352, 77.6245, 'LED Luminaire Replacement', daysAgoIso(1), daysAgoIso(1), daysFromNowIso(364), 'ACTIVE', null);

  // 8. Seed Complaints (preserving original CivicAI IDs + adding new categories & citizen scenarios!)
  const insertComplaint = db.prepare(`
    INSERT INTO complaints (
      id, title, category, latitude, longitude, location_name, address, ward_id,
      severity, confidence, priority_score, priority_level, priority_explanation, priority_breakdown_json,
      status, reports, department_id, contractor_id, assigned_officer, cluster_id,
      is_repeat_failure, previous_repair_id, warranty_flag, escalation_level, sla_deadline,
      citizen_id, citizen_name, description, recommended_action, risk_factors_json, visible_damage_json,
      images_json, after_image, verification_confidence, verification_status, verification_notes,
      root_cause_json, affected_estimate_json, is_draft, source_type, is_demo, scheduled_date,
      created_at, updated_at, resolved_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?
    )
  `);

  const insertHistory = db.prepare(`
    INSERT INTO complaint_status_history (id, complaint_id, status, label, description, actor, event_type, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seededComplaints = [
    {
      id: 'CIV-1042',
      title: 'Deep Structural Pothole on MG Road near Hospital',
      category: 'Potholes and Damaged Roads',
      lat: 12.9716, lng: 77.5946,
      loc: 'MG Road Junction, Ward 112',
      addr: 'MG Road Junction near St. Martha Hospital, Central Ward, Bengaluru',
      wardId: 'ward-central',
      severity: 'CRITICAL', confidence: 0.94, priorityScore: 95, priorityLevel: 'CRITICAL',
      explanation: 'Critical priority due to severe asphalt crater, 17 clustered reports, St. Martha Hospital ambulance corridor proximity, heavy rain exposure, and repeat failure within active warranty.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 25, maxScore: 25, detail: 'CRITICAL structural crater (1.2m × 0.8m)' },
        { key: 'reports', label: 'Affected / Reports', score: 14, maxScore: 15, detail: '17 clustered citizen complaints' },
        { key: 'hospital', label: 'Hospital Proximity', score: 10, maxScore: 12, detail: '615m from St. Martha\'s Hospital' },
        { key: 'school', label: 'School Proximity', score: 5, maxScore: 8, detail: '740m from Bishop Cotton School' },
        { key: 'emergency', label: 'Emergency Corridor', score: 12, maxScore: 12, detail: 'Arterial ambulance corridor' },
        { key: 'weather', label: 'Weather Impact', score: 9, maxScore: 10, detail: 'Active heavy rainfall accelerates erosion' },
        { key: 'age', label: 'Time Unresolved', score: 10, maxScore: 10, detail: 'Pending 23 days (SLA exceeded)' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 8, maxScore: 8, detail: 'Failed within warranty of REP-2025-88' },
      ],
      status: 'VERIFICATION_PENDING', reports: 17, deptId: 'dept-pwd', ctrId: 'ctr-apex',
      officer: 'Er. Rajesh Kulkarni', clusterId: 'CLU-MG-01',
      isRepeat: 1, prevRepair: 'REP-2025-88', warrantyFlag: 1, escalation: 3,
      sla: daysAgoIso(18), citizenId: 'usr-citizen-1', citizenName: 'Aarav Sharma',
      desc: 'Deep structural pothole measuring approx 1.2m × 0.8m with exposed sub-base aggregate causing severe traffic slowdowns and ambulance vibration risk.',
      action: 'Hot-mix asphalt patching with sub-base drainage inspection to prevent recurrence.',
      risks: ['High two-wheeler loss-of-control risk', 'Ambulance delay near St. Martha\'s Hospital', 'Water infiltration eroding sub-base'],
      damage: ['Exposed aggregate', '12cm asphalt depression', 'Edge raveling'],
      images: ['https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80'],
      afterImage: 'https://images.unsplash.com/photo-1584467735871-8e85353a8413?auto=format&fit=crop&w=800&q=80',
      verConf: 0.94, verStatus: 'AI_LIKELY_RESOLVED', verNotes: 'AI Vision indicates the visible depression appears patched flush; human official sign-off required before closure.',
      rootCause: {
        suspectedCause: 'Sub-surface drainage seepage weakening road base',
        status: 'Suspected',
        confidence: 0.81,
        supportingComplaintIds: ['CIV-1042', 'CIV-890', 'CIV-1102'],
        suggestedInspection: 'Inspect adjacent stormwater gully & culvert gradient for seepage beneath bitumen.',
        preventiveRecommendation: 'Install perforated edge sub-drain before final polymer-modified asphalt overlay.',
      },
      affected: {
        estimatedAffectedMin: 18500, estimatedAffectedMax: 27000, midpoint: 22750, confidence: 'Medium',
        methodology: 'Arterial corridor multiplier × ward population density × nearby hospital/school footfall + report cluster.',
        factors: ['Central Ward density: 18,500/km²', 'MG Road arterial corridor', '17 corroborating citizen reports'],
        uncertaintyNote: 'Modeled estimate based on proxy indicators; not an exact census count.',
      },
      scheduled: daysAgoIso(1), created: daysAgoIso(23), updated: daysAgoIso(0), resolved: null,
      history: [
        ['SUBMITTED', 'First Report Logged', 'Citizen Aarav Sharma submitted photo report.', 'Aarav Sharma', 'report', 23],
        ['AI_ANALYSED', 'Gemini Vision Analysed', 'Classified as CRITICAL pothole (94% confidence).', 'AI Vision Engine', 'ai', 23],
        ['UNDER_REVIEW', 'Cluster Spike Detected', '17 duplicate citizen reports merged into cluster CLU-MG-01.', 'Clustering Engine', 'ai', 18],
        ['ASSIGNED', 'Work Order Assigned', 'Escalated to Apex RoadTech Infra (previous Deccan Civil repair breached warranty).', 'Vikramaditya Rao', 'assignment', 6],
        ['IN_PROGRESS', 'Field Repair Started', 'Rapid response crew began milling and hot-mix fill.', 'Apex RoadTech', 'repair', 2],
        ['VERIFICATION_PENDING', 'Completion Photo Uploaded', 'Awaiting AI comparison & human verification sign-off.', 'Apex RoadTech', 'verification', 0.2],
      ],
    },
    {
      id: 'CIV-812',
      title: 'Overflowing Stormwater Drain on Indiranagar 100ft Rd',
      category: 'Drainage Problems',
      lat: 12.9784, lng: 77.6408,
      loc: 'Indiranagar 100ft Road',
      addr: '100ft Road Commercial Stretch, East Ward, Bengaluru',
      wardId: 'ward-east',
      severity: 'CRITICAL', confidence: 0.91, priorityScore: 89, priorityLevel: 'CRITICAL',
      explanation: 'Critical health & pedestrian hazard with 11 clustered reports, active rainfall, and 14-day pending age.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 25, maxScore: 25, detail: 'CRITICAL active wastewater overflow' },
        { key: 'reports', label: 'Affected / Reports', score: 11, maxScore: 15, detail: '11 citizen complaints' },
        { key: 'hospital', label: 'Hospital Proximity', score: 3, maxScore: 12, detail: '2.1km from nearest hospital' },
        { key: 'school', label: 'School Proximity', score: 6, maxScore: 8, detail: '550m from NPS Indiranagar' },
        { key: 'emergency', label: 'Emergency Corridor', score: 10, maxScore: 12, detail: 'Primary commercial transit route' },
        { key: 'weather', label: 'Weather Impact', score: 10, maxScore: 10, detail: 'Heavy rain exacerbating drain overflow' },
        { key: 'age', label: 'Time Unresolved', score: 10, maxScore: 10, detail: 'Pending 14 days (overdue)' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 6, maxScore: 8, detail: 'High silt accumulation zone' },
      ],
      status: 'UNDER_REVIEW', reports: 11, deptId: 'dept-drain', ctrId: 'ctr-metro',
      officer: 'Er. Meena Iyer', clusterId: 'CLU-IND-02',
      isRepeat: 1, prevRepair: null, warrantyFlag: 0, escalation: 2,
      sla: daysAgoIso(11), citizenId: 'usr-citizen-2', citizenName: 'Priya Nair',
      desc: 'Blocked stormwater gully grating choked with silt and plastic debris leading to foul water overflow onto pedestrian footpath.',
      action: 'Deploy hydraulic suction jetting unit and install fine debris trash screen.',
      risks: ['Contaminated runoff health hazard', 'Pedestrian slip danger', 'Commercial storefront flooding'],
      damage: ['Choked grate', 'Backflow pooling', 'Silt deposition'],
      images: ['https://images.unsplash.com/photo-1541888946425-d0fbb186a5b7?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: {
        suspectedCause: 'Uncollected plastic waste & irregular pre-monsoon desilting',
        status: 'Suspected',
        confidence: 0.84,
        supportingComplaintIds: ['CIV-812', 'CIV-1104'],
        suggestedInspection: 'Camera-scope downstream manhole chamber to check concrete blockage.',
        preventiveRecommendation: 'Schedule bi-weekly grate clearing ahead of monsoon peaks.',
      },
      affected: {
        estimatedAffectedMin: 9200, estimatedAffectedMax: 14500, midpoint: 11850, confidence: 'Medium',
        methodology: 'East Ward density + commercial corridor multiplier + nearby school footfall.',
        factors: ['East Ward density: 14,800/km²', 'High retail pedestrian footfall'],
        uncertaintyNote: 'Modeled estimate based on proxy indicators.',
      },
      scheduled: daysFromNowIso(1), created: daysAgoIso(14), updated: daysAgoIso(1), resolved: null,
      history: [
        ['SUBMITTED', 'Reported by Residents', 'Logged by Indiranagar trader association & citizen Priya Nair.', 'Priya Nair', 'report', 14],
        ['AI_ANALYSED', 'AI Detection Complete', 'Identified choked drain overflow (91% confidence).', 'AI Vision Engine', 'ai', 14],
        ['UNDER_REVIEW', 'Escalated to Level 2', 'SLA exceeded; escalated to SWD Supervisor.', 'Escalation Engine', 'escalation', 2],
      ],
    },
    {
      id: 'CIV-409',
      title: 'Severe Waterlogging under Bellandur Flyover',
      category: 'Waterlogging',
      lat: 12.9279, lng: 77.6811,
      loc: 'Outer Ring Road, Bellandur Flyover Underpass',
      addr: 'ORR Bellandur Underpass, East Ward, Bengaluru',
      wardId: 'ward-east',
      severity: 'CRITICAL', confidence: 0.95, priorityScore: 96, priorityLevel: 'CRITICAL',
      explanation: 'Extreme priority: 35cm standing water blocking IT emergency corridor, 24 reports, repeat culvert failure, and active heavy rainfall.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 25, maxScore: 25, detail: 'CRITICAL 35cm standing flood water' },
        { key: 'reports', label: 'Affected / Reports', score: 15, maxScore: 15, detail: '24 clustered reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 4, maxScore: 12, detail: 'Emergency transit route blocked' },
        { key: 'school', label: 'School Proximity', score: 3, maxScore: 8, detail: 'School buses rerouted' },
        { key: 'emergency', label: 'Emergency Corridor', score: 12, maxScore: 12, detail: 'ORR IT & Emergency Spine' },
        { key: 'weather', label: 'Weather Impact', score: 10, maxScore: 10, detail: 'Flood-prone basin + heavy rain' },
        { key: 'age', label: 'Time Unresolved', score: 9, maxScore: 10, detail: '3 days active disruption' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 8, maxScore: 8, detail: 'Breached warranty REP-2025-91' },
      ],
      status: 'IN_PROGRESS', reports: 24, deptId: 'dept-flood', ctrId: 'ctr-metro',
      officer: 'Capt. Suresh Nair', clusterId: 'CLU-BEL-03',
      isRepeat: 1, prevRepair: 'REP-2025-91', warrantyFlag: 1, escalation: 3,
      sla: daysAgoIso(1), citizenId: 'usr-citizen-2', citizenName: 'Priya Nair',
      desc: 'Severe water stagnation (35cm) following rainfall due to choked culvert discharge pipe beneath Bellandur flyover.',
      action: 'Emergency de-watering pump deployment and permanent high-capacity grate upgrade.',
      risks: ['Multi-km traffic standstill', 'Vehicle hydraulic engine stall', 'Subsurface road weakening'],
      damage: ['Standing flood water', 'Submerged curb', 'Debris obstruction'],
      images: ['https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: {
        suspectedCause: 'Undersized box culvert outfall + siltation upstream',
        status: 'Confirmed',
        confidence: 0.92,
        supportingComplaintIds: ['CIV-409', 'CIV-915'],
        suggestedInspection: 'Topographic elevation audit & discharge valve automation.',
        preventiveRecommendation: 'Install automatic float-triggered submersible dewatering pump + telemetry sensor.',
      },
      affected: {
        estimatedAffectedMin: 26000, estimatedAffectedMax: 42000, midpoint: 34000, confidence: 'Medium',
        methodology: 'Major IT corridor commuter throughput × flood bottleneck impact factor.',
        factors: ['ORR arterial traffic', '24 citizen reports', 'Historical flood basin'],
        uncertaintyNote: 'Modeled commuter impact range, not exact headcount.',
      },
      scheduled: daysAgoIso(0), created: daysAgoIso(3), updated: daysAgoIso(0), resolved: null,
      history: [
        ['SUBMITTED', 'Rapid Flood Alerts', '24 reports logged within 30 minutes of cloudburst.', 'Priya Nair', 'report', 3],
        ['AI_ANALYSED', 'Severity Upgraded', 'Vision & weather engines escalated to CRITICAL (96).', 'AI Engine', 'ai', 3],
        ['IN_PROGRESS', 'Mobile Pumps Active', 'Disaster Cell deployed Trailer #MP-04; water down 65%.', 'MetroDrain Hydro', 'repair', 1],
      ],
    },
    {
      id: 'CIV-1011',
      title: '1.5m Crater Pothole at Silk Board Slip Road',
      category: 'Potholes and Damaged Roads',
      lat: 12.9172, lng: 77.6228,
      loc: 'Silk Board Junction Flyover Slip Road',
      addr: 'Silk Board Flyover Merge, South Ward, Bengaluru',
      wardId: 'ward-south',
      severity: 'CRITICAL', confidence: 0.97, priorityScore: 93, priorityLevel: 'CRITICAL',
      explanation: 'High-speed arterial crater with 31 clustered citizen reports inside chronic Silk Board flood basin.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 25, maxScore: 25, detail: 'CRITICAL 1.5m crater' },
        { key: 'reports', label: 'Affected / Reports', score: 15, maxScore: 15, detail: '31 duplicate reports merged' },
        { key: 'hospital', label: 'Hospital Proximity', score: 7, maxScore: 12, detail: '1.4km to St. John\'s Hospital' },
        { key: 'school', label: 'School Proximity', score: 3, maxScore: 8, detail: 'School transit corridor' },
        { key: 'emergency', label: 'Emergency Corridor', score: 12, maxScore: 12, detail: 'Key South-East arterial junction' },
        { key: 'weather', label: 'Weather Impact', score: 9, maxScore: 10, detail: 'High runoff zone + heavy rain' },
        { key: 'age', label: 'Time Unresolved', score: 8, maxScore: 10, detail: '6 days pending' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 6, maxScore: 8, detail: 'Flood-induced repeat stripping' },
      ],
      status: 'IN_PROGRESS', reports: 31, deptId: 'dept-pwd', ctrId: 'ctr-apex',
      officer: 'Er. Rajesh Kulkarni', clusterId: 'CLU-SB-04',
      isRepeat: 1, prevRepair: null, warrantyFlag: 0, escalation: 2,
      sla: daysAgoIso(3), citizenId: 'usr-citizen-3', citizenName: 'Rohan Kulkarni',
      desc: 'Severe 1.5m crater with sharp asphalt edges right at the flyover merge causing sudden braking and bus axle damage.',
      action: 'Overnight cold-milling and polymer-modified asphalt overlay.',
      risks: ['Sudden braking pile-up hazard', 'Heavy bus axle damage'],
      damage: ['Deep crater', 'Cracked shoulder', 'Water ponding'],
      images: ['https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: {
        suspectedCause: 'Chronic monsoon ponding stripping asphalt binder under heavy axle loads',
        status: 'Suspected',
        confidence: 0.86,
        supportingComplaintIds: ['CIV-1011'],
        suggestedInspection: 'Evaluate concrete slab conversion at flyover merge zone.',
        preventiveRecommendation: 'Upgrade to M40 fiber-reinforced concrete patch or drainage channel.',
      },
      affected: {
        estimatedAffectedMin: 22000, estimatedAffectedMax: 35000, midpoint: 28500, confidence: 'Medium',
        methodology: 'Junction congestion volume × South Ward density + 31 reports.',
        factors: ['Major junction bottleneck', '31 citizen submissions'],
        uncertaintyNote: 'Modeled estimate based on proxy traffic data.',
      },
      scheduled: daysFromNowIso(1), created: daysAgoIso(6), updated: daysAgoIso(1), resolved: null,
      history: [
        ['SUBMITTED', 'First Incident Logged', '31 duplicate reports merged within 24 hours.', 'Rohan Kulkarni', 'report', 6],
        ['ASSIGNED', 'Emergency Crew Mobilized', 'Assigned to Apex RoadTech Infra.', 'Vikramaditya Rao', 'assignment', 3],
        ['IN_PROGRESS', 'Overnight Milling Active', 'Traffic barricades deployed for rapid patching.', 'Apex RoadTech', 'repair', 1],
      ],
    },
    {
      id: 'CIV-331',
      title: 'Dark Corridor Streetlight Outage (Koramangala 5th Block)',
      category: 'Damaged Streetlights',
      lat: 12.9352, lng: 77.6245,
      loc: 'Koramangala 5th Block, 8th Main',
      addr: '8th Main Road, Koramangala 5th Block, South Ward, Bengaluru',
      wardId: 'ward-south',
      severity: 'HIGH', confidence: 0.96, priorityScore: 76, priorityLevel: 'HIGH',
      explanation: 'High nighttime safety risk near Koramangala Fire Station and residential transit path.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 19, maxScore: 25, detail: 'HIGH safety & exposed wire risk' },
        { key: 'reports', label: 'Affected / Reports', score: 9, maxScore: 15, detail: '8 citizen complaints' },
        { key: 'hospital', label: 'Hospital Proximity', score: 8, maxScore: 12, detail: '750m from St. John\'s Hospital' },
        { key: 'school', label: 'School Proximity', score: 4, maxScore: 8, detail: 'Pedestrian crossing zone' },
        { key: 'emergency', label: 'Emergency Corridor', score: 8, maxScore: 12, detail: '580m from Koramangala Fire Station' },
        { key: 'weather', label: 'Weather Impact', score: 5, maxScore: 10, detail: 'Rain reduces nighttime visibility' },
        { key: 'age', label: 'Time Unresolved', score: 7, maxScore: 10, detail: '9 days elapsed' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 4, maxScore: 8, detail: 'First junction box failure' },
      ],
      status: 'VERIFICATION_PENDING', reports: 8, deptId: 'dept-elec', ctrId: 'ctr-lumen',
      officer: 'Er. Anil Deshmukh', clusterId: null,
      isRepeat: 0, prevRepair: null, warrantyFlag: 0, escalation: 1,
      sla: daysFromNowIso(1), citizenId: 'usr-citizen-3', citizenName: 'Rohan Kulkarni',
      desc: '150W LED luminaire failure with damaged junction box door exposing low-voltage wiring.',
      action: 'Replace LED driver module and seal weatherproof junction housing.',
      risks: ['Nighttime pedestrian safety risk', 'Exposed low-voltage wiring'],
      damage: ['Dead LED driver', 'Open junction door'],
      images: ['https://images.unsplash.com/photo-1509114397022-ed747cca3f65?auto=format&fit=crop&w=800&q=80'],
      afterImage: 'https://images.unsplash.com/photo-1517420704952-d9f39e95b43e?auto=format&fit=crop&w=800&q=80',
      verConf: 0.95, verStatus: 'AI_LIKELY_RESOLVED', verNotes: 'Luminaire appears replaced and panel secured; pending official human sign-off.',
      rootCause: {
        suspectedCause: 'Moisture ingress into aging junction box housing',
        status: 'Suspected',
        confidence: 0.72,
        supportingComplaintIds: ['CIV-331'],
        suggestedInspection: 'Thermal check on feeder cable joints.',
        preventiveRecommendation: 'Upgrade corridor junction boxes to IP65 enclosures.',
      },
      affected: {
        estimatedAffectedMin: 1800, estimatedAffectedMax: 3200, midpoint: 2500, confidence: 'Medium',
        methodology: 'Residential street footfall & South Ward density.',
        factors: ['8 resident reports', 'Commercial walking lane'],
        uncertaintyNote: 'Modeled estimate.',
      },
      scheduled: daysAgoIso(1), created: daysAgoIso(9), updated: daysAgoIso(1), resolved: null,
      history: [
        ['SUBMITTED', 'Reported by RWA', 'Submitted by resident welfare association.', 'Rohan Kulkarni', 'report', 9],
        ['ASSIGNED', 'Assigned to LumenGrid', 'Dispatched with IP65 replacement kit.', 'Er. Anil Deshmukh', 'assignment', 4],
        ['VERIFICATION_PENDING', 'Luminaire Replaced', 'Completion photo uploaded for AI & officer verification.', 'LumenGrid Electricals', 'verification', 1],
      ],
    },
    {
      id: 'CIV-550',
      title: 'Alligator Cracking on Whitefield Main Road',
      category: 'Potholes and Damaged Roads',
      lat: 12.9698, lng: 77.7499,
      loc: 'Whitefield Main Road, ITPL Entrance',
      addr: 'Whitefield Main Road opposite ITPL Gate 1, East Ward, Bengaluru',
      wardId: 'ward-east',
      severity: 'HIGH', confidence: 0.89, priorityScore: 78, priorityLevel: 'HIGH',
      explanation: 'Extensive asphalt peeling across 15m bus lane stretch with 14 reports.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 19, maxScore: 25, detail: 'HIGH 15m surface delamination' },
        { key: 'reports', label: 'Affected / Reports', score: 12, maxScore: 15, detail: '14 citizen reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 4, maxScore: 12, detail: '1.9km to hospital' },
        { key: 'school', label: 'School Proximity', score: 3, maxScore: 8, detail: 'Tech campus zone' },
        { key: 'emergency', label: 'Emergency Corridor', score: 9, maxScore: 12, detail: '880m to Whitefield Fire Station' },
        { key: 'weather', label: 'Weather Impact', score: 8, maxScore: 10, detail: 'Rain accelerating peel' },
        { key: 'age', label: 'Time Unresolved', score: 10, maxScore: 10, detail: '16 days overdue' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 5, maxScore: 8, detail: 'Heavy axle fatigue corridor' },
      ],
      status: 'ASSIGNED', reports: 14, deptId: 'dept-pwd', ctrId: 'ctr-deccan',
      officer: 'Er. Rajesh Kulkarni', clusterId: null,
      isRepeat: 0, prevRepair: null, warrantyFlag: 0, escalation: 2,
      sla: daysAgoIso(10), citizenId: 'usr-citizen-2', citizenName: 'Priya Nair',
      desc: 'Extensive alligator cracking and bituminous layer delamination creating loose gravel hazards.',
      action: 'Cold-milling of top 40mm wearing coat and fresh asphalt concrete overlay.',
      risks: ['Flying gravel vehicle damage', 'Reduced braking grip for buses'],
      damage: ['Alligator cracking', 'Loose aggregate'],
      images: ['https://images.unsplash.com/photo-1578991624414-276ef23a534f?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: {
        suspectedCause: 'Heavy bus load fatigue on under-compacted wearing coat',
        status: 'Suspected',
        confidence: 0.74,
        supportingComplaintIds: ['CIV-550'],
        suggestedInspection: 'Core sample asphalt thickness before overlay.',
        preventiveRecommendation: 'Specify dense bituminous macadam (DBM) grade upgrade.',
      },
      affected: {
        estimatedAffectedMin: 8000, estimatedAffectedMax: 15000, midpoint: 11500, confidence: 'Medium',
        methodology: 'Bus corridor load & ITPL gate peak traffic.',
        factors: ['14 reports', 'High bus corridor volume'],
        uncertaintyNote: 'Estimated commuter exposure range.',
      },
      scheduled: daysFromNowIso(2), created: daysAgoIso(16), updated: daysAgoIso(2), resolved: null,
      history: [
        ['SUBMITTED', 'Reported', 'Citizen uploaded 3 high-res photos.', 'Priya Nair', 'report', 16],
        ['AI_ANALYSED', 'Classified', 'Alligator cracking detected (89% confidence).', 'AI Vision Engine', 'ai', 15],
        ['ASSIGNED', 'Work Order Issued', 'Assigned to Deccan Civil Builders (awaiting acceptance).', 'Er. Rajesh Kulkarni', 'assignment', 2],
      ],
    },
    {
      id: 'CIV-611',
      title: 'Medium Pothole at HSR Layout 27th Main',
      category: 'Potholes and Damaged Roads',
      lat: 12.9116, lng: 77.6444,
      loc: 'HSR Layout Sector 1, 27th Main',
      addr: '27th Main Road, HSR Layout Sector 1, South Ward, Bengaluru',
      wardId: 'ward-south',
      severity: 'MEDIUM', confidence: 0.92, priorityScore: 54, priorityLevel: 'MEDIUM',
      explanation: 'Residential road pothole near JSS Public School; repaired & verified.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 13, maxScore: 25, detail: 'MEDIUM 40cm pothole' },
        { key: 'reports', label: 'Affected / Reports', score: 6, maxScore: 15, detail: '6 reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 3, maxScore: 12, detail: '2.2km away' },
        { key: 'school', label: 'School Proximity', score: 6, maxScore: 8, detail: '405m to JSS Public School' },
        { key: 'emergency', label: 'Emergency Corridor', score: 4, maxScore: 12, detail: 'Secondary residential road' },
        { key: 'weather', label: 'Weather Impact', score: 5, maxScore: 10, detail: 'Moderate moisture risk' },
        { key: 'age', label: 'Time Unresolved', score: 4, maxScore: 10, detail: 'Closed in 8 days' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 2, maxScore: 8, detail: 'Low historical recurrence' },
      ],
      status: 'VERIFIED', reports: 6, deptId: 'dept-pwd', ctrId: 'ctr-apex',
      officer: 'Er. Rajesh Kulkarni', clusterId: null,
      isRepeat: 0, prevRepair: null, warrantyFlag: 0, escalation: 1,
      sla: daysAgoIso(2), citizenId: 'usr-citizen-3', citizenName: 'Rohan Kulkarni',
      desc: 'Medium pothole (40cm diameter) near pedestrian crossing.',
      action: 'Standard cold-mix asphalt patch fill.',
      risks: ['Cyclist hazard'],
      damage: ['40cm pothole'],
      images: ['https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80'],
      afterImage: 'https://images.unsplash.com/photo-1584467735871-8e85353a8413?auto=format&fit=crop&w=800&q=80',
      verConf: 0.98, verStatus: 'VERIFIED_APPROVED', verNotes: 'AI Vision and officer verified flush asphalt grade.',
      rootCause: null,
      affected: {
        estimatedAffectedMin: 900, estimatedAffectedMax: 1600, midpoint: 1250, confidence: 'Medium',
        methodology: 'Residential density & school zone factor.',
        factors: ['6 reports', 'School pedestrian zone'],
        uncertaintyNote: 'Modeled estimate.',
      },
      scheduled: daysAgoIso(5), created: daysAgoIso(12), updated: daysAgoIso(3), resolved: daysAgoIso(3),
      history: [
        ['SUBMITTED', 'Report Logged', 'Reported by morning commuter.', 'Rohan Kulkarni', 'report', 12],
        ['ASSIGNED', 'Dispatched', 'Assigned to Apex RoadTech Infra.', 'Er. Rajesh Kulkarni', 'assignment', 8],
        ['RESOLVED', 'Repaired', 'Patch fill completed.', 'Apex RoadTech', 'repair', 4],
        ['VERIFIED', 'Verified & Closed', 'Approved by municipal officer (98% AI confidence).', 'Vikramaditya Rao', 'verification', 3],
      ],
    },
    {
      id: 'CIV-724',
      title: 'Flickering High-Mast Streetlight at Hebbal Ramp',
      category: 'Damaged Streetlights',
      lat: 13.0358, lng: 77.5970,
      loc: 'Hebbal Flyover Service Road',
      addr: 'Hebbal Flyover Service Road, North Ward, Bengaluru',
      wardId: 'ward-north',
      severity: 'MEDIUM', confidence: 0.88, priorityScore: 63, priorityLevel: 'HIGH',
      explanation: 'Highway ramp visibility hazard near Baptist Hospital & KV Hebbal.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 13, maxScore: 25, detail: 'MEDIUM ballast fault' },
        { key: 'reports', label: 'Affected / Reports', score: 5, maxScore: 15, detail: '4 reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 8, maxScore: 12, detail: '870m to Baptist Hospital' },
        { key: 'school', label: 'School Proximity', score: 5, maxScore: 8, detail: '580m to KV Hebbal' },
        { key: 'emergency', label: 'Emergency Corridor', score: 8, maxScore: 12, detail: 'Airport highway ramp' },
        { key: 'weather', label: 'Weather Impact', score: 6, maxScore: 10, detail: 'Rain glare risk' },
        { key: 'age', label: 'Time Unresolved', score: 5, maxScore: 10, detail: '5 days pending' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 3, maxScore: 8, detail: 'Standard aging fixture' },
      ],
      status: 'SUBMITTED', reports: 4, deptId: 'dept-elec', ctrId: null,
      officer: 'Er. Anil Deshmukh', clusterId: null,
      isRepeat: 0, prevRepair: null, warrantyFlag: 0, escalation: 1,
      sla: daysFromNowIso(1), citizenId: 'usr-citizen-1', citizenName: 'Aarav Sharma',
      desc: 'Flickering sodium vapor high-mast ballast malfunction causing intermittent glare on ramp.',
      action: 'Upgrade ballast to LED driver and check relay timer.',
      risks: ['Highway ramp driver glare', 'Shadow distortion'],
      damage: ['Faulty ballast'],
      images: ['https://images.unsplash.com/photo-1509114397022-ed747cca3f65?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: null,
      affected: {
        estimatedAffectedMin: 4200, estimatedAffectedMax: 7800, midpoint: 6000, confidence: 'Low',
        methodology: 'Highway service road proxy estimate.',
        factors: ['4 reports', 'Nighttime transit ramp'],
        uncertaintyNote: 'Low-precision proxy estimate.',
      },
      scheduled: null, created: daysAgoIso(5), updated: daysAgoIso(5), resolved: null,
      history: [
        ['SUBMITTED', 'Reported', 'Submitted by night cab commuter.', 'Aarav Sharma', 'report', 5],
      ],
    },
    {
      id: 'CIV-890',
      title: 'Choked Drain at Commercial Street Entrance',
      category: 'Drainage Problems',
      lat: 12.9854, lng: 77.6056,
      loc: 'Commercial Street Entrance, Ward 79',
      addr: 'Commercial Street Main Entry, Central Ward, Bengaluru',
      wardId: 'ward-central',
      severity: 'HIGH', confidence: 0.93, priorityScore: 81, priorityLevel: 'CRITICAL',
      explanation: 'High commercial footfall disruption with 15 reports and active rainfall.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 19, maxScore: 25, detail: 'HIGH drain obstruction' },
        { key: 'reports', label: 'Affected / Reports', score: 12, maxScore: 15, detail: '15 citizen reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 3, maxScore: 12, detail: '2.1km away' },
        { key: 'school', label: 'School Proximity', score: 4, maxScore: 8, detail: 'Commercial district' },
        { key: 'emergency', label: 'Emergency Corridor', score: 9, maxScore: 12, detail: 'Close to MG Road Fire Station' },
        { key: 'weather', label: 'Weather Impact', score: 9, maxScore: 10, detail: 'Active heavy rain' },
        { key: 'age', label: 'Time Unresolved', score: 8, maxScore: 10, detail: '8 days pending' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 6, maxScore: 8, detail: 'Frequent debris choke' },
      ],
      status: 'IN_PROGRESS', reports: 15, deptId: 'dept-drain', ctrId: 'ctr-metro',
      officer: 'Er. Meena Iyer', clusterId: null,
      isRepeat: 0, prevRepair: null, warrantyFlag: 0, escalation: 2,
      sla: daysAgoIso(2), citizenId: 'usr-citizen-1', citizenName: 'Aarav Sharma',
      desc: 'Choked roadside gully drain causing localized foul runoff accumulation along shopping entry.',
      action: 'Clear blockage and desilt gully chamber.',
      risks: ['Shopping corridor disruption', 'Foul odor emission'],
      damage: ['Blocked grate', 'Runoff spillover'],
      images: ['https://images.unsplash.com/photo-1541888946425-d0fbb186a5b7?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: {
        suspectedCause: 'Commercial plastic waste entering uncovered stormwater grates',
        status: 'Suspected',
        confidence: 0.78,
        supportingComplaintIds: ['CIV-890', 'CIV-1042'],
        suggestedInspection: 'Inspect shop-front littering points & drain screens.',
        preventiveRecommendation: 'Fit slotted steel mesh traps on all entry grates.',
      },
      affected: {
        estimatedAffectedMin: 11000, estimatedAffectedMax: 18000, midpoint: 14500, confidence: 'Medium',
        methodology: 'Retail corridor pedestrian volume + Central Ward density.',
        factors: ['15 reports', 'High shopping footfall'],
        uncertaintyNote: 'Modeled estimate.',
      },
      scheduled: daysAgoIso(0), created: daysAgoIso(8), updated: daysAgoIso(1), resolved: null,
      history: [
        ['SUBMITTED', 'Reported', 'First complaint logged by merchant.', 'Aarav Sharma', 'report', 8],
        ['ASSIGNED', 'Work Order Issued', 'Assigned to MetroDrain Hydro Services.', 'Er. Meena Iyer', 'assignment', 2],
        ['IN_PROGRESS', 'Desilting Active', 'Suction unit scheduled for night shift.', 'MetroDrain Hydro', 'repair', 1],
      ],
    },
    {
      id: 'CIV-915',
      title: 'Waterlogging at Marathahalli Bridge Underpass',
      category: 'Waterlogging',
      lat: 12.9344, lng: 77.6912,
      loc: 'Marathahalli Bridge Underpass',
      addr: 'ORR Marathahalli Underpass, East Ward, Bengaluru',
      wardId: 'ward-east',
      severity: 'HIGH', confidence: 0.91, priorityScore: 86, priorityLevel: 'CRITICAL',
      explanation: '20cm standing water blocking IT corridor sub-lane with 19 citizen alerts.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 20, maxScore: 25, detail: 'HIGH 20cm stagnation' },
        { key: 'reports', label: 'Affected / Reports', score: 14, maxScore: 15, detail: '19 citizen reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 3, maxScore: 12, detail: 'Arterial corridor' },
        { key: 'school', label: 'School Proximity', score: 3, maxScore: 8, detail: 'Bus transit zone' },
        { key: 'emergency', label: 'Emergency Corridor', score: 11, maxScore: 12, detail: 'ORR Spine' },
        { key: 'weather', label: 'Weather Impact', score: 10, maxScore: 10, detail: 'Flood sump zone + heavy rain' },
        { key: 'age', label: 'Time Unresolved', score: 7, maxScore: 10, detail: '4 days pending' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 6, maxScore: 8, detail: 'Pump trip recurrence' },
      ],
      status: 'UNDER_REVIEW', reports: 19, deptId: 'dept-flood', ctrId: null,
      officer: 'Capt. Suresh Nair', clusterId: null,
      isRepeat: 1, prevRepair: null, warrantyFlag: 0, escalation: 2,
      sla: daysAgoIso(1), citizenId: 'usr-citizen-2', citizenName: 'Priya Nair',
      desc: 'Sub-surface drainage pump trip caused 20cm water build-up during rain event.',
      action: 'Reset automatic pump breaker and clear inlet screen.',
      risks: ['2km lane bottleneck queue', 'Two-wheeler skidding risk'],
      damage: ['Pump trip', 'Debris inlet clog'],
      images: ['https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: {
        suspectedCause: 'Electrical breaker trip on sump pump during surge rainfall',
        status: 'Suspected',
        confidence: 0.79,
        supportingComplaintIds: ['CIV-915', 'CIV-409'],
        suggestedInspection: 'Test backup diesel generator & auto-transfer switch.',
        preventiveRecommendation: 'Install remote IoT pump health alert to Disaster Cell.',
      },
      affected: {
        estimatedAffectedMin: 16000, estimatedAffectedMax: 24000, midpoint: 20000, confidence: 'Medium',
        methodology: 'East Ward ORR transit corridor estimate.',
        factors: ['19 reports', 'Bridge underpass choke'],
        uncertaintyNote: 'Modeled estimate.',
      },
      scheduled: null, created: daysAgoIso(4), updated: daysAgoIso(1), resolved: null,
      history: [
        ['SUBMITTED', 'Reported', 'Automated citizen & traffic alerts logged.', 'Priya Nair', 'report', 4],
        ['UNDER_REVIEW', 'Escalated', 'Queued for immediate pump team dispatch.', 'Capt. Suresh Nair', 'escalation', 1],
      ],
    },
    {
      id: 'CIV-993',
      title: 'Broken Curb & Footpath at Jayanagar 4th Block',
      category: 'Broken Footpaths',
      lat: 12.9250, lng: 77.5897,
      loc: 'Jayanagar 4th Block Complex Road',
      addr: '4th Block Shopping Complex, West Ward, Bengaluru',
      wardId: 'ward-west',
      severity: 'LOW', confidence: 0.87, priorityScore: 34, priorityLevel: 'LOW',
      explanation: 'Minor curb concrete chipping in low-speed residential lane; verified closed.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 7, maxScore: 25, detail: 'LOW cosmetic wear' },
        { key: 'reports', label: 'Affected / Reports', score: 3, maxScore: 15, detail: '2 reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 4, maxScore: 12, detail: '1.2km to Jayadeva' },
        { key: 'school', label: 'School Proximity', score: 2, maxScore: 8, detail: 'Low density school crossing' },
        { key: 'emergency', label: 'Emergency Corridor', score: 2, maxScore: 12, detail: 'Inner shopping street' },
        { key: 'weather', label: 'Weather Impact', score: 2, maxScore: 10, detail: 'Minimal rain impact' },
        { key: 'age', label: 'Time Unresolved', score: 2, maxScore: 10, detail: 'Resolved within SLA' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 1, maxScore: 8, detail: 'Low risk' },
      ],
      status: 'VERIFIED', reports: 2, deptId: 'dept-pwd', ctrId: 'ctr-deccan',
      officer: 'Er. Rajesh Kulkarni', clusterId: null,
      isRepeat: 0, prevRepair: null, warrantyFlag: 0, escalation: 1,
      sla: daysAgoIso(2), citizenId: 'usr-citizen-4', citizenName: 'Sneha Patil',
      desc: 'Minor curb concrete chipping and micro-cracking along complex road.',
      action: 'Reset precast curbing stones and joint mortar.',
      risks: ['Minor senior citizen trip hazard'],
      damage: ['Chipped curb'],
      images: ['https://images.unsplash.com/photo-1578991624414-276ef23a534f?auto=format&fit=crop&w=800&q=80'],
      afterImage: 'https://images.unsplash.com/photo-1584467735871-8e85353a8413?auto=format&fit=crop&w=800&q=80',
      verConf: 0.94, verStatus: 'VERIFIED_APPROVED', verNotes: 'Curbing reset verified.',
      rootCause: null,
      affected: {
        estimatedAffectedMin: 400, estimatedAffectedMax: 800, midpoint: 600, confidence: 'Medium',
        methodology: 'Residential shopping footpath proxy.',
        factors: ['2 reports'],
        uncertaintyNote: 'Modeled estimate.',
      },
      scheduled: daysAgoIso(6), created: daysAgoIso(18), updated: daysAgoIso(4), resolved: daysAgoIso(4),
      history: [
        ['SUBMITTED', 'Reported', 'Submitted via citizen portal.', 'Sneha Patil', 'report', 18],
        ['RESOLVED', 'Curbing Reset', 'Completed by Deccan Civil Builders.', 'Deccan Civil Builders', 'repair', 5],
        ['VERIFIED', 'Verified Closed', 'Approved after photo review.', 'Vikramaditya Rao', 'verification', 4],
      ],
    },
    {
      id: 'CIV-1055',
      title: 'Streetlight Outage near Manipal Hospital Access',
      category: 'Damaged Streetlights',
      lat: 12.9610, lng: 77.6472,
      loc: 'HAL Old Airport Road near Manipal Hospital',
      addr: 'Old Airport Road, East Ward, Bengaluru',
      wardId: 'ward-east',
      severity: 'HIGH', confidence: 0.93, priorityScore: 79, priorityLevel: 'HIGH',
      explanation: 'Dark ambulance/visitor crossing 210m from Manipal Hospital emergency gate.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 19, maxScore: 25, detail: 'HIGH dark crossing' },
        { key: 'reports', label: 'Affected / Reports', score: 9, maxScore: 15, detail: '9 reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 12, maxScore: 12, detail: '210m from Manipal Hospital' },
        { key: 'school', label: 'School Proximity', score: 2, maxScore: 8, detail: 'Hospital zone' },
        { key: 'emergency', label: 'Emergency Corridor', score: 11, maxScore: 12, detail: 'Emergency access lane' },
        { key: 'weather', label: 'Weather Impact', score: 6, maxScore: 10, detail: 'Storm branch damage' },
        { key: 'age', label: 'Time Unresolved', score: 7, maxScore: 10, detail: '7 days pending' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 3, maxScore: 8, detail: 'Storm impact' },
      ],
      status: 'WORK_SCHEDULED', reports: 9, deptId: 'dept-elec', ctrId: 'ctr-lumen',
      officer: 'Er. Anil Deshmukh', clusterId: null,
      isRepeat: 0, prevRepair: null, warrantyFlag: 0, escalation: 2,
      sla: daysAgoIso(1), citizenId: 'usr-citizen-2', citizenName: 'Priya Nair',
      desc: 'Pole #ST-442 luminaire knocked out due to storm branch impact near emergency gate.',
      action: 'Replace arm bracket and install 120W LED fixture.',
      risks: ['Ambulance & visitor visibility hazard'],
      damage: ['Bent bracket', 'Broken diffuser'],
      images: ['https://images.unsplash.com/photo-1509114397022-ed747cca3f65?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: null,
      affected: {
        estimatedAffectedMin: 5500, estimatedAffectedMax: 9500, midpoint: 7500, confidence: 'Medium',
        methodology: 'Hospital emergency visitor exposure estimate.',
        factors: ['Manipal Hospital 210m', '9 reports'],
        uncertaintyNote: 'Modeled estimate.',
      },
      scheduled: daysFromNowIso(1), created: daysAgoIso(7), updated: daysAgoIso(1), resolved: null,
      history: [
        ['SUBMITTED', 'Reported', 'Hospital security & citizens logged incident.', 'Priya Nair', 'report', 7],
        ['WORK_SCHEDULED', 'Scheduled Replacement', 'LumenGrid scheduled for tomorrow 06:00 AM.', 'Er. Anil Deshmukh', 'assignment', 1],
      ],
    },
    // New categories covering all 10 required CivicSense categories!
    {
      id: 'CIV-1102',
      title: 'Open Manhole Missing Cover near Metro Gate',
      category: 'Open Manholes',
      lat: 12.9729, lng: 77.5906,
      loc: 'Cubbon Park Metro Exit / Kasturba Rd',
      addr: 'Kasturba Road near St. Martha Hospital, Central Ward, Bengaluru',
      wardId: 'ward-central',
      severity: 'CRITICAL', confidence: 0.96, priorityScore: 92, priorityLevel: 'CRITICAL',
      explanation: 'Immediate fatal fall hazard 160m from St. Martha\'s Hospital in heavy rainfall.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 25, maxScore: 25, detail: 'CRITICAL open manhole hazard' },
        { key: 'reports', label: 'Affected / Reports', score: 10, maxScore: 15, detail: '10 urgent reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 12, maxScore: 12, detail: '165m from St. Martha\'s Hospital' },
        { key: 'school', label: 'School Proximity', score: 4, maxScore: 8, detail: 'Pedestrian metro exit' },
        { key: 'emergency', label: 'Emergency Corridor', score: 11, maxScore: 12, detail: 'Adjacent emergency corridor' },
        { key: 'weather', label: 'Weather Impact', score: 10, maxScore: 10, detail: 'Hidden under heavy rain runoff' },
        { key: 'age', label: 'Time Unresolved', score: 6, maxScore: 10, detail: '2 days pending (overdue)' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 4, maxScore: 8, detail: 'Cast-iron lid dislodged' },
      ],
      status: 'ASSIGNED', reports: 10, deptId: 'dept-drain', ctrId: 'ctr-metro',
      officer: 'Er. Meena Iyer', clusterId: null,
      isRepeat: 0, prevRepair: null, warrantyFlag: 0, escalation: 3,
      sla: daysAgoIso(1), citizenId: 'usr-citizen-1', citizenName: 'Aarav Sharma',
      desc: 'Missing heavy-duty manhole cover right on the pedestrian crossing near metro exit; submerged visibility during rain.',
      action: 'Immediately barricade site and replace with locking SFRC ductile iron cover.',
      risks: ['Severe fall & injury hazard', 'Vehicle wheel entrapment'],
      damage: ['Missing manhole lid', 'Chipped rim'],
      images: ['https://images.unsplash.com/photo-1541888946425-d0fbb186a5b7?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: {
        suspectedCause: 'Heavy hydraulic backpressure dislodging unlocked lid during cloudburst',
        status: 'Suspected',
        confidence: 0.77,
        supportingComplaintIds: ['CIV-1102', 'CIV-1042'],
        suggestedInspection: 'Inspect chamber rim locking lugs and upstream surge flow.',
        preventiveRecommendation: 'Retrofit bolted ductile iron covers along hospital corridor.',
      },
      affected: {
        estimatedAffectedMin: 12000, estimatedAffectedMax: 19000, midpoint: 15500, confidence: 'Medium',
        methodology: 'Metro exit footfall + hospital proximity.',
        factors: ['10 urgent reports', 'Metro exit pedestrian zone'],
        uncertaintyNote: 'Modeled estimate.',
      },
      scheduled: daysFromNowIso(0), created: daysAgoIso(2), updated: daysAgoIso(0), resolved: null,
      history: [
        ['SUBMITTED', 'Urgent Citizen Report', 'Logged with GPS lock near Kasturba Rd.', 'Aarav Sharma', 'report', 2],
        ['ASSIGNED', 'Emergency Barricade Ordered', 'Dispatched to MetroDrain emergency unit.', 'Er. Meena Iyer', 'assignment', 1],
      ],
    },
    {
      id: 'CIV-1104',
      title: 'Overflowing Garbage Dump near School Bus Stop',
      category: 'Garbage Accumulation',
      lat: 12.9746, lng: 77.6442,
      loc: '12th Main Indiranagar Black Spot',
      addr: '12th Main HAL 2nd Stage, East Ward, Bengaluru',
      wardId: 'ward-east',
      severity: 'HIGH', confidence: 0.90, priorityScore: 71, priorityLevel: 'HIGH',
      explanation: 'Garbage black spot 90m from National Public School causing hygiene hazard & drain clogging.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 17, maxScore: 25, detail: 'HIGH sanitation & odor hazard' },
        { key: 'reports', label: 'Affected / Reports', score: 8, maxScore: 15, detail: '7 reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 2, maxScore: 12, detail: '1.8km away' },
        { key: 'school', label: 'School Proximity', score: 8, maxScore: 8, detail: '90m from NPS Indiranagar' },
        { key: 'emergency', label: 'Emergency Corridor', score: 5, maxScore: 12, detail: 'Collector road' },
        { key: 'weather', label: 'Weather Impact', score: 8, maxScore: 10, detail: 'Rain washes debris into drains' },
        { key: 'age', label: 'Time Unresolved', score: 6, maxScore: 10, detail: '3 days pending' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 6, maxScore: 8, detail: 'Recurring black spot' },
      ],
      status: 'SUBMITTED', reports: 7, deptId: 'dept-waste', ctrId: 'ctr-green',
      officer: 'Dr. Kavita Rao', clusterId: null,
      isRepeat: 1, prevRepair: null, warrantyFlag: 0, escalation: 1,
      sla: daysFromNowIso(0.5), citizenId: 'usr-citizen-2', citizenName: 'Priya Nair',
      desc: 'Uncollected mixed waste spilling across footpath beside school bus pickup point.',
      action: 'Clear dump with compactor tipper and install monitored twin-bin station.',
      risks: ['Disease vector risk near children', 'Drain clogging downhill'],
      damage: ['Overflowing waste heap'],
      images: ['https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: {
        suspectedCause: 'Irregular morning auto-tipper pickup schedule',
        status: 'Suspected',
        confidence: 0.85,
        supportingComplaintIds: ['CIV-1104', 'CIV-812'],
        suggestedInspection: 'Audit GPS log of SWM ward route #E-04.',
        preventiveRecommendation: 'Shift pickup slot to 06:30 AM prior to school arrival.',
      },
      affected: {
        estimatedAffectedMin: 2400, estimatedAffectedMax: 4200, midpoint: 3300, confidence: 'Medium',
        methodology: 'School population + residential density.',
        factors: ['90m from school', '7 citizen reports'],
        uncertaintyNote: 'Modeled estimate.',
      },
      scheduled: null, created: daysAgoIso(3), updated: daysAgoIso(2), resolved: null,
      history: [
        ['SUBMITTED', 'Reported by Parent', 'Flagged recurring black spot near bus stop.', 'Priya Nair', 'report', 3],
      ],
    },
    {
      id: 'CIV-1110',
      title: 'Burst Water Supply Main on Malleswaram 8th Cross',
      category: 'Water Supply Problems',
      lat: 12.9990, lng: 77.5715,
      loc: 'Malleswaram 8th Cross Market',
      addr: '8th Cross Road, Malleswaram, West Ward, Bengaluru',
      wardId: 'ward-west',
      severity: 'HIGH', confidence: 0.92, priorityScore: 73, priorityLevel: 'HIGH',
      explanation: 'Active drinking water loss & pavement erosion across market stretch.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 19, maxScore: 25, detail: 'HIGH active pipeline burst' },
        { key: 'reports', label: 'Affected / Reports', score: 10, maxScore: 15, detail: '11 reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 3, maxScore: 12, detail: '1.6km away' },
        { key: 'school', label: 'School Proximity', score: 5, maxScore: 8, detail: 'Market pedestrian zone' },
        { key: 'emergency', label: 'Emergency Corridor', score: 7, maxScore: 12, detail: 'Main feeder road' },
        { key: 'weather', label: 'Weather Impact', score: 6, maxScore: 10, detail: 'Erodes adjacent road bed' },
        { key: 'age', label: 'Time Unresolved', score: 7, maxScore: 10, detail: '4 days pending' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 5, maxScore: 8, detail: 'Aging CI main pipe' },
      ],
      status: 'IN_PROGRESS', reports: 11, deptId: 'dept-water', ctrId: 'ctr-deccan',
      officer: 'Er. Prakash Gowda', clusterId: null,
      isRepeat: 0, prevRepair: null, warrantyFlag: 0, escalation: 2,
      sla: daysAgoIso(1), citizenId: 'usr-citizen-4', citizenName: 'Sneha Patil',
      desc: 'Continuous clean water gushing from cracked joint on 300mm cast-iron supply main, causing low pressure in 40 households.',
      action: 'Isolate sluice valve, replace cracked flange collar, pressure test, and restore road.',
      risks: ['Drinking water wastage', 'Contamination backflow risk', 'Roadbed erosion'],
      damage: ['Ruptured pipe joint', 'Soggy subgrade'],
      images: ['https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: {
        suspectedCause: 'Pressure surge & corrosion in 25-year-old cast-iron feeder line',
        status: 'Suspected',
        confidence: 0.76,
        supportingComplaintIds: ['CIV-1110'],
        suggestedInspection: 'Ultrasonic thickness survey across 50m stretch.',
        preventiveRecommendation: 'Schedule phased HDPE pipe replacement.',
      },
      affected: {
        estimatedAffectedMin: 3500, estimatedAffectedMax: 6000, midpoint: 4750, confidence: 'Medium',
        methodology: 'Household pressure zone + market footfall.',
        factors: ['40+ households low pressure', '11 reports'],
        uncertaintyNote: 'Modeled estimate.',
      },
      scheduled: daysAgoIso(0), created: daysAgoIso(4), updated: daysAgoIso(0), resolved: null,
      history: [
        ['SUBMITTED', 'Reported', 'Market vendor flagged continuous leak.', 'Sneha Patil', 'report', 4],
        ['IN_PROGRESS', 'Valve Isolated', 'Repair crew excavating flange joint.', 'Er. Prakash Gowda', 'repair', 0.5],
      ],
    },
    {
      id: 'CIV-1118',
      title: 'Damaged Bus Shelter Roof & Guardrail (Yeshwanthpur)',
      category: 'Public Property Damage',
      lat: 13.0235, lng: 77.5504,
      loc: 'Yeshwanthpur TTMC Approach Road',
      addr: 'Tumkur Road Service Lane, North Ward, Bengaluru',
      wardId: 'ward-north',
      severity: 'MEDIUM', confidence: 0.86, priorityScore: 49, priorityLevel: 'MEDIUM',
      explanation: 'Torn polycarbonate roof sheet creating sharp-edge commuter risk.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 13, maxScore: 25, detail: 'MEDIUM damaged shelter' },
        { key: 'reports', label: 'Affected / Reports', score: 5, maxScore: 15, detail: '4 reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 2, maxScore: 12, detail: '2.5km away' },
        { key: 'school', label: 'School Proximity', score: 3, maxScore: 8, detail: 'Transit hub' },
        { key: 'emergency', label: 'Emergency Corridor', score: 6, maxScore: 12, detail: 'Service road' },
        { key: 'weather', label: 'Weather Impact', score: 7, maxScore: 10, detail: 'No rain shelter for commuters' },
        { key: 'age', label: 'Time Unresolved', score: 5, maxScore: 10, detail: '6 days pending' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 2, maxScore: 8, detail: 'Low recurrence' },
      ],
      status: 'UNDER_REVIEW', reports: 4, deptId: 'dept-civic', ctrId: null,
      officer: 'Smt. Rekha Menon', clusterId: null,
      isRepeat: 0, prevRepair: null, warrantyFlag: 0, escalation: 1,
      sla: daysFromNowIso(2), citizenId: 'usr-citizen-4', citizenName: 'Sneha Patil',
      desc: 'Partially detached polycarbonate roof panel and bent steel guardrail at busy commuter bus stop.',
      action: 'Remove loose sheet immediately and weld reinforced canopy frame.',
      risks: ['Commuter rain exposure', 'Sharp metal edge injury risk'],
      damage: ['Loose canopy sheet', 'Bent guardrail'],
      images: ['https://images.unsplash.com/photo-1578991624414-276ef23a534f?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: null,
      affected: {
        estimatedAffectedMin: 1100, estimatedAffectedMax: 2200, midpoint: 1650, confidence: 'Low',
        methodology: 'Bus stop boarding proxy.',
        factors: ['4 reports'],
        uncertaintyNote: 'Modeled estimate.',
      },
      scheduled: null, created: daysAgoIso(6), updated: daysAgoIso(3), resolved: null,
      history: [
        ['SUBMITTED', 'Reported', 'Submitted via portal with photo.', 'Sneha Patil', 'report', 6],
        ['UNDER_REVIEW', 'Asset Logged', 'Civic Assets team reviewing fabrication quote.', 'Smt. Rekha Menon', 'status', 3],
      ],
    },
    {
      id: 'CIV-1125',
      title: 'Collapsed Tactile Footpath Slab near Vijayanagar',
      category: 'Broken Footpaths',
      lat: 12.9719, lng: 77.5305,
      loc: 'Vijayanagar Chord Road Footpath',
      addr: 'Chord Road West, West Ward, Bengaluru',
      wardId: 'ward-west',
      severity: 'MEDIUM', confidence: 0.91, priorityScore: 46, priorityLevel: 'MEDIUM',
      explanation: 'Uneven sidewalk forcing pedestrians onto traffic lane.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 13, maxScore: 25, detail: 'MEDIUM slab collapse' },
        { key: 'reports', label: 'Affected / Reports', score: 4, maxScore: 15, detail: '3 reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 3, maxScore: 12, detail: '2km away' },
        { key: 'school', label: 'School Proximity', score: 3, maxScore: 8, detail: 'Residential route' },
        { key: 'emergency', label: 'Emergency Corridor', score: 5, maxScore: 12, detail: 'Chord road corridor' },
        { key: 'weather', label: 'Weather Impact', score: 4, maxScore: 10, detail: 'Minor slip risk when wet' },
        { key: 'age', label: 'Time Unresolved', score: 6, maxScore: 10, detail: '5 days pending' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 2, maxScore: 8, detail: 'Low recurrence' },
      ],
      status: 'WORK_SCHEDULED', reports: 3, deptId: 'dept-pwd', ctrId: 'ctr-deccan',
      officer: 'Er. Rajesh Kulkarni', clusterId: null,
      isRepeat: 0, prevRepair: null, warrantyFlag: 0, escalation: 1,
      sla: daysFromNowIso(2), citizenId: 'usr-citizen-4', citizenName: 'Sneha Patil',
      desc: 'Two precast concrete footpath slabs collapsed over cable duct trench.',
      action: 'Replace 2 reinforced footpath slabs and align tactile paving strips.',
      risks: ['Accessibility obstruction', 'Pedestrians stepping into roadway'],
      damage: ['Cracked slabs', 'Exposed trench'],
      images: ['https://images.unsplash.com/photo-1578991624414-276ef23a534f?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: null,
      affected: {
        estimatedAffectedMin: 800, estimatedAffectedMax: 1500, midpoint: 1150, confidence: 'Medium',
        methodology: 'West Ward density proxy.',
        factors: ['3 reports'],
        uncertaintyNote: 'Modeled estimate.',
      },
      scheduled: daysFromNowIso(3), created: daysAgoIso(5), updated: daysAgoIso(2), resolved: null,
      history: [
        ['SUBMITTED', 'Reported', 'Logged by accessibility advocate.', 'Sneha Patil', 'report', 5],
        ['WORK_SCHEDULED', 'Scheduled', 'Assigned to Deccan Civil for next week.', 'Er. Rajesh Kulkarni', 'assignment', 2],
      ],
    },
    {
      id: 'CIV-1130',
      title: 'Exposed Telecom Junction Cabinet (Other Infra)',
      category: 'Other Infrastructure Problems',
      lat: 13.0402, lng: 77.6192,
      loc: 'Nagawara Outer Ring Service Lane',
      addr: 'Nagawara Junction, North Ward, Bengaluru',
      wardId: 'ward-north',
      severity: 'LOW', confidence: 0.85, priorityScore: 31, priorityLevel: 'LOW',
      explanation: 'Leaning utility junction box on footpath shoulder.',
      breakdown: [
        { key: 'severity', label: 'Issue Severity', score: 7, maxScore: 25, detail: 'LOW leaning cabinet' },
        { key: 'reports', label: 'Affected / Reports', score: 3, maxScore: 15, detail: '2 reports' },
        { key: 'hospital', label: 'Hospital Proximity', score: 2, maxScore: 12, detail: '2.8km away' },
        { key: 'school', label: 'School Proximity', score: 2, maxScore: 8, detail: 'Commercial strip' },
        { key: 'emergency', label: 'Emergency Corridor', score: 4, maxScore: 12, detail: 'Service lane' },
        { key: 'weather', label: 'Weather Impact', score: 5, maxScore: 10, detail: 'Rain exposure on wires' },
        { key: 'age', label: 'Time Unresolved', score: 3, maxScore: 10, detail: '3 days pending' },
        { key: 'risk', label: 'Repeat-Failure Risk', score: 1, maxScore: 8, detail: 'Isolated incident' },
      ],
      status: 'AI_ANALYSED', reports: 2, deptId: 'dept-civic', ctrId: null,
      officer: 'Smt. Rekha Menon', clusterId: null,
      isRepeat: 0, prevRepair: null, warrantyFlag: 0, escalation: 1,
      sla: daysFromNowIso(7), citizenId: 'usr-citizen-1', citizenName: 'Aarav Sharma',
      desc: 'Unsecured metal utility junction cabinet tilted with door latch broken.',
      action: 'Notify utility owner to re-anchor plinth and secure door latch.',
      risks: ['Minor obstruction'],
      damage: ['Broken latch', 'Tilted plinth'],
      images: ['https://images.unsplash.com/photo-1509114397022-ed747cca3f65?auto=format&fit=crop&w=800&q=80'],
      afterImage: null, verConf: null, verStatus: null, verNotes: null,
      rootCause: null,
      affected: {
        estimatedAffectedMin: 250, estimatedAffectedMax: 600, midpoint: 425, confidence: 'Low',
        methodology: 'Low-impact footpath proxy.',
        factors: ['2 reports'],
        uncertaintyNote: 'Modeled estimate.',
      },
      scheduled: null, created: daysAgoIso(3), updated: daysAgoIso(3), resolved: null,
      history: [
        ['SUBMITTED', 'Reported', 'Submitted via portal.', 'Aarav Sharma', 'report', 3],
        ['AI_ANALYSED', 'Analysed', 'Routed to Civic Assets Department.', 'AI Vision Engine', 'ai', 3],
      ],
    },
  ];

  for (const c of seededComplaints) {
    insertComplaint.run(
      c.id, c.title, c.category, c.lat, c.lng, c.loc, c.addr, c.wardId,
      c.severity, c.confidence, c.priorityScore, c.priorityLevel, c.explanation, JSON.stringify(c.breakdown),
      c.status, c.reports, c.deptId, c.ctrId, c.officer, c.clusterId,
      c.isRepeat, c.prevRepair, c.warrantyFlag, c.escalation, c.sla,
      c.citizenId, c.citizenName, c.desc, c.action, JSON.stringify(c.risks), JSON.stringify(c.damage),
      JSON.stringify(c.images), c.afterImage, c.verConf, c.verStatus, c.verNotes,
      c.rootCause ? JSON.stringify(c.rootCause) : null,
      c.affected ? JSON.stringify(c.affected) : null,
      0, 'CITIZEN', 1, c.scheduled, c.created, c.updated, c.resolved
    );
    c.history.forEach((h, idx) => {
      insertHistory.run(
        `hist-${c.id}-${idx}`,
        c.id,
        h[0],
        h[1],
        h[2],
        h[3],
        h[4],
        daysAgoIso(Number(h[5]))
      );
    });
  }

  // 9. Work Orders (clustered & assigned)
  const insertWO = db.prepare(`
    INSERT INTO work_orders (id, cluster_id, title, category, ward_id, department_id, contractor_id, status, priority_score, complaint_ids_json, total_reports, scheduled_date, contractor_response, progress_percent, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertWO.run('WO-8841', 'CLU-MG-01', 'MG Road Pothole Cluster Rehabilitation', 'Potholes and Damaged Roads', 'ward-central', 'dept-pwd', 'ctr-apex', 'VERIFICATION_PENDING', 95, JSON.stringify(['CIV-1042']), 17, daysAgoIso(1), 'ACCEPTED', 95, daysAgoIso(18), daysAgoIso(0));
  insertWO.run('WO-8842', 'CLU-IND-02', 'Indiranagar 100ft Rd Drain Desilting', 'Drainage Problems', 'ward-east', 'dept-drain', 'ctr-metro', 'ASSIGNED', 89, JSON.stringify(['CIV-812']), 11, daysFromNowIso(1), 'PENDING', 15, daysAgoIso(12), daysAgoIso(1));
  insertWO.run('WO-8843', 'CLU-BEL-03', 'Bellandur Underpass Flood Dewatering', 'Waterlogging', 'ward-east', 'dept-flood', 'ctr-metro', 'IN_PROGRESS', 96, JSON.stringify(['CIV-409']), 24, daysAgoIso(0), 'ACCEPTED', 65, daysAgoIso(3), daysAgoIso(0));
  insertWO.run('WO-8844', 'CLU-SB-04', 'Silk Board Slip Road Structural Patch', 'Potholes and Damaged Roads', 'ward-south', 'dept-pwd', 'ctr-apex', 'IN_PROGRESS', 93, JSON.stringify(['CIV-1011']), 31, daysFromNowIso(1), 'ACCEPTED', 50, daysAgoIso(5), daysAgoIso(1));
  insertWO.run('WO-8845', 'CLU-WF-05', 'Whitefield Main Road Alligator Milling', 'Potholes and Damaged Roads', 'ward-east', 'dept-pwd', 'ctr-deccan', 'ASSIGNED', 78, JSON.stringify(['CIV-550']), 14, daysFromNowIso(2), 'PENDING', 0, daysAgoIso(2), daysAgoIso(2));
  insertWO.run('WO-8846', 'CLU-KOR-06', 'Koramangala LED Corridor Restore', 'Damaged Streetlights', 'ward-south', 'dept-elec', 'ctr-lumen', 'VERIFICATION_PENDING', 76, JSON.stringify(['CIV-331']), 8, daysAgoIso(1), 'ACCEPTED', 100, daysAgoIso(4), daysAgoIso(1));

  // 10. Repair Verifications
  const insertVer = db.prepare(`
    INSERT INTO repair_verifications (id, complaint_id, repair_id, status, ai_confidence, ai_summary, remaining_concerns_json, human_review_required, approved_by, approved_at, is_demo_mode, before_image, after_image, repair_notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertVer.run(
    'VER-1042', 'CIV-1042', null, 'AI_LIKELY_RESOLVED', 0.94,
    'Visible depression appears filled with hot-mix asphalt flush to surrounding pavement grade. Sub-base drainage inspection recommended before closing repeat-failure flag.',
    JSON.stringify(['Verify perimeter sealing edge against heavy rain seepage', 'Human official sign-off mandatory for warranty closure']),
    1, null, null, 1,
    'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1584467735871-8e85353a8413?auto=format&fit=crop&w=800&q=80',
    'Hot-mix asphalt compacted in 2 lifts by Apex RoadTech team.',
    daysAgoIso(0.2)
  );
  insertVer.run(
    'VER-331', 'CIV-331', 'REP-2026-03', 'AI_LIKELY_RESOLVED', 0.95,
    'Luminaire housing restored and junction box door secured cleanly. Nighttime lumen check recommended.',
    JSON.stringify(['Confirm dusk-to-dawn photocell auto-trigger']),
    1, null, null, 1,
    'https://images.unsplash.com/photo-1509114397022-ed747cca3f65?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1517420704952-d9f39e95b43e?auto=format&fit=crop&w=800&q=80',
    'Replaced 150W LED driver and IP65 junction seal.',
    daysAgoIso(1)
  );
  insertVer.run(
    'VER-611', 'CIV-611', 'REP-2026-01', 'VERIFIED_APPROVED', 0.98,
    'Surface fully restored and approved by municipal inspecting officer.',
    JSON.stringify([]),
    0, 'Vikramaditya Rao (IAS)', daysAgoIso(3), 1,
    'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1584467735871-8e85353a8413?auto=format&fit=crop&w=800&q=80',
    'Cold-mix patch flush with road level.',
    daysAgoIso(4)
  );

  // 11. Notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (id, user_id, role_target, complaint_id, title, message, type, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertNotif.run('ntf-1', 'usr-citizen-1', 'CITIZEN', 'CIV-1042', 'Repair Awaiting Verification', 'Apex RoadTech uploaded completion evidence for MG Road Pothole (#CIV-1042). Official verification is pending.', 'verification', 0, daysAgoIso(0.2));
  insertNotif.run('ntf-2', 'usr-citizen-1', 'CITIZEN', 'CIV-1102', 'Department Assigned', 'Open Manhole (#CIV-1102) has been assigned to Stormwater & Drainage Board with Emergency Priority.', 'assignment', 0, daysAgoIso(1));
  insertNotif.run('ntf-3', 'usr-citizen-3', 'CITIZEN', 'CIV-611', 'Complaint Verified (+50 Credits)', 'Your report #CIV-611 (HSR Layout Pothole) was verified repaired! You earned 50 Civic Credits.', 'credit', 1, daysAgoIso(3));
  insertNotif.run('ntf-4', 'usr-authority-1', 'AUTHORITY', 'CIV-1042', 'Warranty Breach Flagged', 'MG Road Pothole (#CIV-1042) recurred within warranty period of Deccan Civil repair REP-2025-88.', 'escalation', 0, daysAgoIso(6));
  insertNotif.run('ntf-5', 'usr-authority-1', 'AUTHORITY', 'CIV-409', 'Heavy Rain Alert Triggered', 'Active rainfall (18.4 mm/hr) elevated East & South Ward flood risks.', 'alert', 0, daysAgoIso(0.5));
  insertNotif.run('ntf-6', 'usr-contractor-1', 'CONTRACTOR', 'CIV-1011', 'Active Work Order SLA', 'Silk Board Slip Road (#CIV-1011) is overdue — upload progress update and completion evidence.', 'assignment', 0, daysAgoIso(0.8));

  // 12. Civic Credits Ledger
  const insertCredit = db.prepare(`
    INSERT INTO civic_credits_ledger (id, user_id, complaint_id, points, reason, badge_unlocked, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertCredit.run('crd-1', 'usr-citizen-1', 'CIV-1042', 100, 'Verified Critical infrastructure report near hospital', 'First Responder', daysAgoIso(22));
  insertCredit.run('crd-2', 'usr-citizen-1', 'CIV-890', 75, 'Helpful photo & GPS documentation for drain block', 'Verified Reporter', daysAgoIso(8));
  insertCredit.run('crd-3', 'usr-citizen-1', 'CIV-1102', 120, 'Emergency hazard report preventing pedestrian injury', 'Monsoon Sentinel', daysAgoIso(2));
  insertCredit.run('crd-4', 'usr-citizen-1', null, 125, 'Community participation & corroboration milestone', null, daysAgoIso(1));
  insertCredit.run('crd-5', 'usr-citizen-2', 'CIV-409', 160, 'Early monsoon waterlogging alert corroboration', 'Verified Reporter', daysAgoIso(3));
  insertCredit.run('crd-6', 'usr-citizen-2', 'CIV-1104', 150, 'School zone sanitation hazard report', 'Community Voice', daysAgoIso(2));
  insertCredit.run('crd-7', 'usr-citizen-3', 'CIV-611', 150, 'Verified resolved pothole report (+bonus)', 'Pothole Hunter', daysAgoIso(3));
  insertCredit.run('crd-8', 'usr-citizen-3', 'CIV-1011', 115, 'Cluster initiator for Silk Board junction crater', 'First Responder', daysAgoIso(6));
  insertCredit.run('crd-9', 'usr-citizen-4', 'CIV-993', 180, 'Verified footpath repair report', 'Civic Ally', daysAgoIso(4));

  // 13. Simulated Municipal Budgets (clearly labeled simulated)
  const insertBudget = db.prepare(`
    INSERT INTO budgets (id, fiscal_year, department_id, ward_id, project_name, allocated_inr, utilized_inr, category, status, is_simulated)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const budgets = [
    ['bdg-1', 'FY 2026-27', 'dept-pwd', 'ward-central', 'CBD Arterial Road Resurfacing', 45000000, 31200000, 'Roads', 'ON_TRACK', 1],
    ['bdg-2', 'FY 2026-27', 'dept-drain', 'ward-east', 'East Ward Stormwater Box Culverts', 38000000, 29800000, 'Drainage', 'HIGH_UTILIZATION', 1],
    ['bdg-3', 'FY 2026-27', 'dept-flood', 'ward-south', 'Silk Board & Bellandur Pump Automation', 26000000, 17400000, 'Flood Control', 'ON_TRACK', 1],
    ['bdg-4', 'FY 2026-27', 'dept-elec', 'ward-north', 'Smart LED Corridor Retrofit Phase II', 19000000, 12800000, 'Streetlights', 'ON_TRACK', 1],
    ['bdg-5', 'FY 2026-27', 'dept-waste', 'ward-east', 'Zero Black-Spot Twin Bin & Fleet', 14500000, 9600000, 'Sanitation', 'ON_TRACK', 1],
    ['bdg-6', 'FY 2026-27', 'dept-water', 'ward-west', 'Malleswaram Cast-Iron Pipe Renewal', 29000000, 18900000, 'Water Supply', 'ON_TRACK', 1],
    ['bdg-7', 'FY 2026-27', 'dept-civic', 'ward-west', 'Accessible Footpath & Tactile Upgrades', 16000000, 8400000, 'Footpaths', 'UNDER_UTILIZED', 1],
    ['bdg-8', 'FY 2026-27', 'dept-pwd', 'ward-south', 'Preventive Pothole Sealing Reserve', 22000000, 15600000, 'Roads', 'ON_TRACK', 1],
  ];
  for (const b of budgets) insertBudget.run(...b);

  // 14. Maintenance Calendar Schedules
  const insertSched = db.prepare(`
    INSERT INTO maintenance_schedules (id, title, type, ward_id, department_id, contractor_id, complaint_id, scheduled_date, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const schedules = [
    ['sch-1', 'MG Road Sub-Base Drainage Inspection', 'INSPECTION', 'ward-central', 'dept-drain', 'ctr-metro', 'CIV-1042', daysFromNowIso(1), 'SCHEDULED', 'Verify seepage beneath recently patched pothole.'],
    ['sch-2', 'Manipal Hospital LED Replacement', 'REPAIR_DEADLINE', 'ward-east', 'dept-elec', 'ctr-lumen', 'CIV-1055', daysFromNowIso(1), 'SCHEDULED', '06:00 AM crew slot to avoid ambulance disruption.'],
    ['sch-3', 'Indiranagar 100ft Rd Desilting Drive', 'PREVENTIVE_MAINTENANCE', 'ward-east', 'dept-drain', 'ctr-metro', 'CIV-812', daysFromNowIso(2), 'SCHEDULED', 'Pre-monsoon high-pressure jetting cycle.'],
    ['sch-4', 'Whitefield Main Road Milling & Overlay', 'CONTRACTOR_WORK', 'ward-east', 'dept-pwd', 'ctr-deccan', 'CIV-550', daysFromNowIso(3), 'PENDING_ACCEPTANCE', 'Night shift lane closure approved.'],
    ['sch-5', 'Vijayanagar Tactile Footpath Slab Fix', 'CONTRACTOR_WORK', 'ward-west', 'dept-pwd', 'ctr-deccan', 'CIV-1125', daysFromNowIso(4), 'SCHEDULED', 'Replace 2 cracked precast slabs.'],
    ['sch-6', 'Pre-Monsoon Pump Load Testing (Bellandur)', 'PREVENTIVE_MAINTENANCE', 'ward-east', 'dept-flood', 'ctr-metro', 'CIV-409', daysFromNowIso(7), 'SCHEDULED', 'Test diesel backup & float sensors.'],
    ['sch-7', 'Warranty Audit: Bellandur Culvert', 'WARRANTY_EXPIRATION', 'ward-east', 'dept-drain', 'ctr-metro', 'CIV-409', daysFromNowIso(14), 'UPCOMING', 'Review breached warranty claim WAR-2025-91.'],
    ['sch-8', 'North Ward Highway Lamp Preventive Audit', 'INSPECTION', 'ward-north', 'dept-elec', 'ctr-lumen', 'CIV-724', daysFromNowIso(9), 'SCHEDULED', 'Thermal scan of high-mast ballasts.'],
  ];
  for (const s of schedules) insertSched.run(...s);

  // 15. Social & Public News Signals (clearly labeled sample/manual — no private scraping)
  const insertSignal = db.prepare(`
    INSERT INTO social_signals (id, source, source_label, raw_text, category, location_text, ward_id, latitude, longitude, confidence, status, reported_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertSignal.run('sig-1', 'NEWS_FEED', 'Local Civic Bulletin (Sample)', 'Commuters report severe ankle-deep waterlogging near Silk Board bus stop after 40-minute evening downpour.', 'Waterlogging', 'Silk Board Junction', 'ward-south', 12.9172, 77.6228, 0.88, 'CORROBORATED', daysAgoIso(1));
  insertSignal.run('sig-2', 'CITIZEN_TIP', 'Manual Public Submission', 'Multiple two-wheelers skidding on loose gravel and broken asphalt outside ITPL Gate 1.', 'Potholes and Damaged Roads', 'Whitefield Main Road', 'ward-east', 12.9698, 77.7499, 0.84, 'CORROBORATED', daysAgoIso(2));
  insertSignal.run('sig-3', 'NEWS_FEED', 'City Traffic Advisory (Sample)', 'Stormwater manhole overflow causing single-lane closure on Residency Road approaching St. Martha Hospital.', 'Drainage Problems', 'Residency Road', 'ward-central', 12.9718, 77.5960, 0.82, 'PENDING_REVIEW', daysAgoIso(0.5));
  insertSignal.run('sig-4', 'PUBLIC_PORTAL', 'Resident Forum Digest (Sample)', 'Recurring garbage accumulation reported behind Yeshwanthpur railway overbridge.', 'Garbage Accumulation', 'Yeshwanthpur Approach', 'ward-north', 13.0238, 77.5512, 0.77, 'PENDING_REVIEW', daysAgoIso(1.5));

  // 16. Initial Audit Log
  db.prepare(`
    INSERT INTO audit_logs (id, user_id, user_role, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run('aud-init', 'system', 'AUTHORITY', 'SEED_DEMO_DATA', 'DATABASE', 'civicsense.db', 'Initialized CivicSense Bengaluru demo dataset with 5 wards, 17 complaints, 8 assets clusters, budgets, warranties, and weather scenarios.', new Date().toISOString());
}
