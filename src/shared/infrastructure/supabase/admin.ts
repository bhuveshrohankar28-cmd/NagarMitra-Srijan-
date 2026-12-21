import { createClient } from '@supabase/supabase-js';
import { getSupabasePublicConfig } from './config';

export function createAdminClient() {
  const { supabaseUrl, supabasePublicKey } = getSupabasePublicConfig();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const key =
    serviceRoleKey && !serviceRoleKey.includes('placeholder')
      ? serviceRoleKey
      : supabasePublicKey;

  return createClient(supabaseUrl, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
