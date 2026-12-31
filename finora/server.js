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
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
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
    const emailSubject = `[Finora ${protocol}] ${category}: ${subject}`;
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
        subject: emailSubject,
        htmlContent,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      console.error('Brevo API error:', resp.status, data);
      await logSentEmailToFirestore({
        type: 'ticket',
        senderName,
        senderEmail,
        toEmail: notifyTo,
        toName: 'Admin Finora',
        subject: emailSubject,
        htmlContent,
        status: 'error',
        error: data.message || `HTTP ${resp.status}`,
      });
      sendJson(res, 502, { error: data.message || `Erro Brevo HTTP ${resp.status}` });
      return;
    }
    await logSentEmailToFirestore({
      type: 'ticket',
      senderName,
      senderEmail,
      toEmail: notifyTo,
      toName: 'Admin Finora',
      subject: emailSubject,
      htmlContent,
      status: 'sent',
      messageId: data.messageId || '',
    });
    sendJson(res, 200, { ok: true, messageId: data.messageId || null });
  } catch (err) {
    console.error('Brevo request failed:', err.message);
    sendJson(res, 502, { error: 'Falha ao conectar com a API do Brevo.' });
  }
}

const FIREBASE_WEB_API_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyCK2wXZwg--dqhJVHSrRufkUM2nKUfDCRc';
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'responsible-decoder-2c43l';
const ADMIN_OWNER_EMAIL = 'regiss.contato@gmail.com';

async function verifyAdminBearer(req) {
  const authHeader = String(req.headers.authorization || '');
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) return { ok: false, status: 401, error: 'Token de autenticação ausente.' };
  try {
    const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    const data = await resp.json().catch(() => ({}));
    const user = Array.isArray(data.users) ? data.users[0] : null;
    if (!resp.ok || !user || !user.email) {
      return { ok: false, status: 401, error: 'Sessão inválida ou expirada.' };
    }
    if (String(user.email).toLowerCase() !== ADMIN_OWNER_EMAIL) {
      return { ok: false, status: 403, error: 'Apenas o administrador principal pode executar esta ação.' };
    }
    return { ok: true, user };
  } catch (err) {
    return { ok: false, status: 502, error: 'Falha ao validar sessão de administrador.' };
  }
}

async function getGcpAccessToken() {
  const resp = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
    headers: { 'Metadata-Flavor': 'Google' },
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.access_token) {
    throw new Error('Não foi possível obter credencial de serviço do Cloud Run.');
  }
  return data.access_token;
}

async function handleAdminResetPassword(req, res) {
  const check = await verifyAdminBearer(req);
  if (!check.ok) {
    sendJson(res, check.status, { error: check.error });
    return;
  }
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: 'Corpo JSON inválido.' });
    return;
  }
  const targetEmail = String(body.email || '').trim();
  if (!targetEmail) {
    sendJson(res, 400, { error: 'E-mail do usuário é obrigatório para redefinir a senha.' });
    return;
  }
  try {
    const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Firebase-Locale': 'pt-BR',
      },
      body: JSON.stringify({
        requestType: 'PASSWORD_RESET',
        email: targetEmail,
        continueUrl: 'https://regiss.me/finora/login/',
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      console.error('Firebase sendOobCode error:', resp.status, data);
      sendJson(res, 502, { error: (data.error && data.error.message) || `Erro ao enviar link de redefinição (HTTP ${resp.status})` });
      return;
    }
    sendJson(res, 200, { ok: true, email: data.email || targetEmail });
  } catch (err) {
    console.error('Admin password reset failed:', err.message);
    sendJson(res, 502, { error: err.message || 'Falha ao enviar link de redefinição de senha.' });
  }
}

async function handleAdminSendCredentials(req, res) {
  const check = await verifyAdminBearer(req);
  if (!check.ok) {
    sendJson(res, check.status, { error: check.error });
    return;
  }
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const senderEmail = (process.env.BREVO_SENDER_EMAIL || '').trim();
  const senderName = (process.env.BREVO_SENDER_NAME || 'Finora').trim();
  if (!apiKey || !senderEmail) {
    sendJson(res, 500, { error: 'Envio de e-mail não configurado no servidor (BREVO_API_KEY / BREVO_SENDER_EMAIL).' });
    return;
  }
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: 'Corpo JSON inválido.' });
    return;
  }
  const targetEmail = String(body.email || '').trim();
  const targetName = String(body.name || 'Usuário').trim();
  if (!targetEmail) {
    sendJson(res, 400, { error: 'E-mail de destino é obrigatório.' });
    return;
  }

  const escHtml = (s) => String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const loginUrl = 'https://regiss.me/finora/login/';
  const htmlContent = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8f8f9;color:#111114">
      <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;padding:26px">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;margin-bottom:8px">Finora · Segurança da Conta</div>
        <h2 style="margin:0 0 10px;font-size:19px;font-weight:700;color:#111114">Redefinição de senha solicitada</h2>
        <p style="margin:0 0 16px;font-size:13.5px;line-height:1.55;color:#52525b">
          Olá, <strong>${escHtml(targetName)}</strong>! A equipe do Finora iniciou uma redefinição de senha para a sua conta.
        </p>
        <div style="padding:16px;border-radius:12px;background:#f4f4f5;border:1px solid #e4e4e7;margin-bottom:16px">
          <div style="font-size:11.5px;color:#71717a;margin-bottom:4px">E-mail da conta</div>
          <div style="font-size:14px;font-weight:600;color:#111114;margin-bottom:10px">${escHtml(targetEmail)}</div>
          <div style="font-size:12px;line-height:1.5;color:#52525b">
            Verifique sua caixa de entrada (e spam) pelo e-mail automático de <strong>redefinição de senha</strong> para cadastrar sua nova senha com segurança.
          </div>
        </div>
        <div>
          <a href="${loginUrl}" style="display:inline-block;padding:11px 20px;border-radius:999px;background:#111114;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600">Acessar o Finora</a>
        </div>
      </div>
    </div>
  `;

  const emailSubject = 'Finora: Instruções para redefinição de senha';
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
        to: [{ email: targetEmail, name: targetName }],
        subject: emailSubject,
        htmlContent,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    const emailRecord = {
      type: 'credentials',
      senderName,
      senderEmail,
      toEmail: targetEmail,
      toName: targetName,
      subject: emailSubject,
      htmlContent,
      status: resp.ok ? 'sent' : 'error',
      messageId: data.messageId || '',
      error: resp.ok ? '' : (data.message || `HTTP ${resp.status}`),
      sentAt: new Date().toISOString(),
    };
    if (!resp.ok) {
      console.error('Brevo credentials error:', resp.status, data);
      sendJson(res, 502, { error: data.message || `Erro Brevo HTTP ${resp.status}`, emailRecord });
      return;
    }
    sendJson(res, 200, { ok: true, messageId: data.messageId || null, emailRecord });
  } catch (err) {
    console.error('Brevo credentials failed:', err.message);
    sendJson(res, 502, { error: 'Falha ao enviar e-mail com instruções.' });
  }
}

async function logSentEmailToFirestore(entry) {
  try {
    const gcpToken = await getGcpAccessToken();
    const strField = (v) => ({ stringValue: String(v || '') });
    const fields = {
      type: strField(entry.type || 'other'),
      senderName: strField(entry.senderName),
      senderEmail: strField(entry.senderEmail),
      toName: strField(entry.toName),
      toEmail: strField(entry.toEmail),
      subject: strField(entry.subject),
      htmlContent: strField(entry.htmlContent),
      status: strField(entry.status || 'sent'),
      messageId: strField(entry.messageId),
      error: strField(entry.error),
      sentAt: strField(new Date().toISOString()),
    };
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}/databases/finora-db/documents/sent_emails`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${gcpToken}`,
        },
        body: JSON.stringify({ fields }),
      }
    );
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.error('Failed to log sent email to Firestore:', resp.status, errText);
    }
  } catch (err) {
    console.error('logSentEmailToFirestore error:', err.message);
  }
}

async function handlePluggyTest(req, res) {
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

  if (!clientId || !clientSecret) {
    sendJson(res, 400, { error: 'Informe seu Client ID e Client Secret do Pluggy Passport.' });
    return;
  }

  try {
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

    const headers = { 'X-API-KEY': authData.apiKey, Accept: 'application/json' };
    const items = [];
    for (const itemId of itemIds) {
      try {
        const itRes = await fetch(`https://api.pluggy.ai/items/${encodeURIComponent(itemId)}`, { headers });
        const itData = await itRes.json().catch(() => ({}));
        if (!itRes.ok) {
          items.push({ itemId, ok: false, error: itData.message || `HTTP ${itRes.status}` });
        } else {
          items.push({
            itemId,
            ok: true,
            bankName: (itData.connector && itData.connector.name) || 'Banco conectado',
            status: itData.status || 'UPDATED',
            lastUpdatedAt: itData.lastUpdatedAt || itData.updatedAt || null,
          });
        }
      } catch (err) {
        items.push({ itemId, ok: false, error: err.message || 'Erro de rede' });
      }
    }

    sendJson(res, 200, { ok: true, items });
  } catch (err) {
    console.error('Pluggy test error:', err.message);
    sendJson(res, 502, { error: 'Falha ao conectar na API da Pluggy.' });
  }
}

