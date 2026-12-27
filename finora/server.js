const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 8080;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const ALLOWED_ORIGINS = new Set([
  'https://regiss.me',
  'https://www.regiss.me',
  'https://finora-868436472824.us-east1.run.app',
  'https://finora-5viwnnnngq-ue.a.run.app',
  'http://localhost:8080',
  'http://localhost:8000',
  'http://localhost:3000',
]);

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req, maxBytes = 65536) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

async function handlePluggySync(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: err.message || 'Corpo inválido.' });
    return;
  }

  const clientId = String(body.clientId || '').trim();
  const clientSecret = String(body.clientSecret || '').trim();
  const rawItems = Array.isArray(body.itemIds) ? body.itemIds : [];
  const itemIds = rawItems.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 10);
  const from = String(body.from || '').trim();
  const to = String(body.to || '').trim();
  const forceRefresh = Boolean(body.forceRefresh);

  if (!clientId || !clientSecret) {
    sendJson(res, 400, { error: 'Informe seu Client ID e Client Secret do Pluggy Passport.' });
    return;
  }
  if (itemIds.length === 0) {
    sendJson(res, 400, { error: 'Informe pelo menos um Item ID de banco conectado no Pluggy Passport.' });
    return;
  }

  try {
    // 1. Authenticate with Pluggy API
    const authRes = await fetch('https://api.pluggy.ai/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId, clientSecret }),
    });
    const authData = await authRes.json().catch(() => ({}));
    if (!authRes.ok || !authData.apiKey) {
      sendJson(res, 401, {
        error: authData.message || 'Credenciais inválidas no Pluggy. Confira seu Client ID e Client Secret.',
      });
      return;
    }

    const apiKey = authData.apiKey;
    const headers = { 'X-API-KEY': apiKey, Accept: 'application/json' };
    const accounts = [];
    const transactions = [];
    const warnings = [];
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    // 2. Optionally trigger fresh bank sync (PATCH /items/{id}) and wait for Pluggy to finish
    if (forceRefresh) {
      await Promise.all(itemIds.map(async (itemId) => {
        try {
          const patchRes = await fetch(`https://api.pluggy.ai/items/${encodeURIComponent(itemId)}`, {
            method: 'PATCH',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          });
          if (!patchRes.ok) {
            const pErr = await patchRes.json().catch(() => ({}));
            const msg = String(pErr.message || '');
            if (/meupluggy/i.test(msg)) {
              if (!warnings.some((w) => w.includes('MeuPluggy'))) {
                warnings.push('Contas do MeuPluggy (Passport) não permitem atualização forçada via API. Os dados exibidos são os últimos sincronizados no MeuPluggy.');
              }
            } else {
              warnings.push(`Atualização no banco (${itemId.slice(0, 8)}...): ${msg || 'usando último cache disponível'}`);
            }
            return;
          }
          for (let attempt = 0; attempt < 10; attempt += 1) {
            await sleep(2500);
            const stRes = await fetch(`https://api.pluggy.ai/items/${encodeURIComponent(itemId)}`, { headers });
            if (!stRes.ok) break;
            const stJson = await stRes.json().catch(() => ({}));
            const st = String(stJson.status || '').toUpperCase();
            if (st === 'UPDATED' || st === 'OUTDATED' || st === 'LOGIN_ERROR' || st === 'WAITING_USER_INPUT') {
              if (st === 'LOGIN_ERROR' || st === 'WAITING_USER_INPUT') {
                warnings.push(`Item ${itemId.slice(0, 8)}...: banco solicitou reautenticação (${st}).`);
              }
              break;
            }
          }
        } catch (_) {
          warnings.push(`Atualização no banco (${itemId.slice(0, 8)}...): tempo excedido, exibindo último cache.`);
        }
      }));
    }

    // 3. Fetch accounts and transactions for each Item ID
    for (const itemId of itemIds) {
      const accUrl = `https://api.pluggy.ai/accounts?itemId=${encodeURIComponent(itemId)}`;
      const accRes = await fetch(accUrl, { headers });
      const accJson = await accRes.json().catch(() => ({}));
      if (!accRes.ok) {
        warnings.push(`Item ${itemId.slice(0, 8)}...: ${accJson.message || 'Erro ao buscar contas'}`);
        continue;
      }
      const itemAccounts = Array.isArray(accJson.results) ? accJson.results : [];
      for (const acc of itemAccounts) {
        accounts.push({
          id: acc.id,
          itemId,
          name: acc.name || acc.marketingName || 'Conta Open Finance',
          type: acc.type || 'BANK',
          subtype: acc.subtype || '',
          number: acc.number || '',
          balance: Number(acc.balance) || 0,
          currencyCode: acc.currencyCode || 'BRL',
        });

        let nextUrl = `https://api.pluggy.ai/v2/transactions?${new URLSearchParams({ accountId: acc.id }).toString()}`;
        let pageCount = 0;
        const rows = [];
        let txFailed = false;
        while (nextUrl && pageCount < 5) {
          const txRes = await fetch(nextUrl, { headers });
          const txJson = await txRes.json().catch(() => ({}));
          if (!txRes.ok) {
            if (rows.length === 0) {
              warnings.push(`Conta ${acc.name || acc.id}: ${txJson.message || 'Erro ao buscar extrato'}`);
              txFailed = true;
            }
            break;
          }
          if (Array.isArray(txJson.results)) rows.push(...txJson.results);
          if (typeof txJson.next === 'string' && txJson.next) {
            nextUrl = txJson.next.startsWith('http')
              ? txJson.next
              : `https://api.pluggy.ai${txJson.next.startsWith('/') ? '' : '/'}${txJson.next}`;
          } else if (typeof txJson.nextCursor === 'string' && txJson.nextCursor) {
            nextUrl = `https://api.pluggy.ai/v2/transactions?${new URLSearchParams({
              accountId: acc.id,
              after: txJson.nextCursor,
            }).toString()}`;
          } else {
            nextUrl = null;
          }
          pageCount += 1;
        }
        if (txFailed) continue;
        const validFrom = /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : '';
        const validTo = /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : '';
        for (const t of rows) {
          // Convert UTC timestamp to America/Sao_Paulo YYYY-MM-DD
          let dateStr = '';
          if (t.date) {
            const d = new Date(t.date);
            if (!Number.isNaN(d.getTime())) {
              dateStr = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'America/Sao_Paulo',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
              }).format(d);
            }
          }
          if (validFrom && dateStr && dateStr < validFrom) continue;
          if (validTo && dateStr && dateStr > validTo) continue;
          const rawAmount = Number(t.amount) || 0;
          const isCredit = acc.type === 'CREDIT'
            ? rawAmount < 0
            : (t.type === 'CREDIT' || rawAmount > 0);
          transactions.push({
            id: t.id,
            accountId: acc.id,
            accountName: acc.name || acc.marketingName || 'Conta',
            accountType: acc.type || 'BANK',
            date: dateStr,
            description: String(t.description || t.descriptionRaw || 'Movimentação bancária').trim(),
            amount: Math.abs(rawAmount),
            type: isCredit ? 'income' : 'expense',
            category: t.category || 'Open Finance',
            status: t.status || 'POSTED',
          });
        }
      }
    }

    transactions.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    sendJson(res, 200, {
      accounts,
      transactions,
      warnings,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Open Finance proxy error:', err.message);
    sendJson(res, 502, { error: 'Falha ao consultar a API da Pluggy. Tente novamente em instantes.' });
  }
}

