import { describe, expect, it } from 'vitest';
import { getSupabasePublicConfig } from '@/shared/infrastructure/supabase/config';
import { normalizeSupabaseUrl } from '@/shared/infrastructure/supabase/url';

describe('normalizeSupabaseUrl', () => {
  it('strips whitespace, trailing slashes, and the PostgREST endpoint path', () => {
    expect(normalizeSupabaseUrl('  https://example.supabase.co/rest/v1/  '))
      .toBe('https://example.supabase.co');
  });

  it('prefers the publishable key and falls back to the anon key', () => {
    expect(
      getSupabasePublicConfig({
        NEXT_PUBLIC_SUPABASE_URL: ' https://example.supabase.co/ ',
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: ' publishable-key ',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
      })
    ).toEqual({
      supabaseUrl: 'https://example.supabase.co',
      supabasePublicKey: 'publishable-key',
    });

    expect(
      getSupabasePublicConfig({
        NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: ' anon-key ',
      }).supabasePublicKey
    ).toBe('anon-key');
  });

  it('throws an actionable diagnostic when URL or public key is missing', () => {
    expect(() => getSupabasePublicConfig({ NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key' }))
      .toThrow('Missing NEXT_PUBLIC_SUPABASE_URL');
    expect(() => getSupabasePublicConfig({ NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co' }))
      .toThrow('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY');
  });
});
