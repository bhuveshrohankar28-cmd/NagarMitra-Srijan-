import { normalizeSupabaseUrl } from './url';

type SupabasePublicEnvironment = {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
};

export function getSupabasePublicConfig(
  env: SupabasePublicEnvironment = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  }
): { supabaseUrl: string; supabasePublicKey: string } {
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL
    ? normalizeSupabaseUrl(env.NEXT_PUBLIC_SUPABASE_URL).trim()
    : '';
  if (!supabaseUrl) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL. Set the Supabase project URL in .env.local or your deployment environment.'
    );
  }

  const supabasePublicKey = (
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )?.trim();
  if (!supabasePublicKey) {
    throw new Error(
      'Missing Supabase public key. Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local or your deployment environment.'
    );
  }

  return { supabaseUrl, supabasePublicKey };
}
