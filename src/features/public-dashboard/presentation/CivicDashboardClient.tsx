'use client';

import {
  getResolutionHours,
  type CivicPulseData,
  type PublicPulseReport,
} from '@/features/public-dashboard/domain/civic-pulse';
import type { IssueCategory, ReportStatus } from '@/shared/domain/types';
import {
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Construction,
  Droplets,
  ExternalLink,
  Lightbulb,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, type FormEvent } from 'react';

type StatusFilter = 'all' | 'resolved' | 'in_progress' | 'open';
type CategoryFilter = 'all' | IssueCategory;
type SortMode = 'newest' | 'priority';
type LeaderboardTab = 'departments' | 'wards';

const CATEGORY_META: Record<
  IssueCategory,
  { label: string; shortLabel: string; color: string; barColor: string }
> = {
  pothole: {
    label: 'Roads & Potholes',
    shortLabel: 'Roads',
    color: 'bg-amber-50 text-amber-900 border-amber-200',
    barColor: 'bg-amber-600',
  },
  water_leak: {
    label: 'Water & Sewerage',
    shortLabel: 'Water',
    color: 'bg-sky-50 text-sky-900 border-sky-200',
    barColor: 'bg-sky-600',
  },
  broken_streetlight: {
    label: 'Streetlights & Power',
    shortLabel: 'Lighting',
    color: 'bg-yellow-50 text-yellow-900 border-yellow-300',
    barColor: 'bg-yellow-600',
  },
  illegal_dumping: {
    label: 'Waste & Dumping',
    shortLabel: 'Waste',
    color: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    barColor: 'bg-emerald-700',
  },
  other: {
    label: 'Health & Sanitation',
    shortLabel: 'Sanitation',
    color: 'bg-stone-100 text-stone-800 border-stone-300',
    barColor: 'bg-stone-600',
  },
};

const STATUS_BADGE: Record<ReportStatus, { label: string; className: string }> = {
  submitted: { label: 'Open', className: 'bg-stone-100 text-stone-800 border-stone-300' },
  under_review: { label: 'Under review', className: 'bg-amber-50 text-amber-900 border-amber-200' },
  assigned: { label: 'Assigned', className: 'bg-indigo-50 text-indigo-900 border-indigo-200' },
  in_progress: { label: 'In progress', className: 'bg-sky-50 text-sky-900 border-sky-200' },
  resolved: { label: 'Resolved', className: 'bg-emerald-50 text-emerald-900 border-emerald-300' },
  rejected: { label: 'Closed', className: 'bg-rose-50 text-rose-900 border-rose-200' },
};

