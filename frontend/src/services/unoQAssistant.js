import { isSupabaseConfigured, supabase } from './supabaseClient';
import { computeProductStatus, sortProductsFefo } from '../utils/inventoryUtils';

const BOARD_CONFIG_STORAGE_KEY = 'unoq_board_config_v1';

export function getSavedUnoQBoardConfig() {
  try {
    const raw = localStorage.getItem(BOARD_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      url: typeof parsed.url === 'string' ? parsed.url : '',
      model: typeof parsed.model === 'string' ? parsed.model : 'qwen3.5:0.8b',
    };
  } catch {
    return null;
  }
}

export function persistUnoQBoardConfig(config) {
  try {
    localStorage.setItem(BOARD_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export async function fetchLiveInventorySnapshot() {
  if (!isSupabaseConfigured) {
    return null;
  }

  try {
    const [{ data: products, error: pError }, { data: txs, error: tError }] =
      await Promise.all([
        supabase.from('products').select('*'),
        supabase
          .from('inventory_transactions')
          .select('*, products(product_name, qr_id)')
          .order('created_at', { ascending: false })
          .limit(10),
      ]);

    if (pError) throw pError;
    if (tError) throw tError;

    const today = new Date();
    const sorted = sortProductsFefo(products || []);

    let totalStock = 0;
    let lowStock = 0;
    let outOfStock = 0;
    let expiringSoon = 0;
    let expired = 0;

    const normalizedProducts = sorted.map((p) => {
      totalStock += p.quantity;
      const computedStatus = computeProductStatus(
        p.quantity,
        p.minimum_stock,
        p.expiry_date,
        today
      );

      if (p.quantity <= 0) outOfStock++;
      else if (p.quantity <= p.minimum_stock) lowStock++;

      if (computedStatus === 'EXPIRED') expired++;
      else if (computedStatus === 'EXPIRING_SOON') expiringSoon++;

      return {
        qr_id: p.qr_id,
        sku: p.sku,
        product_name: p.product_name,
        category: p.category,
        quantity: p.quantity,
        unit: p.unit,
        minimum_stock: p.minimum_stock,
        expiry_date: p.expiry_date,
        shelf_no: p.shelf_no,
        warehouse: p.warehouse,
        status: computedStatus,
      };
    });

    const recentTransactions = (txs || []).map((tx) => ({
      transaction_type: tx.transaction_type,
      quantity: tx.quantity,
      new_stock: tx.new_stock,
      product_name: tx.products?.product_name || null,
      qr_id: tx.products?.qr_id || null,
      created_at: tx.created_at,
    }));

    return {
      fetchedAt: new Date().toISOString(),
      summary: {
        totalProducts: normalizedProducts.length,
        totalStock,
        lowStock,
        outOfStock,
        expiringSoon,
        expired,
      },
      products: normalizedProducts.slice(0, 60),
      recentTransactions,
    };
  } catch (error) {
    console.warn('Uno Q AI snapshot fetch skipped:', error);
    return null;
  }
}

export async function fetchUnoQStatus() {
  try {
    const response = await fetch('/api/unoq/status');
    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !contentType.includes('application/json')) {
      return {
        configured: false,
        reachable: false,
        mode: 'smart-fallback',
        backendReachable: false,
      };
    }
    const data = await response.json();
    return { ...data, backendReachable: true };
  } catch {
    return {
      configured: false,
      reachable: false,
      mode: 'smart-fallback',
      backendReachable: false,
    };
  }
}

export async function saveUnoQBoardConfig({ url, model }) {
  persistUnoQBoardConfig({ url, model });
  try {
    const response = await fetch('/api/unoq/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, model }),
    });
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        configured: Boolean(url),
        reachable: false,
        mode: 'smart-fallback',
        error: 'Backend API server is not running.',
      };
    }
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Failed to save Arduino UNO Q config');
    }
    return data;
  } catch (error) {
    return {
      configured: Boolean(url),
      reachable: false,
      mode: 'smart-fallback',
      error: error.message || 'Backend API server unreachable.',
    };
  }
}

