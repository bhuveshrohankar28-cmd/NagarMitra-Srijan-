import { ReportAnalysisProvider } from "../../application/ports/report-analysis-provider";
import {
  ReportAnalysisInput,
  ReportAnalysisResult,
  ReportCategory,
} from "../../domain/report-analysis.types";
import { determineGrievanceTriage } from "../../domain/deterministic-triage";
import { sanitizeAnalysisSummary } from "../../domain/normalize-triage-fields";

export class FallbackReportAnalysisProvider implements ReportAnalysisProvider {
  readonly providerName = "deterministic-fallback";
  readonly modelName = "keyword-rules";

  async analyzeReport(input: ReportAnalysisInput): Promise<ReportAnalysisResult> {
    const triage = determineGrievanceTriage(input);
    const safeSummary = sanitizeAnalysisSummary(undefined, input, triage.bilingualSummary.en);

    return {
      category: triage.category.toUpperCase() as ReportCategory,
      categoryConfidence: 0.3,
      summary: safeSummary,
      severityLevel: triage.severityLevel.toUpperCase() as ReportAnalysisResult["severityLevel"],
      severityScore: triage.severityScore,
      severityRationale: triage.severityRationale,
      recommendedDepartment: triage.recommendedDepartment,
      wardOrLocality: triage.wardOrLocality,
      landmark: triage.landmark,
      defectDescription: triage.defectDescription,
      reportedDuration: triage.reportedDuration,
      priorityCode: triage.priorityCode,
      estimatedSla: triage.estimatedSla,
      bilingualSummary: triage.bilingualSummary,
      repeatReportCount: 0,
      communityImpactEscalated: false,
      safetyRisks: triage.priorityCode === "P1" ? [triage.severityRationale] : [],
      uncertainties: [
        "Automated AI provider analysis was unavailable. Government manual review is required.",
      ],
      needsManualReview: true,
    };
  }

}
