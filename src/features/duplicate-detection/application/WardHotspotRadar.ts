import { IssueCategory, ReportStatus } from '@/shared/domain/types';
import { createAdminClient } from '@/shared/infrastructure/supabase/admin';
import { DuplicateScoringEngine, DuplicateScoringResult } from './DuplicateScoringEngine';
import {
  countMatchingWardHotspotReports,
  WardHotspotCandidate,
} from '../domain/ward-hotspot';

const OPEN_REPORT_STATUSES: ReportStatus[] = [
  'submitted',
  'under_review',
  'assigned',
  'in_progress',
];

interface HotspotReportRow {
  id: string;
  tracking_code: string;
  description: string;
  final_category: string | null;
  citizen_category: string | null;
  location_text: string;
  latitude: number | null;
  longitude: number | null;
  submitted_at: string;
  status: string;
  ward_or_locality: string;
  landmark: string;
}

export interface WardHotspotDuplicateMatch {
  report: HotspotReportRow;
  score: DuplicateScoringResult;
}

export interface WardHotspotAnalysis {
  repeatReportCount: number;
  duplicateMatches: WardHotspotDuplicateMatch[];
}

export class WardHotspotRadar {
  constructor(
    private readonly client = createAdminClient(),
    private readonly duplicateScorer = new DuplicateScoringEngine()
  ) {}

  async analyze(
    input: {
      category: IssueCategory;
      description: string;
      locationText: string;
      latitude?: number | null;
      longitude?: number | null;
      wardOrLocality: string;
      landmark: string;
    },
    now: Date = new Date()
  ): Promise<WardHotspotAnalysis> {
    const cutoff = new Date(now.getTime() - 72 * 60 * 60 * 1000).toISOString();
    const { data, error } = await this.client
      .from('reports')
      .select(
        'id, tracking_code, description, final_category, citizen_category, location_text, latitude, longitude, submitted_at, status, ward_or_locality, landmark'
      )
      .gte('submitted_at', cutoff)
      .in('status', OPEN_REPORT_STATUSES)
      .order('submitted_at', { ascending: false })
      .limit(1000);

    if (error) {
      throw new Error(`Unable to query open reports for the ward hotspot radar: ${error.message}`);
    }

    const rows = (data || []) as HotspotReportRow[];
    const duplicateMatches: WardHotspotDuplicateMatch[] = [];

    for (const report of rows) {
      const candidateCategory = report.final_category || report.citizen_category;
      if (!isIssueCategory(candidateCategory)) continue;

      const score = this.duplicateScorer.scoreCandidate(
        {
          category: input.category,
          latitude: input.latitude,
          longitude: input.longitude,
          locationText: input.locationText,
          submittedAt: now,
          description: input.description,
        },
        {
          id: report.id,
          trackingCode: report.tracking_code,
          description: report.description,
          category: candidateCategory,
          latitude: report.latitude,
          longitude: report.longitude,
          locationText: report.location_text,
          submittedAt: report.submitted_at,
        }
      );

      if (score.isSuggested) duplicateMatches.push({ report, score });
    }

    const hotspotCandidates: WardHotspotCandidate[] = duplicateMatches
      .filter(({ report }) => isReportStatus(report.status))
      .map(({ report }) => ({
        id: report.id,
        category: (report.final_category || report.citizen_category) as IssueCategory,
        wardOrLocality: report.ward_or_locality || 'Unassigned Ward',
        landmark: report.landmark || 'Not specified',
        status: report.status as ReportStatus,
        submittedAt: report.submitted_at,
      }));

    return {
      duplicateMatches,
      repeatReportCount: countMatchingWardHotspotReports(input, hotspotCandidates, now),
    };
  }
}

function isIssueCategory(value: string | null): value is IssueCategory {
  return (
    value === 'pothole' ||
    value === 'broken_streetlight' ||
    value === 'water_leak' ||
    value === 'illegal_dumping' ||
    value === 'other'
  );
}

function isReportStatus(value: string): value is ReportStatus {
  return (
    value === 'submitted' ||
    value === 'under_review' ||
    value === 'assigned' ||
    value === 'in_progress' ||
    value === 'resolved' ||
    value === 'rejected'
  );
}
