import { PublicMapView, type PublicMapReport } from '@/features/tracking/presentation/PublicMapView';
import { createAdminClient } from '@/shared/infrastructure/supabase/admin';
import type { Metadata } from 'next';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Public Civic Incident Map | NagarMitra',
  description: 'View public-safe civic report locations and triage priorities across Vidarbha.',
};

interface RawPublicMapReport {
  id: string;
  tracking_code: string;
  final_category: string;
  status: string;
  severity_level: string;
  severity_score: number;
  priority_code: PublicMapReport['priorityCode'];
  estimated_sla: string;
  ward_or_locality: string;
  landmark: string;
  defect_description: string;
  repeat_report_count: number;
  community_impact_escalated: boolean;
  submitted_at: string;
  latitude: number | null;
  longitude: number | null;
  recommended_department: string;
}

export default async function PublicMapPage() {
  const adminClient = createAdminClient();
  const { data, error } = await adminClient
    .from('reports')
    .select(`
      id,
      tracking_code,
      final_category,
      status,
      severity_level,
      severity_score,
      priority_code,
      estimated_sla,
      ward_or_locality,
      landmark,
      defect_description,
      repeat_report_count,
      community_impact_escalated,
      submitted_at,
      latitude,
      longitude,
      recommended_department
    `)
    .not('latitude', 'is', null)
    .not('longitude', 'is', null)
    .order('submitted_at', { ascending: false })
    .limit(1000);

  if (error) {
    throw new Error(`Unable to load public incident map: ${error.message}`);
  }

  const reports = ((data || []) as unknown as RawPublicMapReport[]).flatMap((report) => {
    if (typeof report.latitude !== 'number' || typeof report.longitude !== 'number') return [];
    return [{
      id: report.id,
      trackingCode: report.tracking_code,
      description: report.defect_description,
      category: report.final_category,
      severityLevel: report.severity_level,
      severityScore: report.severity_score,
      locationText: `${report.ward_or_locality} · ${report.landmark}`,
      status: report.status,
      departmentName: report.recommended_department,
      priorityCode: report.priority_code,
      estimatedSla: report.estimated_sla,
      repeatReportCount: report.repeat_report_count,
      communityImpactEscalated: report.community_impact_escalated,
      submittedAt: report.submitted_at,
      wardOrLocality: report.ward_or_locality,
      landmark: report.landmark,
      latitude: report.latitude,
      longitude: report.longitude,
    } satisfies PublicMapReport];
  });

  return <PublicMapView reports={reports} />;
}
