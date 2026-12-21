import { GeminiReportAnalysisAdapter } from '@/features/ai-analysis/infrastructure/GeminiReportAnalysisAdapter';
import { getEstimatedSla } from '@/features/ai-analysis/domain/deterministic-triage';
import { WardHotspotRadar } from '@/features/duplicate-detection/application/WardHotspotRadar';
import { escalatePriorityForWardHotspot } from '@/features/duplicate-detection/domain/ward-hotspot';
import { StructuredAnalysisOutput } from '@/shared/application/ports/ReportAnalysisProvider';
import { IssueCategory } from '@/shared/domain/types';
import { err, ok, Result } from '@/shared/domain/Result';

export type TriageReportPreview = Pick<
  StructuredAnalysisOutput,
  | 'recommendedDepartment'
  | 'wardOrLocality'
  | 'landmark'
  | 'defectDescription'
  | 'reportedDuration'
  | 'priorityCode'
  | 'estimatedSla'
  | 'bilingualSummary'
  | 'repeatReportCount'
  | 'communityImpactEscalated'
> & { hotspotCheckAvailable: boolean };

export class TriageReportPreviewUseCase {
  constructor(
    private readonly aiAdapter = new GeminiReportAnalysisAdapter(),
    private readonly hotspotRadar = new WardHotspotRadar()
  ) {}

  async execute(input: {
    description: string;
    locationText: string;
    citizenCategory?: IssueCategory;
  }): Promise<Result<TriageReportPreview>> {
    try {
      const analysis = await this.aiAdapter.analyzeReport(
        input.description,
        input.locationText,
        input.citizenCategory
      );
      let repeatReportCount = 0;
      let hotspotCheckAvailable = true;
      try {
        const hotspot = await this.hotspotRadar.analyze({
          category: analysis.category,
          description: input.description,
          locationText: input.locationText,
          wardOrLocality: analysis.wardOrLocality,
          landmark: analysis.landmark,
        });
        repeatReportCount = hotspot.repeatReportCount;
      } catch (radarError) {
        hotspotCheckAvailable = false;
        console.warn('Ward hotspot preview evaluation warning:', radarError);
      }
      const escalation = escalatePriorityForWardHotspot(analysis.priorityCode, repeatReportCount);

      return ok({
        recommendedDepartment: analysis.recommendedDepartment,
        wardOrLocality: analysis.wardOrLocality,
        landmark: analysis.landmark,
        defectDescription: analysis.defectDescription,
        reportedDuration: analysis.reportedDuration,
        priorityCode: escalation.priorityCode,
        estimatedSla: getEstimatedSla(escalation.priorityCode),
        bilingualSummary: analysis.bilingualSummary,
        repeatReportCount,
        communityImpactEscalated: escalation.communityImpactEscalated,
        hotspotCheckAvailable,
      });
    } catch (error: unknown) {
      return err(
        error instanceof Error ? error : new Error('Unable to triage this grievance right now.')
      );
    }
  }
}
