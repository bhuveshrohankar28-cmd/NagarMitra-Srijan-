import {
  MUNICIPAL_DEPARTMENTS,
  type BilingualSummary,
  type IssueCategory,
  type MunicipalDepartment,
  type PriorityCode,
  type ReportStatus,
} from '@/shared/domain/types';

export interface PublicPulseReport {
  id: string;
  trackingCode: string;
  category: IssueCategory;
  status: ReportStatus;
  priorityCode: PriorityCode;
  departmentName: MunicipalDepartment;
  wardOrLocality: string;
  landmark: string;
  defectDescription: string;
  bilingualSummary: BilingualSummary;
  repeatReportCount: number;
  submittedAt: string;
  resolvedAt: string | null;
}

export interface DepartmentLeaderboardRow {
  rank: number;
  department: MunicipalDepartment;
  total: number;
  resolved: number;
  inProgress: number;
  open: number;
  resolutionRate: number;
  avgResolutionHours: number | null;
  honourScore: number;
}

export interface WardLeaderboardRow {
  rank: number;
  ward: string;
  total: number;
  resolved: number;
  active: number;
  resolutionRate: number;
}

export interface CategoryBreakdownItem {
  category: IssueCategory;
  count: number;
  percentage: number;
}

export interface CivicPulseData {
  stats: {
    total: number;
    resolved: number;
    inProgress: number;
    open: number;
    rejected: number;
    resolutionRate: number;
    avgResolutionHours: number | null;
  };
  categories: CategoryBreakdownItem[];
  departmentLeaderboard: DepartmentLeaderboardRow[];
  wardLeaderboard: WardLeaderboardRow[];
}

const EXCLUDED_WARD_PATTERNS = [
  /^unassigned ward$/i,
  /^not specified$/i,
  /^unknown$/i,
  /location pending/i,
  /locality detected from whatsapp/i,
  /^shared via whatsapp pin/i,
  /reported via whatsapp/i,
];

