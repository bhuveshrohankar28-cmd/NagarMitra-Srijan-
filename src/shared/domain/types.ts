export type IssueCategory =
  | 'pothole'
  | 'broken_streetlight'
  | 'water_leak'
  | 'illegal_dumping'
  | 'other';

export type SeverityLevel = 'low' | 'medium' | 'high' | 'critical';

export const MUNICIPAL_DEPARTMENTS = [
  'Solid Waste Management',
  'Water Supply & Sewerage',
  'Roads & Infrastructure',
  'Electrical & Lighting',
  'Public Health & Sanitation',
] as const;

export type MunicipalDepartment = (typeof MUNICIPAL_DEPARTMENTS)[number];
export type PriorityCode = 'P1' | 'P2' | 'P3';

export interface BilingualSummary {
  en: string;
  local: string;
}

export interface TriageEntityFields {
  wardOrLocality: string;
  landmark: string;
  defectDescription: string;
  reportedDuration: string;
}

export type ReportStatus =
  | 'submitted'
  | 'under_review'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'rejected';

export type AnalysisStatus = 'pending' | 'completed' | 'fallback' | 'failed';

export type NoteVisibility = 'public' | 'internal';

export type DuplicateStatus = 'suggested' | 'confirmed' | 'rejected';

export interface CitizenContactInput {
  name?: string;
  email?: string;
  phone?: string;
  consentToContact: boolean;
}

export interface ReportSubmissionInput {
  description: string;
  citizenCategory?: IssueCategory;
  locationText: string;
  latitude?: number;
  longitude?: number;
  contact?: CitizenContactInput;
}

export interface PublicStatusTimelineItem {
  status: ReportStatus;
  fromStatus?: ReportStatus | null;
  note: string | null;
  timestamp: string;
  isProgressNote?: boolean;
}

export interface PublicReportDTO {
  trackingCode: string;
  category: IssueCategory;
  description: string;
  summary: string;
  status: ReportStatus;
  severityLevel: SeverityLevel;
  severityScore: number;
  severityRationale: string | null;
  locationText: string;
  recommendedDepartment: MunicipalDepartment;
  wardOrLocality: string;
  landmark: string;
  defectDescription: string;
  reportedDuration: string;
  priorityCode: PriorityCode;
  estimatedSla: string;
  bilingualSummary: BilingualSummary;
  repeatReportCount: number;
  communityImpactEscalated: boolean;
  hotspotCheckAvailable: boolean;
  assignedDepartmentName: string | null;
  submittedAt: string;
  updatedAt: string;
  publicTimeline: PublicStatusTimelineItem[];
}
