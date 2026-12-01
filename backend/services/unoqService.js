const DEFAULT_MODEL = 'qwen3.5:0.8b';
const DEFAULT_TIMEOUT_MS = 15000;
const STATUS_PROBE_TIMEOUT_MS = 2000;

const runtimeConfig = {
  url: null,
  model: null,
  apiKey: null,
};

function getUnoQConfig() {
  return {
    url: (runtimeConfig.url ?? process.env.UNOQ_AI_URL ?? '').trim(),
    model: (runtimeConfig.model ?? process.env.UNOQ_AI_MODEL ?? DEFAULT_MODEL).trim(),
    apiKey: (runtimeConfig.apiKey ?? process.env.UNOQ_AI_API_KEY ?? '').trim(),
    timeoutMs: Number(process.env.UNOQ_AI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS,
  };
}

function setRuntimeUnoQConfig({ url, model, apiKey }) {
  if (typeof url === 'string') {
    const trimmed = url.trim();
    if (trimmed) {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Uno Q AI URL must use http:// or https://');
      }
      runtimeConfig.url = trimmed;
    } else {
      runtimeConfig.url = '';
    }
  }

  if (typeof model === 'string' && model.trim()) {
    runtimeConfig.model = model.trim();
  }

  if (typeof apiKey === 'string') {
    runtimeConfig.apiKey = apiKey.trim();
  }

  return getUnoQConfig();
}

function getHealthProbeUrls(endpointUrl) {
  const parsed = new URL(endpointUrl);
  const origin = parsed.origin;
  const lower = endpointUrl.toLowerCase();

  if (lower.includes('/api/chat') || lower.includes('/api/generate')) {
    return [`${origin}/api/tags`, `${origin}/health`, origin];
  }
  if (lower.includes('/v1/chat/completions')) {
    return [`${origin}/health`, `${origin}/v1/models`, origin];
  }
  return [`${origin}/health`, origin];
}

async function checkUnoQBoardHealth() {
  const config = getUnoQConfig();
  if (!config.url) {
    return {
      configured: false,
      reachable: false,
      boardUrl: '',
      model: config.model,
      mode: 'smart-fallback',
    };
  }

  let origin = '';
  try {
    origin = new URL(config.url).origin;
  } catch {
    return {
      configured: false,
      reachable: false,
      boardUrl: config.url,
      model: config.model,
      mode: 'smart-fallback',
      error: 'Invalid UNOQ_AI_URL format',
    };
  }

  const probeUrls = getHealthProbeUrls(config.url);
  const headers = config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {};

  for (const probeUrl of probeUrls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), STATUS_PROBE_TIMEOUT_MS);
    try {
      const response = await fetch(probeUrl, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      if (response.ok || response.status === 405) {
        return {
          configured: true,
          reachable: true,
          boardUrl: config.url,
          boardOrigin: origin,
          model: config.model,
          mode: 'uno-q-edge-ai',
        };
      }
    } catch {
      // Try next probe URL
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    configured: true,
    reachable: false,
    boardUrl: config.url,
    boardOrigin: origin,
    model: config.model,
    mode: 'uno-q-offline',
  };
}

function buildSystemPrompt(inventoryContext) {
  const summaryLines = [
    'You are Uno Q AI, a concise, helpful warehouse assistant running on an Arduino UNO Q Edge AI board embedded in StockQR.',
    'Answer the user directly using the live inventory snapshot below.',
    'If a product or QR ID is not in the snapshot, say so clearly without inventing data.',
    'Keep answers crisp and actionable.',
  ];

  if (inventoryContext) {
    summaryLines.push('', 'LIVE INVENTORY SNAPSHOT (JSON):', JSON.stringify(inventoryContext));
  }

  return summaryLines.join('\n');
}

function buildProviderRequest(config, message, history, inventoryContext) {
  const systemPrompt = buildSystemPrompt(inventoryContext);
  const lowerUrl = config.url.toLowerCase();
  const safeHistory = Array.isArray(history)
    ? history
        .slice(-8)
        .filter((item) => item && typeof item.content === 'string')
        .map((item) => ({
          role: item.role === 'assistant' ? 'assistant' : 'user',
          content: item.content,
        }))
    : [];

  const messages = [
    { role: 'system', content: systemPrompt },
    ...safeHistory,
    { role: 'user', content: message },
  ];

  if (lowerUrl.includes('/v1/chat/completions')) {
    return {
      format: 'openai',
      body: { model: config.model, messages, temperature: 0.3, stream: false },
    };
  }

  if (lowerUrl.includes('/api/generate')) {
    return {
      format: 'ollama-generate',
      body: {
        model: config.model,
        system: systemPrompt,
        prompt: message,
        stream: false,
      },
    };
  }

  if (lowerUrl.includes('/api/chat')) {
    return {
      format: 'ollama-chat',
      body: { model: config.model, messages, stream: false },
    };
  }

  return {
    format: 'generic',
    body: {
      model: config.model,
      message,
      prompt: message,
      system: systemPrompt,
      history: safeHistory,
      context: inventoryContext || null,
    },
  };
}

function extractReplyText(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data.message?.content === 'string') return data.message.content.trim();
  if (typeof data.choices?.[0]?.message?.content === 'string') {
    return data.choices[0].message.content.trim();
  }
  for (const key of ['reply', 'response', 'answer', 'output', 'text', 'content']) {
    if (typeof data[key] === 'string' && data[key].trim()) {
      return data[key].trim();
    }
  }
  return '';
}

function formatItemLine(item) {
  const qty = `${item.quantity} ${item.unit || 'pcs'}`.trim();
  const shelf = item.shelf_no ? ` • Shelf ${item.shelf_no}` : '';
  const expiry = item.expiry_date ? ` • Exp ${item.expiry_date}` : '';
  return `- ${item.product_name} (${item.qr_id}) — ${qty}${shelf}${expiry}`;
}

