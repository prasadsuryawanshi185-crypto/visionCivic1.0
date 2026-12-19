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

// Keep legacy IssueType alias compatible with existing CivicAI code
export type IssueType =
  | IssueCategory
  | 'Pothole'
  | 'Damaged Road'
  | 'Broken Streetlight'
  | 'Overflowing Drain'
  | 'Other';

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
  // Legacy compatibility
  | 'PENDING';

export type PriorityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type RiskCategory = 'Low' | 'Medium' | 'High' | 'Critical';

export type WeatherScenario = 'NORMAL' | 'HEAVY_RAIN' | 'MONSOON_ALERT' | 'HEATWAVE' | 'WINTER_FOG';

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

export interface AIAnalysisResult {
  issueType: IssueCategory;
  confidence: number;
  severity: IssueSeverity;
  title: string;
  description: string;
  visibleDamage: string[];
  department: string;
  recommendedAction: string;
  riskFactors: string[];
  riskScore: number;
  isDemoMode: boolean;
  provider: 'gemini-vision' | 'demo-fallback';
}

export interface PriorityBreakdownComponent {
  key: string;
  label: string;
  score: number;
  maxScore: number;
  detail: string;
}

export interface PriorityCalculationResult {
  priorityScore: number;
  priorityLevel: PriorityLevel;
  explanation: string;
  confidence: number;
  confidenceLevel: 'Low' | 'Medium' | 'High';
  confidenceNote: string;
  breakdown: PriorityBreakdownComponent[];
  nearbyAssets: { name: string; type: string; distanceMeters: number }[];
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

export interface IssueTimelineEvent {
  id?: string;
  date: string;
  label: string;
  description: string;
  status?: string;
  actor?: string;
  type?: 'report' | 'ai' | 'assignment' | 'repair' | 'verification' | 'escalation' | 'status';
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
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  scheduledDate?: string;
  timeline: IssueTimelineEvent[];
}

export interface Ward {
  id: string;
  name: string;
  zoneLabel: string;
  centerLat: number;
  centerLng: number;
  populationDensityPerKm2: number;
  floodVulnerability: number; // 0-100
  description: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  headOfficer: string;
  contactEmail: string;
  slaHoursCritical: number;
  slaHoursHigh: number;
  slaHoursMedium: number;
  slaHoursLow: number;
}

export interface Contractor {
  id: string;
  name: string;
  specialty: string;
  licenseNo: string;
  contactPhone: string;
  contactEmail: string;
  activeSince: string;
  ratingBase: number;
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
    mostAffectedZone: {
      name: string;
      healthScore: number;
      criticalCount: number;
    };
  };
  analytics: {
    byCategory: { name: string; count: number }[];
    bySeverity: { name: string; count: number; color: string }[];
    byStatus: { name: string; count: number }[];
    resolutionTrend: { month: string; resolved: number; reported: number }[];
  };
  dataLabel: string;
}
