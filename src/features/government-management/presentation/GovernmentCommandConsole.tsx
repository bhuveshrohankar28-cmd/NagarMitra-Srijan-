'use client';

import {
  changeReportStatusAction,
  deleteReportAction,
} from '@/features/government-management/presentation/managementActions';
import { InteractiveMap, type MapReportItem } from '@/shared/presentation/components/InteractiveMap';
import { MUNICIPAL_DEPARTMENTS, type BilingualSummary, type PriorityCode, type ReportStatus } from '@/shared/domain/types';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Construction,
  Droplets,
  Lightbulb,
  MapPin,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useOptimistic, useState, useTransition, type FormEvent } from 'react';
import { useLanguage } from '@/shared/presentation/i18n/i18nContext';

export interface GovernmentCommandReport extends MapReportItem {
  status: ReportStatus;
  severityLevel: string;
  severityScore: number;
  priorityCode: PriorityCode;
  estimatedSla: string;
  wardOrLocality: string;
  landmark: string;
  defectDescription: string;
  reportedDuration: string;
  bilingualSummary: BilingualSummary;
  repeatReportCount: number;
  communityImpactEscalated: boolean;
  submittedAt: string;
  evidenceUrl: string | null;
}

type StatusTab = 'all' | 'open' | 'in_progress' | 'resolved' | 'p1';
type DateFilter = 'today' | '7d' | '30d' | 'all' | 'custom';

const STATUS_TABS: StatusTab[] = ['all', 'open', 'in_progress', 'resolved', 'p1'];
const DEPARTMENT_TRANSLATION_KEYS: Record<string, string> = {
  'Solid Waste Management': 'departmentSolidWaste',
  'Water Supply & Sewerage': 'departmentWater',
  'Roads & Infrastructure': 'departmentRoads',
  'Electrical & Lighting': 'departmentElectrical',
  'Public Health & Sanitation': 'departmentHealth',
};

function getPriority(report: GovernmentCommandReport): PriorityCode {
  return report.priorityCode || (report.severityLevel === 'critical' ? 'P1' : report.severityLevel === 'low' ? 'P3' : 'P2');
}

function relativeTime(timestamp: string, language: string): string {
  const elapsedSeconds = Math.round((Date.now() - new Date(timestamp).getTime()) / 1000);
  const locale = language === 'mr' ? 'mr-IN' : language === 'hi' ? 'hi-IN' : 'en';
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (Math.abs(elapsedSeconds) < 60) return formatter.format(-elapsedSeconds, 'second');
  if (Math.abs(elapsedSeconds) < 3600) return formatter.format(-Math.round(elapsedSeconds / 60), 'minute');
  if (Math.abs(elapsedSeconds) < 86400) return formatter.format(-Math.round(elapsedSeconds / 3600), 'hour');
  return formatter.format(-Math.round(elapsedSeconds / 86400), 'day');
}

function slaCountdown(report: GovernmentCommandReport, t: (key: string) => string): string {
  const hoursAllowed = getPriority(report) === 'P1' ? 4 : getPriority(report) === 'P2' ? 48 : 72;
  const deadline = new Date(report.submittedAt).getTime() + hoursAllowed * 60 * 60 * 1000;
  const remainingHours = Math.ceil((deadline - Date.now()) / (60 * 60 * 1000));
  if (remainingHours <= 0) return t('slaOverdue');
  if (remainingHours < 24) return `${remainingHours}${t('hoursLeft')}`;
  return `${Math.ceil(remainingHours / 24)}${t('daysLeft')}`;
}

function CategoryIcon({ category }: { category: string }) {
  if (category === 'pothole') return <Construction className="size-4" />;
  if (category === 'broken_streetlight') return <Lightbulb className="size-4" />;
  if (category === 'water_leak') return <Droplets className="size-4" />;
  if (category === 'illegal_dumping') return <Trash2 className="size-4" />;
  return <Sparkles className="size-4" />;
}

