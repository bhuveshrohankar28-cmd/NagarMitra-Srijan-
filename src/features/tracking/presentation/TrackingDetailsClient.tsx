'use client';

import type { PublicReportDTO, ReportStatus } from '@/shared/domain/types';
import { CitizenTriageReceipt } from '@/features/reporting/presentation/CitizenTriageReceipt';
import { ArrowLeft, Building2, Calendar, Check, Clock3, MapPin, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { PublicFooter, PublicNavigation } from '@/shared/presentation/components/PublicNavigation';
import { useLanguage } from '@/shared/presentation/i18n/i18nContext';

const STATUS_STEPS: ReportStatus[] = ['submitted', 'under_review', 'assigned', 'in_progress', 'resolved'];
const DEPARTMENT_TRANSLATION_KEYS: Record<string, string> = {
  'Solid Waste Management': 'departmentSolidWaste',
  'Water Supply & Sewerage': 'departmentWater',
  'Roads & Infrastructure': 'departmentRoads',
  'Electrical & Lighting': 'departmentElectrical',
  'Public Health & Sanitation': 'departmentHealth',
};

function statusTranslationKey(status: ReportStatus): string {
  switch (status) {
    case 'submitted':
      return 'statusSubmitted';
    case 'under_review':
      return 'statusUnderReview';
    case 'assigned':
      return 'statusAssigned';
    case 'in_progress':
      return 'statusInProgress';
    case 'resolved':
      return 'statusResolved';
    case 'rejected':
      return 'rejected';
  }
}

function categoryTranslationKey(category: PublicReportDTO['category']): string {
  switch (category) {
    case 'pothole':
      return 'catPothole';
    case 'broken_streetlight':
      return 'catBrokenStreetlight';
    case 'water_leak':
      return 'catWaterLeak';
    case 'illegal_dumping':
      return 'catIllegalDumping';
    case 'other':
      return 'catOther';
  }
}

export function TrackingDetailsClient({ report }: { report: PublicReportDTO }) {
  const { t, language } = useLanguage();
  const currentStep = STATUS_STEPS.indexOf(report.status);
  const locale = language === 'mr' ? 'mr-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
  const severityClass = report.severityLevel === 'critical'
    ? 'bg-rose-50 text-rose-800 ring-rose-200'
    : report.severityLevel === 'high'
      ? 'bg-amber-50 text-amber-800 ring-amber-200'
      : 'bg-sky-50 text-sky-800 ring-sky-200';
  const department = report.assignedDepartmentName || report.recommendedDepartment;

  return (
    <div className="public-page flex min-h-screen flex-col">
      <PublicNavigation />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <div className="flex items-center justify-between gap-3">
          <Link href="/track" className="inline-flex items-center gap-1.5 text-sm font-bold text-teal-800 hover:text-teal-950">
            <ArrowLeft className="size-4" /> {t('backToTracking')}
          </Link>
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1 font-mono text-xs font-bold text-slate-600">
            {report.trackingCode}
          </span>
        </div>

        <section className="public-panel rounded-3xl border border-slate-200 p-6 sm:p-8">
          <div className="flex flex-col gap-5 border-b border-slate-200 pb-6 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">{t(categoryTranslationKey(report.category))}</p>
              <h1 className="mt-2 max-w-3xl text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">{report.summary}</h1>
              <p className="mt-3 flex items-center gap-1.5 text-sm text-slate-600">
                <MapPin className="size-4 shrink-0 text-teal-700" />{report.locationText}
              </p>
            </div>
            <div className="shrink-0 rounded-2xl bg-teal-50 px-4 py-3 sm:text-right">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-teal-800">{t('currentStatus')}</p>
              <p className="mt-1 text-sm font-extrabold text-teal-950">{t(statusTranslationKey(report.status))}</p>
            </div>
          </div>
          <div className="mt-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">{t('progressSoFar')}</h2>
              <span className="text-xs text-slate-500">{t('updatesProgressHint')}</span>
            </div>
            <ol className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {STATUS_STEPS.map((step, index) => {
                const done = currentStep >= index;
                const current = currentStep === index;
                return (
                  <li key={step} className="flex items-center gap-2 sm:flex-col sm:items-start">
                    <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${current ? 'bg-teal-700 text-white ring-4 ring-teal-100' : done ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400'}`}>
                      {done && !current ? <Check className="size-4" /> : index + 1}
                    </span>
                    <span className={`text-xs font-semibold ${current ? 'text-teal-900' : done ? 'text-slate-700' : 'text-slate-400'}`}>
                      {t(statusTranslationKey(step))}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <CitizenTriageReceipt triage={report} reportedAt={report.submittedAt} />

        <div className="grid gap-6 lg:grid-cols-[1.5fr_0.85fr]">
          <section className="public-panel rounded-3xl border border-slate-200 p-6">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-950">
              <Clock3 className="size-5 text-teal-700" /> {t('publicUpdates')}
            </h2>
            <p className="mt-1 text-sm text-slate-600">{t('publicUpdatesDescription')}</p>
            {report.publicTimeline.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-600">
                {t('noPublicUpdates')}
              </div>
            ) : (
              <ol className="mt-6 flex flex-col gap-5">
                {report.publicTimeline.map((item, index) => {
                  const headerTitle = item.isProgressNote
                    ? t('progressNote')
                    : `${t('statusUpdate')}: ${t(statusTranslationKey(item.status))}`;
                  return (
                    <li key={`${item.timestamp}-${index}`} className="relative border-l-2 border-teal-100 pl-5">
                      <span className={`absolute -left-[5px] top-1 size-2 rounded-full ${item.isProgressNote ? 'bg-emerald-500' : 'bg-teal-600'}`} />
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{headerTitle}</h3>
                          {item.isProgressNote && (
                            <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                              {t('note')}
                            </span>
                          )}
                        </div>
                        <time className="text-xs text-slate-500">
                          {new Date(item.timestamp).toLocaleString(locale)}
                        </time>
                      </div>
                      {item.note && <p className="mt-2 text-sm leading-6 text-slate-700">{item.note}</p>}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <aside className="flex flex-col gap-4">
            <section className="public-panel rounded-3xl border border-slate-200 p-5">
              <h2 className="text-sm font-extrabold text-slate-950">{t('reportDetails')}</h2>
              <dl className="mt-4 flex flex-col gap-4 text-sm">
                <div className="flex gap-3">
                  <Building2 className="size-4 shrink-0 text-teal-700" />
                  <div>
                    <dt className="text-xs font-semibold text-slate-500">{t('responsibleDepartment')}</dt>
                    <dd className="mt-1 font-bold text-slate-800">{t(DEPARTMENT_TRANSLATION_KEYS[department] || department)}</dd>
                  </div>
                </div>
                <div className="flex gap-3">
                  <span className={`mt-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold capitalize ring-1 ${severityClass}`}>{t(`sev${report.severityLevel.charAt(0).toUpperCase()}${report.severityLevel.slice(1)}`)}</span>
                  <div>
                    <dt className="text-xs font-semibold text-slate-500">{t('priorityLevel')}</dt>
                    <dd className="mt-1 font-bold text-slate-800">
                      {report.priorityCode} · {report.estimatedSla}
                      <span className="block text-xs font-medium text-slate-500">
                        {Math.round(report.severityScore)} / 100 {t('severityScore')}
                      </span>
                    </dd>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Calendar className="size-4 shrink-0 text-teal-700" />
                  <div>
                    <dt className="text-xs font-semibold text-slate-500">{t('submitted')}</dt>
                    <dd className="mt-1 font-bold text-slate-800">{new Date(report.submittedAt).toLocaleDateString(locale)}</dd>
                  </div>
                </div>
              </dl>
            </section>
            <section className="rounded-3xl border border-teal-200 bg-teal-50 p-5">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-teal-950">
                <ShieldCheck className="size-4 text-teal-700" /> {t('yourPrivacy')}
              </h2>
              <p className="mt-2 text-xs leading-5 text-teal-900/80">{t('publicPrivacyDescription')}</p>
            </section>
          </aside>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
