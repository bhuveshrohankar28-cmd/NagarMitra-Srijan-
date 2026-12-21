import { createBrowserClient } from '@supabase/ssr';
import { getSupabasePublicConfig } from './config';

export function createClient() {
  const { supabaseUrl, supabasePublicKey } = getSupabasePublicConfig();

  return createBrowserClient(
    supabaseUrl,
    supabasePublicKey
  );
}
