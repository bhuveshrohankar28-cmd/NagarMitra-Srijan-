'use client';

import { deleteReportAction } from '@/features/government-management/presentation/managementActions';
import { AlertCircle, Loader2, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

interface DeleteReportCardProps {
  reportId: string;
  trackingCode: string;
}

export function DeleteReportCard({ reportId, trackingCode }: DeleteReportCardProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleConfirmDelete = () => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.append('reportId', reportId);
      if (reason.trim()) {
        formData.append('reason', reason.trim());
      }

      const result = await deleteReportAction(formData);
      if (!result.success) {
        setError(result.error || 'Failed to delete report.');
        return;
      }

      router.push('/government/dashboard');
      router.refresh();
    });
  };

  return (
    <div className="rounded-3xl border border-rose-200 bg-rose-50/60 p-6 shadow-xl space-y-4">
      <div className="flex items-center gap-2 border-b border-rose-200 pb-3">
        <Trash2 className="w-4 h-4 text-rose-700" />
        <h3 className="text-sm font-extrabold text-rose-950">Delete Report</h3>
      </div>

      <p className="text-xs leading-relaxed text-rose-900/90">
        Permanently remove unwanted, spam, or test report{' '}
        <span className="font-mono font-bold">{trackingCode}</span> and its associated records.
        This action cannot be undone.
      </p>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-300 bg-white p-3 text-xs font-semibold text-rose-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {!confirming ? (
        <button
          type="button"
          onClick={() => {
            setError(null);
            setConfirming(true);
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 py-2.5 text-xs font-extrabold text-rose-700 transition hover:bg-rose-600 hover:text-white"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Delete Report
        </button>
      ) : (
        <div className="space-y-3">
          <div>
            <label
              htmlFor="delete-report-reason"
              className="block text-[11px] font-bold text-rose-900 mb-1"
            >
              Reason <span className="font-normal text-rose-700">(optional, saved in audit log)</span>
            </label>
            <input
              id="delete-report-reason"
              type="text"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={isPending}
              placeholder="e.g. Test message, spam, duplicate"
              className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:opacity-60"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={isPending}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-700 px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-rose-800 disabled:opacity-60"
            >
              {isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              Confirm Delete
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                setError(null);
                setReason('');
              }}
              disabled={isPending}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
