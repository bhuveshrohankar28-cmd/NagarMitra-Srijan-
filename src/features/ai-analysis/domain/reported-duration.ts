const DURATION_PATTERN =
  /(?:\b(?:since|for|from)\s+)?(\d+|[०-९]+|one|two|three|four|five|ek|do|don|teen|tin|char|chaar|paanch|panch)\s*(hours?|hrs?|ghante?|ghanta|taas?|tasa|days?|din|divas(?:apasun|pasun)?|weeks?|haft(?:a|e|on)?|months?|mahin(?:a|e|o)?|years?|varsh(?:a|e)?|saal|दिन|दिवस(?:ांपासून|पासून)?|घंटे|घंटा|तास(?:ांपासून|पासून)?)(?:\s*(?:ago|since|for|se|pasun|apasun|पासून|से))?(?=$|[^\p{L}\p{N}])/iu;

const REPORTED_TIMESTAMP_PATTERN =
  /\((?:Reported on )?(\d{1,2} [A-Za-z]{3} \d{4}, \d{1,2}:\d{2} [AP]M IST)\)$/i;

const DEVANAGARI_DIGITS = '०१२३४५६७८९';

export function extractReportedDuration(description: string): string | null {
  if (/\b(?:just now|right now|abhi|atach)\b|आत्ताच|अभी/iu.test(description)) {
    return 'Just now';
  }

  const match = description.match(DURATION_PATTERN);
  if (!match) return null;

  const number = normalizeNumber(match[1]);
  const unit = match[2].toLocaleLowerCase();
  if (/hour|hr|ghant|तास|घंट/.test(unit)) return `${number} hours`;
  if (/week|haft/.test(unit)) return `${number} weeks`;
  if (/month|mahin/.test(unit)) return `${number} months`;
  if (/year|varsh|saal/.test(unit)) return `${number} years`;
  return `${number} days`;
}

export function formatReportedDuration(
  duration: unknown,
  reportedAt: Date | string = new Date()
): string {
  const normalizedDuration = typeof duration === 'string' ? duration.trim() : '';
  const timestampMatch = normalizedDuration.match(REPORTED_TIMESTAMP_PATTERN);
  const durationText = timestampMatch
    ? normalizedDuration.slice(0, timestampMatch.index).trim()
    : normalizedDuration;
  const timestamp = timestampMatch?.[1] || formatIndianTimestamp(reportedAt);
  if (
    !durationText ||
    /^(?:not specified|unspecified|unknown|none|n\/a|just reported)$/i.test(durationText)
  ) {
    return `Just reported (${timestamp})`;
  }
  if (/^just now$/i.test(durationText)) return `Just now (Reported on ${timestamp})`;
  if (timestampMatch) {
    return normalizedDuration.includes('(Reported on ')
      ? normalizedDuration
      : `${durationText} (Reported on ${timestamp})`;
  }

  return `${durationText} (Reported on ${timestamp})`;
}

function normalizeNumber(value: string): string {
  if (/^[०-९]+$/.test(value)) {
    return [...value].map((digit) => String(DEVANAGARI_DIGITS.indexOf(digit))).join('');
  }

  const numberWords: Record<string, string> = {
    one: '1',
    ek: '1',
    two: '2',
    do: '2',
    don: '2',
    three: '3',
    teen: '3',
    tin: '3',
    four: '4',
    char: '4',
    chaar: '4',
    five: '5',
    paanch: '5',
    panch: '5',
  };
  return numberWords[value.toLocaleLowerCase()] || value;
}

function formatIndianTimestamp(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(validDate);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';

  return `${part('day')} ${part('month')} ${part('year')}, ${part('hour')}:${part('minute')} ${part('dayPeriod').toUpperCase()} IST`;
}