function PrioritySignal({ priority, t }: { priority: PriorityCode; t: (key: string) => string }) {
  const activeBars = priority === 'P1' ? 3 : priority === 'P2' ? 2 : 1;
  const priorityLabel = priority === 'P1' ? t('sevCritical') : priority === 'P2' ? t('priorityNormal') : t('priorityLow');
  return (
    <span className="inline-flex items-center gap-1" aria-label={`${priority} ${priorityLabel}`}>
      <span className="flex items-end gap-0.5" aria-hidden="true">
        {[1, 2, 3].map((bar) => (
          <span
            key={bar}
            className={`w-1.5 rounded-sm ${bar <= activeBars ? 'bg-current' : 'bg-slate-200'} ${
              bar === 1 ? 'h-2' : bar === 2 ? 'h-3' : 'h-4'
            }`}
          />
        ))}
      </span>
      <span>{priority} {priorityLabel.replace(/^P[123]\s*/, '')}</span>
    </span>
  );
}

function isWithinDateFilter(report: GovernmentCommandReport, filter: DateFilter, customDays: number): boolean {
  if (filter === 'all') return true;
  const submittedAt = new Date(report.submittedAt).getTime();
  if (!Number.isFinite(submittedAt)) return false;
  const now = new Date();
  if (filter === 'today') {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return submittedAt >= startOfToday;
  }
  const days = filter === '7d' ? 7 : filter === '30d' ? 30 : customDays;
  return submittedAt >= Date.now() - days * 24 * 60 * 60 * 1000;
}

