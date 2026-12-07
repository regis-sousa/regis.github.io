const API_BASE = (window.VIDEOCATCHER_API_URL || '').replace(/\/+$/, '');

const FLAG_SVGS = {
  pt: '<span class="flag-svg"><svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#009c3b"/><polygon points="12,2 22,8 12,14 2,8" fill="#ffdf00"/><circle cx="12" cy="8" r="3.4" fill="#002776"/><path d="M8.9 7.6c2.2-.7 4.4-.2 6.2 1.1" fill="none" stroke="#fff" stroke-width="0.7"/></svg></span>',
  en: '<span class="flag-svg"><svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#fff"/><g fill="#b22234"><rect y="0" width="24" height="1.23"/><rect y="2.46" width="24" height="1.23"/><rect y="4.92" width="24" height="1.23"/><rect y="7.38" width="24" height="1.23"/><rect y="9.84" width="24" height="1.23"/><rect y="12.3" width="24" height="1.23"/><rect y="14.77" width="24" height="1.23"/></g><rect width="10.2" height="8.6" fill="#3c3b6e"/></svg></span>',
};

const ICONS = {
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',
  msg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
};

const state = {
  token: sessionStorage.getItem('vc_admin_token') || '',
  activeTab: 'licenses',
  licenses: [],
  orders: [],
  stats: null,
  licenseStatusFilter: 'all',
  orderStatusFilter: 'all',
  createPlan: 'monthly',
  createLocale: 'pt',
  lastCreated: null,
  editingLicense: null,
  resendingTarget: null,
  resendLocale: 'pt',
  chartRange: 7,
  chartMetric: 'brl',
};

// DOM refs
const loginView = document.getElementById('loginView');
const dashboardView = document.getElementById('dashboardView');
const loginForm = document.getElementById('loginForm');
const adminPass = document.getElementById('adminPass');
const togglePassBtn = document.getElementById('togglePassBtn');
const loginError = document.getElementById('loginError');
const loginSubmitBtn = document.getElementById('loginSubmitBtn');

