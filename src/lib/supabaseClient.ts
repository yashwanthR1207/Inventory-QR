import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.types';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

const PLACEHOLDER_URL = 'https://placeholder-url.supabase.co';
const PLACEHOLDER_KEY = 'placeholder-key';

const isValidHttpUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

export const isSupabaseConfigured: boolean =
  Boolean(rawUrl) &&
  Boolean(rawAnonKey) &&
  rawUrl !== PLACEHOLDER_URL &&
  !rawUrl.includes('your-project-id') &&
  rawAnonKey !== PLACEHOLDER_KEY &&
  !rawAnonKey.includes('your-supabase-anon-key') &&
  isValidHttpUrl(rawUrl);

const supabaseUrl = isValidHttpUrl(rawUrl) ? rawUrl : PLACEHOLDER_URL;
const supabaseAnonKey = rawAnonKey || PLACEHOLDER_KEY;

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export type SupabaseConnectionStatus =
  | 'checking'
  | 'connected'
  | 'unconfigured'
  | 'missing_schema'
  | 'error';

export interface SupabaseConnectionResult {
  status: SupabaseConnectionStatus;
  message: string;
}

export async function checkSupabaseConnection(): Promise<SupabaseConnectionResult> {
  if (!isSupabaseConfigured) {
    return {
      status: 'unconfigured',
      message:
        'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env (using placeholder client).',
    };
  }

  try {
    const { error: productsError } = await supabase
      .from('products')
      .select('id', { count: 'exact', head: true });

    if (productsError) {
      const code = productsError.code || '';
      const msg = productsError.message || '';
      if (
        code === '42P01' ||
        code === 'PGRST205' ||
        msg.toLowerCase().includes('could not find the table') ||
        msg.toLowerCase().includes('does not exist')
      ) {
        return {
          status: 'missing_schema',
          message: 'Connected to Supabase, but the products table was not found. Run supabase/schema.sql.',
        };
      }
      return {
        status: 'error',
        message: productsError.message || 'Failed to query Supabase products table.',
      };
    }

    const { error: txError } = await supabase
      .from('inventory_transactions')
      .select('id', { count: 'exact', head: true });

    if (txError) {
      const code = txError.code || '';
      const msg = txError.message || '';
      if (
        code === '42P01' ||
        code === 'PGRST205' ||
        msg.toLowerCase().includes('could not find the table') ||
        msg.toLowerCase().includes('does not exist')
      ) {
        return {
          status: 'missing_schema',
          message:
            'Connected to Supabase, but inventory_transactions table was not found. Run supabase/schema.sql.',
        };
      }
      return {
        status: 'error',
        message: txError.message || 'Failed to query inventory_transactions table.',
      };
    }

    return {
      status: 'connected',
      message: 'Connected to Supabase',
    };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Unable to reach Supabase.',
    };
  }
}
