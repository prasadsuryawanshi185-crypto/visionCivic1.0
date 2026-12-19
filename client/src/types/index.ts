export type UserRole = 'CITIZEN' | 'AUTHORITY' | 'CONTRACTOR' | 'PUBLIC';

export type IssueCategory =
  | 'Potholes and Damaged Roads'
  | 'Garbage Accumulation'
  | 'Waterlogging'
  | 'Drainage Problems'
  | 'Damaged Streetlights'
  | 'Water Supply Problems'
  | 'Broken Footpaths'
  | 'Public Property Damage'
  | 'Open Manholes'
  | 'Other Infrastructure Problems';

export const ISSUE_CATEGORIES: IssueCategory[] = [
  'Potholes and Damaged Roads',
  'Garbage Accumulation',
  'Waterlogging',
  'Drainage Problems',
  'Damaged Streetlights',
  'Water Supply Problems',
  'Broken Footpaths',
  'Public Property Damage',
  'Open Manholes',
  'Other Infrastructure Problems',
];

export type IssueSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type IssueStatus =
  | 'SUBMITTED'
  | 'AI_ANALYSED'
  | 'UNDER_REVIEW'
  | 'ASSIGNED'
  | 'WORK_SCHEDULED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'VERIFICATION_PENDING'
  | 'VERIFIED'
  | 'REOPENED'
  | 'REJECTED'
  | 'PENDING';

export type PriorityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  wardId?: string;
  departmentId?: string;
  contractorId?: string;
  phone?: string;
  civicCredits: number;
  badges: string[];
  preferredLanguage: 'en' | 'hi' | 'mr';
  createdAt: string;
}

export interface PriorityBreakdownComponent {
  key: string;
  label: string;
  score: number;
  maxScore: number;
  detail: string;
}

export interface CitizenImpactEstimate {
  estimatedAffectedMin: number;
  estimatedAffectedMax: number;
  midpoint: number;
  confidence: 'Low' | 'Medium' | 'High';
  methodology: string;
  factors: string[];
  uncertaintyNote: string;
}

export interface RootCauseInfo {
  suspectedCause: string;
  status: 'Suspected' | 'Confirmed';
  confidence: number;
  supportingComplaintIds: string[];
  suggestedInspection: string;
  preventiveRecommendation: string;
}

export interface RepairVerificationInfo {
  id?: string;
  status: 'PENDING' | 'AI_LIKELY_RESOLVED' | 'AI_INCONCLUSIVE' | 'VERIFIED_APPROVED' | 'REJECTED_REOPEN';
  aiConfidence: number;
  aiSummary: string;
  remainingConcerns: string[];
  humanReviewRequired: boolean;
  approvedBy?: string;
  approvedAt?: string;
  isDemoMode: boolean;
  beforeImage?: string;
  afterImage?: string;
  repairNotes?: string;
}

export interface AIAnalysisResult {
  issueType: IssueCategory;
  title: string;
  confidence: number;
  severity: IssueSeverity;
  description: string;
  visibleDamage: string[];
  department: string;
  recommendedAction: string;
  riskFactors: string[];
  riskScore: number;
  isDemoMode: boolean;
  provider?: string;
  fallbackReason?: string | null;
  uploadedUrl?: string;
}

export interface IssueTimelineEvent {
  id?: string;
  date: string;
  status?: string;
  label: string;
  description: string;
  actor?: string;
  type?: 'report' | 'ai' | 'assignment' | 'repair' | 'verification' | 'escalation' | 'status';
}

