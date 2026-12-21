'use client';

import { logoutOfficialAction } from '@/features/government-management/presentation/authActions';
import { ExecutiveSummaryModal } from '@/features/government-management/presentation/ExecutiveSummaryModal';
import { LanguageToggle } from '@/shared/presentation/components/LanguageToggle';
import { useLanguage } from '@/shared/presentation/i18n/i18nContext';
import { MapPinned, PlusCircle, Shield } from 'lucide-react';
import Link from 'next/link';

export function GovernmentDashboardHeader() {
  const { t } = useLanguage();

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
      <Link href="/government/dashboard" className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-teal-800 text-white">
          <Shield className="size-5" />
        </span>
        <span>
          <span className="block text-sm font-extrabold text-slate-950">{t('operationsTitle')}</span>
          <span className="block text-[10px] font-semibold text-slate-500">{t('operationsSubtitle')}</span>
        </span>
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <LanguageToggle />
        <ExecutiveSummaryModal />
        <Link
          href="/map"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <MapPinned className="size-3.5" /> {t('publicMap')}
        </Link>
        <Link
          href="/report/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-800 px-3 py-2 text-xs font-bold text-white hover:bg-teal-900"
        >
          <PlusCircle className="size-3.5" /> {t('newReport')}
        </Link>
        <form action={logoutOfficialAction}>
          <button type="submit" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
            {t('signOut')}
          </button>
        </form>
      </div>
    </header>
  );
}
