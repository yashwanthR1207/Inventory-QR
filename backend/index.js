const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {
  askUnoQ,
  checkUnoQBoardHealth,
  getUnoQConfig,
  setRuntimeUnoQConfig,
} = require('./services/unoqService');

const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY_BYTES = 1024 * 1024;
const FRONTEND_DIST = path.join(__dirname, '../frontend/dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function loadLocalEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;

  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim();
    if (key && !(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sendJson(res, statusCode, payload) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large.'));
        req.destroy();
        return;
      }
      raw += chunk;
    });

    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON request body.'));
      }
    });

    req.on('error', reject);
  });
}

function serveFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  fs.readFile(filePath, (err, content) => {
    if (err) {
      sendJson(res, 500, { status: 'error', message: 'Failed to read file' });
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
}

async function requestHandler(req, res) {
  const requestPath = (req.url || '/').split('?')[0];

  if (req.method === 'OPTIONS') {
    setCorsHeaders(res);
    res.writeHead(204);
    res.end();
    return;
  }

  if (requestPath === '/api/health' || requestPath === '/health') {
    const unoQ = getUnoQConfig();
    sendJson(res, 200, {
      status: 'ok',
      service: 'stockqr-backend',
      supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_KEY),
      unoQConfigured: Boolean(unoQ.url),
      unoQModel: unoQ.model,
    });
    return;
  }

  if (requestPath === '/api/unoq/status' && req.method === 'GET') {
    const status = await checkUnoQBoardHealth();
    sendJson(res, 200, status);
    return;
  }

  if (requestPath === '/api/unoq/config' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      setRuntimeUnoQConfig({
        url: body.url,
        model: body.model,
        apiKey: body.apiKey,
      });
      const status = await checkUnoQBoardHealth();
      sendJson(res, 200, status);
    } catch (error) {
      sendJson(res, 400, {
        status: 'error',
        message: error.message || 'Invalid Arduino UNO Q configuration.',
      });
    }
    return;
  }

  if (requestPath === '/api/chat' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const result = await askUnoQ({
        message: body.message,
        history: body.history,
        inventoryContext: body.inventoryContext,
      });
      sendJson(res, 200, result);
    } catch (error) {
      sendJson(res, 400, {
        status: 'error',
        message: error.message || 'Failed to process chat request.',
      });
    }
    return;
  }

  if (!fs.existsSync(FRONTEND_DIST)) {
    sendJson(res, 404, {
      status: 'error',
      message: 'Frontend build not found. Run "npm run build" first.',
    });
    return;
  }

  const safePath = path.normalize(requestPath).replace(/^(\.\.[/\\])+/, '');
  const candidate = path.join(FRONTEND_DIST, safePath === '/' ? 'index.html' : safePath);

  if (
    candidate.startsWith(FRONTEND_DIST) &&
    fs.existsSync(candidate) &&
    fs.statSync(candidate).isFile()
  ) {
    serveFile(res, candidate);
    return;
  }

  serveFile(res, path.join(FRONTEND_DIST, 'index.html'));
}

loadLocalEnv();
const server = http.createServer((req, res) => {
  requestHandler(req, res).catch((err) => {
    sendJson(res, 500, { status: 'error', message: err.message || 'Internal server error' });
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`StockQR backend running at http://localhost:${PORT}`);
  });
}

module.exports = { server, requestHandler };
