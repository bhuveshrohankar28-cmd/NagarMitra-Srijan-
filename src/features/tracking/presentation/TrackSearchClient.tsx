'use client';

import { ArrowRight, Search, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PublicFooter, PublicNavigation } from '@/shared/presentation/components/PublicNavigation';
import { useLanguage } from '@/shared/presentation/i18n/i18nContext';

export function TrackSearchClient() {
  const router = useRouter();
  const { t } = useLanguage();
  const [trackingCode, setTrackingCode] = useState('');

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = trackingCode.trim();
    if (code) router.push(`/track/${encodeURIComponent(code)}`);
  };

  return (
    <div className="public-page flex min-h-screen flex-col">
      <PublicNavigation />
      <main className="mx-auto flex w-full max-w-7xl flex-1 items-center justify-center px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <section className="public-panel grid w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200 md:grid-cols-[0.82fr_1.18fr]">
          <div className="flex flex-col justify-between bg-teal-800 p-7 text-white sm:p-9">
            <div>
              <span className="flex size-11 items-center justify-center rounded-2xl bg-white/15">
                <Search className="size-5" />
              </span>
              <p className="mt-7 text-xs font-bold uppercase tracking-[0.18em] text-teal-100">{t('publicProgress')}</p>
              <h1 className="mt-3 text-3xl font-extrabold leading-tight">{t('trackTitle')}</h1>
              <p className="mt-3 text-sm leading-6 text-teal-50/85">{t('trackDescription')}</p>
            </div>
            <p className="mt-10 flex items-center gap-2 text-xs font-medium text-teal-100">
              <ShieldCheck className="size-4" /> {t('privacyNeverShown')}
            </p>
          </div>
          <div className="p-7 sm:p-9">
            <h2 className="text-xl font-extrabold tracking-tight text-slate-950">{t('enterTrackingCode')}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{t('trackingCodeInstruction')}</p>
            <form onSubmit={handleSubmit} className="mt-7 flex flex-col gap-3">
              <label htmlFor="trackingCode" className="text-sm font-bold text-slate-800">{t('trackingCodeHelp')}</label>
              <input
                id="trackingCode"
                type="text"
                name="trackingCode"
                required
                value={trackingCode}
                onChange={(event) => setTrackingCode(event.target.value)}
                placeholder="TRK-XXXX-XXXX"
                autoCapitalize="characters"
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3.5 font-mono text-base font-bold tracking-[0.12em] text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-teal-900/15 transition hover:bg-teal-800"
              >
                {t('viewReportProgress')} <ArrowRight className="size-4" />
              </button>
            </form>
            <p className="mt-5 text-xs leading-5 text-slate-500">{t('cantFindCode')}</p>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
