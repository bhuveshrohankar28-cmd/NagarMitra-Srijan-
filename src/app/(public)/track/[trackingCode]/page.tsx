import { GetPublicTrackingViewUseCase } from '@/features/tracking/application/GetPublicTrackingViewUseCase';
import { TrackingDetailsClient } from '@/features/tracking/presentation/TrackingDetailsClient';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function generateMetadata({ params }: { params: Promise<{ trackingCode: string }> }): Promise<Metadata> {
  const { trackingCode } = await params;
  return {
    title: `Track ${trackingCode} | NagarMitra`,
    description: `Public progress for civic report ${trackingCode}.`,
  };
}

export default async function TrackingDetailPage({ params }: { params: Promise<{ trackingCode: string }> }) {
  const { trackingCode } = await params;
  const result = await new GetPublicTrackingViewUseCase().execute(trackingCode);
  if (!result.success) notFound();

  return <TrackingDetailsClient report={result.data} />;
}
