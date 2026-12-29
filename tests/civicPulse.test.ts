import {
  buildCivicPulse,
  isNamedLocality,
  type PublicPulseReport,
} from '@/features/public-dashboard/domain/civic-pulse';
import { describe, expect, it } from 'vitest';

function makeReport(overrides: Partial<PublicPulseReport>): PublicPulseReport {
  return {
    id: overrides.id ?? 'id-1',
    trackingCode: overrides.trackingCode ?? 'NM-ABCD',
    category: overrides.category ?? 'pothole',
    status: overrides.status ?? 'submitted',
    priorityCode: overrides.priorityCode ?? 'P2',
    departmentName: overrides.departmentName ?? 'Roads & Infrastructure',
    wardOrLocality: overrides.wardOrLocality ?? 'Rajapeth, Amravati',
    landmark: overrides.landmark ?? 'Main Square',
    defectDescription: overrides.defectDescription ?? 'Road surface defect',
    bilingualSummary: overrides.bilingualSummary ?? {
      en: 'Road defect reported.',
      local: 'रस्त्यावरील दोषाची तक्रार नोंदवली आहे.',
    },
    repeatReportCount: overrides.repeatReportCount ?? 0,
    submittedAt: overrides.submittedAt ?? '2026-12-28T10:00:00.000Z',
    resolvedAt: overrides.resolvedAt ?? null,
  };
}

describe('Civic Pulse & Honour Leaderboard', () => {
  it('filters out placeholder and WhatsApp fallback locality strings', () => {
    expect(isNamedLocality('Rajapeth, Amravati')).toBe(true);
    expect(isNamedLocality('Kathora Naka')).toBe(true);
    expect(isNamedLocality('Unassigned Ward')).toBe(false);
    expect(isNamedLocality('Location pending (reported via WhatsApp)')).toBe(false);
    expect(isNamedLocality('Locality detected from WhatsApp report')).toBe(false);
    expect(isNamedLocality('Not specified')).toBe(false);
  });

  it('computes accurate summary counts, resolution rate, and avg resolution time', () => {
    const reports: PublicPulseReport[] = [
      makeReport({
        id: '1',
        status: 'resolved',
        departmentName: 'Solid Waste Management',
        category: 'illegal_dumping',
        submittedAt: '2026-12-28T00:00:00.000Z',
        resolvedAt: '2026-12-28T12:00:00.000Z',
      }),
      makeReport({
        id: '2',
        status: 'resolved',
        departmentName: 'Solid Waste Management',
        category: 'illegal_dumping',
        submittedAt: '2026-12-28T00:00:00.000Z',
        resolvedAt: '2026-12-28T24:00:00.000Z'.replace('24:00', '00:00'),
      }),
      makeReport({
        id: '3',
        status: 'in_progress',
        departmentName: 'Water Supply & Sewerage',
        category: 'water_leak',
      }),
      makeReport({
        id: '4',
        status: 'submitted',
        departmentName: 'Water Supply & Sewerage',
        category: 'water_leak',
      }),
      makeReport({
        id: '5',
        status: 'rejected',
        departmentName: 'Public Health & Sanitation',
        category: 'other',
      }),
    ];
    // Fix second resolved timestamp cleanly to 24h later
    reports[1].resolvedAt = '2026-12-29T00:00:00.000Z';

    const pulse = buildCivicPulse(reports);
    expect(pulse.stats.total).toBe(5);
    expect(pulse.stats.resolved).toBe(2);
    expect(pulse.stats.inProgress).toBe(1);
    expect(pulse.stats.open).toBe(1);
    expect(pulse.stats.rejected).toBe(1);
    expect(pulse.stats.resolutionRate).toBe(50); // 2 resolved out of 4 non-rejected
    expect(pulse.stats.avgResolutionHours).toBe(18); // (12 + 24) / 2
  });

  it('ranks departments by resolved count and excludes placeholder wards from leaderboard', () => {
    const reports: PublicPulseReport[] = [
      makeReport({
        id: '1',
        status: 'resolved',
        departmentName: 'Solid Waste Management',
        wardOrLocality: 'Gadge Nagar',
        resolvedAt: '2026-12-28T16:00:00.000Z',
      }),
      makeReport({
        id: '2',
        status: 'submitted',
        departmentName: 'Water Supply & Sewerage',
        wardOrLocality: 'Location pending (reported via WhatsApp)',
      }),
      makeReport({
        id: '3',
        status: 'submitted',
        departmentName: 'Water Supply & Sewerage',
        wardOrLocality: 'Unassigned Ward',
      }),
    ];

    const pulse = buildCivicPulse(reports);
    expect(pulse.departmentLeaderboard).toHaveLength(5);
    expect(pulse.departmentLeaderboard[0].department).toBe('Solid Waste Management');
    expect(pulse.departmentLeaderboard[0].rank).toBe(1);
    expect(pulse.departmentLeaderboard[0].resolved).toBe(1);

    expect(pulse.wardLeaderboard).toHaveLength(1);
    expect(pulse.wardLeaderboard[0].ward).toBe('Gadge Nagar');
  });
});
