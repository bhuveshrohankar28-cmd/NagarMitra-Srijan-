import { Metadata } from 'next';
import { TrackSearchClient } from '@/features/tracking/presentation/TrackSearchClient';

export const metadata: Metadata = {
  title: 'Track a Report | NagarMitra',
  description: 'See public progress updates for a civic infrastructure report.',
};

export default function TrackSearchPage() {
  return <TrackSearchClient />;
}
