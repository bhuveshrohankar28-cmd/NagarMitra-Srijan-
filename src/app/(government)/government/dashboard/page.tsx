import { GovernmentCommandConsole, type GovernmentCommandReport } from '@/features/government-management/presentation/GovernmentCommandConsole';
import { GovernmentDashboardHeader } from '@/features/government-management/presentation/GovernmentDashboardHeader';
import { RealtimeDashboardListener } from '@/features/government-management/presentation/RealtimeDashboardListener';
import { createAdminClient } from '@/shared/infrastructure/supabase/admin';
import type { Metadata } from 'next';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Government GIS Command Console | NagarMitra',
  description: 'Live Vidarbha civic reports, ward hotspots, priority filters, and map-based dispatch.',
};

interface RawDashboardReport {
  id: string;
  tracking_code: string;
  description: string;
  final_category: string;
  status: GovernmentCommandReport['status'];
  severity_level: string;
  severity_score: number;
  priority_code: GovernmentCommandReport['priorityCode'];
  estimated_sla: string;
  repeat_report_count: number;
  community_impact_escalated: boolean;
  location_text: string;
  latitude: number | null;
  longitude: number | null;
  submitted_at: string;
  ward_or_locality: string;
  landmark: string;
  defect_description: string;
  reported_duration: string;
  bilingual_summary: GovernmentCommandReport['bilingualSummary'];
  departments: { name: string } | { name: string }[] | null;
  report_evidence: { external_url: string | null }[] | null;
}

function resolveDashboardEvidenceUrl(reportId: string, rawUrl: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'api.twilio.com' || parsed.hostname.endsWith('.twiliocdn.com'))
    ) {
      return `/api/whatsapp/media?reportId=${encodeURIComponent(reportId)}`;
    }
  } catch {
    return rawUrl;
  }
  return rawUrl;
}

export default async function GovernmentDashboardPage() {
  const adminClient = createAdminClient();
  const { data: rawReports, error } = await adminClient
    .from('reports')
    .select(`
      id,
      tracking_code,
      description,
      final_category,
      status,
      severity_level,
      severity_score,
      priority_code,
      estimated_sla,
      repeat_report_count,
      community_impact_escalated,
      location_text,
      latitude,
      longitude,
      submitted_at,
      ward_or_locality,
      landmark,
      defect_description,
      reported_duration,
      bilingual_summary,
      departments ( name ),
      report_evidence ( external_url )
    `)
    .order('submitted_at', { ascending: false })
    .limit(500);

  if (error) {
    throw new Error(`Unable to load government incident feed: ${error.message}`);
  }

  const reports = ((rawReports || []) as unknown as RawDashboardReport[]).map((report) => {
    const assignedDepartment = Array.isArray(report.departments)
      ? report.departments[0]
      : report.departments;
    return {
      id: report.id,
      trackingCode: report.tracking_code,
      description: report.description,
      category: report.final_category,
      severityLevel: report.severity_level,
      severityScore: report.severity_score,
      locationText: report.location_text,
      status: report.status,
      departmentName: assignedDepartment?.name,
      priorityCode: report.priority_code,
      estimatedSla: report.estimated_sla,
      repeatReportCount: report.repeat_report_count,
      communityImpactEscalated: report.community_impact_escalated,
      submittedAt: report.submitted_at,
      wardOrLocality: report.ward_or_locality,
      landmark: report.landmark,
      defectDescription: report.defect_description,
      reportedDuration: report.reported_duration,
      bilingualSummary: report.bilingual_summary,
      evidenceUrl: resolveDashboardEvidenceUrl(
        report.id,
        report.report_evidence?.find((evidence) => evidence.external_url)?.external_url || null
      ),
      latitude: report.latitude ?? undefined,
      longitude: report.longitude ?? undefined,
    } satisfies GovernmentCommandReport;
  });

  return (
    <div className="min-h-screen bg-slate-100">
      <RealtimeDashboardListener />
      <GovernmentDashboardHeader />
      <GovernmentCommandConsole initialReports={reports} />
    </div>
  );
}