export function isNamedLocality(ward: string): boolean {
  const trimmed = ward.trim();
  if (trimmed.length < 3) return false;
  return !EXCLUDED_WARD_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function normalizeWardDisplay(ward: string): string {
  return ward.replace(/\s+/g, ' ').replace(/^[,\s]+|[,\s]+$/g, '').trim();
}

export function getResolutionHours(submittedAt: string, resolvedAt: string | null): number | null {
  if (!resolvedAt) return null;
  const start = new Date(submittedAt).getTime();
  const end = new Date(resolvedAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return Math.max(0.1, (end - start) / (1000 * 60 * 60));
}

function isInProgressStatus(status: ReportStatus): boolean {
  return status === 'under_review' || status === 'assigned' || status === 'in_progress';
}

export function buildCivicPulse(reports: PublicPulseReport[]): CivicPulseData {
  const total = reports.length;
  let resolved = 0;
  let inProgress = 0;
  let open = 0;
  let rejected = 0;

  const resolutionDurations: number[] = [];
  const categoryMap = new Map<IssueCategory, number>();
  const deptBuckets = new Map<
    MunicipalDepartment,
    { total: number; resolved: number; inProgress: number; open: number; durations: number[] }
  >();
  for (const dept of MUNICIPAL_DEPARTMENTS) {
    deptBuckets.set(dept, { total: 0, resolved: 0, inProgress: 0, open: 0, durations: [] });
  }

  const wardBuckets = new Map<
    string,
    { label: string; total: number; resolved: number; active: number }
  >();

  for (const report of reports) {
    categoryMap.set(report.category, (categoryMap.get(report.category) ?? 0) + 1);

    const deptKey = MUNICIPAL_DEPARTMENTS.includes(report.departmentName)
      ? report.departmentName
      : 'Public Health & Sanitation';
    const deptBucket = deptBuckets.get(deptKey)!;
    deptBucket.total += 1;

    if (report.status === 'resolved') {
      resolved += 1;
      deptBucket.resolved += 1;
      const hours = getResolutionHours(report.submittedAt, report.resolvedAt);
      if (hours !== null) {
        resolutionDurations.push(hours);
        deptBucket.durations.push(hours);
      }
    } else if (isInProgressStatus(report.status)) {
      inProgress += 1;
      deptBucket.inProgress += 1;
    } else if (report.status === 'rejected') {
      rejected += 1;
    } else {
      open += 1;
      deptBucket.open += 1;
    }

    const cleanWard = normalizeWardDisplay(report.wardOrLocality);
    if (isNamedLocality(cleanWard)) {
      const wardKey = cleanWard.toLocaleLowerCase();
      const existing = wardBuckets.get(wardKey) ?? {
        label: cleanWard,
        total: 0,
        resolved: 0,
        active: 0,
      };
      existing.total += 1;
      if (report.status === 'resolved') {
        existing.resolved += 1;
      } else if (report.status !== 'rejected') {
        existing.active += 1;
      }
      wardBuckets.set(wardKey, existing);
    }
  }

  const activeDenominator = Math.max(total - rejected, 0);
  const resolutionRate =
    activeDenominator > 0 ? Math.round((resolved / activeDenominator) * 100) : 0;
  const avgResolutionHours =
    resolutionDurations.length > 0
      ? Math.round(
          (resolutionDurations.reduce((sum, value) => sum + value, 0) /
            resolutionDurations.length) *
            10
        ) / 10
      : null;

  const allCategories: IssueCategory[] = [
    'pothole',
    'water_leak',
    'broken_streetlight',
    'illegal_dumping',
    'other',
  ];
  const categories: CategoryBreakdownItem[] = allCategories
    .map((category) => {
      const count = categoryMap.get(category) ?? 0;
      return {
        category,
        count,
        percentage: total > 0 ? Math.round((count / total) * 100) : 0,
      };
    })
    .sort((a, b) => b.count - a.count);

  const departmentLeaderboard: DepartmentLeaderboardRow[] = MUNICIPAL_DEPARTMENTS.map(
    (department) => {
      const bucket = deptBuckets.get(department)!;
      const denom = Math.max(bucket.total, 0);
      const deptRate = denom > 0 ? Math.round((bucket.resolved / denom) * 100) : 0;
      const deptAvg =
        bucket.durations.length > 0
          ? Math.round(
              (bucket.durations.reduce((sum, value) => sum + value, 0) /
                bucket.durations.length) *
                10
            ) / 10
          : null;
      // Transparent civic honour score: 100 pts per resolved + resolution rate + 10 pts per active case handled
      const honourScore = bucket.resolved * 100 + deptRate + bucket.inProgress * 10;

      return {
        rank: 0,
        department,
        total: bucket.total,
        resolved: bucket.resolved,
        inProgress: bucket.inProgress,
        open: bucket.open,
        resolutionRate: deptRate,
        avgResolutionHours: deptAvg,
        honourScore,
      };
    }
  )
    .sort(
      (a, b) =>
        b.resolved - a.resolved ||
        b.resolutionRate - a.resolutionRate ||
        b.inProgress - a.inProgress ||
        b.total - a.total ||
        a.department.localeCompare(b.department)
    )
    .map((row, index) => ({ ...row, rank: index + 1 }));

  const wardLeaderboard: WardLeaderboardRow[] = Array.from(wardBuckets.values())
    .map((bucket) => ({
      rank: 0,
      ward: bucket.label,
      total: bucket.total,
      resolved: bucket.resolved,
      active: bucket.active,
      resolutionRate:
        bucket.total > 0 ? Math.round((bucket.resolved / bucket.total) * 100) : 0,
    }))
    .sort(
      (a, b) =>
        b.resolved - a.resolved ||
        b.resolutionRate - a.resolutionRate ||
        b.total - a.total ||
        a.ward.localeCompare(b.ward)
    )
    .slice(0, 6)
    .map((row, index) => ({ ...row, rank: index + 1 }));

  return {
    stats: {
      total,
      resolved,
      inProgress,
      open,
      rejected,
      resolutionRate,
      avgResolutionHours,
    },
    categories,
    departmentLeaderboard,
    wardLeaderboard,
  };
}