export function GovernmentCommandConsole({
  initialReports,
}: {
  initialReports: GovernmentCommandReport[];
}) {
  const router = useRouter();
  const { t, language } = useLanguage();
  const [reports, updateReports] = useOptimistic(
    initialReports,
    (
      current,
      update: { type?: 'status'; reportId: string; status: ReportStatus } | { type: 'delete'; reportId: string }
    ) =>
      update.type === 'delete'
        ? current.filter((report) => report.id !== update.reportId)
        : current.map((report) =>
            report.id === update.reportId ? { ...report, status: update.status } : report
          )
  );
  const [isUpdatingStatus, startStatusTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();
  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityCode>('all');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [customDays, setCustomDays] = useState(14);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [summaryLanguage, setSummaryLanguage] = useState<'en' | 'local'>('en');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const statusCounts = useMemo(() => ({
    all: reports.length,
    open: reports.filter((report) => report.status === 'submitted').length,
    in_progress: reports.filter((report) => report.status === 'in_progress').length,
    resolved: reports.filter((report) => report.status === 'resolved').length,
    p1: reports.filter((report) => getPriority(report) === 'P1').length,
  }), [reports]);

  const filteredReports = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return reports.filter((report) => {
      const priority = getPriority(report);
      if (statusTab === 'open' && report.status !== 'submitted') return false;
      if (statusTab === 'in_progress' && report.status !== 'in_progress') return false;
      if (statusTab === 'resolved' && report.status !== 'resolved') return false;
      if (statusTab === 'p1' && priority !== 'P1') return false;
      if (department !== 'all' && report.departmentName !== department) return false;
      if (priorityFilter !== 'all' && priority !== priorityFilter) return false;
      if (!isWithinDateFilter(report, dateFilter, customDays)) return false;
      if (!normalizedSearch) return true;
      return [
        report.trackingCode,
        report.description,
        report.locationText,
        report.wardOrLocality,
        report.landmark,
        report.defectDescription,
      ].some((value) => value.toLocaleLowerCase().includes(normalizedSearch));
    });
  }, [reports, search, statusTab, department, priorityFilter, dateFilter, customDays]);

  const selectedReport = reports.find((report) => report.id === selectedReportId) ?? null;
  const criticalCount = reports.filter((report) => getPriority(report) === 'P1').length;
  const escalationCount = reports.filter((report) => report.communityImpactEscalated).length;

  const updateStatus = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatusError(null);
    const formData = new FormData(event.currentTarget);
    startStatusTransition(async () => {
      try {
        const result = await changeReportStatusAction(formData);
        if (!result.success) {
          setStatusError(result.error || 'Unable to update report status.');
          return;
        }
        const newStatus = String(formData.get('newStatus')) as ReportStatus;
        if (selectedReportId) updateReports({ reportId: selectedReportId, status: newStatus });
        router.refresh();
      } catch {
        setStatusError('Unable to update report status. Please try again.');
      }
    });
  };

  const handleDeleteReport = (reportId: string) => {
    setDeleteError(null);
    startDeleteTransition(async () => {
      try {
        const formData = new FormData();
        formData.append('reportId', reportId);
        const result = await deleteReportAction(formData);
        if (!result.success) {
          setDeleteError(result.error || 'Unable to delete report.');
          return;
        }
        updateReports({ type: 'delete', reportId });
        setConfirmDeleteId(null);
        setSelectedReportId(null);
        router.refresh();
      } catch {
        setDeleteError('Unable to delete report. Please try again.');
      }
    });
  };

  return (
    <main className="min-h-screen bg-slate-100 text-slate-950">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-teal-700">{t('civicOperations')}</p>
          <h1 className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl">{t('gisCommandConsole')}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 font-bold text-rose-800">
            {criticalCount} {t('p1Critical')}
          </span>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 font-bold text-amber-900">
            {escalationCount} {t('communityEscalations')}
          </span>
        </div>
      </header>

      <section className="grid gap-3 border-b border-slate-200 bg-white p-3 sm:p-4 lg:grid-cols-[1fr_auto]">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label={t('reportStatusFilters')}>
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={statusTab === tab}
              onClick={() => setStatusTab(tab)}
              className={`rounded-lg px-3 py-2 text-xs font-bold ${
                statusTab === tab ? 'bg-teal-800 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t(tab === 'all' ? 'tabAll' : tab === 'open' ? 'tabNewOpen' : tab === 'in_progress' ? 'inProgress' : tab === 'resolved' ? 'tabResolved' : 'tabP1Critical')} <span className="ml-1 opacity-75">{statusCounts[tab]}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[190px] flex-1 lg:flex-none">
            <span className="sr-only">{t('searchReports')}</span>
            <Search className="absolute left-3 top-2.5 size-4 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('searchFeedPlaceholder')}
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
            />
          </label>
          <label>
            <span className="sr-only">{t('filterByDepartment')}</span>
            <select
              value={department}
              onChange={(event) => setDepartment(event.target.value)}
              className="max-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
            >
              <option value="all">{t('allDepartments')}</option>
              {MUNICIPAL_DEPARTMENTS.map((name) => (
                <option key={name} value={name}>{t(DEPARTMENT_TRANSLATION_KEYS[name])}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">{t('filterByPriority')}</span>
            <select
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value as 'all' | PriorityCode)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
            >
              <option value="all">{t('allPriorities')}</option>
              <option value="P1">P1 {t('sevCritical')}</option>
              <option value="P2">{t('priorityNormal')}</option>
              <option value="P3">{t('priorityLow')}</option>
            </select>
          </label>
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap gap-1.5" aria-label={t('customRange')}>
          {([
            ['today', t('today')],
            ['7d', t('sevenDays')],
            ['30d', t('thirtyDays')],
            ['all', t('allTime')],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setDateFilter(value)}
              aria-pressed={dateFilter === value}
              className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold ${
                dateFilter === value ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="flex min-w-[210px] flex-1 items-center gap-3 sm:max-w-sm">
          <span className="whitespace-nowrap text-[11px] font-bold text-slate-700">{t('customRange')}</span>
          <input
            type="range"
            min="1"
            max="90"
            value={customDays}
            onChange={(event) => {
              setCustomDays(Number(event.target.value));
              setDateFilter('custom');
            }}
            className="w-full accent-teal-700"
            aria-label={`${t('customRange')} (${t('days')})`}
          />
          <span className="w-12 whitespace-nowrap text-right text-[11px] font-semibold text-slate-600">{customDays} {t('days')}</span>
        </label>
      </section>

      <div className="grid min-h-[calc(100vh-210px)] lg:grid-cols-[minmax(350px,0.42fr)_minmax(0,1fr)]">
        <aside className="flex min-h-[440px] flex-col border-r border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-extrabold">{t('liveGrievanceFeed')}</h2>
            <span className="text-[11px] font-semibold text-slate-500">{filteredReports.length} {t('reports')}</span>
          </div>
          <div className="flex-1 overflow-y-auto">
            {filteredReports.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">{t('noReportsMatch')}</div>
            ) : filteredReports.map((report) => {
              const priority = getPriority(report);
              const priorityColor = priority === 'P1' ? 'text-rose-700' : priority === 'P2' ? 'text-amber-700' : 'text-sky-700';
              return (
                <button
                  type="button"
                  key={report.id}
                  onClick={() => setSelectedReportId(report.id)}
                  aria-pressed={selectedReportId === report.id}
                  className={`block w-full border-b border-slate-100 p-4 text-left transition hover:bg-teal-50/60 ${
                    selectedReportId === report.id ? 'border-l-4 border-l-teal-700 bg-teal-50/60' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-2 font-mono text-[11px] font-extrabold text-teal-900">
                      <CategoryIcon category={report.category} />
                      <span className="truncate">#{report.trackingCode}</span>
                    </span>
                    <span className={`shrink-0 text-[10px] font-bold ${priorityColor}`}>
                      <PrioritySignal priority={priority} t={t} />
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs font-semibold leading-5 text-slate-800">{report.defectDescription}</p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-600">
                    <span className="inline-flex min-w-0 items-center gap-1 truncate">
                      <MapPin className="size-3 shrink-0 text-teal-700" />
                      {report.wardOrLocality} · {report.landmark}
                    </span>
                    <time className="shrink-0" dateTime={report.submittedAt}>{relativeTime(report.submittedAt, language)}</time>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold capitalize text-slate-700">
                      {t(report.status === 'submitted' ? 'statusSubmitted' : report.status === 'under_review' ? 'statusUnderReview' : report.status === 'assigned' ? 'statusAssigned' : report.status === 'in_progress' ? 'statusInProgress' : report.status === 'resolved' ? 'statusResolved' : 'rejected')}
                    </span>
                    <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${
                      slaCountdown(report, t) === t('slaOverdue')
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-50 text-amber-900'
                    }`}>
                      <Clock3 className="mr-1 inline size-3" />{slaCountdown(report, t)}
                    </span>
                    {report.repeatReportCount > 0 && (
                      <span className="rounded-full bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-800">
                        {report.repeatReportCount + 1}x {t('cluster')}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="relative z-0 isolate min-h-[560px] p-3 sm:p-4">
          <InteractiveMap
            reports={filteredReports}
            height="h-[calc(100vh-250px)] min-h-[560px]"
            selectedReportId={selectedReportId}
            onSelectReport={setSelectedReportId}
          />
        </div>
      </div>

      {selectedReport && (
        <div
          className="fixed inset-0 z-[1000] flex justify-end bg-slate-950/30"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedReportId(null);
              setConfirmDeleteId(null);
              setDeleteError(null);
            }
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-drawer-title"
            className="flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white shadow-2xl"
          >
            <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white p-5">
              <div>
                <p className="font-mono text-xs font-bold text-teal-800">#{selectedReport.trackingCode}</p>
                <h2 id="report-drawer-title" className="mt-1 text-lg font-extrabold">{selectedReport.defectDescription}</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedReportId(null);
                  setConfirmDeleteId(null);
                  setDeleteError(null);
                }}
                aria-label={t('closeIncidentDetails')}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </header>
            <div className="flex flex-col gap-5 p-5">
              {selectedReport.evidenceUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selectedReport.evidenceUrl}
                  alt={`Photo evidence for ${selectedReport.trackingCode}`}
                  className="max-h-64 w-full rounded-xl border border-slate-200 object-cover"
                />
              )}
              {selectedReport.repeatReportCount > 0 && (
                <div className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-bold ${
                  selectedReport.communityImpactEscalated
                    ? 'border-rose-300 bg-rose-50 text-rose-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}>
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>
                    {t('repeatHazardDetected')} ({selectedReport.repeatReportCount} {t('priorReports')})
                    {selectedReport.communityImpactEscalated && ` · ${t('communityImpactEscalation')}`}
                  </span>
                </div>
              )}
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-teal-50 px-3 py-1.5 font-bold text-teal-900">
                  {selectedReport.departmentName
                    ? t(DEPARTMENT_TRANSLATION_KEYS[selectedReport.departmentName] || selectedReport.departmentName)
                    : t('departmentPending')}
                </span>
                <span className={`rounded-full px-3 py-1.5 font-extrabold ${
                  getPriority(selectedReport) === 'P1' ? 'bg-rose-100 text-rose-900' :
                    getPriority(selectedReport) === 'P2' ? 'bg-amber-100 text-amber-900' : 'bg-sky-100 text-sky-900'
                }`}>
                  {getPriority(selectedReport)} · {selectedReport.estimatedSla}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-2">
                {[
                  [t('wardLocality'), selectedReport.wardOrLocality],
                  [t('landmark'), selectedReport.landmark],
                  [t('defect'), selectedReport.defectDescription],
                  [t('reportedDuration'), selectedReport.reportedDuration],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-slate-50 p-3">
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</dt>
                    <dd className="mt-1 text-xs font-semibold text-slate-800">{value}</dd>
                  </div>
                ))}
              </dl>
              <section className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-extrabold">{t('citizenSummary')}</h3>
                  <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
                    {(['en', 'local'] as const).map((value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setSummaryLanguage(value)}
                        aria-pressed={summaryLanguage === value}
                        className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                          summaryLanguage === value ? 'bg-white text-teal-900 shadow-sm' : 'text-slate-600'
                        }`}
                      >
                        {value === 'en' ? t('english') : t('marathiHindi')}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="mt-3 text-sm leading-6 text-slate-700">{selectedReport.bilingualSummary[summaryLanguage]}</p>
              </section>
              <section className="rounded-xl border border-slate-200 p-4">
                <h3 className="text-sm font-extrabold">{t('reportDetails')}</h3>
                <p className="mt-2 text-xs leading-5 text-slate-700">{selectedReport.description}</p>
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-600">
                  <MapPin className="size-3.5 text-teal-700" />{selectedReport.locationText}
                </p>
              </section>
              <form onSubmit={updateStatus} className="rounded-xl border border-slate-200 p-4">
                <input type="hidden" name="reportId" value={selectedReport.id} />
                <label htmlFor="drawer-status" className="text-sm font-extrabold">{t('updateStatus')}</label>
                <div className="mt-2 flex gap-2">
                  <select
                    id="drawer-status"
                    name="newStatus"
                    defaultValue={selectedReport.status}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="submitted">{t('newOpen')}</option>
                    <option value="under_review">{t('underReview')}</option>
                    <option value="assigned">{t('assigned')}</option>
                    <option value="in_progress">{t('inProgress')}</option>
                    <option value="resolved">{t('statusResolved')}</option>
                    <option value="rejected">{t('rejected')}</option>
                  </select>
                  <button
                    type="submit"
                    disabled={isUpdatingStatus}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-800 px-3 py-2 text-xs font-bold text-white disabled:opacity-60"
                  >
                    {isUpdatingStatus ? t('saving') : <><CheckCircle2 className="size-3.5" /> {t('save')}</>}
                  </button>
                </div>
                {statusError && <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">{statusError}</p>}
              </form>
              <section className="rounded-xl border border-rose-200 bg-rose-50/60 p-4">
                <h3 className="text-sm font-extrabold text-rose-950">Delete Report</h3>
                <p className="mt-1 text-xs text-rose-900/90">
                  Permanently remove unwanted, spam, or test report #{selectedReport.trackingCode}.
                </p>
                {confirmDeleteId !== selectedReport.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError(null);
                      setConfirmDeleteId(selectedReport.id);
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-600 hover:text-white"
                  >
                    <Trash2 className="size-3.5" /> Delete report
                  </button>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => handleDeleteReport(selectedReport.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-60"
                    >
                      <Trash2 className="size-3.5" /> {isDeleting ? 'Deleting…' : 'Confirm delete'}
                    </button>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => {
                        setConfirmDeleteId(null);
                        setDeleteError(null);
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      Cancel
                    </button>
                  </div>
                )}
                {deleteError && <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">{deleteError}</p>}
              </section>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
