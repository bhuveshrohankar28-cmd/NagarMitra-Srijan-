import {
  BilingualSummary,
  IssueCategory,
  MunicipalDepartment,
  PriorityCode,
  SeverityLevel,
} from '@/shared/domain/types';

export interface StructuredAnalysisOutput {
  category: IssueCategory;
  categoryConfidence: number;
  summary: string;
  severityLevel: SeverityLevel;
  severityScore: number;
  severityRationale: string;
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
  actionableResolutionSteps?: string[];
  visualAnalysis?: string;
  uncertainties?: string[];
  provider: string;
  model: string;
  promptVersion: string;
}

export interface ReportAnalysisProvider {
  analyzeReport(
    description: string,
    locationText: string,
    citizenCategory?: IssueCategory,
    evidenceUrl?: string
  ): Promise<StructuredAnalysisOutput>;

  generateEmbedding(text: string): Promise<number[]>;
}

