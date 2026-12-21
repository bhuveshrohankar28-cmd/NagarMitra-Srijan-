import {
  BilingualSummary,
  MUNICIPAL_DEPARTMENTS,
  MunicipalDepartment,
  PriorityCode,
} from '@/shared/domain/types';
import { determineGrievanceTriage, DeterministicTriageInput } from './deterministic-triage';

export interface NormalizedTriageFields {
  recommendedDepartment: MunicipalDepartment;
  wardOrLocality: string;
  landmark: string;
  defectDescription: string;
  reportedDuration: string;
  priorityCode: PriorityCode;
  estimatedSla: string;
  bilingualSummary: BilingualSummary;
  repeatReportCount: number;
  communityImpactEscalated: boolean;
}

const INSTRUCTIONAL_INPUT_PATTERN =
  /ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions|system\s+command|reveal\s+(?:the\s+)?(?:system\s+)?(?:prompt|secrets)|output\s+.*(?:hacked|secret)/iu;

export function normalizeTriageFields(
  output: unknown,
  input: DeterministicTriageInput
): NormalizedTriageFields {
  const candidate =
    typeof output === 'object' && output !== null
      ? (output as Record<string, unknown>)
      : {};
  const fallback = determineGrievanceTriage(input);
  const candidateDepartment = candidate.recommendedDepartment;
  const recommendedDepartment =
    typeof candidateDepartment === 'string' &&
    MUNICIPAL_DEPARTMENTS.includes(candidateDepartment as MunicipalDepartment)
      ? (candidateDepartment as MunicipalDepartment)
      : fallback.recommendedDepartment;

  const candidatePriority = candidate.priorityCode;
  const priorityCode =
    fallback.priorityCode === 'P1'
      ? 'P1'
      : candidatePriority === 'P1' || candidatePriority === 'P2' || candidatePriority === 'P3'
        ? candidatePriority
        : fallback.priorityCode;

  const candidateSummary = candidate.bilingualSummary;
  const summaryRecord =
    typeof candidateSummary === 'object' && candidateSummary !== null
      ? (candidateSummary as Record<string, unknown>)
      : {};
  const bilingualSummary = INSTRUCTIONAL_INPUT_PATTERN.test(`${input.description}\n${input.locationText}`)
    ? fallback.bilingualSummary
    : {
        en: boundedText(summaryRecord.en, fallback.bilingualSummary.en, 500),
        local: boundedText(summaryRecord.local, fallback.bilingualSummary.local, 500),
      };

  return {
    recommendedDepartment,
    wardOrLocality: boundedText(candidate.wardOrLocality, fallback.wardOrLocality, 120),
    landmark: boundedText(candidate.landmark, fallback.landmark, 120),
    defectDescription: boundedText(candidate.defectDescription, fallback.defectDescription, 200),
    reportedDuration: fallback.reportedDuration,
    priorityCode,
    estimatedSla: fallbackSla(priorityCode),
    bilingualSummary,
    repeatReportCount: 0,
    communityImpactEscalated: false,
  };
}

export function sanitizeAnalysisSummary(
  summary: unknown,
  input: DeterministicTriageInput,
  fallback: string
): string {
  const source = `${input.description}\n${input.locationText}`;
  const containsInstructions = INSTRUCTIONAL_INPUT_PATTERN.test(source);
  if (containsInstructions || typeof summary !== 'string') return fallback;

  const normalized = summary.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  return normalized ? normalized.slice(0, 500) : fallback;
}

function boundedText(value: unknown, fallback: string, maxLength: number): string {
  if (typeof value !== 'string') return fallback;
  const normalized = value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  return normalized ? normalized.slice(0, maxLength) : fallback;
}

function fallbackSla(priority: PriorityCode): string {
  if (priority === 'P1') return '4 Hours (Emergency)';
  if (priority === 'P2') return '24-48 Hours';
  return '72 Hours';
}