const themeToggleBtn = document.getElementById('themeToggleBtn');
const themeIconMoon = document.getElementById('themeIconMoon');
const themeIconSun = document.getElementById('themeIconSun');
const refreshBtn = document.getElementById('refreshBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const openCreateBtn = document.getElementById('openCreateBtn');
const logoutBtn = document.getElementById('logoutBtn');

const tabLicensesBtn = document.getElementById('tabLicensesBtn');
const tabOrdersBtn = document.getElementById('tabOrdersBtn');
const licensesPanel = document.getElementById('licensesPanel');
const ordersPanel = document.getElementById('ordersPanel');
const licenseSearch = document.getElementById('licenseSearch');
const orderSearch = document.getElementById('orderSearch');
const licensesBody = document.getElementById('licensesBody');
const ordersBody = document.getElementById('ordersBody');

const toastEl = document.getElementById('toast');
let toastTimer = null;

function showToast(message, isError = false) {
  toastEl.textContent = message;
  toastEl.classList.toggle('error', isError);
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2800);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatBrl(val) {
  return (Number(val) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatUsd(val) {
  return 'US$ ' + (Number(val) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(ts) {
  if (!ts) return 'Vitalício';
  return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatDateTime(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toInputDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysRemaining(ts) {
  if (!ts) return null;
  return Math.ceil((ts - Date.now()) / (24 * 60 * 60 * 1000));
}

function buildClientMessage(lic) {
  const validade = lic.isLifetime
    ? 'Vitalício (sem expiração)'
    : `Válido até ${formatDate(lic.expiresAt)}`;
  return (
    `Sua assinatura VideoCatcher Pro (${lic.planLabel}) está pronta!\n\n` +
    `E-mail: ${lic.email}\n` +
    `Código: ${lic.code}\n` +
    `Validade: ${validade}\n\n` +
    `Para ativar: abra a extensão VideoCatcher → aba Ajustes → Plano & Assinatura → cole seu e-mail e código e clique em Ativar.`
  );
}

// =========================================================
// TEMA CLARO / ESCURO
// =========================================================
function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  themeIconMoon.classList.toggle('hidden', isDark);
  themeIconSun.classList.toggle('hidden', !isDark);
  localStorage.setItem('vc_admin_theme', isDark ? 'dark' : 'light');
}

applyTheme(localStorage.getItem('vc_admin_theme') || 'light');
themeToggleBtn.addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme');
  applyTheme(cur === 'dark' ? 'light' : 'dark');
});

// Renderizar bandeiras nos botões de idioma dos modais
function initFlagButtons() {
  document.querySelectorAll('#createLocaleChoices button, #resendLocaleChoices button').forEach((btn) => {
    const loc = btn.dataset.locale;
    btn.innerHTML = `${FLAG_SVGS[loc]} <span>${loc === 'pt' ? 'Português' : 'English'}</span>`;
  });
}
initFlagButtons();

// =========================================================
// API HELPER
// =========================================================
async function api(path, opts = {}) {
  const resp = await fetch(API_BASE + path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(state.token ? { 'x-admin-token': state.token } : {}),
      ...(opts.headers || {}),
    },
  });
  const data = await resp.json().catch(() => ({}));
  if (resp.status === 401) {
    state.token = '';
    sessionStorage.removeItem('vc_admin_token');
    showLogin();
    throw new Error(data.error || 'Sessão expirada. Faça login novamente.');
  }
  if (!resp.ok) throw new Error(data.error || `Erro HTTP ${resp.status}`);
  return data;
}

// =========================================================
// LOGIN / LOGOUT
// =========================================================
function showLogin() {
  loginView.classList.remove('hidden');
  dashboardView.classList.add('hidden');
  refreshBtn.classList.add('hidden');
  exportCsvBtn.classList.add('hidden');
  openCreateBtn.classList.add('hidden');
  logoutBtn.classList.add('hidden');
  setTimeout(() => adminPass.focus(), 40);
}

function showDashboard() {
  loginView.classList.add('hidden');
  dashboardView.classList.remove('hidden');
  refreshBtn.classList.remove('hidden');
  exportCsvBtn.classList.remove('hidden');
  openCreateBtn.classList.remove('hidden');
  logoutBtn.classList.remove('hidden');
  loadAllData();
}

togglePassBtn.addEventListener('click', () => {
  adminPass.type = adminPass.type === 'password' ? 'text' : 'password';
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.classList.add('hidden');
  loginSubmitBtn.disabled = true;
  loginSubmitBtn.textContent = 'Entrando...';
  try {
    const data = await api('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password: adminPass.value }),
    });
    state.token = data.token;
    sessionStorage.setItem('vc_admin_token', state.token);
    adminPass.value = '';
    showDashboard();
  } catch (err) {
    loginError.textContent = err.message;
    loginError.classList.remove('hidden');
  } finally {
    loginSubmitBtn.disabled = false;
    loginSubmitBtn.textContent = 'Entrar no Painel';
  }
});

logoutBtn.addEventListener('click', () => {
  state.token = '';
  sessionStorage.removeItem('vc_admin_token');
  showLogin();
  showToast('Sessão encerrada.');
});

// =========================================================
// CARREGAMENTO DE DADOS + ESTATÍSTICAS
// =========================================================
async function loadAllData(silent = false) {
  refreshBtn.disabled = true;
  try {
    const [licData, statsData] = await Promise.all([
      api('/api/admin/licenses'),
      api('/api/admin/stats'),
    ]);
    state.licenses = licData.licenses || [];
    state.stats = statsData.stats || null;
    state.orders = statsData.orders || [];

    renderStats();
    renderChart();
    renderLicenses();
    renderOrders();
    if (!silent) {
      document.getElementById('tabLicensesCount').textContent = String(state.licenses.length);
      document.getElementById('tabOrdersCount').textContent = String(state.orders.length);
    }
  } catch (err) {
    showToast(err.message, true);
  } finally {
    refreshBtn.disabled = false;
  }
}

refreshBtn.addEventListener('click', async () => {
  await loadAllData();
  showToast('Dados atualizados.');
});

function renderStats() {
  const s = state.stats;
  if (!s) return;

  // 1. Faturamento
  document.getElementById('statRevBrl').textContent = formatBrl(s.revenueBrl);
  const usdEl = document.getElementById('statRevUsd');
  usdEl.textContent = s.revenueUsd > 0 ? `+ ${formatUsd(s.revenueUsd)}` : '';

  const revMetaParts = [`Últimos 30d: ${formatBrl(s.last30dBrl || 0)}`];
  if (s.last30dUsd > 0) revMetaParts[0] += ` + ${formatUsd(s.last30dUsd)}`;
  if (s.todayBrl > 0 || s.todayUsd > 0) {
    let hj = 'Hoje: ';
    if (s.todayBrl > 0) hj += formatBrl(s.todayBrl);
    if (s.todayUsd > 0) hj += (s.todayBrl > 0 ? ' + ' : '') + formatUsd(s.todayUsd);
    revMetaParts.push(hj);
  }
  document.getElementById('statRevMeta').textContent = revMetaParts.join(' · ');

  // 2. Vendas aprovadas
  document.getElementById('statPaidOrders').textContent = String(s.paidOrders || 0);
  const pendTag = document.getElementById('statPendingTag');
  if (s.pendingOrders > 0) {
    pendTag.textContent = `${s.pendingOrders} pendente${s.pendingOrders > 1 ? 's' : ''}`;
    pendTag.classList.remove('hidden');
  } else {
    pendTag.classList.add('hidden');
  }
  const ch = s.channels || { pix: 0, cardBr: 0, stripe: 0 };
  document.getElementById('statChannelsMeta').textContent =
    `Pix: ${ch.pix} · Cartão: ${ch.cardBr} · Stripe: ${ch.stripe}`;

  // 3. Assinaturas Ativas
  document.getElementById('statActive').textContent = String(s.active || 0);
  const expTag = document.getElementById('statExpiringTag');
  if (s.expiringSoon > 0) {
    expTag.textContent = `${s.expiringSoon} vencendo em 7d`;
    expTag.classList.remove('hidden');
  } else {
    expTag.classList.add('hidden');
  }
  document.getElementById('statDevicesMeta').textContent =
    `${s.devicesInUse || 0} PC${s.devicesInUse === 1 ? '' : 's'} conectado${s.devicesInUse === 1 ? '' : 's'} · ${s.totalLicenses || 0} geradas`;

  // 4. Planos ativos
  const bp = s.byPlan || { weekly: 0, monthly: 0, lifetime: 0 };
  const activeTotal = Math.max(1, bp.weekly + bp.monthly + bp.lifetime);
  document.getElementById('barWeekly').style.width = `${(bp.weekly / activeTotal) * 100}%`;
  document.getElementById('barMonthly').style.width = `${(bp.monthly / activeTotal) * 100}%`;
  document.getElementById('barLifetime').style.width = `${(bp.lifetime / activeTotal) * 100}%`;

  document.getElementById('statPlansMeta').innerHTML = `
    <span class="plan-dot"><i class="dot-weekly"></i>Sem ${bp.weekly}</span>
    <span class="plan-dot"><i class="dot-monthly"></i>Men ${bp.monthly}</span>
    <span class="plan-dot"><i class="dot-lifetime"></i>Vit ${bp.lifetime}</span>
  `;
  document.getElementById('statInactiveMeta').textContent =
    `${s.expired || 0} expirada${s.expired === 1 ? '' : 's'} · ${s.revoked || 0} revogada${s.revoked === 1 ? '' : 's'}`;
}

// =========================================================
// GRÁFICO MINIMALISTA DE FATURAMENTO (7d / 30d)
// =========================================================
function renderChart() {
  const wrap = document.getElementById('revenueChartWrap');
  const summaryEl = document.getElementById('chartSummary');
  const tooltip = document.getElementById('chartTooltip');
  const series = state.stats?.dailySeries || [];
  if (!wrap || !series.length) return;

  const slice = series.slice(-state.chartRange);
  const metric = state.chartMetric;
  const values = slice.map((d) => Number(d[metric]) || 0);
  const total = values.reduce((acc, v) => acc + v, 0);
  const maxVal = Math.max(...values, metric === 'orders' ? 3 : 20);

  const totalFmt =
    metric === 'brl'
      ? formatBrl(total)
      : metric === 'usd'
        ? formatUsd(total)
        : `${total} pedido${total === 1 ? '' : 's'}`;
  summaryEl.textContent = `Últimos ${state.chartRange} dias · Total: ${totalFmt}`;

  const W = 820;
  const H = 160;
  const padL = 44;
  const padR = 12;
  const padT = 14;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const step = plotW / slice.length;
  const barW = Math.max(8, Math.min(34, step * 0.54));

  // 3 linhas de grade (0, 50%, 100%)
  const gridTicks = [0, 0.5, 1];
  const gridSvg = gridTicks
    .map((frac) => {
      const y = padT + plotH * (1 - frac);
      const val = maxVal * frac;
      const lbl =
        metric === 'orders'
          ? String(Math.round(val))
          : metric === 'usd'
            ? `$${Math.round(val)}`
            : `R$${Math.round(val)}`;
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" class="chart-grid-line" />
        <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="chart-axis-text">${escapeHtml(lbl)}</text>
      `;
    })
    .join('');

  const labelStep = state.chartRange <= 7 ? 1 : 5;
  const barsSvg = slice
    .map((d, idx) => {
      const val = Number(d[metric]) || 0;
      const barH = val > 0 ? Math.max(6, (val / maxVal) * plotH) : 3;
      const cx = padL + idx * step + step / 2;
      const x = cx - barW / 2;
      const y = padT + plotH - barH;
      const showLbl = idx % labelStep === 0 || idx === slice.length - 1;
      const lblSvg = showLbl
        ? `<text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle" class="chart-axis-text">${escapeHtml(d.label)}</text>`
        : '';
      return `
        <g>
          <rect
            class="chart-bar ${val > 0 ? 'has-val' : ''}"
            x="${x.toFixed(1)}"
            y="${y.toFixed(1)}"
            width="${barW.toFixed(1)}"
            height="${barH.toFixed(1)}"
            rx="${Math.min(6, barW / 2).toFixed(1)}"
            data-cidx="${idx}"
          />
          ${lblSvg}
        </g>
      `;
    })
    .join('');

  wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${gridSvg}${barsSvg}</svg>`;

  wrap.querySelectorAll('[data-cidx]').forEach((rect) => {
    rect.addEventListener('mouseenter', () => {
      const d = slice[Number(rect.dataset.cidx)];
      if (!d) return;
      const parts = [d.label, `${d.orders} venda${d.orders === 1 ? '' : 's'}`];
      if (d.brl > 0 || metric === 'brl') parts.push(formatBrl(d.brl));
      if (d.usd > 0 || metric === 'usd') parts.push(formatUsd(d.usd));
      tooltip.textContent = parts.join(' · ');
      tooltip.classList.remove('hidden');
    });
    rect.addEventListener('mouseleave', () => tooltip.classList.add('hidden'));
  });
}

document.getElementById('chartMetricPills')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-metric]');
  if (!btn) return;
  state.chartMetric = btn.dataset.metric;
  document.querySelectorAll('#chartMetricPills button').forEach((b) =>
    b.classList.toggle('active-chip', b === btn)
  );
  renderChart();
});

document.getElementById('chartRangePills')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-range]');
  if (!btn) return;
  state.chartRange = Number(btn.dataset.range) || 7;
  document.querySelectorAll('#chartRangePills button').forEach((b) =>
    b.classList.toggle('active-chip', b === btn)
  );
  renderChart();
});

// =========================================================
// TABELA DE ASSINATURAS
// =========================================================
function getFilteredLicenses() {
  const q = licenseSearch.value.trim().toLowerCase();
  const f = state.licenseStatusFilter;
  const now = Date.now();
  const in7d = now + 7 * 24 * 60 * 60 * 1000;

  return state.licenses.filter((l) => {
    if (f === 'expiring') {
      if (l.effectiveStatus !== 'active' || l.isLifetime || !l.expiresAt || l.expiresAt > in7d) return false;
    } else if (f !== 'all' && l.effectiveStatus !== f) {
      return false;
    }
    if (q) {
      const hay = `${l.email} ${l.code} ${l.note || ''} ${l.planLabel || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderLicenses() {
  const list = getFilteredLicenses();
  if (!list.length) {
    licensesBody.innerHTML = `<tr><td colspan="7" class="empty-cell">Nenhuma assinatura encontrada para este filtro.</td></tr>`;
    return;
  }

  licensesBody.innerHTML = list
    .map((l) => {
      const st = l.effectiveStatus;
      const badgeClass = st === 'active' ? 'badge-active' : st === 'expired' ? 'badge-expired' : 'badge-revoked';
      const badgeLabel = st === 'active' ? 'Ativa' : st === 'expired' ? 'Expirada' : 'Revogada';

      const rem = !l.isLifetime && l.expiresAt ? daysRemaining(l.expiresAt) : null;
      let validitySub = '';
      if (l.isLifetime) {
        validitySub = '<div class="cell-sub">Sem expiração</div>';
      } else if (st === 'active' && rem != null) {
        const warnStyle = rem <= 7 ? 'color:var(--amber);font-weight:600;' : '';
        validitySub = `<div class="cell-sub" style="${warnStyle}">Restam ${rem} dia${rem === 1 ? '' : 's'}</div>`;
      }

      const devCount = l.devices?.length || 0;
      const planClass = l.isLifetime ? 'plan-pill lifetime' : 'plan-pill';

      return `
        <tr>
          <td>
            <div class="cell-email">${escapeHtml(l.email)}</div>
            <div class="cell-sub">${l.note ? escapeHtml(l.note) + ' · ' : ''}Criada em ${formatDate(l.createdAt)}</div>
          </td>
          <td>
            <button type="button" class="code-chip" data-copy-code="${escapeHtml(l.code)}" title="Clique para copiar">
              <span>${escapeHtml(l.code)}</span>
              ${ICONS.copy}
            </button>
          </td>
          <td><span class="${planClass}">${escapeHtml(l.planLabel)}</span></td>
          <td class="nowrap">
            <div style="font-weight:500;">${escapeHtml(formatDate(l.expiresAt))}</div>
            ${validitySub}
          </td>
          <td class="nowrap">
            <span class="mini-tag ${devCount >= l.maxDevices ? 'warn' : ''}">${devCount} / ${l.maxDevices}</span>
          </td>
          <td><span class="badge ${badgeClass}">${badgeLabel}</span></td>
          <td>
            <div class="row-actions">
              <button type="button" class="pill-btn sm" data-edit="${escapeHtml(l.code)}" title="Editar assinatura">
                ${ICONS.edit}
                <span>Editar</span>
              </button>
              <button type="button" class="pill-btn sm" data-resend="${escapeHtml(l.code)}" title="Reenviar código por e-mail">
                ${ICONS.mail}
                <span>E-mail</span>
              </button>
              <button type="button" class="pill-btn sm icon-only ghost" data-copy-msg="${escapeHtml(l.code)}" title="Copiar mensagem pronta para o cliente">
                ${ICONS.msg}
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

licensesBody.addEventListener('click', (e) => {
  const copyBtn = e.target.closest('[data-copy-code]');
  if (copyBtn) {
    navigator.clipboard.writeText(copyBtn.dataset.copyCode);
    showToast(`Código ${copyBtn.dataset.copyCode} copiado!`);
    return;
  }

  const editBtn = e.target.closest('[data-edit]');
  if (editBtn) {
    const lic = state.licenses.find((x) => x.code === editBtn.dataset.edit);
    if (lic) openEditModal(lic);
    return;
  }

  const resendBtn = e.target.closest('[data-resend]');
  if (resendBtn) {
    const lic = state.licenses.find((x) => x.code === resendBtn.dataset.resend);
    if (lic) openResendModal(lic.code, lic.email, 'pt');
    return;
  }

  const msgBtn = e.target.closest('[data-copy-msg]');
  if (msgBtn) {
    const lic = state.licenses.find((x) => x.code === msgBtn.dataset.copyMsg);
    if (lic) {
      navigator.clipboard.writeText(buildClientMessage(lic));
      showToast('Mensagem pronta copiada para a área de transferência!');
    }
  }
});

// =========================================================
// TABELA DE VENDAS / PEDIDOS
// =========================================================
function getFilteredOrders() {
  const q = orderSearch.value.trim().toLowerCase();
  const f = state.orderStatusFilter;

  return state.orders.filter((o) => {
    if (f === 'approved' && o.status !== 'approved') return false;
    if (f === 'pending' && o.status !== 'pending') return false;
    if (f === 'stripe' && o.paymentMethod !== 'stripe') return false;
    if (f === 'pix' && o.paymentMethod !== 'pix') return false;
    if (q) {
      const hay = `${o.email} ${o.licenseCode} ${o.id} ${o.planLabel} ${o.paymentMethod}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderOrders() {
  const list = getFilteredOrders();
  if (!list.length) {
    ordersBody.innerHTML = `<tr><td colspan="8" class="empty-cell">Nenhum pedido registrado para este filtro.</td></tr>`;
    return;
  }

  ordersBody.innerHTML = list
    .map((o) => {
      const stClass =
        o.status === 'approved' ? 'badge-active' : o.status === 'pending' ? 'badge-pending' : 'badge-cancelled';
      const stLabel =
        o.status === 'approved' ? 'Aprovado' : o.status === 'pending' ? 'Pendente' : 'Cancelado';
      const chLabel =
        o.paymentMethod === 'stripe' ? 'Stripe USD' : o.paymentMethod === 'pix' ? 'Pix' : 'Cartão BR';
      const valText = o.currency === 'USD' ? formatUsd(o.amount) : formatBrl(o.amount);

      const codeHtml = o.licenseCode
        ? `<button type="button" class="code-chip" data-copy-code="${escapeHtml(o.licenseCode)}"><span>${escapeHtml(o.licenseCode)}</span>${ICONS.copy}</button>`
        : '<span style="color:var(--text-muted);">—</span>';

      const emailHtml = o.licenseCode
        ? `<div style="display:flex; align-items:center; gap:6px;">
             <span class="mini-tag ${o.emailSent ? 'ok' : 'warn'}">${o.emailSent ? 'Enviado' : 'Pendente'}</span>
             <button type="button" class="pill-btn sm icon-only" data-resend-order="${escapeHtml(o.licenseCode)}" data-order-email="${escapeHtml(o.email)}" data-order-locale="${escapeHtml(o.locale || 'pt')}" title="Reenviar e-mail">${ICONS.mail}</button>
           </div>`
        : '<span style="color:var(--text-muted);">—</span>';

      return `
        <tr>
          <td style="white-space:nowrap;">
            <div style="font-weight:500;">${escapeHtml(formatDateTime(o.paidAt || o.createdAt))}</div>
            <div class="cell-sub">${escapeHtml(o.id.slice(0, 18))}</div>
          </td>
          <td><div class="cell-email">${escapeHtml(o.email)}</div></td>
          <td><span class="plan-pill ${o.plan === 'lifetime' ? 'lifetime' : ''}">${escapeHtml(o.planLabel)}</span></td>
          <td style="font-weight:700; white-space:nowrap;">${escapeHtml(valText)}</td>
          <td><span class="mini-tag ${o.paymentMethod === 'stripe' ? 'indigo' : ''}">${chLabel}</span></td>
          <td><span class="badge ${stClass}">${stLabel}</span></td>
          <td>${codeHtml}</td>
          <td>${emailHtml}</td>
        </tr>
      `;
    })
    .join('');
}

ordersBody.addEventListener('click', (e) => {
  const copyBtn = e.target.closest('[data-copy-code]');
  if (copyBtn) {
    navigator.clipboard.writeText(copyBtn.dataset.copyCode);
    showToast(`Código ${copyBtn.dataset.copyCode} copiado!`);
    return;
  }
  const resendBtn = e.target.closest('[data-resend-order]');
  if (resendBtn) {
    openResendModal(
      resendBtn.dataset.resendOrder,
      resendBtn.dataset.orderEmail,
      resendBtn.dataset.orderLocale === 'en' ? 'en' : 'pt'
    );
  }
});

// =========================================================
// ABAS & FILTROS
// =========================================================
function switchTab(tab) {
  state.activeTab = tab;
  const isLic = tab === 'licenses';
  tabLicensesBtn.classList.toggle('active', isLic);
  tabOrdersBtn.classList.toggle('active', !isLic);
  tabLicensesBtn.setAttribute('aria-selected', String(isLic));
  tabOrdersBtn.setAttribute('aria-selected', String(!isLic));
  licensesPanel.classList.toggle('hidden', !isLic);
  ordersPanel.classList.toggle('hidden', isLic);
}

tabLicensesBtn.addEventListener('click', () => switchTab('licenses'));
tabOrdersBtn.addEventListener('click', () => switchTab('orders'));

licenseSearch.addEventListener('input', renderLicenses);
orderSearch.addEventListener('input', renderOrders);

document.getElementById('licenseStatusFilters').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-status]');
  if (!btn) return;
  state.licenseStatusFilter = btn.dataset.status;
  document.querySelectorAll('#licenseStatusFilters button').forEach((b) =>
    b.classList.toggle('active-chip', b === btn)
  );
  renderLicenses();
});

document.getElementById('orderStatusFilters').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-ostatus]');
  if (!btn) return;
  state.orderStatusFilter = btn.dataset.ostatus;
  document.querySelectorAll('#orderStatusFilters button').forEach((b) =>
    b.classList.toggle('active-chip', b === btn)
  );
  renderOrders();
});