let _cachedGcpToken = null;
let _cachedGcpTokenExp = 0;

async function getGcpAccessToken() {
  if (_cachedGcpToken && Date.now() < _cachedGcpTokenExp) return _cachedGcpToken;
  try {
    const r = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
      headers: { 'Metadata-Flavor': 'Google' },
    });
    if (!r.ok) return null;
    const d = await r.json();
    if (d.access_token) {
      _cachedGcpToken = d.access_token;
      _cachedGcpTokenExp = Date.now() + Math.max(60, (Number(d.expires_in) || 3600) - 300) * 1000;
    }
    return d.access_token || null;
  } catch (e) {
    return null;
  }
}

function fromFsVal(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFsVal);
  if ('mapValue' in v) {
    const out = {};
    for (const [k, val] of Object.entries(v.mapValue.fields || {})) out[k] = fromFsVal(val);
    return out;
  }
  return null;
}

function toFsVal(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsVal) } };
  if (typeof v === 'object') {
    const fields = {};
    for (const [k, val] of Object.entries(v)) {
      if (val !== undefined) fields[k] = toFsVal(val);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(v) };
}

async function tgApi(method, payload) {
  const token = process.env.TELEGRAM_BOT_TOKEN || '';
  if (!token) return null;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const d = await r.json();
    if (!d.ok) console.error(`Telegram ${method} error:`, d.description || d);
    return d;
  } catch (e) {
    console.error(`Telegram ${method} fetch error:`, e.message);
    return null;
  }
}

function getBrTodayIso(offsetDays = 0) {
  const nowBr = new Date(Date.now() - 3 * 60 * 60 * 1000 + offsetDays * 86400000);
  return nowBr.toISOString().slice(0, 10);
}

function fmtIsoToBr(iso) {
  const s = String(iso || '').slice(0, 10);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}

function parseBrDateToIso(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'hoje') return getBrTodayIso(0);
  if (s === 'ontem') return getBrTodayIso(-1);
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?$/);
  if (!m) return null;
  const dd = String(Number(m[1])).padStart(2, '0');
  const mm = String(Number(m[2])).padStart(2, '0');
  let yyyy = m[3] ? String(m[3]) : getBrTodayIso(0).slice(0, 4);
  if (yyyy.length === 2) yyyy = `20${yyyy}`;
  const dt = new Date(`${yyyy}-${mm}-${dd}T12:00:00Z`);
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== `${yyyy}-${mm}-${dd}`) return null;
  return `${yyyy}-${mm}-${dd}`;
}

function inferTelegramCategory(txt, txType) {
  const l = String(txt || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/(uber|99|corrida|onibus|metro|combustivel|gasolina|estacionamento)/.test(l)) return 'Transporte';
  if (/(almoco|jantar|lanche|ifood|rappi|mercado|supermercado|padaria|cafe|restaurante|comida)/.test(l)) return 'Alimentação';
  if (/(farmacia|remedio|medico|consulta|exame|saude)/.test(l)) return 'Saúde';
  if (/(aluguel|energia|luz|agua|internet|condominio|gas)/.test(l)) return 'Moradia';
  if (/(netflix|spotify|prime|hbo|disney|apple|assinatura)/.test(l)) return 'Assinaturas';
  if (txType === 'income' && /(salario|adiantamento|holerite)/.test(l)) return 'Salário';
  if (txType === 'income' && /(freela|freelance|extra|venda)/.test(l)) return 'Renda Extra';
  return txType === 'income' ? 'Outros' : 'Geral';
}

