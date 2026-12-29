import {
  buildCivicPulse,
  type PublicPulseReport,
} from '@/features/public-dashboard/domain/civic-pulse';
import { CivicDashboardClient } from '@/features/public-dashboard/presentation/CivicDashboardClient';
import type {
  BilingualSummary,
  IssueCategory,
  MunicipalDepartment,
  PriorityCode,
  ReportStatus,
} from '@/shared/domain/types';
import { createAdminClient } from '@/shared/infrastructure/supabase/admin';
import { PublicFooter, PublicNavigation } from '@/shared/presentation/components/PublicNavigation';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface RawPublicReportRow {
  id: string;
  tracking_code: string;
  final_category: IssueCategory;
  status: ReportStatus;
  priority_code: PriorityCode;
  recommended_department: MunicipalDepartment;
  ward_or_locality: string;
  landmark: string;
  defect_description: string;
  bilingual_summary: BilingualSummary | null;
  repeat_report_count: number;
  submitted_at: string;
  resolved_at: string | null;
  departments: { name: string } | { name: string }[] | null;
}

async function fetchPublicReports(): Promise<PublicPulseReport[]> {
  try {
    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from('reports')
      .select(`
        id,
        tracking_code,
        final_category,
        status,
        priority_code,
        recommended_department,
        ward_or_locality,
        landmark,
        defect_description,
        bilingual_summary,
        repeat_report_count,
        submitted_at,
        resolved_at,
        departments ( name )
      `)
      .order('submitted_at', { ascending: false })
      .limit(200);

    if (error || !data) {
      console.warn('Public dashboard report fetch warning:', error?.message);
      return [];
    }

    return (data as unknown as RawPublicReportRow[]).map((row) => {
      const assignedDept = Array.isArray(row.departments) ? row.departments[0] : row.departments;
      const departmentName = (assignedDept?.name ||
        row.recommended_department ||
        'Public Health & Sanitation') as MunicipalDepartment;

      return {
        id: row.id,
        trackingCode: row.tracking_code,
        category: row.final_category,
        status: row.status,
        priorityCode: row.priority_code || 'P2',
        departmentName,
        wardOrLocality: row.ward_or_locality || 'Unassigned Ward',
        landmark: row.landmark || 'Not specified',
        defectDescription: row.defect_description || 'Civic issue reported',
        bilingualSummary: row.bilingual_summary || {
          en: row.defect_description || 'Civic issue reported.',
          local: 'नागरिक तक्रार नोंदवली आहे.',
        },
        repeatReportCount: row.repeat_report_count ?? 0,
        submittedAt: row.submitted_at,
        resolvedAt: row.resolved_at,
      };
    });
  } catch (error) {
    console.warn('Public dashboard unexpected load warning:', error);
    return [];
  }
}

export default async function HomePage() {
  const reports = await fetchPublicReports();
  const pulse = buildCivicPulse(reports);

  return (
    <div className="public-page flex min-h-screen flex-col text-slate-900">
      <PublicNavigation />
      <CivicDashboardClient reports={reports} pulse={pulse} />
      <PublicFooter />
    </div>
  );
}
