import { IssueCategory, PriorityCode, ReportStatus } from '@/shared/domain/types';

export interface WardHotspotTarget {
  category: IssueCategory;
  wardOrLocality: string;
  landmark: string;
}

export interface WardHotspotCandidate extends WardHotspotTarget {
  id: string;
  status: ReportStatus;
  submittedAt: string;
}

const WINDOW_MS = 72 * 60 * 60 * 1000;
const OPEN_STATUSES = new Set<ReportStatus>([
  'submitted',
  'under_review',
  'assigned',
  'in_progress',
]);

export function countMatchingWardHotspotReports(
  target: WardHotspotTarget,
  candidates: WardHotspotCandidate[],
  now: Date = new Date()
): number {
  const cutoff = now.getTime() - WINDOW_MS;
  const targetWard = normalizeArea(target.wardOrLocality);
  const targetLandmark = normalizeArea(target.landmark);

  return candidates.filter((candidate) => {
    if (candidate.category !== target.category || !OPEN_STATUSES.has(candidate.status)) {
      return false;
    }

    const submittedAt = Date.parse(candidate.submittedAt);
    if (!Number.isFinite(submittedAt) || submittedAt < cutoff || submittedAt > now.getTime()) {
      return false;
    }

    const sameWard =
      isSpecifiedArea(targetWard) &&
      targetWard === normalizeArea(candidate.wardOrLocality);
    const sameLandmark =
      isSpecifiedArea(targetLandmark) &&
      targetLandmark === normalizeArea(candidate.landmark);

    return sameWard || sameLandmark;
  }).length;
}

export function escalatePriorityForWardHotspot(
  currentPriority: PriorityCode,
  priorReportCount: number
): { priorityCode: PriorityCode; communityImpactEscalated: boolean } {
  const communityImpactEscalated = priorReportCount >= 2;
  return {
    priorityCode:
      currentPriority === 'P2' && communityImpactEscalated ? 'P1' : currentPriority,
    communityImpactEscalated,
  };
}

function normalizeArea(value: string): string {
  return value
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSpecifiedArea(value: string): boolean {
  return Boolean(value) && value !== 'not specified' && value !== 'unassigned ward';
}
