import { isSupabaseConfigured } from '../services/supabaseClient';

/**
 * Computes canonical product status from stock level and expiry date.
 * Priority: EXPIRED > OUT_OF_STOCK > LOW_STOCK > EXPIRING_SOON > ACTIVE.
 */
export function computeProductStatus(
  quantity,
  minimumStock,
  expiryDate,
  referenceDate = new Date()
) {
  const startOfToday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const nextMonth = new Date(startOfToday);
  nextMonth.setMonth(nextMonth.getMonth() + 1);

  if (expiryDate) {
    const expDate = new Date(expiryDate);
    if (!Number.isNaN(expDate.getTime()) && expDate < startOfToday) {
      return 'EXPIRED';
    }
  }

  if (quantity <= 0) {
    return 'OUT_OF_STOCK';
  }

  if (quantity <= minimumStock) {
    return 'LOW_STOCK';
  }

  if (expiryDate) {
    const expDate = new Date(expiryDate);
    if (!Number.isNaN(expDate.getTime()) && expDate <= nextMonth) {
      return 'EXPIRING_SOON';
    }
  }

  return 'ACTIVE';
}

/**
 * Sorts products according to FEFO (First Expired, First Out),
 * falling back to FIFO (purchase_date or created_at).
 */
export function sortProductsFefo(products) {
  return [...products].sort((a, b) => {
    if (a.expiry_date && b.expiry_date) {
      return new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime();
    }
    if (a.expiry_date) return -1;
    if (b.expiry_date) return 1;

    const dateA = a.purchase_date
      ? new Date(a.purchase_date).getTime()
      : new Date(a.created_at).getTime();
    const dateB = b.purchase_date
      ? new Date(b.purchase_date).getTime()
      : new Date(b.created_at).getTime();
    return dateA - dateB;
  });
}

/**
 * Converts empty/whitespace-only input strings to null for optional columns.
 */
export function nullableText(value) {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Produces an actionable error message for Supabase failures.
 */
export function formatSupabaseError(error, fallback) {
  if (!isSupabaseConfigured) {
    return 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.';
  }

  if (error && typeof error === 'object') {
    if (
      error.code === '42P01' ||
      error.code === 'PGRST205' ||
      error.message?.toLowerCase().includes('could not find the table')
    ) {
      return 'Supabase tables are missing. Run database/schema.sql in your Supabase SQL Editor.';
    }
    if (error.message) {
      return error.message;
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}