function CategoryIcon({ category, className = 'size-4' }: { category: IssueCategory; className?: string }) {
  if (category === 'pothole') return <Construction className={className} />;
  if (category === 'water_leak') return <Droplets className={className} />;
  if (category === 'broken_streetlight') return <Lightbulb className={className} />;
  if (category === 'illegal_dumping') return <Trash2 className={className} />;
  return <Sparkles className={className} />;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function formatDuration(hours: number | null): string {
  if (hours === null) return '—';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 24) return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)}h`;
  return `${Math.round(hours / 24)}d`;
}

function priorityRank(code: string): number {
  if (code === 'P1') return 0;
  if (code === 'P2') return 1;
  return 2;
}

function rankBadgeStyle(rank: number): string {
  if (rank === 1) return 'bg-amber-100 text-amber-900 border-amber-300';
  if (rank === 2) return 'bg-stone-200 text-stone-800 border-stone-300';
  if (rank === 3) return 'bg-orange-100 text-orange-900 border-orange-300';
  return 'bg-white text-stone-600 border-stone-200';
}

function cleanDisplayLocation(ward: string, landmark: string): string {
  const isPlaceholder = (value: string) =>
    !value ||
    /^(unassigned ward|not specified|unknown)$/i.test(value.trim()) ||
    /location pending|locality detected from whatsapp/i.test(value);

  const parts = [ward, landmark].filter((part) => !isPlaceholder(part));
  return parts.length > 0 ? parts.join(' · ') : 'Amravati region';
}

export function CivicDashboardClient({
  reports,
  pulse,
}: {
  reports: PublicPulseReport[];
  pulse: CivicPulseData;
}) {
  const router = useRouter();
  const ledgerRef = useRef<HTMLElement | null>(null);

  const [quickCode, setQuickCode] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [leaderboardTab, setLeaderboardTab] = useState<LeaderboardTab>('departments');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(8);

  const handleQuickTrack = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = quickCode.trim();
    if (cleaned) {
      router.push(`/track/${encodeURIComponent(cleaned)}`);
    }
  };

  const jumpToFilteredLedger = (next: {
    status?: StatusFilter;
    category?: CategoryFilter;
    department?: string;
    search?: string;
  }) => {
    if (next.status !== undefined) setStatusFilter(next.status);
    if (next.category !== undefined) setCategoryFilter(next.category);
    if (next.department !== undefined) setDepartmentFilter(next.department);
    if (next.search !== undefined) setSearchQuery(next.search);
    setVisibleCount(8);
    ledgerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const filteredReports = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();

    return [...reports]
      .filter((report) => {
        if (statusFilter === 'resolved' && report.status !== 'resolved') return false;
        if (
          statusFilter === 'in_progress' &&
          !['under_review', 'assigned', 'in_progress'].includes(report.status)
        ) {
          return false;
        }
        if (statusFilter === 'open' && report.status !== 'submitted') return false;
        if (categoryFilter !== 'all' && report.category !== categoryFilter) return false;
        if (departmentFilter !== 'all' && report.departmentName !== departmentFilter) return false;
        if (!query) return true;
        return [
          report.trackingCode,
          report.defectDescription,
          report.wardOrLocality,
          report.landmark,
          report.departmentName,
          CATEGORY_META[report.category]?.label || report.category,
        ].some((field) => field.toLocaleLowerCase().includes(query));
      })
      .sort((a, b) => {
        if (sortMode === 'priority') {
          const diff = priorityRank(a.priorityCode) - priorityRank(b.priorityCode);
          if (diff !== 0) return diff;
        }
        return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
      });
  }, [reports, statusFilter, categoryFilter, departmentFilter, searchQuery, sortMode]);

  const displayedReports = filteredReports.slice(0, visibleCount);
  const hasActiveFilters =
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    departmentFilter !== 'all' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setStatusFilter('all');
    setCategoryFilter('all');
    setDepartmentFilter('all');
    setSearchQuery('');
    setVisibleCount(8);
  };

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-12 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {/* Editorial Hero + Live Municipal Pulse */}
      <section className="grid gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:items-start lg:gap-12">
        <div className="flex flex-col items-start gap-6">
          <div className="inline-flex items-center gap-2 border-l-2 border-teal-800 pl-3 text-xs font-bold uppercase tracking-[0.14em] text-teal-900">
            <span>Amravati &amp; Vidarbha</span>
            <span className="text-stone-400">·</span>
            <span className="inline-flex items-center gap-1.5 text-emerald-800">
              <span className="size-2 rounded-full bg-emerald-600" />
              Live ledger
            </span>
          </div>

          <div className="space-y-4">
            <h1 className="max-w-2xl text-4xl font-black leading-[1.06] tracking-[-0.03em] text-slate-950 sm:text-5xl lg:text-[3.4rem]">
              Every civic issue reported, tracked, and accounted for.
            </h1>
            <p className="max-w-xl text-base leading-7 text-stone-600">
              Follow real neighborhood repairs from report to resolution, check which municipal teams
              are closing cases fastest, or submit a new issue in under a minute.
            </p>
          </div>

          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link
              href="/report/new"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0d4f49] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#093c37]"
            >
              Report an issue <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/map"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 transition hover:border-stone-400 hover:bg-stone-50"
            >
              <MapIcon className="size-4 text-teal-800" /> Explore live map
            </Link>
          </div>

          {/* Inline Quick Tracker */}
          <form
            onSubmit={handleQuickTrack}
            className="w-full max-w-lg rounded-2xl border border-stone-300/90 bg-white p-2 shadow-sm"
          >
            <label htmlFor="home-quick-track" className="sr-only">
              Track a complaint by tracking code
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
                <input
                  id="home-quick-track"
                  type="text"
                  value={quickCode}
                  onChange={(event) => setQuickCode(event.target.value)}
                  placeholder="Enter tracking code (e.g. NM-4KEU or TRK-...)"
                  autoCapitalize="characters"
                  className="w-full rounded-xl bg-transparent py-2.5 pl-9 pr-3 font-mono text-sm font-semibold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-stone-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-slate-800"
              >
                Track
              </button>
            </div>
          </form>

          <p className="flex items-center gap-2 text-xs font-medium text-stone-500">
            <ShieldCheck className="size-4 text-teal-800" />
            No login needed for citizens. Names and phone numbers are never shown publicly.
          </p>
        </div>

        {/* Real Live Municipal Pulse Card */}
        <aside className="rounded-2xl border border-stone-300/90 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-stone-500">
                Public Pulse
              </p>
              <h2 className="mt-0.5 text-base font-extrabold text-slate-950">
                Municipal Scorecard
              </h2>
            </div>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-900 tabular-nums">
              {pulse.stats.total} logged
            </span>
          </div>

          <div className="grid grid-cols-3 divide-x divide-stone-200 border-b border-stone-200">
            <button
              type="button"
              onClick={() => jumpToFilteredLedger({ status: 'resolved', department: 'all' })}
              className="group p-4 text-left transition hover:bg-emerald-50/50"
            >
              <span className="block text-[11px] font-bold text-emerald-800">Resolved</span>
              <span className="mt-1 block text-3xl font-black tracking-tight text-slate-950 tabular-nums">
                {pulse.stats.resolved}
              </span>
              <span className="mt-1 block text-[11px] font-medium text-stone-500 group-hover:text-emerald-800">
                View closed →
              </span>
            </button>
            <button
              type="button"
              onClick={() => jumpToFilteredLedger({ status: 'in_progress', department: 'all' })}
              className="group p-4 text-left transition hover:bg-sky-50/50"
            >
              <span className="block text-[11px] font-bold text-sky-800">In progress</span>
              <span className="mt-1 block text-3xl font-black tracking-tight text-slate-950 tabular-nums">
                {pulse.stats.inProgress}
              </span>
              <span className="mt-1 block text-[11px] font-medium text-stone-500 group-hover:text-sky-800">
                View active →
              </span>
            </button>
            <button
              type="button"
              onClick={() => jumpToFilteredLedger({ status: 'open', department: 'all' })}
              className="group p-4 text-left transition hover:bg-stone-50"
            >
              <span className="block text-[11px] font-bold text-stone-600">Open queue</span>
              <span className="mt-1 block text-3xl font-black tracking-tight text-slate-950 tabular-nums">
                {pulse.stats.open}
              </span>
              <span className="mt-1 block text-[11px] font-medium text-stone-500 group-hover:text-slate-900">
                View open →
              </span>
            </button>
          </div>

          <div className="space-y-4 p-5">
            <div>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-stone-700">Resolution rate</span>
                <span className="text-slate-950 tabular-nums">{pulse.stats.resolutionRate}%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
                <div
                  className="h-full rounded-full bg-[#0d4f49] transition-all duration-500"
                  style={{ width: `${Math.max(pulse.stats.resolutionRate, pulse.stats.resolved > 0 ? 4 : 0)}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-stone-500">
                <span className="inline-flex items-center gap-1">
                  <Clock3 className="size-3.5" />
                  Avg. resolution:{' '}
                  <strong className="font-bold text-slate-800 tabular-nums">
                    {pulse.stats.avgResolutionHours !== null
                      ? formatDuration(pulse.stats.avgResolutionHours)
                      : 'Tracking live'}
                  </strong>
                </span>
                <span>Click any bar to filter</span>
              </div>
            </div>

            <div className="space-y-2 border-t border-stone-100 pt-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-stone-500">
                Issues by category
              </p>
              <div className="space-y-1.5">
                {pulse.categories.map((item) => {
                  const meta = CATEGORY_META[item.category];
                  return (
                    <button
                      key={item.category}
                      type="button"
                      onClick={() =>
                        jumpToFilteredLedger({
                          category: item.category,
                          status: 'all',
                          department: 'all',
                        })
                      }
                      className="flex w-full items-center gap-3 rounded-lg px-1.5 py-1 text-left transition hover:bg-stone-50"
                    >
                      <span className="flex w-24 shrink-0 items-center gap-1.5 text-xs font-semibold text-stone-700">
                        <CategoryIcon category={item.category} className="size-3.5 text-stone-500" />
                        {meta.shortLabel}
                      </span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
                        <span
                          className={`block h-full rounded-full ${meta.barColor}`}
                          style={{ width: `${item.count > 0 ? Math.max(item.percentage, 6) : 0}%` }}
                        />
                      </span>
                      <span className="w-8 shrink-0 text-right font-mono text-xs font-bold text-slate-800 tabular-nums">
                        {item.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>
      </section>

      {/* Main Workspace: Interactive Issue Ledger + Honour Leaderboard */}
      <section className="grid gap-8 lg:grid-cols-[1.45fr_0.95fr] lg:items-start">
        {/* Interactive Civic Issue Ledger */}
        <section
          ref={ledgerRef}
          aria-labelledby="civic-ledger-heading"
          className="scroll-mt-24 rounded-2xl border border-stone-300/90 bg-white shadow-sm"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 px-5 py-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-teal-800">
                Public Activity
              </p>
              <h2 id="civic-ledger-heading" className="mt-0.5 text-xl font-extrabold tracking-tight text-slate-950">
                Live Issue Ledger
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="ledger-sort" className="text-[11px] font-bold text-stone-500">
                Sort
              </label>
              <select
                id="ledger-sort"
                value={sortMode}
                onChange={(event) => setSortMode(event.target.value as SortMode)}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:border-teal-700 focus:outline-none"
              >
                <option value="newest">Newest first</option>
                <option value="priority">Highest priority</option>
              </select>
            </div>
          </div>

          {/* Filter Toolbar */}
          <div className="space-y-3 border-b border-stone-200 bg-stone-50/70 px-5 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by status">
                {(
                  [
                    ['all', `All (${pulse.stats.total})`],
                    ['resolved', `Resolved (${pulse.stats.resolved})`],
                    ['in_progress', `In progress (${pulse.stats.inProgress})`],
                    ['open', `Open (${pulse.stats.open})`],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === value}
                    onClick={() => {
                      setStatusFilter(value);
                      setVisibleCount(8);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition tabular-nums ${
                      statusFilter === value
                        ? 'bg-slate-900 text-white'
                        : 'border border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:text-slate-950'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-bold text-teal-800 hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => {
                    setSearchQuery(event.target.value);
                    setVisibleCount(8);
                  }}
                  placeholder="Search tracking code, ward, landmark, or department..."
                  className="w-full rounded-lg border border-stone-300 bg-white py-2 pl-8 pr-3 text-xs font-medium text-slate-900 placeholder:text-stone-400 focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div className="flex gap-1 overflow-x-auto pb-0.5">
                {(['all', 'pothole', 'water_leak', 'broken_streetlight', 'illegal_dumping', 'other'] as const).map(
                  (category) => (
                    <button
                      key={category}
                      type="button"
                      onClick={() => {
                        setCategoryFilter(category);
                        setVisibleCount(8);
                      }}
                      className={`shrink-0 rounded-md px-2.5 py-1.5 text-[11px] font-bold transition ${
                        categoryFilter === category
                          ? 'bg-[#0d4f49] text-white'
                          : 'border border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                      }`}
                    >
                      {category === 'all' ? 'All types' : CATEGORY_META[category].shortLabel}
                    </button>
                  )
                )}
              </div>
            </div>

            {departmentFilter !== 'all' && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-stone-500">Department:</span>
                <button
                  type="button"
                  onClick={() => setDepartmentFilter('all')}
                  className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 font-bold text-teal-900 hover:bg-teal-100"
                >
                  {departmentFilter} ×
                </button>
              </div>
            )}
          </div>

          {/* Ledger Rows */}
          {displayedReports.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-sm font-bold text-slate-800">No matching public reports yet.</p>
              <p className="mt-1 text-xs text-stone-500">
                Try clearing a filter, or report an issue so your neighborhood appears here.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-stone-50"
                >
                  Reset filters
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-stone-200">
              {displayedReports.map((report) => {
                const isExpanded = expandedId === report.id;
                const statusMeta = STATUS_BADGE[report.status] ?? STATUS_BADGE.submitted;
                const categoryMeta = CATEGORY_META[report.category] ?? CATEGORY_META.other;
                const resolvedInHours = getResolutionHours(report.submittedAt, report.resolvedAt);
                const locationLabel = cleanDisplayLocation(report.wardOrLocality, report.landmark);

                return (
                  <li key={report.id} className="transition hover:bg-stone-50/70">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : report.id)}
                      aria-expanded={isExpanded}
                      className="flex w-full items-start gap-3 px-5 py-4 text-left"
                    >
                      <span
                        className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border ${categoryMeta.color}`}
                      >
                        <CategoryIcon category={report.category} className="size-4" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-mono text-xs font-extrabold text-teal-900">
                            {report.trackingCode}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${statusMeta.className}`}
                          >
                            {report.status === 'resolved' && <CheckCircle2 className="mr-1 size-3" />}
                            {statusMeta.label}
                          </span>
                          {report.priorityCode === 'P1' && (
                            <span className="rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-800">
                              P1 Urgent
                            </span>
                          )}
                          {report.status === 'resolved' && resolvedInHours !== null && (
                            <span className="text-[11px] font-bold text-emerald-800 tabular-nums">
                              Closed in {formatDuration(resolvedInHours)}
                            </span>
                          )}
                        </div>

                        <p className="mt-1 truncate text-sm font-bold text-slate-900">
                          {report.defectDescription || categoryMeta.label}
                        </p>

                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3 text-stone-400" />
                            {locationLabel}
                          </span>
                          <span>·</span>
                          <span>{report.departmentName}</span>
                          <span>·</span>
                          <span className="tabular-nums">{formatShortDate(report.submittedAt)}</span>
                        </div>
                      </div>

                      <ChevronDown
                        className={`mt-1 size-4 shrink-0 text-stone-400 transition-transform ${
                          isExpanded ? 'rotate-180 text-slate-800' : ''
                        }`}
                      />
                    </button>

                    {isExpanded && (
                      <div className="border-t border-stone-100 bg-stone-50/80 px-5 py-4 pl-[4.25rem]">
                        <p className="text-xs leading-6 text-stone-700">
                          {report.bilingualSummary?.en || report.defectDescription}
                        </p>
                        {report.bilingualSummary?.local && (
                          <p className="mt-1 text-xs leading-6 text-stone-500">
                            {report.bilingualSummary.local}
                          </p>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <Link
                            href={`/track/${encodeURIComponent(report.trackingCode)}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d4f49] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#093c37]"
                          >
                            View full timeline <ExternalLink className="size-3" />
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              jumpToFilteredLedger({
                                department: report.departmentName,
                                status: 'all',
                              })
                            }
                            className="text-xs font-bold text-stone-600 hover:text-slate-950 hover:underline"
                          >
                            More from {report.departmentName}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {filteredReports.length > visibleCount && (
            <div className="border-t border-stone-200 px-5 py-3 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 8)}
                className="text-xs font-bold text-teal-800 hover:underline tabular-nums"
              >
                Show more ({filteredReports.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </section>

        {/* Honour Leaderboard */}
        <aside
          aria-labelledby="honour-leaderboard-heading"
          className="rounded-2xl border border-stone-300/90 bg-white shadow-sm lg:sticky lg:top-24"
        >
          <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-5 py-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#b45309]">
                <Award className="size-3.5" /> Public Accountability
              </p>
              <h2
                id="honour-leaderboard-heading"
                className="mt-0.5 text-xl font-extrabold tracking-tight text-slate-950"
              >
                Honour Leaderboard
              </h2>
            </div>
            <TrendingUp className="mt-1 size-5 text-stone-400" />
          </div>

          <div className="border-b border-stone-200 px-5 py-3">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={leaderboardTab === 'departments'}
                onClick={() => setLeaderboardTab('departments')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  leaderboardTab === 'departments'
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-stone-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="size-3.5" /> Departments
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={leaderboardTab === 'wards'}
                onClick={() => setLeaderboardTab('wards')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  leaderboardTab === 'wards'
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-stone-600 hover:text-slate-900'
                }`}
              >
                <MapPin className="size-3.5" /> Wards
              </button>
            </div>
            <p className="mt-2.5 text-[11px] leading-5 text-stone-500">
              {leaderboardTab === 'departments'
                ? 'Ranked strictly by verified resolved cases, resolution rate, and active progress.'
                : 'Named localities ranked by resolved issues and active community reporting.'}
            </p>
          </div>

          {leaderboardTab === 'departments' ? (
            <ol className="divide-y divide-stone-200">
              {pulse.departmentLeaderboard.map((row) => (
                <li key={row.department}>
                  <button
                    type="button"
                    onClick={() =>
                      jumpToFilteredLedger({
                        department: row.department,
                        status: 'all',
                        category: 'all',
                      })
                    }
                    className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-stone-50"
                  >
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-black tabular-nums ${rankBadgeStyle(
                        row.rank
                      )}`}
                    >
                      #{row.rank}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold text-slate-900">
                          {row.department}
                        </span>
                        <span className="shrink-0 font-mono text-xs font-black text-emerald-800 tabular-nums">
                          {row.resolved} solved
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-100">
                          <span
                            className={`block h-full rounded-full ${
                              row.rank === 1 && row.resolved > 0
                                ? 'bg-[#b45309]'
                                : 'bg-[#0d4f49]'
                            }`}
                            style={{
                              width: `${row.resolved > 0 ? Math.max(row.resolutionRate, 8) : 0}%`,
                            }}
                          />
                        </span>
                        <span className="w-9 text-right text-[11px] font-bold text-stone-600 tabular-nums">
                          {row.resolutionRate}%
                        </span>
                      </div>

                      <p className="mt-1 text-[11px] text-stone-500 tabular-nums">
                        {row.total} total · {row.inProgress} in progress · {row.open} open
                        {row.avgResolutionHours !== null &&
                          ` · avg ${formatDuration(row.avgResolutionHours)}`}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ol>
          ) : pulse.wardLeaderboard.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-stone-500">
              Ward rankings appear as soon as reports include a named locality or GPS pin.
            </div>
          ) : (
            <ol className="divide-y divide-stone-200">
              {pulse.wardLeaderboard.map((row) => (
                <li key={row.ward}>
                  <button
                    type="button"
                    onClick={() =>
                      jumpToFilteredLedger({
                        search: row.ward,
                        status: 'all',
                        department: 'all',
                        category: 'all',
                      })
                    }
                    className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-stone-50"
                  >
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-black tabular-nums ${rankBadgeStyle(
                        row.rank
                      )}`}
                    >
                      #{row.rank}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold text-slate-900">
                          {row.ward}
                        </span>
                        <span className="shrink-0 font-mono text-xs font-black text-emerald-800 tabular-nums">
                          {row.resolved} solved
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-100">
                          <span
                            className="block h-full rounded-full bg-[#0d4f49]"
                            style={{
                              width: `${row.resolved > 0 ? Math.max(row.resolutionRate, 8) : 0}%`,
                            }}
                          />
                        </span>
                        <span className="w-9 text-right text-[11px] font-bold text-stone-600 tabular-nums">
                          {row.resolutionRate}%
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-stone-500 tabular-nums">
                        {row.total} reported · {row.active} active
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </section>

      {/* Practical Reporting Channels Strip */}
      <section className="grid gap-4 border-t border-stone-300/80 pt-10 md:grid-cols-3">
        <div className="rounded-2xl border border-stone-300/90 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
            <MapPin className="size-4 text-teal-800" />
            Web report form
          </div>
          <p className="mt-2 text-xs leading-6 text-stone-600">
            Add a description, voice note in English/Hindi/Marathi, photo, and exact map pin.
          </p>
          <Link
            href="/report/new"
            className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-teal-800 hover:underline"
          >
            Open form <ArrowRight className="size-3.5" />
          </Link>
        </div>

        <div className="rounded-2xl border border-stone-300/90 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
            <MessageCircle className="size-4 text-emerald-700" />
            WhatsApp reporting
          </div>
          <p className="mt-2 text-xs leading-6 text-stone-600">
            Send a photo with a short caption, then share your WhatsApp location pin to log an issue directly.
          </p>
          <p className="mt-3 text-xs font-bold text-stone-500">
            Replies include your <span className="font-mono text-slate-800">NM-XXXX</span> code
          </p>
        </div>

        <div className="rounded-2xl border border-stone-300/90 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
            <MapIcon className="size-4 text-[#b45309]" />
            Neighborhood map
          </div>
          <p className="mt-2 text-xs leading-6 text-stone-600">
            See active hotspots across Vidarbha before submitting so repeated hazards escalate faster.
          </p>
          <Link
            href="/map"
            className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-teal-800 hover:underline"
          >
            Open live map <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </section>
    </main>
  );
}
