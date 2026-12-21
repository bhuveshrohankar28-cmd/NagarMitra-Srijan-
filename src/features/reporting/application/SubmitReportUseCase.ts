import { GeminiReportAnalysisAdapter } from '@/features/ai-analysis/infrastructure/GeminiReportAnalysisAdapter';
import { WardHotspotRadar } from '@/features/duplicate-detection/application/WardHotspotRadar';
import { escalatePriorityForWardHotspot } from '@/features/duplicate-detection/domain/ward-hotspot';
import { generateTrackingCode } from '@/features/reporting/domain/generateTrackingCode';
import { resolveReportCoordinates } from '@/features/reporting/domain/vidarbha-coordinates';
import { CitizenReportFormInput } from '@/features/reporting/presentation/validationSchema';
import { err, ok, Result } from '@/shared/domain/Result';
import { createAdminClient } from '@/shared/infrastructure/supabase/admin';

export interface SubmitReportSuccessOutput {
  reportId: string;
  trackingCode: string;
  category: string;
  summary: string;
  severityLevel: string;
  suggestedDuplicatesCount: number;
}

export class SubmitReportUseCase {
  private aiAdapter: GeminiReportAnalysisAdapter;
  private hotspotRadar: WardHotspotRadar;

  constructor() {
    this.aiAdapter = new GeminiReportAnalysisAdapter();
    this.hotspotRadar = new WardHotspotRadar();
  }

  async execute(input: CitizenReportFormInput): Promise<Result<SubmitReportSuccessOutput>> {
    try {
      const coordinates = resolveReportCoordinates(
        input.latitude,
        input.longitude,
        input.locationText
      );
      if (!coordinates) {
        return err(new Error('Choose a map pin or enter a supported Vidarbha locality before submitting.'));
      }

      const trackingCode = generateTrackingCode();

      // 1. Execute AI Structured Analysis (with timeout & fallback guard)
      const aiAnalysis = await this.aiAdapter.analyzeReport(
        input.description,
        input.locationText,
        input.citizenCategory,
        input.evidenceUrl
      );

      const adminClient = createAdminClient();
      const submittedAt = new Date();
      let hotspot = { repeatReportCount: 0, duplicateMatches: [] as Awaited<ReturnType<WardHotspotRadar['analyze']>>['duplicateMatches'] };
      let hotspotCheckAvailable = true;
      try {
        hotspot = await this.hotspotRadar.analyze(
          {
            category: aiAnalysis.category,
            description: input.description,
            locationText: input.locationText,
            latitude: coordinates.latitude,
            longitude: coordinates.longitude,
            wardOrLocality: aiAnalysis.wardOrLocality,
            landmark: aiAnalysis.landmark,
          },
          submittedAt
        );
      } catch (radarError) {
        hotspotCheckAvailable = false;
        console.warn('Ward hotspot radar evaluation warning:', radarError);
      }
      const escalation = escalatePriorityForWardHotspot(
        aiAnalysis.priorityCode,
        hotspot.repeatReportCount
      );

      // 2. Execute Atomic Postgres Report Creation RPC Transaction
      const { data: reportId, error: rpcError } = await adminClient.rpc(
        'create_citizen_report_transaction',
        {
          p_tracking_code: trackingCode,
          p_description: input.description,
          p_citizen_category: input.citizenCategory || null,
          p_location_text: input.locationText,
          p_latitude: coordinates.latitude,
          p_longitude: coordinates.longitude,
          p_contact_name: input.contactName || null,
          p_contact_email: input.contactEmail || null,
          p_contact_phone: input.contactPhone || null,
          p_consent_contact: input.consentToContact || false,
          p_ai_summary: aiAnalysis.summary,
          p_ai_category: aiAnalysis.category,
          p_category_confidence: aiAnalysis.categoryConfidence,
          p_severity_level: aiAnalysis.severityLevel,
          p_severity_score: aiAnalysis.severityScore,
          p_severity_rationale: aiAnalysis.severityRationale,
          p_provider: aiAnalysis.provider,
          p_model: aiAnalysis.model,
          p_prompt_version: aiAnalysis.promptVersion,
          p_recommended_department: aiAnalysis.recommendedDepartment,
          p_ward_or_locality: aiAnalysis.wardOrLocality,
          p_landmark: aiAnalysis.landmark,
          p_defect_description: aiAnalysis.defectDescription,
          p_reported_duration: aiAnalysis.reportedDuration,
          p_priority_code: escalation.priorityCode,
          p_bilingual_summary: aiAnalysis.bilingualSummary,
          p_repeat_report_count: hotspot.repeatReportCount,
          p_community_impact_escalated: escalation.communityImpactEscalated,
          p_hotspot_check_available: hotspotCheckAvailable,
        }
      );

      if (rpcError || !reportId) {
        console.error('RPC Report Creation Error:', rpcError);
        return err(new Error(rpcError?.message || 'Failed to persist report in database.'));
      }

      // Persist evidence record if provided
      if (input.evidenceUrl) {
        await adminClient.from('report_evidence').insert({
          report_id: reportId as string,
          type: 'url',
          external_url: input.evidenceUrl,
          mime_type: 'image/jpeg',
        });
      }

      // 3. Persist multi-signal duplicate suggestions without suppressing the report.
      if (hotspot.duplicateMatches.length > 0) {
        const { error: duplicateLinkError } = await adminClient
          .from('report_duplicate_links')
          .insert(
            hotspot.duplicateMatches.map(({ report, score }) => ({
              report_id: reportId as string,
              candidate_report_id: report.id,
              similarity_score: score.similarityScore,
              semantic_score: score.semanticScore,
              distance_score: score.distanceScore,
              temporal_score: score.temporalScore,
              category_score: score.categoryScore,
              status: 'suggested',
            }))
          );
        if (duplicateLinkError) {
          console.warn('Duplicate link persistence warning:', duplicateLinkError);
        }
      }

      return ok({
        reportId: reportId as string,
        trackingCode,
        category: aiAnalysis.category,
        summary: aiAnalysis.summary,
        severityLevel: aiAnalysis.severityLevel,
        suggestedDuplicatesCount: hotspot.duplicateMatches.length,
      });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'An unexpected submission error occurred.';
      return err(new Error(message));
    }
  }
}