// =========================================================
// MODAIS (FECHAR GENERICAMENTE)
// =========================================================
function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

document.querySelectorAll('[data-close-modal]').forEach((btn) => {
  btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
});

document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.classList.add('hidden');
  });
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
  }
});

// =========================================================
// MODAL: NOVA ASSINATURA
// =========================================================
const createForm = document.getElementById('createForm');
const createFormBody = document.getElementById('createFormBody');
const createSuccessBody = document.getElementById('createSuccessBody');
const createFooterForm = document.getElementById('createFooterForm');
const createFooterDone = document.getElementById('createFooterDone');
const newEmail = document.getElementById('newEmail');
const newDevices = document.getElementById('newDevices');
const newNote = document.getElementById('newNote');
const newSendEmail = document.getElementById('newSendEmail');
const createLangWrap = document.getElementById('createLangWrap');
const createError = document.getElementById('createError');
const createSubmitBtn = document.getElementById('createSubmitBtn');

function resetCreateModal() {
  createFormBody.classList.remove('hidden');
  createFooterForm.classList.remove('hidden');
  createSuccessBody.classList.add('hidden');
  createFooterDone.classList.add('hidden');
  createError.classList.add('hidden');
  newEmail.value = '';
  newNote.value = '';
  newDevices.value = '2';
  state.lastCreated = null;
}

