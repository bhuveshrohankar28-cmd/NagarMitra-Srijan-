'use client';

import { InteractiveMap, type MapReportItem } from '@/shared/presentation/components/InteractiveMap';
import { MapPin, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

export interface PublicMapReport extends MapReportItem {
  priorityCode: 'P1' | 'P2' | 'P3';
  wardOrLocality: string;
  landmark: string;
  repeatReportCount: number;
  submittedAt: string;
}

export function PublicMapView({ reports }: { reports: PublicMapReport[] }) {
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState<'all' | 'P1' | 'P2' | 'P3'>('all');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  const filteredReports = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return reports.filter((report) => {
      if (priority !== 'all' && report.priorityCode !== priority) return false;
      if (!normalizedQuery) return true;
      return [
        report.trackingCode,
        report.description,
        report.wardOrLocality,
        report.landmark,
        report.locationText,
      ].some((value) => value.toLocaleLowerCase().includes(normalizedQuery));
    });
  }, [reports, query, priority]);

  return (
    <main className="min-h-screen bg-slate-100 text-slate-950">
      <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-teal-700">NagarMitra · Vidarbha</p>
        <h1 className="mt-1 text-xl font-extrabold">Public Civic Incident Map</h1>
        <p className="mt-1 text-xs text-slate-600">Explore verified report locations and priority without exposing citizen contact details.</p>
      </header>
      <div className="grid min-h-[calc(100vh-95px)] lg:grid-cols-[minmax(300px,0.38fr)_minmax(0,1fr)]">
        <aside className="flex min-h-[360px] flex-col border-r border-slate-200 bg-white">
          <div className="flex flex-col gap-2 border-b border-slate-200 p-3">
            <label className="relative">
              <span className="sr-only">Search public reports</span>
              <Search className="absolute left-3 top-2.5 size-4 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search ward, landmark, or ticket"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs outline-none focus:border-teal-700"
              />
            </label>
            <label>
              <span className="sr-only">Filter reports by priority</span>
              <select
                value={priority}
                onChange={(event) => setPriority(event.target.value as 'all' | 'P1' | 'P2' | 'P3')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="all">All priority levels</option>
                <option value="P1">P1 · Critical</option>
                <option value="P2">P2 · Normal</option>
                <option value="P3">P3 · Low urgency</option>
              </select>
            </label>
            <p className="text-[11px] font-semibold text-slate-500">{filteredReports.length} public reports</p>
          </div>
          <div className="flex-1 overflow-y-auto">
            {filteredReports.map((report) => (
              <button
                key={report.id}
                type="button"
                onClick={() => setSelectedReportId(report.id)}
                aria-pressed={selectedReportId === report.id}
                className={`block w-full border-b border-slate-100 p-4 text-left hover:bg-teal-50 ${
                  selectedReportId === report.id ? 'border-l-4 border-l-teal-700 bg-teal-50' : ''
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-extrabold text-teal-900">#{report.trackingCode}</span>
                  <span className={`rounded-full px-2 py-1 text-[10px] font-extrabold ${
                    report.priorityCode === 'P1' ? 'bg-rose-100 text-rose-900' :
                      report.priorityCode === 'P2' ? 'bg-amber-100 text-amber-900' : 'bg-sky-100 text-sky-900'
                  }`}>
                    {report.priorityCode} · {report.estimatedSla}
                  </span>
                </span>
                <span className="mt-2 block text-xs font-semibold text-slate-800">{report.description}</span>
                <span className="mt-2 flex items-center gap-1 text-[10px] text-slate-600">
                  <MapPin className="size-3 text-teal-700" />{report.wardOrLocality} · {report.landmark}
                </span>
                {report.repeatReportCount > 0 && (
                  <span className="mt-2 inline-flex rounded-full bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-800">
                    Repeat hazard · {report.repeatReportCount + 1} reports
                  </span>
                )}
              </button>
            ))}
            {filteredReports.length === 0 && (
              <p className="p-6 text-center text-xs text-slate-500">No public incidents match these filters.</p>
            )}
          </div>
        </aside>
        <div className="min-h-[560px] p-3 sm:p-4">
          <InteractiveMap
            reports={filteredReports}
            height="h-[calc(100vh-125px)] min-h-[560px]"
            selectedReportId={selectedReportId}
            onSelectReport={setSelectedReportId}
          />
        </div>
      </div>
    </main>
  );
}
