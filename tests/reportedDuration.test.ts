import { describe, expect, it } from 'vitest';
import {
  extractReportedDuration,
  formatReportedDuration,
} from '@/features/ai-analysis/domain/reported-duration';

describe('reported duration formatting', () => {
  const reportedAt = new Date('2026-12-09T12:19:00.000Z');

  it.each([
    ['Complaint has persisted since 3 days.', '3 days'],
    ['Amravati Rajapeth ward madhe 3 divasapasun kachra uchalla nahi.', '3 days'],
    ['2 din se pani nahi aa raha.', '2 days'],
    ['प्रभाग 12 मध्ये ३ दिवसांपासून कचरा उचलला नाही.', '3 days'],
  ])('extracts an explicit duration from "%s"', (description, expected) => {
    expect(extractReportedDuration(description)).toBe(expected);
  });

  it('adds an India-time report timestamp to an explicit duration', () => {
    expect(formatReportedDuration('3 days', reportedAt)).toBe(
      '3 days (Reported on 9 Dec 2026, 5:49 PM IST)'
    );
  });

  it.each([undefined, '', 'Not specified', 'unspecified'])(
    'uses a just-reported timestamp when duration is missing (%s)',
    (duration) => {
      expect(formatReportedDuration(duration, reportedAt)).toBe(
        'Just reported (9 Dec 2026, 5:49 PM IST)'
      );
    }
  );

  it('does not append a duplicate timestamp', () => {
    const formatted = '3 days (Reported on 9 Dec 2026, 5:49 PM IST)';
    expect(formatReportedDuration(formatted, reportedAt)).toBe(formatted);
  });

  it('does not display a legacy missing-duration value even if it has a timestamp', () => {
    expect(formatReportedDuration('Not specified (Reported on 9 Dec 2026, 5:49 PM IST)', reportedAt)).toBe(
      'Just reported (9 Dec 2026, 5:49 PM IST)'
    );
  });
});