openCreateBtn.addEventListener('click', () => {
  resetCreateModal();
  openModal('createModal');
  setTimeout(() => newEmail.focus(), 50);
});

document.getElementById('createAnotherBtn').addEventListener('click', () => {
  resetCreateModal();
  newEmail.focus();
});

newSendEmail.addEventListener('change', () => {
  createLangWrap.classList.toggle('hidden', !newSendEmail.checked);
});

document.getElementById('createPlanChoices').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-plan]');
  if (!btn) return;
  state.createPlan = btn.dataset.plan;
  document.querySelectorAll('#createPlanChoices button').forEach((b) =>
    b.classList.toggle('selected', b === btn)
  );
});

document.getElementById('createLocaleChoices').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-locale]');
  if (!btn) return;
  state.createLocale = btn.dataset.locale;
  document.querySelectorAll('#createLocaleChoices button').forEach((b) =>
    b.classList.toggle('active-chip', b === btn)
  );
});

createForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  createError.classList.add('hidden');
  createSubmitBtn.disabled = true;
  createSubmitBtn.textContent = 'Gerando...';
  try {
    const data = await api('/api/admin/licenses', {
      method: 'POST',
      body: JSON.stringify({
        email: newEmail.value.trim(),
        plan: state.createPlan,
        maxDevices: Number(newDevices.value) || 2,
        note: newNote.value.trim(),
        sendEmail: newSendEmail.checked,
        locale: state.createLocale,
      }),
    });
    state.lastCreated = data.license;
    document.getElementById('createdCodeValue').textContent = data.license.code;
    document.getElementById('createdMetaText').textContent =
      `${data.license.email} · ${data.license.planLabel}` +
      (data.emailSent ? ' · E-mail enviado!' : newSendEmail.checked ? ' · E-mail não enviado (verifique Resend)' : '');

    createFormBody.classList.add('hidden');
    createFooterForm.classList.add('hidden');
    createSuccessBody.classList.remove('hidden');
    createFooterDone.classList.remove('hidden');
    showToast('Assinatura gerada com sucesso!');
    loadAllData();
  } catch (err) {
    createError.textContent = err.message;
    createError.classList.remove('hidden');
  } finally {
    createSubmitBtn.disabled = false;
    createSubmitBtn.textContent = 'Gerar assinatura';
  }
});

