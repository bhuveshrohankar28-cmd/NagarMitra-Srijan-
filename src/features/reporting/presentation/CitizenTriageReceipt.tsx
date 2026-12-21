'use client';

import type { TriageReportPreview } from '@/features/reporting/application/TriageReportPreviewUseCase';
import { AlertTriangle, Building2, Clock3, MapPin, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useLanguage } from '@/shared/presentation/i18n/i18nContext';
import { formatReportedDuration } from '@/features/ai-analysis/domain/reported-duration';

const DEPARTMENT_TRANSLATION_KEYS: Record<string, string> = {
  'Solid Waste Management': 'departmentSolidWaste',
  'Water Supply & Sewerage': 'departmentWater',
  'Roads & Infrastructure': 'departmentRoads',
  'Electrical & Lighting': 'departmentElectrical',
  'Public Health & Sanitation': 'departmentHealth',
};

export function CitizenTriageReceipt({
  triage,
  reportedAt,
}: {
  triage: TriageReportPreview;
  reportedAt?: string;
}) {
  const { t } = useLanguage();
  const [summaryLanguage, setSummaryLanguage] = useState<'en' | 'local'>('en');
  const reportedDuration = formatReportedDuration(triage.reportedDuration, reportedAt);
  const priorityStyles = {
    P1: 'border-rose-200 bg-rose-50 text-rose-900',
    P2: 'border-amber-200 bg-amber-50 text-amber-900',
    P3: 'border-sky-200 bg-sky-50 text-sky-900',
  }[triage.priorityCode];

  return (
    <section
      id="citizen-triage-receipt"
      aria-label={t('triageReceiptTitle')}
      className="rounded-2xl border border-teal-200 bg-white p-5 shadow-sm print:border-0 print:shadow-none"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 size-5 shrink-0 text-teal-700" />
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-extrabold text-slate-950">{t('triageReceiptTitle')}</h2>
            <p className="mt-1 text-xs text-slate-600">
              {t('triageReceiptDescription')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 print:hidden"
        >
          {t('printSavePdf')}
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-900">
          <Building2 className="size-3.5" /> {t(DEPARTMENT_TRANSLATION_KEYS[triage.recommendedDepartment])}
        </span>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold ${priorityStyles}`}>
          <Clock3 className="size-3.5" /> {triage.priorityCode} · {triage.estimatedSla}
        </span>
      </div>

      {triage.repeatReportCount > 0 && (
        <div
          role="status"
          className={`mt-4 flex items-start gap-2 rounded-xl border p-3 text-xs font-bold ${
            triage.communityImpactEscalated
              ? 'border-rose-300 bg-rose-50 text-rose-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            {t('repeatHazardDetected')} ({triage.repeatReportCount} {t('priorReports')})
            {triage.communityImpactEscalated && ` · ${t('communityImpactEscalation')}`}
          </span>
        </div>
      )}
      {!triage.hotspotCheckAvailable && (
        <p role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
          {t('hotspotUnavailable')}
        </p>
      )}

      <dl className="mt-4 grid gap-2 sm:grid-cols-2">
        {[
          ['wardLocality', triage.wardOrLocality],
          ['landmark', triage.landmark],
          ['defect', triage.defectDescription],
          ['reportedDuration', reportedDuration],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-slate-50 p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{t(label)}</dt>
            <dd className="mt-1 flex items-start gap-1.5 text-xs font-bold text-slate-800">
              {label === 'wardLocality' && <MapPin className="mt-0.5 size-3.5 shrink-0 text-teal-700" />}
              <span>{value}</span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 rounded-xl border border-slate-200 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold text-slate-900">{t('citizenFriendlySummary')}</h3>
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1 print:hidden" aria-label={t('citizenSummary')}>
            {(['en', 'local'] as const).map((language) => (
              <button
                key={language}
                type="button"
                onClick={() => setSummaryLanguage(language)}
                aria-pressed={summaryLanguage === language}
                className={`rounded-md px-2.5 py-1 text-[10px] font-bold ${
                  summaryLanguage === language ? 'bg-white text-teal-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {language === 'en' ? t('english') : t('marathiHindi')}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-700">
          {triage.bilingualSummary[summaryLanguage]}
        </p>
        <p className="sr-only print:not-sr-only print:mt-2 print:text-xs">
          English: {triage.bilingualSummary.en}
          <br />
          मराठी / हिंदी: {triage.bilingualSummary.local}
        </p>
      </div>
    </section>
  );
}