function buildOfflineInventoryReply(message, inventoryContext) {
  const q = String(message || '').trim().toLowerCase();
  const summary = inventoryContext?.summary;
  const products = Array.isArray(inventoryContext?.products) ? inventoryContext.products : [];
  const transactions = Array.isArray(inventoryContext?.recentTransactions)
    ? inventoryContext.recentTransactions
    : [];

  if (!summary) {
    return 'Inventory data is currently unavailable. Check your Supabase connection in frontend/.env, or connect your Arduino UNO Q Edge AI board in the settings gear above.';
  }

  const matchedProduct = products.find(
    (p) =>
      (p.qr_id && q.includes(p.qr_id.toLowerCase())) ||
      (p.sku && q.includes(p.sku.toLowerCase())) ||
      (p.product_name && p.product_name.length >= 3 && q.includes(p.product_name.toLowerCase()))
  );

  if (matchedProduct) {
    return [
      `Here is the latest record for **${matchedProduct.product_name}** (${matchedProduct.qr_id}):`,
      `- Status: ${matchedProduct.status}`,
      `- Quantity: ${matchedProduct.quantity} ${matchedProduct.unit || 'pcs'} (min alert: ${matchedProduct.minimum_stock})`,
      `- Location: Shelf ${matchedProduct.shelf_no || 'Unassigned'}, Warehouse ${matchedProduct.warehouse || 'N/A'}`,
      `- Expiry: ${matchedProduct.expiry_date || 'N/A'}`,
    ].join('\n');
  }

  if (q.includes('low') || q.includes('out of stock') || q.includes('restock') || q.includes('alert')) {
    const lowItems = products.filter(
      (p) => p.status === 'LOW_STOCK' || p.status === 'OUT_OF_STOCK' || p.quantity <= p.minimum_stock
    );
    if (lowItems.length === 0) {
      return `All ${summary.totalProducts} products are currently above their minimum stock alert levels.`;
    }
    return [
      `Found ${lowItems.length} low/out-of-stock item(s):`,
      ...lowItems.slice(0, 6).map(formatItemLine),
    ].join('\n');
  }

  if (q.includes('expir') || q.includes('fefo') || q.includes('priority')) {
    const expiring = products.filter(
      (p) => p.status === 'EXPIRED' || p.status === 'EXPIRING_SOON' || Boolean(p.expiry_date)
    );
    if (expiring.length === 0) {
      return 'No products have upcoming or past expiry dates recorded.';
    }
    return [
      `FEFO Priority Queue (${summary.expired} expired, ${summary.expiringSoon} expiring soon):`,
      ...expiring.slice(0, 6).map(formatItemLine),
    ].join('\n');
  }

  if (q.includes('recent') || q.includes('transaction') || q.includes('history') || q.includes('activity')) {
    if (transactions.length === 0) {
      return 'No inventory transactions have been recorded yet.';
    }
    return [
      'Latest inventory transactions:',
      ...transactions
        .slice(0, 5)
        .map(
          (tx) =>
            `- ${tx.transaction_type}: ${tx.product_name || 'Product'} (${tx.qr_id || '-'}) • Qty ${tx.quantity} → Stock ${tx.new_stock}`
        ),
    ].join('\n');
  }

  if (q.includes('hello') || q.includes('hi') || q.includes('help') || q.includes('who')) {
    return [
      `Hi! I'm **Uno Q AI**, your StockQR inventory assistant.`,
      `Right now we are tracking **${summary.totalProducts} products** (${summary.totalStock} total units).`,
      'Ask me about low stock, expiring items, FEFO priority, recent transactions, or any product name / QR ID!',
    ].join('\n');
  }

  return [
    `Live Inventory Summary: **${summary.totalProducts} products**, **${summary.totalStock} total units**.`,
    `- Low Stock: ${summary.lowStock} | Out of Stock: ${summary.outOfStock}`,
    `- Expiring Soon: ${summary.expiringSoon} | Expired: ${summary.expired}`,
    'Tip: Ask about "low stock", "expiring soon", "FEFO priority", "recent transactions", or search a product/QR ID.',
  ].join('\n');
}

async function askUnoQ({ message, history, inventoryContext }) {
  const config = getUnoQConfig();
  const trimmedMessage = typeof message === 'string' ? message.trim() : '';

  if (!trimmedMessage) {
    throw new Error('Message is required.');
  }

  if (!config.url) {
    return {
      reply: buildOfflineInventoryReply(trimmedMessage, inventoryContext),
      source: 'smart-fallback',
      model: config.model,
      note: 'Connect your Arduino UNO Q Edge AI URL in the settings gear or backend/.env.',
    };
  }

  const { body } = buildProviderRequest(config, trimmedMessage, history, inventoryContext);
  const headers = { 'Content-Type': 'application/json' };
  if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const response = await fetch(config.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Arduino UNO Q returned HTTP ${response.status}`);
    }

    const payload = await response.json();
    const reply = extractReplyText(payload);

    if (!reply) {
      throw new Error('Arduino UNO Q response did not contain reply text.');
    }

    return {
      reply,
      source: 'uno-q-edge-ai',
      model: payload.model || config.model,
    };
  } catch (error) {
    return {
      reply: buildOfflineInventoryReply(trimmedMessage, inventoryContext),
      source: 'smart-fallback',
      model: config.model,
      note: `Arduino UNO Q unreachable (${error.message}); answered from live inventory data.`,
    };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  getUnoQConfig,
  setRuntimeUnoQConfig,
  checkUnoQBoardHealth,
  askUnoQ,
  buildOfflineInventoryReply,
};