document.getElementById('createdCopyCodeBtn').addEventListener('click', () => {
  if (!state.lastCreated) return;
  navigator.clipboard.writeText(state.lastCreated.code);
  showToast('Código copiado!');
});

document.getElementById('createdCopyMsgBtn').addEventListener('click', () => {
  if (!state.lastCreated) return;
  navigator.clipboard.writeText(buildClientMessage(state.lastCreated));
  showToast('Mensagem pronta copiada!');
});

// =========================================================
// MODAL: EDITAR ASSINATURA
// =========================================================
const editForm = document.getElementById('editForm');
const editCodeDisplay = document.getElementById('editCodeDisplay');
const editEmail = document.getElementById('editEmail');
const editPlan = document.getElementById('editPlan');
const editStatus = document.getElementById('editStatus');
const editExpires = document.getElementById('editExpires');
const editQuickDays = document.getElementById('editQuickDays');
const editMaxDevices = document.getElementById('editMaxDevices');
const editNote = document.getElementById('editNote');
const editDevicesInfo = document.getElementById('editDevicesInfo');
const editResetDevicesBtn = document.getElementById('editResetDevicesBtn');
const editDeleteBtn = document.getElementById('editDeleteBtn');
const editSubmitBtn = document.getElementById('editSubmitBtn');
const editError = document.getElementById('editError');