export interface Issue {
  id: string;
  title: string;
  type: IssueCategory;
  category: IssueCategory;
  latitude: number;
  longitude: number;
  locationName: string;
  address: string;
  wardId: string;
  wardName: string;
  zone: string;
  severity: IssueSeverity;
  confidence: number;
  priorityScore: number;
  priorityLevel: PriorityLevel;
  priorityExplanation: string;
  priorityBreakdown: PriorityBreakdownComponent[];
  status: IssueStatus;
  reports: number;
  ageInDays: number;
  department: string;
  departmentId: string;
  contractorId?: string;
  contractorName?: string;
  assignedOfficer?: string;
  clusterId?: string;
  isRepeatFailure: boolean;
  previousRepairId?: string;
  warrantyFlag: boolean;
  escalationLevel: number;
  slaDeadline: string;
  isOverdue: boolean;
  citizenId?: string;
  citizenName?: string;
  description: string;
  recommendedAction: string;
  riskFactors: string[];
  visibleDamage: string[];
  image: string;
  images: string[];
  afterImage?: string;
  voiceTranscript?: string;
  language?: string;
  verificationConfidence?: number;
  verificationStatus?: string;
  verificationNotes?: string;
  verification?: RepairVerificationInfo;
  citizenImpact?: CitizenImpactEstimate;
  rootCause?: RootCauseInfo;
  nearbyAssets?: { name: string; type: string; distanceMeters: number }[];
  isDraft?: boolean;
  sourceType?: 'CITIZEN' | 'VEHICLE_CAM' | 'SOCIAL_SIGNAL' | 'DEMO';
  isDemo: boolean;
  scheduledDate?: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  timeline: IssueTimelineEvent[];
}

export interface Ward {
  id: string;
  name: string;
  zoneLabel: string;
  centerLat: number;
  centerLng: number;
  populationDensityPerKm2: number;
  floodVulnerability: number;
  description: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  head_officer: string;
  contact_email: string;
  sla_hours_critical: number;
  sla_hours_high: number;
  sla_hours_medium: number;
  sla_hours_low: number;
}

export interface Contractor {
  id: string;
  name: string;
  specialty: string;
  license_no: string;
  contact_phone: string;
  contact_email: string;
}

export interface InfrastructureAsset {
  id: string;
  name: string;
  type: 'HOSPITAL' | 'FIRE_STATION' | 'SCHOOL' | 'EMERGENCY_CORRIDOR' | 'DRAINAGE_HUB' | 'FLOOD_ZONE';
  wardId: string;
  latitude: number;
  longitude: number;
  importanceScore: number;
  radiusMeters?: number;
  details: string;
}

export interface WeatherData {
  id: string;
  scenario: string;
  temperatureC: number;
  rainfallMmHr: number;
  humidityPct: number;
  windKmh: number;
  conditionText: string;
  alertLevel: string;
  isLive: boolean;
  isActive?: boolean;
  recordedAt: string;
}

export interface DashboardStats {
  totalIssues: number;
  totalCitizenReports: number;
  criticalIssues: number;
  pendingIssues: number;
  resolvedIssues: number;
  verifiedIssues: number;
  inProgressIssues: number;
  overdueIssues: number;
  avgResolutionDays: number;
  duplicateReportsClustered: number;
  duplicateIncidentsSaved: number;
  repeatFailuresCount: number;
  infrastructureHealth: {
    overall: number;
    roads: number;
    streetlights: number;
    drainage: number;
    waterManagement: number;
    sanitation: number;
    mostAffectedZone: { name: string; healthScore: number; criticalCount: number };
  };
  analytics: {
    byCategory: { name: string; count: number }[];
    bySeverity: { name: string; count: number; color: string }[];
    byStatus: { name: string; count: number }[];
    resolutionTrend: { month: string; resolved: number; reported: number }[];
  };
  dataLabel: string;
}

export interface NotificationItem {
  id: string;
  complaintId: string | null;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export interface WorkOrder {
  id: string;
  clusterId: string;
  title: string;
  category: string;
  wardId: string;
  wardName: string;
  departmentId: string;
  departmentName: string;
  contractorId: string | null;
  contractorName: string | null;
  status: string;
  priorityScore: number;
  complaintIds: string[];
  totalReports: number;
  scheduledDate: string | null;
  contractorResponse: string;
  rejectionReason: string | null;
  progressPercent: number;
  createdAt: string;
  updatedAt: string;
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

export interface WarrantyRecord {
  id: string;
  repairId: string;
  complaintId: string;
  contractorId: string;
  contractorName: string;
  wardName: string;
  locationName: string;
  repairType: string;
  repairDate: string;
  startDate: string;
  endDate: string;
  status: string;
  breachComplaintId: string | null;
}

export interface BudgetItem {
  id: string;
  fiscalYear: string;
  departmentName: string;
  wardName: string;
  projectName: string;
  allocatedInr: number;
  utilizedInr: number;
  remainingInr: number;
  utilizationPct: number;
  category: string;
  status: string;
  isSimulated: boolean;
}