async function handleTicketNotify(req, res) {
  const apiKey = String(process.env.BREVO_API_KEY || '').trim();
  if (!apiKey) {
    sendJson(res, 503, { error: 'BREVO_API_KEY não configurada no servidor.' });
    return;
  }
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: err.message || 'Corpo inválido.' });
    return;
  }

  const escHtml = (s) => String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const protocol = String(body.protocol || 'FIN-NOVO').trim().slice(0, 40);
  const category = String(body.category || 'Suporte').trim().slice(0, 60);
  const subject = String(body.subject || 'Novo chamado aberto').trim().slice(0, 160);
  const message = String(body.message || '').trim().slice(0, 2000);
  const userName = String(body.userName || 'Usuário Finora').trim().slice(0, 100);
  const userEmail = String(body.userEmail || '').trim().slice(0, 160);

  const senderEmail = String(process.env.BREVO_SENDER_EMAIL || 'contato@regiss.me').trim();
  const senderName = String(process.env.BREVO_SENDER_NAME || 'Finora Suporte').trim();
  const notifyTo = String(process.env.BREVO_NOTIFY_TO || 'contato@regiss.me').trim();

  const htmlContent = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8f8f9;color:#111114;border-radius:16px">
      <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:14px;padding:22px 24px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
          <span style="font-size:15px;font-weight:700;color:#111114">Finora</span>
          <span style="font-size:12px;font-weight:600;padding:3px 8px;border-radius:6px;background:#f1f2f4;color:#3f3f46">${escHtml(protocol)}</span>
        </div>
        <h2 style="margin:0 0 8px;font-size:18px;font-weight:600;color:#111114">Novo chamado aberto: ${escHtml(subject)}</h2>
        <p style="margin:0 0 16px;font-size:13px;color:#52525b">
          <strong>Categoria:</strong> ${escHtml(category)}<br/>
          <strong>Usuário:</strong> ${escHtml(userName)}${userEmail ? ` (${escHtml(userEmail)})` : ''}
        </p>
        <div style="padding:14px;border-radius:10px;background:#f8f8f9;border:1px solid #e5e7eb;font-size:13.5px;line-height:1.5;color:#18181b;white-space:pre-wrap">${escHtml(message || '(Sem mensagem adicional)')}</div>
        <div style="margin-top:20px">
          <a href="https://regiss.me/finora/admin/" style="display:inline-block;padding:10px 16px;border-radius:9px;background:#111114;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600">Abrir no Portal Admin</a>
        </div>
      </div>
    </div>
  `;

  try {
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: notifyTo, name: 'Admin Finora' }],
        subject: `[Finora ${protocol}] ${category}: ${subject}`,
        htmlContent,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      console.error('Brevo API error:', resp.status, data);
      sendJson(res, 502, { error: data.message || `Erro Brevo HTTP ${resp.status}` });
      return;
    }
    sendJson(res, 200, { ok: true, messageId: data.messageId || null });
  } catch (err) {
    console.error('Brevo request failed:', err.message);
    sendJson(res, 502, { error: 'Falha ao conectar com a API do Brevo.' });
  }
}

const server = http.createServer((req, res) => {
  setCorsHeaders(req, res);
  const urlObj = new URL(req.url || '/', 'http://localhost');
  let reqPath = decodeURIComponent(urlObj.pathname);

  if (reqPath === '/finora' || reqPath.startsWith('/finora/')) {
    reqPath = reqPath.slice('/finora'.length) || '/';
  }

  if (req.method === 'OPTIONS' && reqPath.startsWith('/api/')) {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'POST' && reqPath === '/api/openfinance/sync') {
    handlePluggySync(req, res);
    return;
  }

  if (req.method === 'POST' && reqPath === '/api/notify/ticket') {
    handleTicketNotify(req, res);
    return;
  }

  // Redirect directory URLs without trailing slash so relative ../ links resolve properly
  if (reqPath === '/login' || reqPath === '/app' || reqPath === '/admin') {
    res.writeHead(301, { Location: `${reqPath}/${urlObj.search}` });
    res.end();
    return;
  }

  let filePath = path.normalize(path.join(ROOT, reqPath));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Finora server listening on port ${PORT}`);
});