function syncEditLifetimeUI() {
  const isLife = editPlan.value === 'lifetime';
  editExpires.disabled = isLife;
  editQuickDays.classList.toggle('hidden', isLife);
  if (isLife) {
    editExpires.value = '';
  } else if (!editExpires.value) {
    const days = editPlan.value === 'weekly' ? 7 : 30;
    editExpires.value = toInputDate(Date.now() + days * 24 * 60 * 60 * 1000);
  }
}

function openEditModal(lic) {
  state.editingLicense = lic;
  editError.classList.add('hidden');
  editCodeDisplay.textContent = lic.code;
  editEmail.value = lic.email;
  editPlan.value = lic.plan || 'monthly';
  editStatus.value = lic.status === 'revoked' ? 'revoked' : 'active';
  editExpires.value = lic.isLifetime ? '' : toInputDate(lic.expiresAt);
  editMaxDevices.value = String(lic.maxDevices || 2);
  editNote.value = lic.note || '';
  const used = lic.devices?.length || 0;
  editDevicesInfo.textContent = `${used} de ${lic.maxDevices} dispositivo(s) em uso`;
  editResetDevicesBtn.disabled = used === 0;
  syncEditLifetimeUI();
  openModal('editModal');
}

editPlan.addEventListener('change', syncEditLifetimeUI);