function parseTelegramMessage(rawText, accounts, cards = []) {
  const text = String(rawText || '').trim();
  const lower = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  if (/^(\/start|\/ajuda|ajuda|oi|ola)$/i.test(lower)) return { cmd: 'help' };
  if (/^(\/saldo|saldo|saldos|quanto tenho)$/i.test(lower)) return { cmd: 'balance' };
  if (/^(\/hoje|hoje|quanto gastei hoje|gastos hoje|gastos de hoje)$/i.test(lower)) return { cmd: 'today' };
  if (/^(\/mes|mes|resumo do mes|resumo mes|gastos do mes)$/i.test(lower)) return { cmd: 'month' };
  if (/^(\/faturas|\/fatura|faturas|fatura|cartoes)$/i.test(lower)) return { cmd: 'invoices' };
  if (/^(\/ultimos|ultimos|ultimos lancamentos)$/i.test(lower)) return { cmd: 'recent' };
  if (/^(\/pendentes|pendentes|contas a pagar|vence hoje|vencimentos)$/i.test(lower)) return { cmd: 'pending' };
  if (/^(\/checkin|checkin|check-in)$/i.test(lower)) return { cmd: 'checkin' };
  if (/^\/lancar(@\S+)?$/i.test(lower)) return { cmd: 'form' };

  const cleanText = text.replace(/^\/lancar(@\S+)?\s+/i, '').trim();
  const cleanLower = cleanText.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  let txDate = getBrTodayIso(0);
  let textWithoutDate = cleanText;
  const dateMatch = cleanText.match(/\b(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/);
  if (dateMatch) {
    const parsedDt = parseBrDateToIso(dateMatch[1]);
    if (parsedDt) {
      txDate = parsedDt;
      textWithoutDate = textWithoutDate.replace(dateMatch[0], ' ').replace(/\s+/g, ' ').trim();
    }
  } else if (/\bontem\b/.test(cleanLower)) {
    txDate = getBrTodayIso(-1);
    textWithoutDate = textWithoutDate.replace(/\bontem\b/gi, ' ').replace(/\s+/g, ' ').trim();
  }

  const valMatch = textWithoutDate.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{1,2}|\d+(?:[.,]\d{1,2})?)/i);
  if (!valMatch) return null;

  const rawNum = valMatch[1];
  const amount = rawNum.includes(',')
    ? Number(rawNum.replace(/\./g, '').replace(',', '.'))
    : Number(rawNum);
  if (!amount || amount <= 0) return null;

  const mainAccs = (accounts || []).filter((a) => !a.isSubaccount);

  // 1) Transfer between accounts
  if (/\b(transferi|transferencia|transf)\b/.test(cleanLower)) {
    const foundAccs = [];
    for (const a of mainAccs) {
      const nm = String(a.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const bk = String(a.bank || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      let pos = -1;
      if (nm && nm.length >= 2) pos = cleanLower.indexOf(nm);
      if (pos === -1 && bk && bk.length >= 3) pos = cleanLower.indexOf(bk);
      if (pos !== -1) foundAccs.push({ acc: a, pos });
    }
    foundAccs.sort((a, b) => a.pos - b.pos);
    return {
      cmd: 'transfer',
      type: 'transfer',
      amount: Math.round(amount * 100) / 100,
      fromAccountId: foundAccs[0] ? foundAccs[0].acc.id : null,
      toAccountId: foundAccs[1] ? foundAccs[1].acc.id : null,
      date: txDate,
      awaitingField: null,
    };
  }

  // 2) Credit card purchase (single or installment)
  const instMatch = cleanLower.match(/\b(\d{1,2})\s*x\b/);
  const isCardPurchase = Boolean(instMatch) || /\b(cartao|credito|parcelado|parcela)\b/.test(cleanLower);
  if (isCardPurchase) {
    const totalInstallments = instMatch ? Math.max(1, Math.min(48, parseInt(instMatch[1], 10))) : 1;
    let matchedCard = null;
    for (const c of cards || []) {
      const nm = String(c.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const bk = String(c.bank || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if ((nm && nm.length >= 2 && cleanLower.includes(nm)) || (bk && bk.length >= 3 && cleanLower.includes(bk))) {
        matchedCard = c;
        break;
      }
    }
    let desc = textWithoutDate
      .replace(valMatch[0], '')
      .replace(/\b\d{1,2}\s*x\b/gi, ' ')
      .replace(/\b(gastei|paguei|comprei|compra|passei|cartao|cartão|credito|crédito|parcelado|parcela|parcelas|em|reais|r\$|de|do|da|dos|das|no|na|nos|nas|com|por|para|pra|pro|pelo|pela|via|hoje|um|uma)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (matchedCard && matchedCard.name) {
      const escRe = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      desc = desc.replace(new RegExp(`\\b${escRe(matchedCard.name)}\\b`, 'i'), '').trim();
    }
    const hasDesc = Boolean(desc);
    if (desc) desc = desc.charAt(0).toUpperCase() + desc.slice(1);
    const totalAmount = Math.round(amount * 100) / 100;
    const installmentAmount = Math.round((totalAmount / totalInstallments) * 100) / 100;
    return {
      cmd: 'card',
      type: 'card',
      totalAmount,
      totalInstallments,
      installmentAmount,
      cardId: matchedCard ? matchedCard.id : null,
      description: desc || '',
      hasDescription: hasDesc,
      category: inferTelegramCategory(cleanLower, 'expense'),
      date: txDate,
      billingMonth: null,
      awaitingField: null,
    };
  }

  const hasIncomeWord = /\b(recebi|recebimento|ganhei|entrada|entrou|salario|freela|reembolso|pix recebido|deposito|rendimento|venda|vendi|caiu)\b/.test(cleanLower);
  const hasExpenseWord = /\b(gastei|gasto|gastos|paguei|pagamento|comprei|compra|compras|saida|saiu|despesa|pix enviado|passei|debitei|debito|saque|boleto|fatura|conta|uber|99|ifood|mercado|almoco|jantar|lanche|cafe|padaria|farmacia|gasolina)\b/.test(cleanLower);

  let matchedAcc = null;
  for (const a of mainAccs) {
    const nm = String(a.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const bk = String(a.bank || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if ((nm && nm.length >= 2 && cleanLower.includes(nm)) || (bk && bk.length >= 3 && cleanLower.includes(bk))) {
      matchedAcc = a;
      break;
    }
  }

  let desc = textWithoutDate
    .replace(valMatch[0], '')
    .replace(/\b(gastei|gasto|gastos|paguei|pagamento|comprei|compra|compras|recebi|recebimento|ganhei|entrada|entrou|saida|saída|saiu|despesa|passei|debitei|reais|r\$|de|do|da|dos|das|no|na|nos|nas|em|com|por|para|pra|pro|pelo|pela|via|hoje|um|uma)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (matchedAcc) {
    const escRe = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (matchedAcc.name) desc = desc.replace(new RegExp(`\\b${escRe(matchedAcc.name)}\\b`, 'i'), '').trim();
  }
  const type = hasIncomeWord && !hasExpenseWord ? 'income' : hasExpenseWord && !hasIncomeWord ? 'expense' : null;
  const hasDesc = Boolean(desc);
  if (!desc) desc = type === 'income' ? 'Entrada via Telegram' : 'Saída via Telegram';
  desc = desc.charAt(0).toUpperCase() + desc.slice(1);

  return {
    cmd: 'tx',
    mode: 'quick',
    type,
    amount: Math.round(amount * 100) / 100,
    description: desc,
    hasDescription: hasDesc,
    date: txDate,
    awaitingField: null,
    category: inferTelegramCategory(cleanLower, type),
    accountId: matchedAcc ? matchedAcc.id : null,
  };
}

function buildCardKeyboard(cards, prefix) {
  const rows = [];
  for (let i = 0; i < (cards || []).length; i += 2) {
    rows.push(
      cards.slice(i, i + 2).map((c) => ({
        text: c.name,
        callback_data: `${prefix}:${c.id}`,
      }))
    );
  }
  rows.push([{ text: 'Cancelar', callback_data: 'tg_cancel' }]);
  return { inline_keyboard: rows };
}

function buildAccountKeyboard(accounts, prefix, includeBack = false) {
  const mainAccs = (accounts || []).filter((a) => !a.isSubaccount);
  const rows = [];
  for (let i = 0; i < mainAccs.length; i += 2) {
    rows.push(
      mainAccs.slice(i, i + 2).map((a) => ({
        text: a.name,
        callback_data: `${prefix}:${a.id}`,
      }))
    );
  }
  if (includeBack) {
    rows.push([
      { text: 'Voltar ao menu', callback_data: 'tg_menu' },
      { text: 'Cancelar', callback_data: 'tg_cancel' },
    ]);
  } else {
    rows.push([{ text: 'Cancelar', callback_data: 'tg_cancel' }]);
  }
  return { inline_keyboard: rows };
}

const tgSessionCache = new Map();
const tgAwaitingEmail = new Set();

async function handleTelegramWebhook(req, res) {
  let update = {};
  try {
    update = await readJsonBody(req);
  } catch (e) {
    res.writeHead(200);
    res.end('OK');
    return;
  }

  try {
    const cb = update.callback_query || null;
    const msg = update.message || null;
    const chatId = cb ? String(cb.message?.chat?.id || '') : msg ? String(msg.chat?.id || '') : '';
    if (!chatId) return;

    const projectId = process.env.GOOGLE_CLOUD_PROJECT || 'responsible-decoder-2c43l';
    const baseFs = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/finora-db/documents`;
    const textBody = msg && msg.text ? String(msg.text).trim() : '';

    // Fire answerCallbackQuery immediately in parallel so Telegram removes the loading spinner right away
    const cbAckPromise = cb ? tgApi('answerCallbackQuery', { callback_query_id: cb.id }) : Promise.resolve();

    const fetchUserDocByName = async (docName) => {
      const gcpToken = await getGcpAccessToken();
      if (!gcpToken) return null;
      const r = await fetch(`https://firestore.googleapis.com/v1/${docName}`, {
        headers: { Authorization: `Bearer ${gcpToken}`, 'x-goog-user-project': projectId },
      });
      return r.ok ? await r.json() : null;
    };

    const linkAccountByEmail = async (rawEmail) => {
      const gcpToken = await getGcpAccessToken();
      if (!gcpToken) return;
      const listResp = await fetch(`${baseFs}/users?pageSize=200`, {
        headers: { Authorization: `Bearer ${gcpToken}`, 'x-goog-user-project': projectId },
      });
      if (!listResp.ok) return;
      const docs = (await listResp.json()).documents || [];
      const targetEmail = String(rawEmail || '').trim().toLowerCase();
      const targetDoc = docs.find((d) => String(fromFsVal(d.fields?.email) || '').trim().toLowerCase() === targetEmail);
      if (!targetDoc) {
        await tgApi('sendMessage', { chat_id: chatId, text: `Não encontrei nenhuma conta Finora com o e-mail ${targetEmail}. Tente novamente ou envie /vincular.` });
        return;
      }
      // Save permanently in dedicated telegram_links/{chatId} collection so web app saves NEVER overwrite it
      await fetch(`${baseFs}/telegram_links/${encodeURIComponent(chatId)}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${gcpToken}`, 'x-goog-user-project': projectId, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            chatId: toFsVal(chatId),
            docName: toFsVal(targetDoc.name),
            email: toFsVal(targetEmail),
            linkedAt: toFsVal(new Date().toISOString()),
          },
        }),
      });
      tgAwaitingEmail.delete(chatId);
      tgSessionCache.set(chatId, {
        docName: targetDoc.name,
        accounts: fromFsVal(targetDoc.fields?.accounts) || [],
        cards: fromFsVal(targetDoc.fields?.cards) || [],
        pending: null,
        accountsLoadedAt: Date.now(),
      });
      await tgApi('sendMessage', {
        chat_id: chatId,
        text: `Conta vinculada permanentemente (${targetEmail})!\n\nAgora você pode enviar:\n• "gastei 35,90 almoço itau"\n• "transferi 100 do inter pro 99pay"\n• "passei 300 em 3x no nubank mercado livre"\n• /saldo, /hoje, /mes, /faturas, /pendentes`,
      });
    };

    // Handle /vincular (with or without email)
    if (/^\/vincular(@\S+)?$/i.test(textBody)) {
      tgAwaitingEmail.add(chatId);
      await tgApi('sendMessage', {
        chat_id: chatId,
        text: 'Digite o e-mail da sua conta Finora para vincular:',
        reply_markup: { force_reply: true, input_field_placeholder: 'seu-email@exemplo.com' },
      });
      return;
    }
    const linkMatch = textBody.match(/^\/vincular(?:@\S+)?\s+(\S+@\S+\.\S+)$/i);
    if (linkMatch) {
      await linkAccountByEmail(linkMatch[1]);
      return;
    }
    if (tgAwaitingEmail.has(chatId) && textBody && !textBody.startsWith('/')) {
      if (!/^\S+@\S+\.\S+$/.test(textBody)) {
        await tgApi('sendMessage', { chat_id: chatId, text: 'E-mail inválido. Digite apenas o e-mail da sua conta Finora (ex: nome@gmail.com):' });
        return;
      }
      await linkAccountByEmail(textBody);
      return;
    }

    let session = tgSessionCache.get(chatId) || null;
    if (!session) {
      const gcpToken = await getGcpAccessToken();
      if (!gcpToken) return;
      let docName = null;
      const linkResp = await fetch(`${baseFs}/telegram_links/${encodeURIComponent(chatId)}`, {
        headers: { Authorization: `Bearer ${gcpToken}`, 'x-goog-user-project': projectId },
      });
      if (linkResp.ok) {
        const linkDoc = await linkResp.json();
        docName = fromFsVal(linkDoc.fields?.docName) || null;
      }
      let userDoc = null;
      if (docName) {
        userDoc = await fetchUserDocByName(docName);
      } else {
        const listResp = await fetch(`${baseFs}/users?pageSize=200`, {
          headers: { Authorization: `Bearer ${gcpToken}`, 'x-goog-user-project': projectId },
        });
        if (listResp.ok) {
          const docs = (await listResp.json()).documents || [];
          userDoc = docs.find((d) => String(fromFsVal(d.fields?.telegramChatId) || '') === chatId) || null;
        }
      }
      if (!userDoc) {
        tgAwaitingEmail.add(chatId);
        await Promise.all([
          cbAckPromise,
          tgApi('sendMessage', {
            chat_id: chatId,
            text: 'Olá! Digite o e-mail da sua conta Finora para vincular este bot:',
            reply_markup: { force_reply: true, input_field_placeholder: 'seu-email@exemplo.com' },
          }),
        ]);
        return;
      }
      session = {
        docName: userDoc.name,
        accounts: fromFsVal(userDoc.fields?.accounts) || [],
        cards: fromFsVal(userDoc.fields?.cards) || [],
        pending: fromFsVal(userDoc.fields?.telegramPending) || null,
        accountsLoadedAt: Date.now(),
      };
      tgSessionCache.set(chatId, session);
    }

    const accounts = session.accounts || [];
    const cards = session.cards || [];
    const pending = session.pending || null;
    const fmtBr = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    const savePending = async (obj) => {
      session.pending = obj;
    };

    const sendOrEditMsg = async (editMsgId, text, reply_markup) => {
      const reqPromise = editMsgId
        ? tgApi('editMessageText', { chat_id: chatId, message_id: editMsgId, text, reply_markup })
        : tgApi('sendMessage', { chat_id: chatId, text, reply_markup });
      await Promise.all([cbAckPromise, reqPromise]);
    };

    const getNextMonthYm = (ym) => {
      const d = new Date(`${ym}-15T12:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() + 1);
      return d.toISOString().slice(0, 7);
    };
    const fmtYmBr = (ym) => `${String(ym || '').slice(5, 7)}/${String(ym || '').slice(0, 4)}`;

    const sendConfirmOrNextStep = async (txDraft, editMsgId = null) => {
      // Transfer flow
      if (txDraft.type === 'transfer') {
        if (!txDraft.fromAccountId) {
          await sendOrEditMsg(
            editMsgId,
            `Transferência de ${fmtBr(txDraft.amount)}.\n\nDe qual conta vai sair o valor?`,
            buildAccountKeyboard(accounts, 'tg_tr_from', false)
          );
          return;
        }
        if (!txDraft.toAccountId) {
          const fromAcc = accounts.find((a) => a.id === txDraft.fromAccountId);
          const otherAccs = accounts.filter((a) => a.id !== txDraft.fromAccountId);
          await sendOrEditMsg(
            editMsgId,
            `Transferência de ${fmtBr(txDraft.amount)} saindo de ${fromAcc ? fromAcc.name : 'conta'}.\n\nPara qual conta vai entrar?`,
            buildAccountKeyboard(otherAccs, 'tg_tr_to', false)
          );
          return;
        }
        const fromAcc = accounts.find((a) => a.id === txDraft.fromAccountId);
        const toAcc = accounts.find((a) => a.id === txDraft.toAccountId);
        await sendOrEditMsg(
          editMsgId,
          `Confirmar transferência no Finora?\n\nValor: ${fmtBr(txDraft.amount)}\nDe: ${fromAcc ? fromAcc.name : '-'}\nPara: ${toAcc ? toAcc.name : '-'}\nData: ${fmtIsoToBr(txDraft.date || getBrTodayIso(0))}`,
          {
            inline_keyboard: [
              [
                { text: 'Confirmar transferência', callback_data: 'tg_confirm' },
                { text: 'Cancelar', callback_data: 'tg_cancel' },
              ],
            ],
          }
        );
        return;
      }

      // Credit card purchase flow
      if (txDraft.type === 'card') {
        if (!txDraft.hasDescription) {
          txDraft.awaitingField = 'description';
          await savePending(txDraft);
          await sendOrEditMsg(
            editMsgId,
            `Compra no cartão de ${fmtBr(txDraft.totalAmount)}${txDraft.totalInstallments > 1 ? ` (${txDraft.totalInstallments}x de ${fmtBr(txDraft.installmentAmount)})` : ''}.\n\nQual é a descrição dessa compra?`,
            { inline_keyboard: [[{ text: 'Cancelar', callback_data: 'tg_cancel' }]] }
          );
          return;
        }
        if (!txDraft.cardId) {
          if (!cards.length) {
            await sendOrEditMsg(editMsgId, 'Nenhum cartão de crédito cadastrado no Finora.', undefined);
            await savePending(null);
            return;
          }
          await sendOrEditMsg(
            editMsgId,
            `Compra no cartão: ${txDraft.description} (${fmtBr(txDraft.totalAmount)}${txDraft.totalInstallments > 1 ? ` em ${txDraft.totalInstallments}x` : ''}).\n\nQual cartão você usou?`,
            buildCardKeyboard(cards, 'tg_card')
          );
          return;
        }
        if (!txDraft.billingMonth) {
          const curYm = getBrTodayIso(0).slice(0, 7);
          const nextYm = getNextMonthYm(curYm);
          const cardObj = cards.find((c) => c.id === txDraft.cardId);
          await sendOrEditMsg(
            editMsgId,
            `Cartão: ${cardObj ? cardObj.name : '-'}\nCompra: ${txDraft.description}\nValor: ${fmtBr(txDraft.totalAmount)}${txDraft.totalInstallments > 1 ? ` (${txDraft.totalInstallments}x de ${fmtBr(txDraft.installmentAmount)})` : ''}\n\nEm qual fatura (mês/ano) entra a 1ª parcela?`,
            {
              inline_keyboard: [
                [
                  { text: `Fatura atual (${fmtYmBr(curYm)})`, callback_data: `tg_card_bm:${curYm}` },
                  { text: `Próxima (${fmtYmBr(nextYm)})`, callback_data: `tg_card_bm:${nextYm}` },
                ],
                [{ text: 'Digitar mês/ano (MM/AAAA)', callback_data: 'tg_card_bm_custom' }],
                [{ text: 'Cancelar', callback_data: 'tg_cancel' }],
              ],
            }
          );
          return;
        }
        const cardObj = cards.find((c) => c.id === txDraft.cardId);
        await sendOrEditMsg(
          editMsgId,
          `Confirmar compra no cartão?\n\nCartão: ${cardObj ? cardObj.name : '-'}\nDescrição: ${txDraft.description}\nTotal: ${fmtBr(txDraft.totalAmount)}${txDraft.totalInstallments > 1 ? `\nParcelas: ${txDraft.totalInstallments}x de ${fmtBr(txDraft.installmentAmount)}` : ' (à vista)'}\n1ª parcela na fatura: ${fmtYmBr(txDraft.billingMonth)}\nCategoria: ${txDraft.category}`,
          {
            inline_keyboard: [
              [
                { text: 'Confirmar', callback_data: 'tg_confirm' },
                { text: 'Trocar fatura', callback_data: 'tg_card_bm_reset' },
              ],
              [{ text: 'Cancelar', callback_data: 'tg_cancel' }],
            ],
          }
        );
        return;
      }

      if (!txDraft.type) {
        await sendOrEditMsg(
          editMsgId,
          `Entendi ${fmtBr(txDraft.amount)}${txDraft.hasDescription ? ` (${txDraft.description})` : ''}.\n\nIsso é uma Saída ou Entrada?`,
          {
            inline_keyboard: [
              [
                { text: 'Saída', callback_data: 'tg_type:expense' },
                { text: 'Entrada', callback_data: 'tg_type:income' },
              ],
              [{ text: 'Cancelar', callback_data: 'tg_cancel' }],
            ],
          }
        );
        return;
      }

      const tipoLabel = txDraft.type === 'income' ? 'Entrada' : 'Saída';
      if (!txDraft.hasDescription) {
        txDraft.awaitingField = 'description';
        await savePending(txDraft);
        await sendOrEditMsg(
          editMsgId,
          `${tipoLabel} de ${fmtBr(txDraft.amount)}.\n\nQual é a descrição desse lançamento? (Digite e envie a mensagem)`,
          {
            inline_keyboard: [
              [{ text: 'Cancelar', callback_data: 'tg_cancel' }],
            ],
          }
        );
        return;
      }

      if (!txDraft.accountId) {
        await sendOrEditMsg(
          editMsgId,
          `${tipoLabel} de ${fmtBr(txDraft.amount)} (${txDraft.description} · ${txDraft.category}).\n\nQual conta você usou?`,
          buildAccountKeyboard(accounts, 'tg_acc', false)
        );
        return;
      }

      const acc = accounts.find((a) => a.id === txDraft.accountId);
      const dateLabel = fmtIsoToBr(txDraft.date || getBrTodayIso(0));
      await sendOrEditMsg(
        editMsgId,
        `Confirmar lançamento no Finora?\n\nTipo: ${tipoLabel}\nValor: ${fmtBr(txDraft.amount)}\nDescrição: ${txDraft.description}\nData: ${dateLabel}\nCategoria: ${txDraft.category}\nConta: ${acc ? acc.name : 'Sem conta'}`,
        {
          inline_keyboard: [
            [
              { text: 'Confirmar', callback_data: 'tg_confirm' },
              { text: 'Trocar conta', callback_data: 'tg_change_acc' },
            ],
            [
              { text: 'Editar descrição', callback_data: 'tg_edit_desc' },
              { text: 'Cancelar', callback_data: 'tg_cancel' },
            ],
          ],
        }
      );
    };

    const commitPendingTx = async (txDraft, editMsgId = null) => {
      const freshDoc = await fetchUserDocByName(session.docName);
      if (!freshDoc) return;
      const freshAccounts = fromFsVal(freshDoc.fields?.accounts) || [];
      const freshTransactions = fromFsVal(freshDoc.fields?.transactions) || [];
      const freshCards = fromFsVal(freshDoc.fields?.cards) || [];
      const txDate = txDraft.date || getBrTodayIso(0);
      const gcpToken = await getGcpAccessToken();

      if (txDraft.type === 'transfer') {
        const fromAcc = freshAccounts.find((a) => a.id === txDraft.fromAccountId) || null;
        const toAcc = freshAccounts.find((a) => a.id === txDraft.toAccountId) || null;
        if (fromAcc) fromAcc.balance = Math.round(((Number(fromAcc.balance) || 0) - txDraft.amount) * 100) / 100;
        if (toAcc) toAcc.balance = Math.round(((Number(toAcc.balance) || 0) + txDraft.amount) * 100) / 100;
        const desc = `Transferência: ${fromAcc ? fromAcc.name : 'Conta'} -> ${toAcc ? toAcc.name : 'Conta'}`;
        freshTransactions.unshift({
          id: `tx_tg_tr_${Date.now().toString(36)}`,
          type: 'transfer',
          isTransfer: true,
          description: desc,
          category: 'Transferência',
          amount: txDraft.amount,
          date: txDate,
          fromAccountId: fromAcc ? fromAcc.id : null,
          toAccountId: toAcc ? toAcc.id : null,
          accountId: fromAcc ? fromAcc.id : null,
          source: 'telegram',
        });
        await fetch(`https://firestore.googleapis.com/v1/${session.docName}?updateMask.fieldPaths=accounts&updateMask.fieldPaths=transactions&updateMask.fieldPaths=telegramPending`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${gcpToken}`, 'x-goog-user-project': projectId, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              accounts: toFsVal(freshAccounts),
              transactions: toFsVal(freshTransactions),
              telegramPending: toFsVal(null),
            },
          }),
        });
        session.accounts = freshAccounts;
        session.pending = null;
        await sendOrEditMsg(
          editMsgId,
          `Transferência registrada!\nValor: ${fmtBr(txDraft.amount)}\nDe: ${fromAcc ? `${fromAcc.name} (novo saldo: ${fmtBr(fromAcc.balance)})` : '-'}\nPara: ${toAcc ? `${toAcc.name} (novo saldo: ${fmtBr(toAcc.balance)})` : '-'}`,
          undefined
        );
        return;
      }

      if (txDraft.type === 'card') {
        const card = freshCards.find((c) => c.id === txDraft.cardId);
        if (!card) {
          await sendOrEditMsg(editMsgId, 'Cartão não encontrado no Finora.', undefined);
          session.pending = null;
          return;
        }
        if (!Array.isArray(card.purchases)) card.purchases = [];
        card.purchases.unshift({
          id: `cp_tg_${Date.now().toString(36)}`,
          description: txDraft.description,
          category: txDraft.category || 'Geral',
          amount: txDraft.installmentAmount,
          totalInstallments: txDraft.totalInstallments || 1,
          billingMonth: txDraft.billingMonth,
          date: txDate,
          source: 'telegram',
        });
        await fetch(`https://firestore.googleapis.com/v1/${session.docName}?updateMask.fieldPaths=cards&updateMask.fieldPaths=telegramPending`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${gcpToken}`, 'x-goog-user-project': projectId, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              cards: toFsVal(freshCards),
              telegramPending: toFsVal(null),
            },
          }),
        });
        session.cards = freshCards;
        session.pending = null;
        await sendOrEditMsg(
          editMsgId,
          `Compra lançada no cartão!\nCartão: ${card.name}\nDescrição: ${txDraft.description}\nTotal: ${fmtBr(txDraft.totalAmount)}${txDraft.totalInstallments > 1 ? ` (${txDraft.totalInstallments}x de ${fmtBr(txDraft.installmentAmount)})` : ''}\n1ª parcela na fatura: ${fmtYmBr(txDraft.billingMonth)}`,
          undefined
        );
        return;
      }

      const acc = freshAccounts.find((a) => a.id === txDraft.accountId) || null;
      if (acc) {
        acc.balance = Math.round(((Number(acc.balance) || 0) + (txDraft.type === 'income' ? txDraft.amount : -txDraft.amount)) * 100) / 100;
      }
      freshTransactions.unshift({
        id: `tx_tg_${Date.now().toString(36)}`,
        type: txDraft.type,
        description: txDraft.description,
        category: txDraft.category || (txDraft.type === 'income' ? 'Outros' : 'Geral'),
        amount: txDraft.amount,
        date: txDate,
        accountId: acc ? acc.id : null,
        source: 'telegram',
      });
      await fetch(`https://firestore.googleapis.com/v1/${session.docName}?updateMask.fieldPaths=accounts&updateMask.fieldPaths=transactions&updateMask.fieldPaths=telegramPending`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${gcpToken}`, 'x-goog-user-project': projectId, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            accounts: toFsVal(freshAccounts),
            transactions: toFsVal(freshTransactions),
            telegramPending: toFsVal(null),
          },
        }),
      });
      session.accounts = freshAccounts;
      session.pending = null;
      const tipoLabel = txDraft.type === 'income' ? 'Entrada' : 'Saída';
      const accInfo = acc ? `${acc.name} (novo saldo: ${fmtBr(acc.balance)})` : 'Sem conta';
      const doneText = `Lançado no Finora!\n${tipoLabel}: ${fmtBr(txDraft.amount)}\nDescrição: ${txDraft.description}\nData: ${fmtIsoToBr(txDate)}\nCategoria: ${txDraft.category}\nConta: ${accInfo}`;
      await sendOrEditMsg(editMsgId, doneText, undefined);
    };

    // Handle inline button click
    if (cb) {
      const data = String(cb.data || '');
      const msgId = cb.message?.message_id;

      if (data === 'tg_cancel') {
        await savePending(null);
        await sendOrEditMsg(msgId, 'Lançamento cancelado.', undefined);
        return;
      }
      if (data.startsWith('tg_del:')) {
        const txId = data.slice(7);
        const freshDoc = await fetchUserDocByName(session.docName);
        if (!freshDoc) return;
        const freshAccounts = fromFsVal(freshDoc.fields?.accounts) || [];
        const freshTransactions = fromFsVal(freshDoc.fields?.transactions) || [];
        const idx = freshTransactions.findIndex((t) => String(t.id) === txId);
        if (idx === -1) {
          await sendOrEditMsg(msgId, 'Esse lançamento já foi removido.', undefined);
          return;
        }
        const removed = freshTransactions[idx];
        freshTransactions.splice(idx, 1);
        if (!removed.excludedFromBalance && removed.accountId) {
          const acc = freshAccounts.find((a) => a.id === removed.accountId);
          if (acc) {
            const delta = removed.type === 'income' ? -Number(removed.amount || 0) : Number(removed.amount || 0);
            acc.balance = Math.round(((Number(acc.balance) || 0) + delta) * 100) / 100;
          }
        }
        const gcpToken = await getGcpAccessToken();
        await fetch(`https://firestore.googleapis.com/v1/${session.docName}?updateMask.fieldPaths=accounts&updateMask.fieldPaths=transactions`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${gcpToken}`, 'x-goog-user-project': projectId, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              accounts: toFsVal(freshAccounts),
              transactions: toFsVal(freshTransactions),
            },
          }),
        });
        session.accounts = freshAccounts;
        await sendOrEditMsg(
          msgId,
          `Lançamento apagado!\n${removed.description} (${fmtBr(removed.amount)}) em ${fmtIsoToBr(removed.date)}.`,
          undefined
        );
        return;
      }
      if (data.startsWith('tg_pay_bill:')) {
        const billId = data.slice(12);
        const freshDoc = await fetchUserDocByName(session.docName);
        if (!freshDoc) return;
        const bills = fromFsVal(freshDoc.fields?.recurringBills) || [];
        const freshAccounts = fromFsVal(freshDoc.fields?.accounts) || [];
        session.accounts = freshAccounts;
        const bill = bills.find((b) => String(b.id) === billId);
        if (!bill) {
          await sendOrEditMsg(msgId, 'Conta fixa não encontrada.', undefined);
          return;
        }
        const curYm = getBrTodayIso(0).slice(0, 7);
        const payDraft = {
          cmd: 'pay_bill',
          type: 'pay_bill',
          billId: bill.id,
          billName: bill.name || bill.description || 'Conta fixa',
          amount: Math.round(Number(bill.amount || 0) * 100) / 100,
          category: bill.category || 'Moradia',
          ym: curYm,
          scheduleKey: `bill_${bill.id}_${curYm}`,
        };
        await savePending(payDraft);
        await sendOrEditMsg(
          msgId,
          `Dar baixa em: ${payDraft.billName} (${fmtBr(payDraft.amount)}).\n\nEm qual conta você pagou?`,
          buildAccountKeyboard(freshAccounts, 'tg_pay_bill_acc', false)
        );
        return;
      }
      if (!pending) {
        await sendOrEditMsg(msgId, 'Este rascunho expirou. Digite seu lançamento novamente.', undefined);
        return;
      }
      if (data.startsWith('tg_pay_bill_acc:') && pending.type === 'pay_bill') {
        const accId = data.slice(16);
        const freshDoc = await fetchUserDocByName(session.docName);
        if (!freshDoc) return;
        const freshAccounts = fromFsVal(freshDoc.fields?.accounts) || [];
        const freshTransactions = fromFsVal(freshDoc.fields?.transactions) || [];
        const received = fromFsVal(freshDoc.fields?.receivedSchedules) || {};
        const acc = freshAccounts.find((a) => a.id === accId) || null;
        if (acc) {
          acc.balance = Math.round(((Number(acc.balance) || 0) - pending.amount) * 100) / 100;
        }
        const todayIso = getBrTodayIso(0);
        received[pending.scheduleKey] = true;
        freshTransactions.unshift({
          id: `tx_tg_bill_${Date.now().toString(36)}`,
          type: 'expense',
          description: pending.billName,
          category: pending.category || 'Geral',
          amount: pending.amount,
          date: todayIso,
          accountId: acc ? acc.id : null,
          source: 'telegram',
        });
        const gcpToken = await getGcpAccessToken();
        await fetch(`https://firestore.googleapis.com/v1/${session.docName}?updateMask.fieldPaths=accounts&updateMask.fieldPaths=transactions&updateMask.fieldPaths=receivedSchedules&updateMask.fieldPaths=telegramPending`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${gcpToken}`, 'x-goog-user-project': projectId, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              accounts: toFsVal(freshAccounts),
              transactions: toFsVal(freshTransactions),
              receivedSchedules: toFsVal(received),
              telegramPending: toFsVal(null),
            },
          }),
        });
        session.accounts = freshAccounts;
        session.pending = null;
        await sendOrEditMsg(
          msgId,
          `Conta paga e baixada!\n${pending.billName}: ${fmtBr(pending.amount)}\nConta: ${acc ? `${acc.name} (novo saldo: ${fmtBr(acc.balance)})` : 'Sem conta'}`,
          undefined
        );
        return;
      }
      if (data.startsWith('tg_tr_from:')) {
        pending.fromAccountId = data.slice(11);
        await savePending(pending);
        await sendConfirmOrNextStep(pending, msgId);
        return;
      }
      if (data.startsWith('tg_tr_to:')) {
        pending.toAccountId = data.slice(9);
        await savePending(pending);
        await sendConfirmOrNextStep(pending, msgId);
        return;
      }
      if (data.startsWith('tg_card:')) {
        pending.cardId = data.slice(8);
        await savePending(pending);
        await sendConfirmOrNextStep(pending, msgId);
        return;
      }
      if (data.startsWith('tg_card_bm:')) {
        pending.billingMonth = data.slice(11);
        pending.awaitingField = null;
        await savePending(pending);
        await sendConfirmOrNextStep(pending, msgId);
        return;
      }
      if (data === 'tg_card_bm_reset') {
        pending.billingMonth = null;
        await savePending(pending);
        await sendConfirmOrNextStep(pending, msgId);
        return;
      }
      if (data === 'tg_card_bm_custom') {
        pending.awaitingField = 'billingMonth';
        await savePending(pending);
        await sendOrEditMsg(
          msgId,
          'Digite o mês/ano da 1ª parcela no formato MM/AAAA (ex: 01/2027):',
          { inline_keyboard: [[{ text: 'Cancelar', callback_data: 'tg_cancel' }]] }
        );
        return;
      }
      if (data === 'tg_menu') {
        pending.awaitingField = null;
        await savePending(pending);
        await sendConfirmOrNextStep(pending, msgId);
        return;
      }
      if (data === 'tg_toggle_type') {
        pending.type = pending.type === 'income' ? 'expense' : 'income';
        pending.category = inferTelegramCategory(pending.description, pending.type);
        await savePending(pending);
        await sendConfirmOrNextStep(pending, msgId);
        return;
      }
      if (data.startsWith('tg_type:')) {
        pending.type = data.split(':')[1] === 'income' ? 'income' : 'expense';
        pending.category = inferTelegramCategory(pending.description, pending.type);
        await savePending(pending);
        await sendConfirmOrNextStep(pending, msgId);
        return;
      }
      if (data === 'tg_edit_amount') {
        pending.awaitingField = 'amount';
        await savePending(pending);
        await sendOrEditMsg(
          msgId,
          'Digite o valor do lançamento (ex: 35,90 ou 120):',
          { inline_keyboard: [[{ text: 'Voltar ao menu', callback_data: 'tg_menu' }, { text: 'Cancelar', callback_data: 'tg_cancel' }]] }
        );
        return;
      }
      if (data === 'tg_edit_desc') {
        pending.awaitingField = 'description';
        await savePending(pending);
        await sendOrEditMsg(
          msgId,
          'Digite a descrição do lançamento (ex: Almoço, Uber, Mercado):',
          { inline_keyboard: [[{ text: 'Voltar ao menu', callback_data: 'tg_menu' }, { text: 'Cancelar', callback_data: 'tg_cancel' }]] }
        );
        return;
      }
      if (data === 'tg_edit_date') {
        await sendOrEditMsg(
          msgId,
          `Escolha a data do lançamento (atual: ${fmtIsoToBr(pending.date || getBrTodayIso(0))}):`,
          {
            inline_keyboard: [
              [
                { text: `Hoje (${fmtIsoToBr(getBrTodayIso(0))})`, callback_data: `tg_date:${getBrTodayIso(0)}` },
                { text: `Ontem (${fmtIsoToBr(getBrTodayIso(-1))})`, callback_data: `tg_date:${getBrTodayIso(-1)}` },
              ],
              [{ text: 'Digitar outra data (DD/MM/AAAA)', callback_data: 'tg_date_custom' }],
              [{ text: 'Voltar ao menu', callback_data: 'tg_menu' }, { text: 'Cancelar', callback_data: 'tg_cancel' }],
            ],
          }
        );
        return;
      }
      if (data.startsWith('tg_date:')) {
        pending.date = data.split(':')[1];
        pending.awaitingField = null;
        await savePending(pending);
        await sendConfirmOrNextStep(pending, msgId);
        return;
      }
      if (data === 'tg_date_custom') {
        pending.awaitingField = 'date';
        await savePending(pending);
        await sendOrEditMsg(
          msgId,
          'Digite a data no formato DD/MM/AAAA (ex: 28/12/2026):',
          { inline_keyboard: [[{ text: 'Voltar ao menu', callback_data: 'tg_menu' }, { text: 'Cancelar', callback_data: 'tg_cancel' }]] }
        );
        return;
      }
      if (data.startsWith('tg_acc:')) {
        pending.accountId = data.split(':')[1];
        await savePending(pending);
        await sendConfirmOrNextStep(pending, msgId);
        return;
      }
      if (data === 'tg_change_acc') {
        await sendOrEditMsg(
          msgId,
          'Escolha a conta para este lançamento:',
          buildAccountKeyboard(accounts, 'tg_acc', true)
        );
        return;
      }
      if (data === 'tg_confirm') {
        if (pending.type === 'transfer') {
          if (!pending.fromAccountId || !pending.toAccountId || !(pending.amount > 0)) {
            await sendConfirmOrNextStep(pending, msgId);
            return;
          }
          await commitPendingTx(pending, msgId);
          return;
        }
        if (pending.type === 'card') {
          if (!pending.cardId || !pending.hasDescription || !pending.billingMonth || !(pending.totalAmount > 0)) {
            await sendConfirmOrNextStep(pending, msgId);
            return;
          }
          await commitPendingTx(pending, msgId);
          return;
        }
        if (!pending.type || !(pending.amount > 0) || !pending.hasDescription || !pending.accountId) {
          await sendConfirmOrNextStep(pending, msgId);
          return;
        }
        await commitPendingTx(pending, msgId);
        return;
      }
      return;
    }

    if (!textBody) return;

    // Handle awaiting field input (amount, description, date, billingMonth)
    const awaiting = pending && (pending.awaitingField || (pending.awaitingDescription ? 'description' : null));
    if (awaiting && !textBody.startsWith('/')) {
      if (awaiting === 'amount') {
        const m = textBody.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{1,2}|\d+(?:[.,]\d{1,2})?)/i);
        const val = m ? (m[1].includes(',') ? Number(m[1].replace(/\./g, '').replace(',', '.')) : Number(m[1])) : 0;
        if (!val || val <= 0) {
          await tgApi('sendMessage', { chat_id: chatId, text: 'Valor inválido. Digite apenas o número, ex: 35,90' });
          return;
        }
        pending.amount = Math.round(val * 100) / 100;
        pending.awaitingField = null;
        await savePending(pending);
        await sendConfirmOrNextStep(pending, null);
        return;
      }
      if (awaiting === 'description') {
        const cleanDesc = textBody.charAt(0).toUpperCase() + textBody.slice(1);
        pending.description = cleanDesc;
        pending.hasDescription = true;
        pending.awaitingField = null;
        pending.awaitingDescription = false;
        pending.category = inferTelegramCategory(cleanDesc, pending.type === 'income' ? 'income' : 'expense');
        await savePending(pending);
        await sendConfirmOrNextStep(pending, null);
        return;
      }
      if (awaiting === 'date') {
        const parsedIso = parseBrDateToIso(textBody);
        if (!parsedIso) {
          await tgApi('sendMessage', { chat_id: chatId, text: 'Data inválida. Digite no formato DD/MM/AAAA (ex: 28/12/2026) ou "ontem".' });
          return;
        }
        pending.date = parsedIso;
        pending.awaitingField = null;
        await savePending(pending);
        await sendConfirmOrNextStep(pending, null);
        return;
      }
      if (awaiting === 'billingMonth') {
        const mYm = textBody.trim().match(/^(?:\d{1,2}[\/\-])?(\d{1,2})[\/\-](\d{2,4})$/);
        if (!mYm) {
          await tgApi('sendMessage', { chat_id: chatId, text: 'Formato inválido. Digite MM/AAAA (ex: 01/2027).' });
          return;
        }
        const mm = Number(mYm[1]);
        let yyyy = String(mYm[2]);
        if (yyyy.length === 2) yyyy = `20${yyyy}`;
        if (mm < 1 || mm > 12) {
          await tgApi('sendMessage', { chat_id: chatId, text: 'Mês inválido. Digite MM/AAAA (ex: 01/2027).' });
          return;
        }
        pending.billingMonth = `${yyyy}-${String(mm).padStart(2, '0')}`;
        pending.awaitingField = null;
        await savePending(pending);
        await sendConfirmOrNextStep(pending, null);
        return;
      }
    }

    const parsed = parseTelegramMessage(textBody, accounts, cards);
    if (!parsed || parsed.cmd === 'help' || parsed.cmd === 'form') {
      await tgApi('sendMessage', {
        chat_id: chatId,
        text: 'Finora no Telegram:\n\nLançar em texto direto:\n• "gastei 35,90 almoço itau"\n• "recebi 250 freela nubank"\n• "transferi 100 do inter pro 99pay"\n• "passei 300 em 3x no nubank mercado livre"\n\nConsultas e ações:\n• /saldo (saldo de todas as contas)\n• /hoje (movimentações de hoje)\n• /mes (resumo do mês e maiores gastos)\n• /faturas (faturas dos cartões)\n• /pendentes (contas fixas pendentes para dar baixa)\n• /ultimos (últimos 5 lançamentos com opção de apagar)\n• /checkin (resumo do check-in noturno)',
      });
      return;
    }

    if (parsed.cmd === 'pending') {
      const freshDoc = await fetchUserDocByName(session.docName);
      const bills = freshDoc ? (fromFsVal(freshDoc.fields?.recurringBills) || []) : [];
      const received = freshDoc ? (fromFsVal(freshDoc.fields?.receivedSchedules) || {}) : {};
      const todayIso = getBrTodayIso(0);
      const curYm = todayIso.slice(0, 7);
      const todayDay = Number(todayIso.slice(8, 10));
      const pendingBills = bills
        .filter((b) => !b.oneOffDate && !received[`bill_${b.id}_${curYm}`])
        .sort((a, b) => (Number(a.dueDay || a.day) || 31) - (Number(b.dueDay || b.day) || 31));
      if (!pendingBills.length) {
        await tgApi('sendMessage', { chat_id: chatId, text: `Nenhuma conta fixa pendente em ${fmtYmBr(curYm)}!` });
        return;
      }
      const topBills = pendingBills.slice(0, 8);
      const lines = topBills.map((b, i) => {
        const d = Number(b.dueDay || b.day) || 1;
        const status = d < todayDay ? ' (atrasada)' : d === todayDay ? ' (vence hoje)' : '';
        return `${i + 1}. Dia ${String(d).padStart(2, '0')} · ${b.name || b.description}: ${fmtBr(b.amount)}${status}`;
      });
      const payButtons = topBills.map((b, i) => ({
        text: `Pagar #${i + 1}`,
        callback_data: `tg_pay_bill:${b.id}`,
      }));
      const kbRows = [];
      for (let i = 0; i < payButtons.length; i += 3) kbRows.push(payButtons.slice(i, i + 3));
      await tgApi('sendMessage', {
        chat_id: chatId,
        text: `Contas fixas pendentes (${fmtYmBr(curYm)}):\n\n${lines.join('\n')}\n\nToque no botão abaixo para dar baixa:`,
        reply_markup: { inline_keyboard: kbRows },
      });
      return;
    }

    if (parsed.cmd === 'checkin') {
      const freshDoc = await fetchUserDocByName(session.docName);
      const freshTransactions = freshDoc ? (fromFsVal(freshDoc.fields?.transactions) || []) : [];
      const freshAccounts = freshDoc ? (fromFsVal(freshDoc.fields?.accounts) || []) : accounts;
      if (freshDoc) session.accounts = freshAccounts;
      const todayIso = getBrTodayIso(0);
      const todayTxs = freshTransactions.filter((t) => String(t.date || '').slice(0, 10) === todayIso && !t.isTransfer);
      let totalIn = 0;
      let totalOut = 0;
      for (const t of todayTxs) {
        if (t.type === 'income') totalIn += Number(t.amount || 0);
        else totalOut += Number(t.amount || 0);
      }
      const freeBal = freshAccounts.filter((a) => !a.isSubaccount).reduce((s, a) => s + (Number(a.balance) || 0), 0);
      await tgApi('sendMessage', {
        chat_id: chatId,
        text: `Check-in Noturno (${fmtIsoToBr(todayIso)})\n\nMovimentações de hoje:\n• Entradas: ${fmtBr(totalIn)}\n• Saídas: ${fmtBr(totalOut)}\n• Lançamentos: ${todayTxs.length}\n\nSaldo livre atual: ${fmtBr(freeBal)}\n\nEsqueceu de lançar algo hoje? É só mandar aqui no chat!`,
      });
      return;
    }

    if (parsed.cmd === 'balance') {
      const freshDoc = await fetchUserDocByName(session.docName);
      const freshAccounts = freshDoc ? (fromFsVal(freshDoc.fields?.accounts) || []) : accounts;
      if (freshDoc) session.accounts = freshAccounts;
      const mainAccs = freshAccounts.filter((a) => !a.isSubaccount);
      const lines = mainAccs.map((a) => `• ${a.name}: ${fmtBr(a.balance)}`);
      const total = mainAccs.reduce((s, a) => s + (Number(a.balance) || 0), 0);
      await tgApi('sendMessage', { chat_id: chatId, text: `Saldos atuais no Finora:\n${lines.join('\n')}\n\nTotal: ${fmtBr(total)}` });
      return;
    }

    if (parsed.cmd === 'today') {
      const freshDoc = await fetchUserDocByName(session.docName);
      const freshTransactions = freshDoc ? (fromFsVal(freshDoc.fields?.transactions) || []) : [];
      const freshAccounts = freshDoc ? (fromFsVal(freshDoc.fields?.accounts) || []) : accounts;
      if (freshDoc) session.accounts = freshAccounts;
      const todayIso = getBrTodayIso(0);
      const todayTxs = freshTransactions.filter((t) => String(t.date || '').slice(0, 10) === todayIso);
      if (!todayTxs.length) {
        await tgApi('sendMessage', { chat_id: chatId, text: `Hoje (${fmtIsoToBr(todayIso)}): nenhum lançamento registrado ainda.` });
        return;
      }
      let totalIn = 0;
      let totalOut = 0;
      const lines = todayTxs.slice(0, 15).map((t) => {
        const val = Number(t.amount || 0);
        const isInc = t.type === 'income';
        if (isInc) totalIn += val;
        else totalOut += val;
        const acc = freshAccounts.find((a) => a.id === t.accountId);
        return `• ${isInc ? '+' : '-'}${fmtBr(val)} ${t.description || 'Sem descrição'}${acc ? ` (${acc.name})` : ''}`;
      });
      await tgApi('sendMessage', {
        chat_id: chatId,
        text: `Movimentações de hoje (${fmtIsoToBr(todayIso)}):\n${lines.join('\n')}\n\nEntradas: ${fmtBr(totalIn)}\nSaídas: ${fmtBr(totalOut)}`,
      });
      return;
    }

    if (parsed.cmd === 'month') {
      const freshDoc = await fetchUserDocByName(session.docName);
      const freshTransactions = freshDoc ? (fromFsVal(freshDoc.fields?.transactions) || []) : [];
      const todayIso = getBrTodayIso(0);
      const ym = todayIso.slice(0, 7);
      const monthTxs = freshTransactions.filter((t) => String(t.date || '').startsWith(ym) && !t.excludedFromBalance && !t.isTransfer);
      let totalIn = 0;
      let totalOut = 0;
      const byCat = {};
      for (const t of monthTxs) {
        const val = Number(t.amount || 0);
        if (t.type === 'income') totalIn += val;
        else {
          totalOut += val;
          const cat = t.category || 'Geral';
          byCat[cat] = (byCat[cat] || 0) + val;
        }
      }
      const topCats = Object.entries(byCat)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([c, v]) => `• ${c}: ${fmtBr(v)}`);
      const diff = totalIn - totalOut;
      const ymBr = `${ym.slice(5, 7)}/${ym.slice(0, 4)}`;
      await tgApi('sendMessage', {
        chat_id: chatId,
        text: `Resumo do mês (${ymBr}):\n\nEntradas: ${fmtBr(totalIn)}\nSaídas: ${fmtBr(totalOut)}\nResultado: ${diff >= 0 ? '+' : ''}${fmtBr(diff)}${topCats.length ? `\n\nMaiores gastos:\n${topCats.join('\n')}` : ''}`,
      });
      return;
    }

    if (parsed.cmd === 'invoices') {
      const freshDoc = await fetchUserDocByName(session.docName);
      const cards = freshDoc ? (fromFsVal(freshDoc.fields?.cards) || []) : [];
      const received = freshDoc ? (fromFsVal(freshDoc.fields?.receivedSchedules) || {}) : {};
      if (!cards.length) {
        await tgApi('sendMessage', { chat_id: chatId, text: 'Nenhum cartão de crédito cadastrado no Finora.' });
        return;
      }
      const todayIso = getBrTodayIso(0);
      const currentYm = todayIso.slice(0, 7);
      const nextYmDate = new Date(`${currentYm}-15T12:00:00Z`);
      nextYmDate.setUTCMonth(nextYmDate.getUTCMonth() + 1);
      const nextYm = nextYmDate.toISOString().slice(0, 7);
      const diffMonths = (ymA, ymB) => {
        const [yA, mA] = String(ymA || '').split('-').map(Number);
        const [yB, mB] = String(ymB || '').split('-').map(Number);
        return (yB - yA) * 12 + (mB - mA);
      };
      const calcInvoiceTotal = (card, targetYm) => {
        let total = 0;
        for (const p of card.purchases || []) {
          const startYm = p.billingMonth || String(p.date || '').slice(0, 7);
          const diff = diffMonths(startYm, targetYm);
          if (p.recurring) {
            if (diff >= 0) total += Number(p.amount || 0);
            continue;
          }
          let startInst = 1;
          let totalInst = Number(p.totalInstallments) || 1;
          if (totalInst <= 1 && typeof p.installments === 'string' && p.installments.includes('/')) {
            const [a, b] = p.installments.split('/').map((n) => parseInt(n, 10));
            if (a > 0 && b > 1) { startInst = a; totalInst = b; }
          }
          const instNum = startInst + diff;
          if (diff >= 0 && instNum <= totalInst) {
            total += Number(p.amount || 0);
          }
        }
        return Math.round(total * 100) / 100;
      };

      let grandTotal = 0;
      const lines = cards.map((c) => {
        const isCurrentPaid = Boolean(received[`card_inv_${c.id}_${currentYm}`]);
        const targetYm = isCurrentPaid ? nextYm : currentYm;
        const total = calcInvoiceTotal(c, targetYm);
        grandTotal += total;
        const ymBr = `${targetYm.slice(5, 7)}/${targetYm.slice(0, 4)}`;
        return `• ${c.name} (${ymBr}): ${fmtBr(total)}`;
      });
      await tgApi('sendMessage', {
        chat_id: chatId,
        text: `Faturas dos cartões:\n${lines.join('\n')}\n\nTotal: ${fmtBr(grandTotal)}`,
      });
      return;
    }

    if (parsed.cmd === 'recent') {
      const freshDoc = await fetchUserDocByName(session.docName);
      const freshTransactions = freshDoc ? (fromFsVal(freshDoc.fields?.transactions) || []) : [];
      const freshAccounts = freshDoc ? (fromFsVal(freshDoc.fields?.accounts) || []) : accounts;
      if (freshDoc) session.accounts = freshAccounts;
      const latest = freshTransactions.slice(0, 5);
      if (!latest.length) {
        await tgApi('sendMessage', { chat_id: chatId, text: 'Nenhum lançamento registrado no Finora.' });
        return;
      }
      const lines = latest.map((t, i) => {
        const isInc = t.type === 'income';
        const acc = freshAccounts.find((a) => a.id === t.accountId);
        return `${i + 1}. ${fmtIsoToBr(t.date)} · ${isInc ? '+' : '-'}${fmtBr(t.amount)} · ${t.description || 'Sem descrição'}${acc ? ` (${acc.name})` : ''}`;
      });
      const delButtons = latest.map((t, i) => ({
        text: `Apagar #${i + 1}`,
        callback_data: `tg_del:${t.id}`,
      }));
      const kbRows = [];
      for (let i = 0; i < delButtons.length; i += 3) {
        kbRows.push(delButtons.slice(i, i + 3));
      }
      await tgApi('sendMessage', {
        chat_id: chatId,
        text: `Últimos 5 lançamentos:\n\n${lines.join('\n')}`,
        reply_markup: { inline_keyboard: kbRows },
      });
      return;
    }

    await savePending(parsed);
    await sendConfirmOrNextStep(parsed, null);
  } catch (err) {
    console.error('Telegram webhook error:', err.message);
  } finally {
    if (!res.writableEnded) {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('OK');
    }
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

  if (req.method === 'POST' && reqPath === '/api/openfinance/test') {
    handlePluggyTest(req, res);
    return;
  }

  if (req.method === 'POST' && reqPath === '/api/notify/ticket') {
    handleTicketNotify(req, res);
    return;
  }

  if (req.method === 'POST' && reqPath === '/api/admin/reset-password') {
    handleAdminResetPassword(req, res);
    return;
  }

  if (req.method === 'POST' && reqPath === '/api/admin/send-credentials') {
    handleAdminSendCredentials(req, res);
    return;
  }

  if (req.method === 'POST' && reqPath === '/api/telegram/webhook') {
    handleTelegramWebhook(req, res);
    return;
  }

  if ((req.method === 'POST' || req.method === 'GET') && reqPath === '/api/telegram/nightly-checkin') {
    (async () => {
      try {
        const gcpToken = await getGcpAccessToken();
        if (!gcpToken) {
          sendJson(res, 500, { ok: false, error: 'Missing GCP token' });
          return;
        }
        const projectId = process.env.GOOGLE_CLOUD_PROJECT || 'responsible-decoder-2c43l';
        const baseFs = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/finora-db/documents`;
        const listResp = await fetch(`${baseFs}/telegram_links?pageSize=200`, {
          headers: { Authorization: `Bearer ${gcpToken}`, 'x-goog-user-project': projectId },
        });
        if (!listResp.ok) {
          sendJson(res, 500, { ok: false, error: 'Failed to list telegram links' });
          return;
        }
        const linkDocs = (await listResp.json()).documents || [];
        const todayIso = getBrTodayIso(0);
        const fmtBr = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        let sentCount = 0;
        for (const ld of linkDocs) {
          const cid = String(fromFsVal(ld.fields?.chatId) || '').trim();
          const docName = String(fromFsVal(ld.fields?.docName) || '').trim();
          if (!cid || !docName) continue;
          const uResp = await fetch(`https://firestore.googleapis.com/v1/${docName}`, {
            headers: { Authorization: `Bearer ${gcpToken}`, 'x-goog-user-project': projectId },
          });
          if (!uResp.ok) continue;
          const d = await uResp.json();
          const txs = fromFsVal(d.fields?.transactions) || [];
          const accs = fromFsVal(d.fields?.accounts) || [];
          const todayTxs = txs.filter((t) => String(t.date || '').slice(0, 10) === todayIso && !t.isTransfer);
          let totalIn = 0;
          let totalOut = 0;
          for (const t of todayTxs) {
            if (t.type === 'income') totalIn += Number(t.amount || 0);
            else totalOut += Number(t.amount || 0);
          }
          const freeBal = accs.filter((a) => !a.isSubaccount).reduce((s, a) => s + (Number(a.balance) || 0), 0);
          await tgApi('sendMessage', {
            chat_id: cid,
            text: `Check-in das 22h (${fmtIsoToBr(todayIso)})\n\nMovimentações de hoje:\n• Entradas: ${fmtBr(totalIn)}\n• Saídas: ${fmtBr(totalOut)}\n• Lançamentos: ${todayTxs.length}\n\nSaldo livre atual: ${fmtBr(freeBal)}\n\nEsqueceu de lançar algo hoje? É só mandar aqui no chat!`,
          });
          sentCount += 1;
        }
        sendJson(res, 200, { ok: true, sent: sentCount, date: todayIso });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err.message });
      }
    })();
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