function formatProductLine(item) {
  const qty = `${item.quantity} ${item.unit || 'pcs'}`.trim();
  const shelf = item.shelf_no ? ` • Shelf ${item.shelf_no}` : '';
  const expiry = item.expiry_date ? ` • Exp ${item.expiry_date}` : '';
  return `- ${item.product_name} (${item.qr_id}) — ${qty}${shelf}${expiry}`;
}

function buildLocalInventoryFallback(message, inventoryContext) {
  const q = message.trim().toLowerCase();
  const summary = inventoryContext?.summary;
  const products = inventoryContext?.products || [];
  const transactions = inventoryContext?.recentTransactions || [];

  if (!summary) {
    return {
      reply:
        'Supabase inventory data is not available yet. Verify frontend/.env credentials or configure your Arduino UNO Q Edge AI URL in the settings gear.',
      source: 'smart-fallback',
    };
  }

  const matched = products.find(
    (p) =>
      (p.qr_id && q.includes(p.qr_id.toLowerCase())) ||
      (p.sku && q.includes(p.sku.toLowerCase())) ||
      (p.product_name && p.product_name.length >= 3 && q.includes(p.product_name.toLowerCase()))
  );

  if (matched) {
    return {
      reply: [
        `**${matched.product_name}** (${matched.qr_id})`,
        `- Status: ${matched.status}`,
        `- Stock: ${matched.quantity} ${matched.unit || 'pcs'} (min: ${matched.minimum_stock})`,
        `- Shelf: ${matched.shelf_no || 'Unassigned'} | Warehouse: ${matched.warehouse || 'N/A'}`,
        `- Expiry: ${matched.expiry_date || 'N/A'}`,
      ].join('\n'),
      source: 'smart-fallback',
    };
  }

  if (q.includes('low') || q.includes('out of stock') || q.includes('restock') || q.includes('alert')) {
    const lowItems = products.filter(
      (p) => p.status === 'LOW_STOCK' || p.status === 'OUT_OF_STOCK' || p.quantity <= p.minimum_stock
    );
    return {
      reply:
        lowItems.length === 0
          ? `All ${summary.totalProducts} products are above minimum stock levels.`
          : [`Found ${lowItems.length} low/out-of-stock item(s):`, ...lowItems.slice(0, 6).map(formatProductLine)].join('\n'),
      source: 'smart-fallback',
    };
  }

  if (q.includes('expir') || q.includes('fefo') || q.includes('priority')) {
    const expiring = products.filter(
      (p) => p.status === 'EXPIRED' || p.status === 'EXPIRING_SOON' || Boolean(p.expiry_date)
    );
    return {
      reply:
        expiring.length === 0
          ? 'No expiry dates are recorded for current products.'
          : [
              `FEFO Priority (${summary.expired} expired, ${summary.expiringSoon} expiring soon):`,
              ...expiring.slice(0, 6).map(formatProductLine),
            ].join('\n'),
      source: 'smart-fallback',
    };
  }

  if (q.includes('recent') || q.includes('transaction') || q.includes('history') || q.includes('activity')) {
    return {
      reply:
        transactions.length === 0
          ? 'No inventory transactions recorded yet.'
          : [
              'Recent inventory activity:',
              ...transactions
                .slice(0, 5)
                .map(
                  (tx) =>
                    `- ${tx.transaction_type}: ${tx.product_name || 'Product'} (${tx.qr_id || '-'}) • Qty ${tx.quantity} → Stock ${tx.new_stock}`
                ),
            ].join('\n'),
      source: 'smart-fallback',
    };
  }

  return {
    reply: [
      `Live Inventory: **${summary.totalProducts} products** (${summary.totalStock} total units).`,
      `- Low Stock: ${summary.lowStock} | Out of Stock: ${summary.outOfStock}`,
      `- Expiring Soon: ${summary.expiringSoon} | Expired: ${summary.expired}`,
      'Ask about low stock, expiring items, FEFO priority, recent activity, or any QR ID.',
    ].join('\n'),
    source: 'smart-fallback',
  };
}

export async function sendUnoQMessage({ message, history, inventoryContext }) {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, history, inventoryContext }),
    });

    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !contentType.includes('application/json')) {
      return buildLocalInventoryFallback(message, inventoryContext);
    }

    return await response.json();
  } catch {
    return buildLocalInventoryFallback(message, inventoryContext);
  }
}