document.getElementById('editCopyCodeBtn').addEventListener('click', () => {
  if (!state.editingLicense) return;
  navigator.clipboard.writeText(state.editingLicense.code);
  showToast('Código copiado!');
});

editQuickDays.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-add-days]');
  if (!btn) return;
  const days = Number(btn.dataset.addDays);
  const currentTs = editExpires.value ? new Date(editExpires.value + 'T23:59:59').getTime() : Date.now();
  const base = Math.max(Date.now(), currentTs);
  editExpires.value = toInputDate(base + days * 24 * 60 * 60 * 1000);
});

editResetDevicesBtn.addEventListener('click', async () => {
  if (!state.editingLicense) return;
  editResetDevicesBtn.disabled = true;
  try {
    await api(`/api/admin/licenses/${encodeURIComponent(state.editingLicense.code)}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'reset-devices' }),
    });
    editDevicesInfo.textContent = `0 de ${editMaxDevices.value} dispositivo(s) em uso`;
    showToast('Dispositivos ativos resetados!');
    loadAllData(true);
  } catch (err) {
    showToast(err.message, true);
    editResetDevicesBtn.disabled = false;
  }
});

editDeleteBtn.addEventListener('click', async () => {
  if (!state.editingLicense) return;
  const code = state.editingLicense.code;
  if (!confirm(`Tem certeza que deseja excluir permanentemente a assinatura ${code}?`)) return;
  try {
    await api(`/api/admin/licenses/${encodeURIComponent(code)}`, { method: 'DELETE' });
    closeModal('editModal');
    showToast(`Assinatura ${code} excluída.`);
    loadAllData();
  } catch (err) {
    editError.textContent = err.message;
    editError.classList.remove('hidden');
  }
});

editForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.editingLicense) return;
  editError.classList.add('hidden');
  editSubmitBtn.disabled = true;
  editSubmitBtn.textContent = 'Salvando...';
  try {
    const isLifetime = editPlan.value === 'lifetime';
    const expiresAt =
      !isLifetime && editExpires.value ? new Date(editExpires.value + 'T23:59:59').getTime() : null;

    await api(`/api/admin/licenses/${encodeURIComponent(state.editingLicense.code)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        action: 'edit',
        email: editEmail.value.trim(),
        plan: editPlan.value,
        isLifetime,
        expiresAt,
        maxDevices: Number(editMaxDevices.value) || 2,
        note: editNote.value.trim(),
        status: editStatus.value,
      }),
    });
    closeModal('editModal');
    showToast('Alterações salvas com sucesso!');
    loadAllData();
  } catch (err) {
    editError.textContent = err.message;
    editError.classList.remove('hidden');
  } finally {
    editSubmitBtn.disabled = false;
    editSubmitBtn.textContent = 'Salvar alterações';
  }
});

// =========================================================
// MODAL: REENVIAR E-MAIL (PT / EN)
// =========================================================
const resendEmailDisplay = document.getElementById('resendEmailDisplay');
const resendCodeDisplay = document.getElementById('resendCodeDisplay');
const resendConfirmBtn = document.getElementById('resendConfirmBtn');
const resendError = document.getElementById('resendError');

function openResendModal(code, email, defaultLocale = 'pt') {
  state.resendingTarget = { code, email };
  state.resendLocale = defaultLocale === 'en' ? 'en' : 'pt';
  resendEmailDisplay.textContent = email;
  resendCodeDisplay.textContent = code;
  resendError.classList.add('hidden');
  document.querySelectorAll('#resendLocaleChoices button').forEach((b) =>
    b.classList.toggle('active-chip', b.dataset.locale === state.resendLocale)
  );
  openModal('resendModal');
}

document.getElementById('resendLocaleChoices').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-locale]');
  if (!btn) return;
  state.resendLocale = btn.dataset.locale;
  document.querySelectorAll('#resendLocaleChoices button').forEach((b) =>
    b.classList.toggle('active-chip', b === btn)
  );
});

resendConfirmBtn.addEventListener('click', async () => {
  if (!state.resendingTarget) return;
  resendError.classList.add('hidden');
  resendConfirmBtn.disabled = true;
  resendConfirmBtn.textContent = 'Enviando...';
  try {
    await api(`/api/admin/licenses/${encodeURIComponent(state.resendingTarget.code)}/resend-email`, {
      method: 'POST',
      body: JSON.stringify({ locale: state.resendLocale }),
    });
    closeModal('resendModal');
    showToast(
      `E-mail reenviado (${state.resendLocale.toUpperCase()}) para ${state.resendingTarget.email}!`
    );
    loadAllData(true);
  } catch (err) {
    resendError.textContent = err.message;
    resendError.classList.remove('hidden');
  } finally {
    resendConfirmBtn.disabled = false;
    resendConfirmBtn.textContent = 'Enviar e-mail';
  }
});

// =========================================================
// EXPORTAR CSV
// =========================================================
function csvCell(v) {
  const s = String(v ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

exportCsvBtn.addEventListener('click', () => {
  let rows = [];
  let filename = '';

  if (state.activeTab === 'licenses') {
    const list = getFilteredLicenses();
    rows.push(['Email', 'Codigo', 'Plano', 'Status', 'Validade', 'Dispositivos', 'Limite', 'CriadaEm', 'Observacao']);
    for (const l of list) {
      rows.push([
        l.email,
        l.code,
        l.planLabel,
        l.effectiveStatus,
        formatDate(l.expiresAt),
        l.devices?.length || 0,
        l.maxDevices,
        formatDate(l.createdAt),
        l.note || '',
      ]);
    }
    filename = `videocatcher-assinaturas-${toInputDate(Date.now())}.csv`;
  } else {
    const list = getFilteredOrders();
    rows.push(['PedidoID', 'Data', 'Email', 'Plano', 'Valor', 'Moeda', 'Canal', 'Status', 'Codigo', 'EmailEnviado']);
    for (const o of list) {
      rows.push([
        o.id,
        formatDateTime(o.paidAt || o.createdAt),
        o.email,
        o.planLabel,
        o.amount,
        o.currency,
        o.paymentMethod,
        o.status,
        o.licenseCode,
        o.emailSent ? 'Sim' : 'Nao',
      ]);
    }
    filename = `videocatcher-vendas-${toInputDate(Date.now())}.csv`;
  }

  const csv = '\uFEFF' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  showToast(`Arquivo ${filename} exportado!`);
});

// Boot
if (state.token) {
  showDashboard();
} else {
  showLogin();
}
