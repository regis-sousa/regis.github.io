const API_BASE = (window.VIDEOCATCHER_API_URL || '').replace(/\/+$/, '');

const FLAG_SVGS = {
  br: `<svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#009c3b"/><polygon points="12,2 22,8 12,14 2,8" fill="#ffdf00"/><circle cx="12" cy="8" r="3.6" fill="#002776"/><path d="M8.6 7.5c2.2-.8 4.8-.4 6.8 1" stroke="#fff" stroke-width="0.7" fill="none"/></svg>`,
  us: `<svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#fff"/><g fill="#b22234"><rect y="0" width="24" height="1.23"/><rect y="2.46" width="24" height="1.23"/><rect y="4.92" width="24" height="1.23"/><rect y="7.38" width="24" height="1.23"/><rect y="9.84" width="24" height="1.23"/><rect y="12.3" width="24" height="1.23"/><rect y="14.77" width="24" height="1.23"/></g><rect width="10.5" height="8.6" fill="#3c3b6e"/></svg>`,
};

const SITE_I18N = {
  pt: {
    pageTitle: 'VideoCatcher — Extensão de Vídeo, Áudio e Fila Inteligente',
    navFeatures: 'Recursos',
    navInstall: 'Como instalar',
    navPricing: 'Planos',
    navFaq: 'Dúvidas',
    navDownload: 'Baixar Grátis',
    heroTitle: 'Baixe qualquer vídeo ou áudio da aba com fila inteligente.',
    heroDesc:
      'Detecta vídeos tocando em qualquer aba, extrai apenas áudio em MP3/M4A ou vídeo em múltiplos tamanhos e organiza tudo em um painel lateral minimalista.',
    heroCtaPrimary: '↓ Baixar Extensão Grátis (.zip)',
    heroCtaSecondary: 'Ver planos Pro',
    heroNote: 'Plano Grátis incluído (1 download por vez). Ative o Pro a qualquer momento com seu e-mail e código.',
    mockBadge: '● Local Ativo',
    mockItem1: 'Documentário em 4K — Episódio 01 [1080p].mp4',
    mockStage: 'Baixando vídeo · 64%',
    mockItem2: '<strong>#1</strong> Aula Completa — Parte 02 [1080p]',
    mockItem3: '<strong>#2</strong> Podcast #42 [MP3 · 320 kbps]',
    mockItem4: '✓ Resumo do Evento [720p].mp4',
    mockQueued: 'Na fila',
    mockDone: 'Concluído',
    featTitle: 'Minimalista, rápido e feito para o dia a dia',
    featSubtitle: 'Tudo que você precisa em um painel lateral limpo, com tema claro por padrão e modo escuro opcional.',
    f1Title: 'Vídeo, Recorte (Trim) e Legendas',
    f1Desc: 'Baixe de 360p até 4K em MP4, recorte apenas um trecho exato do vídeo (início e fim), salve legendas SRT e capa HD em 1 clique.',
    f2Title: 'Apenas Áudio (MP3 e M4A)',
    f2Desc: 'Extraia somente o áudio em 320 kbps, 192 kbps, 128 kbps ou M4A original para ouvir offline ou estudar.',
    f3Title: 'Painel Lateral ou Popup',
    f3Desc: 'Fixe o VideoCatcher em toda a lateral do navegador enquanto navega entre abas, ou minimize para o popup compacto.',
    f4Title: 'Fila com pausa individual',
    f4Desc: 'No plano Pro, enfileire quantos vídeos quiser, baixe até 5 ao mesmo tempo e pause/retome cada arquivo separadamente.',
    f5Title: 'Playlists inteiras em 1 clique',
    f5Desc: 'Abra qualquer playlist, escolha o formato uma única vez, marque os vídeos desejados e envie tudo direto para a fila.',
    f6Title: 'Windows, macOS e Histórico',
    f6Desc: 'Escolha a pasta de destino no Windows ou Mac, use o botão de Download Rápido (preset favorito) e abra qualquer arquivo no histórico.',
    instTitle: 'Como baixar e instalar em 2 minutos',
    instSubtitle: 'Você só precisa fazer esse processo uma única vez. Depois disso, funciona automaticamente.',
    instPart1: 'Parte 1 — Instalar a Extensão',
    inst1_1: 'Clique em <strong>Baixar Extensão Grátis (.zip)</strong> no topo desta página para salvar <code>VideoCatcher-Extensao.zip</code>.',
    inst1_2: 'Na pasta <strong>Downloads</strong>, clique com o botão direito no arquivo ZIP e escolha <strong>Extrair Tudo… → Extrair</strong>.',
    inst1_3: 'Abra o Chrome, Edge ou Brave e acesse <code>chrome://extensions</code> (ou <code>edge://extensions</code>).',
    inst1_4: 'Ative o <strong>Modo do desenvolvedor</strong> (canto superior direito), clique em <strong>Carregar sem compactação</strong> e selecione a pasta extraída.',
    instPart2: 'Parte 2 — Ativar o Conector Local (Windows & macOS)',
    inst2_1: 'Baixe o instalador do Conector para o seu sistema operacional usando um dos botões abaixo:',
    dlWinExe: '↓ Instalador Windows (.exe)',
    dlMacZip: '↓ Conector macOS (.zip)',
    inst2_2: '<strong>Windows:</strong> dê duplo clique em <code>VideoCatcher-Conector-Setup.exe</code> e avance (se aparecer SmartScreen, clique em <strong>Mais informações → Executar assim mesmo</strong>).',
    inst2_3: '<strong>macOS:</strong> extraia o ZIP, clique com o botão direito em <code>Install-VideoCatcher-Mac.command</code> e escolha <strong>Abrir</strong>.',
    inst2_4: 'Pronto! O conector roda silenciosamente em segundo plano e o status na extensão muda sozinho para <strong>Local (verde)</strong>.',
    priceTitle: 'Escolha o plano ideal para você',
    priceSubtitle: 'Comece gratuitamente baixando 1 arquivo por vez. Assine o Pro para liberar fila ilimitada, downloads simultâneos e playlists em lote.',
    planFreeName: 'Grátis',
    planFreePrice: 'R$ 0',
    planFreePeriod: 'Para sempre',
    pfFree1: '1 download por vez',
    pfFree2: 'Vídeo MP4 e Áudio MP3/M4A',
    pfFree3: 'Painel Lateral + Modo Claro/Escuro',
    pfFree4: 'Fila de vários downloads',
    pfFree5: 'Downloads simultâneos (2 a 5)',
    pfFree6: 'Playlists inteiras em lote',
    planWeeklyName: 'Semanal',
    planWeeklyPrice: 'R$ 9,90',
    planWeeklyPeriod: 'Válido por 7 dias',
    planMonthlyName: 'Mensal',
    planMonthlyPrice: 'R$ 19,90',
    planMonthlyPeriod: 'Válido por 30 dias',
    planLifetimeName: 'Vitalício',
    planLifetimePrice: 'R$ 79,90',
    planLifetimePeriod: 'Pagamento único · Sem expiração',
    popularTag: 'Mais escolhido',
    pfPro1: '<strong>Fila ilimitada</strong> de downloads',
    pfPro2: 'Até <strong>5 downloads simultâneos</strong>',
    pfPro3: '<strong>Playlists em lote</strong> (+ Fila)',
    pfPro4: 'Pausa individual por arquivo',
    pfPro5: 'Ativação instantânea por código',
    pfProDevices: 'Até 2 computadores por licença',
    pfLife1: '<strong>Todos os recursos Pro para sempre</strong>',
    pfLife2: 'Fila ilimitada + até 5 simultâneos',
    pfLife3: 'Playlists inteiras em lote',
    pfLife4: 'Todas as atualizações futuras',
    btnBuyWeekly: 'Assinar Semanal',
    btnBuyMonthly: 'Assinar Mensal',
    btnBuyLifetime: 'Garantir Vitalício',
    footerCopy: 'VideoCatcher © 2026 — Gerenciador de mídia e fila de downloads.',
    faqTitle: 'Por que funciona no YouTube sem bloqueios?',
    faqSubtitle: 'Entenda por que o VideoCatcher é mais rápido, estável e seguro que sites comuns de download.',
    faq1Q: 'Por que o VideoCatcher funciona no YouTube mesmo quando sites online caem?',
    faq1A: 'Sites comuns de <em>"baixar vídeo do YouTube online"</em> usam servidores compartilhados que o YouTube bloqueia toda semana (erro 403), limitam a 720p sem som ou enchem a tela de anúncios. O <strong>VideoCatcher roda 100% no seu próprio computador</strong> usando o motor nativo (<code>yt-dlp</code> + <code>FFmpeg</code>), garantindo downloads estáveis em 1080p, 2K e 4K MP4 direto da sua conexão — sem limites, sem fila externa e sem pop-ups.',
    faq2Q: 'Como baixar apenas o áudio MP3, legendas SRT ou recortar um trecho?',
    faq2A: 'Basta abrir qualquer vídeo no YouTube (ou Vimeo, TikTok, Instagram, X/Twitter e +1.000 sites), clicar no ícone do VideoCatcher e escolher <strong>Apenas Áudio (MP3 320/192/128 kbps ou M4A)</strong>. Você também pode clicar em <strong>✂ Recortar</strong> para baixar só um trecho exato (ex.: de <code>01:20</code> até <code>02:45</code>) ou salvar a <strong>Legenda SRT</strong> e a <strong>Capa HD</strong> em 1 clique.',
    faq3Q: 'Consigo baixar playlists inteiras de uma vez?',
    faq3A: 'Sim! Ao abrir uma playlist no YouTube, o VideoCatcher lista todos os vídeos automaticamente. No plano <strong>Pro</strong> você escolhe o formato uma única vez (MP4 ou MP3), marca os vídeos desejados e manda tudo para a fila com até <strong>5 downloads simultâneos</strong> e pausa individual.',
    faq4Q: 'É seguro instalar o Conector Local no Windows ou macOS?',
    faq4A: 'Sim. O Conector Local escuta <strong>apenas localmente</strong> em <code>127.0.0.1</code> (não expõe seu PC à internet) e apenas conecta a extensão do navegador aos projetos open-source oficiais <strong>yt-dlp</strong> e <strong>FFmpeg</strong>. Você pode desativar ou remover quando quiser.',
    footerAdmin: 'Painel Admin',
    modalDesc: 'Informe seu e-mail abaixo. Ele será vinculado à sua assinatura e receberá uma cópia do código assim que o pagamento for confirmado.',
    emailLabel: 'Seu e-mail (para ativar a extensão e receber o código)',
    emailPlaceholder: 'seuemail@exemplo.com',
    payPix: 'Pagar com Pix (código na hora)',
    payCard: 'Cartão Brasil (Mercado Pago)',
    dividerText: 'ou pagamento internacional (USD)',
    checkoutFootnote: 'Brasil: Pix ou Cartão via Mercado Pago · Exterior: Cartão Internacional / Apple Pay em USD via Stripe (e-mail em inglês).',
    planDisplay: {
      weekly: { label: 'Semanal (7 dias)', price: 'R$ 9,90', usd: '$2.90 USD' },
      monthly: { label: 'Mensal (30 dias)', price: 'R$ 19,90', usd: '$4.90 USD' },
      lifetime: { label: 'Vitalício', price: 'R$ 79,90', usd: '$19.90 USD' },
    },
  },

  en: {
    pageTitle: 'VideoCatcher — Browser Media Queue & Download Organizer',
    navFeatures: 'Features',
    navInstall: 'How to install',
    navPricing: 'Pricing',
    navFaq: 'FAQ',
    navDownload: 'Download Free',
    heroTitle: 'Save any playing video or audio with a smart download queue.',
    heroDesc:
      'Detects media playing in any browser tab, extracts MP3/M4A audio or MP4 video in multiple sizes, and keeps everything organized in a minimalist side panel.',
    heroCtaPrimary: '↓ Download Free Extension (.zip)',
    heroCtaSecondary: 'View Pro plans',
    heroNote: 'Free plan included (1 download at a time). Upgrade to Pro anytime with your email and license key.',
    mockBadge: '● Local Active',
    mockItem1: '4K Documentary — Episode 01 [1080p].mp4',
    mockStage: 'Downloading video · 64%',
    mockItem2: '<strong>#1</strong> Full Course — Part 02 [1080p]',
    mockItem3: '<strong>#2</strong> Podcast #42 [MP3 · 320 kbps]',
    mockItem4: '✓ Event Highlights [720p].mp4',
    mockQueued: 'Queued',
    mockDone: 'Completed',
    featTitle: 'Minimalist, fast, and built for everyday use',
    featSubtitle: 'Everything you need inside a clean side panel, with light mode by default and optional dark mode.',
    f1Title: 'Video, Clip Trimming & Subtitles',
    f1Desc: 'Download from 360p up to 4K MP4, trim exact start/end clips, or grab SRT subtitles and HD thumbnails in 1 click.',
    f2Title: 'Audio Only (MP3 & M4A)',
    f2Desc: 'Extract crisp audio in 320 kbps, 192 kbps, 128 kbps MP3, or original M4A for offline listening.',
    f3Title: 'Side Panel or Popup',
    f3Desc: 'Pin VideoCatcher along the full side of your browser as you switch tabs, or collapse back to the compact popup.',
    f4Title: 'Smart queue with per-item pause',
    f4Desc: 'With Pro, queue unlimited items, run up to 5 simultaneous downloads, and pause or resume individual files.',
    f5Title: 'Batch playlists in 1 click',
    f5Desc: 'Open any playlist, pick your format once, select the videos you want, and send them straight to your queue.',
    f6Title: 'Windows, macOS & History',
    f6Desc: 'Pick your destination folder on Windows or Mac, use 1-click Quick Download presets, and open files right from your history.',
    instTitle: 'Download and install in 2 minutes',
    instSubtitle: 'You only need to set this up once. After that, everything works automatically.',
    instPart1: 'Part 1 — Install the Extension',
    inst1_1: 'Click <strong>Download Free Extension (.zip)</strong> at the top of this page to save <code>VideoCatcher-Extensao.zip</code>.',
    inst1_2: 'Open your <strong>Downloads</strong> folder, right-click the ZIP file and choose <strong>Extract All… → Extract</strong>.',
    inst1_3: 'Open Chrome, Edge, or Brave and go to <code>chrome://extensions</code> (or <code>edge://extensions</code>).',
    inst1_4: 'Enable <strong>Developer mode</strong> (top right), click <strong>Load unpacked</strong>, and select the extracted folder.',
    instPart2: 'Part 2 — Enable Local Connector (Windows & macOS)',
    inst2_1: 'Download the Local Connector installer for your operating system below:',
    dlWinExe: '↓ Windows Installer (.exe)',
    dlMacZip: '↓ macOS Connector (.zip)',
    inst2_2: '<strong>Windows:</strong> double-click <code>VideoCatcher-Conector-Setup.exe</code> (if SmartScreen appears, click <strong>More info → Run anyway</strong>).',
    inst2_3: '<strong>macOS:</strong> extract the ZIP, right-click <code>Install-VideoCatcher-Mac.command</code>, and choose <strong>Open</strong>.',
    inst2_4: 'Done! The connector runs silently in the background and the status turns <strong>Local (green)</strong> automatically.',
    priceTitle: 'Choose the right plan for you',
    priceSubtitle: 'Start free with 1 download at a time. Upgrade to Pro for unlimited queueing, simultaneous downloads, and batch playlists.',
    planFreeName: 'Free',
    planFreePrice: '$0',
    planFreePeriod: 'Forever',
    pfFree1: '1 download at a time',
    pfFree2: 'MP4 Video & MP3/M4A Audio',
    pfFree3: 'Side Panel + Light/Dark mode',
    pfFree4: 'Multi-download queue',
    pfFree5: 'Simultaneous downloads (2 to 5)',
    pfFree6: 'Batch playlist downloads',
    planWeeklyName: 'Weekly',
    planWeeklyPrice: '$2.90',
    planWeeklyPeriod: 'Valid for 7 days · USD',
    planMonthlyName: 'Monthly',
    planMonthlyPrice: '$4.90',
    planMonthlyPeriod: 'Valid for 30 days · USD',
    planLifetimeName: 'Lifetime',
    planLifetimePrice: '$19.90',
    planLifetimePeriod: 'One-time payment · Never expires',
    popularTag: 'Most popular',
    pfPro1: '<strong>Unlimited</strong> download queue',
    pfPro2: 'Up to <strong>5 simultaneous downloads</strong>',
    pfPro3: '<strong>Batch playlists</strong> (+ Queue)',
    pfPro4: 'Individual pause & resume',
    pfPro5: 'Instant license key activation',
    pfProDevices: 'Up to 2 computers per license',
    pfLife1: '<strong>All Pro features forever</strong>',
    pfLife2: 'Unlimited queue + up to 5 at once',
    pfLife3: 'Batch playlist downloads',
    pfLife4: 'All future updates included',
    btnBuyWeekly: 'Get Weekly',
    btnBuyMonthly: 'Get Monthly',
    btnBuyLifetime: 'Get Lifetime',
    footerCopy: 'VideoCatcher © 2026 — Browser media queue and download organizer.',
    faqTitle: 'Why does it work reliably on YouTube without blocks?',
    faqSubtitle: 'See why VideoCatcher is faster, more stable, and safer than ad-filled online converter websites.',
    faq1Q: 'Why does VideoCatcher keep working on YouTube when online sites fail?',
    faq1A: 'Typical <em>"online YouTube downloader"</em> websites rely on shared servers that YouTube frequently blocks (403 errors), cap quality at 720p, or bombard you with pop-ups. <strong>VideoCatcher runs 100% locally on your own computer</strong> powered by native <code>yt-dlp</code> + <code>FFmpeg</code> — giving you reliable 1080p, 2K, and 4K MP4 downloads straight through your own connection, with zero ads or external queues.',
    faq2Q: 'Can I extract MP3 audio, download SRT subtitles, or trim a specific clip?',
    faq2A: 'Yes! Open any video on YouTube (or Vimeo, TikTok, Instagram, X/Twitter, and 1,000+ sites), click VideoCatcher, and pick <strong>Audio Only (320/192/128 kbps MP3 or original M4A)</strong>. Click <strong>✂ Trim clip</strong> to save an exact start/end segment (e.g. <code>01:20</code> to <code>02:45</code>), or grab <strong>SRT subtitles</strong> and the <strong>HD thumbnail</strong> in 1 click.',
    faq3Q: 'Can I batch-download entire YouTube playlists?',
    faq3A: 'Yes! When you open any YouTube playlist, VideoCatcher automatically lists every video. With <strong>Pro</strong>, pick your format once (MP4 or MP3), select your videos, and queue them with up to <strong>5 simultaneous downloads</strong> and individual pause/resume.',
    faq4Q: 'Is the Local Connector safe on Windows and macOS?',
    faq4A: 'Yes. The Local Connector only listens on <code>127.0.0.1</code> (local-only, never exposed to the internet) and simply bridges your browser extension to the official open-source <strong>yt-dlp</strong> and <strong>FFmpeg</strong> tools. You can uninstall it anytime.',
    footerAdmin: 'Admin Panel',
    modalDesc: 'Enter your email below. Your license key will be linked to this email and shown on screen + sent to your inbox right after payment.',
    emailLabel: 'Your email (for extension activation & license delivery)',
    emailPlaceholder: 'you@example.com',
    payPix: 'Brazil · Pix (BRL instant)',
    payCard: 'Brazil · Card (Mercado Pago)',
    dividerText: 'or Brazil local payment (BRL)',
    checkoutFootnote: 'Secure checkout powered by Stripe (Card, Apple Pay, Google Pay). Your license key appears immediately on screen and in your inbox.',
    planDisplay: {
      weekly: { label: 'Weekly (7 days)', price: '$2.90 USD', usd: '$2.90 USD' },
      monthly: { label: 'Monthly (30 days)', price: '$4.90 USD', usd: '$4.90 USD' },
      lifetime: { label: 'Lifetime', price: '$19.90 USD', usd: '$19.90 USD' },
    },
  },
};

function detectSiteLang() {
  const qp = new URLSearchParams(window.location.search).get('lang');
  if (qp === 'en' || qp === 'pt') return qp;
  if (document.documentElement.dataset.defaultLang === 'en') return 'en';
  const saved = localStorage.getItem('vc_site_lang');
  if (saved === 'en' || saved === 'pt') return saved;
  return (navigator.language || 'pt').toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

let currentLang = detectSiteLang();

const siteLangBtn = document.getElementById('siteLangBtn');
const siteLangFlag = document.getElementById('siteLangFlag');
const siteLangLabel = document.getElementById('siteLangLabel');
const siteLangMenu = document.getElementById('siteLangMenu');

const buyModal = document.getElementById('buyModal');
const modalTitle = document.getElementById('modalTitle');
const modalDesc = document.getElementById('modalDesc');
const closeModalBtn = document.getElementById('closeModalBtn');

const stepFormEl = document.getElementById('checkoutStepForm');
const stepPixEl = document.getElementById('checkoutStepPix');
const stepApprovedEl = document.getElementById('checkoutStepApproved');

const buyerEmailInput = document.getElementById('buyerEmail');
const buyerEmailLabel = document.getElementById('buyerEmailLabel');
const checkoutErrorEl = document.getElementById('checkoutError');
const checkoutActionsEl = document.getElementById('checkoutActions');
const checkoutFootnoteEl = document.getElementById('checkoutFootnote');
const payPixBtn = document.getElementById('payPixBtn');
const payCardBtn = document.getElementById('payCardBtn');
const payDividerEl = document.getElementById('payDivider');
const payDividerTextEl = document.getElementById('payDividerText');
const payStripeBtn = document.getElementById('payStripeBtn');

const pixQrImg = document.getElementById('pixQrImg');
const pixCopyInput = document.getElementById('pixCopyInput');
const copyPixBtn = document.getElementById('copyPixBtn');
const pixWaitText = document.getElementById('pixWaitText');

const approvedBadgeEl = document.getElementById('approvedBadge');
const codeRevealLabelEl = document.getElementById('codeRevealLabel');
const approvedCodeEl = document.getElementById('approvedCode');
const copyApprovedCodeBtn = document.getElementById('copyApprovedCodeBtn');
const approvedMetaEl = document.getElementById('approvedMeta');
const approvedStepsEl = document.getElementById('approvedSteps');

let selectedPlan = null;
let pollTimer = null;
let currentApprovedLang = 'pt';

function applySiteLanguage(lang) {
  currentLang = lang === 'en' ? 'en' : 'pt';
  localStorage.setItem('vc_site_lang', currentLang);
  const dict = SITE_I18N[currentLang];

  document.documentElement.lang = currentLang === 'en' ? 'en' : 'pt-BR';
  document.title = dict.pageTitle;

  siteLangFlag.innerHTML = currentLang === 'en' ? FLAG_SVGS.us : FLAG_SVGS.br;
  siteLangLabel.textContent = currentLang === 'en' ? 'English' : 'Português';
  siteLangMenu.querySelectorAll('.lang-opt').forEach((o) => {
    o.classList.toggle('active', o.dataset.lang === currentLang);
  });

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (dict[key] != null) el.textContent = dict[key];
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const key = el.dataset.i18nHtml;
    if (dict[key] != null) el.innerHTML = dict[key];
  });

  buyerEmailLabel.textContent = dict.emailLabel;
  buyerEmailInput.placeholder = dict.emailPlaceholder;
  payPixBtn.textContent = dict.payPix;
  payCardBtn.textContent = dict.payCard;
  payDividerTextEl.textContent = dict.dividerText;
  checkoutFootnoteEl.textContent = dict.checkoutFootnote;

  // Em inglês, coloca Stripe (USD) em destaque no topo do modal; em português, Pix no topo!
  if (currentLang === 'en') {
    payStripeBtn.className = 'btn btn-primary';
    payPixBtn.className = 'btn btn-outline';
    checkoutActionsEl.replaceChildren(payStripeBtn, payDividerEl, payPixBtn, payCardBtn);
  } else {
    payPixBtn.className = 'btn btn-primary';
    payStripeBtn.className = 'btn btn-dark';
    checkoutActionsEl.replaceChildren(payPixBtn, payCardBtn, payDividerEl, payStripeBtn);
  }
}

siteLangMenu.querySelectorAll('[data-flag]').forEach((el) => {
  el.innerHTML = FLAG_SVGS[el.dataset.flag] || '';
});

siteLangBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  siteLangMenu.classList.toggle('hidden');
});

document.addEventListener('click', () => siteLangMenu.classList.add('hidden'));

siteLangMenu.querySelectorAll('.lang-opt').forEach((opt) => {
  opt.addEventListener('click', (e) => {
    e.stopPropagation();
    siteLangMenu.classList.add('hidden');
    applySiteLanguage(opt.dataset.lang);
  });
});

applySiteLanguage(currentLang);

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function showStep(step) {
  stepFormEl.classList.toggle('hidden', step !== 'form');
  stepPixEl.classList.toggle('hidden', step !== 'pix');
  stepApprovedEl.classList.toggle('hidden', step !== 'approved');
}

function showError(msg) {
  if (!msg) {
    checkoutErrorEl.classList.add('hidden');
    checkoutErrorEl.textContent = '';
    return;
  }
  checkoutErrorEl.textContent = msg;
  checkoutErrorEl.classList.remove('hidden');
}

function openCheckoutForPlan(plan) {
  stopPolling();
  const dict = SITE_I18N[currentLang];
  const info = dict.planDisplay[plan] || dict.planDisplay.monthly;
  selectedPlan = { plan, ...info };

  modalTitle.textContent = `${currentLang === 'en' ? 'Plan' : 'Plano'} ${info.label} — ${info.price}`;
  modalDesc.textContent = dict.modalDesc;
  payStripeBtn.textContent =
    currentLang === 'en'
      ? `Pay ${info.usd} · Card / Apple Pay (Stripe)`
      : `International · Card / Apple Pay (${info.usd})`;

  showError('');
  showStep('form');
  buyModal.classList.remove('hidden');
  setTimeout(() => buyerEmailInput?.focus(), 80);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showApprovedState(data) {
  stopPolling();
  const isEn = data.locale === 'en' || currentLang === 'en';
  currentApprovedLang = isEn ? 'en' : 'pt';

  modalTitle.textContent = `VideoCatcher Pro — ${data.planLabel || (isEn ? 'Active' : 'Ativo')}`;
  approvedBadgeEl.textContent = isEn ? '✓ Payment confirmed!' : '✓ Pagamento aprovado!';
  codeRevealLabelEl.textContent = isEn ? 'Your license key' : 'Seu código de assinatura';
  approvedCodeEl.textContent = data.code;
  copyApprovedCodeBtn.textContent = isEn ? 'Copy license key' : 'Copiar código';

  if (isEn) {
    const validityEn = data.isLifetime
      ? 'Lifetime (never expires)'
      : data.expiresAt
        ? `Valid until ${new Date(data.expiresAt).toLocaleDateString('en-US')}`
        : 'Active';

    approvedMetaEl.innerHTML = `
      Linked email: <strong>${escapeHtml(data.email || '')}</strong><br/>
      Validity: <strong>${escapeHtml(validityEn)}</strong><br/>
      ${
        data.emailSent
          ? '✓ We also sent a copy of this license key to your email.'
          : 'Please save this key safely using the button above.'
      }
    `;
    approvedStepsEl.innerHTML = `
      <strong>How to activate now:</strong><br/>
      1. Click the <strong>VideoCatcher</strong> icon in your browser.<br/>
      2. Go to <strong>Settings → Plan &amp; License</strong>.<br/>
      3. Enter your <strong>email + license key above</strong> and click <strong>Activate key</strong>.
    `;
  } else {
    const validade = data.isLifetime
      ? 'Vitalício (sem expiração)'
      : data.expiresAt
        ? `Válido até ${new Date(data.expiresAt).toLocaleDateString('pt-BR')}`
        : 'Ativo';

    approvedMetaEl.innerHTML = `
      E-mail vinculado: <strong>${escapeHtml(data.email || '')}</strong><br/>
      Validade: <strong>${escapeHtml(validade)}</strong><br/>
      ${
        data.emailSent
          ? '✓ Também enviamos uma cópia deste código para o seu e-mail.'
          : 'Guarde este código com cuidado (copie acima).'
      }
    `;
    approvedStepsEl.innerHTML = `
      <strong>Como ativar agora:</strong><br/>
      1. Clique no ícone do <strong>VideoCatcher</strong> no navegador.<br/>
      2. Vá em <strong>Ajustes → Plano &amp; Assinatura</strong>.<br/>
      3. Informe seu <strong>e-mail + código acima</strong> e clique em <strong>Ativar código</strong>.
    `;
  }

  showStep('approved');
  buyModal.classList.remove('hidden');
}

function startOrderPolling(orderId, token) {
  stopPolling();

  async function checkOnce() {
    try {
      const resp = await fetch(
        `${API_BASE}/api/checkout/status/${encodeURIComponent(orderId)}?token=${encodeURIComponent(token)}`
      );
      const data = await resp.json();
      if (!data.ok) return;

      if (data.status === 'approved' && data.code) {
        sessionStorage.removeItem('vc_pending_order');
        showApprovedState(data);
      } else if (data.status === 'rejected' || data.status === 'cancelled') {
        stopPolling();
        sessionStorage.removeItem('vc_pending_order');
        showStep('form');
        showError(
          currentLang === 'en'
            ? 'Payment was cancelled or declined. Please try again.'
            : 'O pagamento foi cancelado ou recusado. Você pode tentar novamente.'
        );
      }
    } catch {
      // retry on next interval
    }
  }

  checkOnce();
  pollTimer = setInterval(checkOnce, 3000);
}

function setCheckoutButtonsDisabled(disabled) {
  if (payPixBtn) payPixBtn.disabled = disabled;
  if (payCardBtn) payCardBtn.disabled = disabled;
  if (payStripeBtn) payStripeBtn.disabled = disabled;
}

async function handlePixCheckout() {
  const email = buyerEmailInput.value.trim();
  if (!email || !email.includes('@')) {
    showError(currentLang === 'en' ? 'Enter a valid email address.' : 'Digite um e-mail válido para continuar.');
    buyerEmailInput.focus();
    return;
  }
  showError('');
  setCheckoutButtonsDisabled(true);
  payPixBtn.textContent = currentLang === 'en' ? 'Generating Pix QR...' : 'Gerando QR Code Pix...';

  try {
    const resp = await fetch(`${API_BASE}/api/checkout/pix`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, plan: selectedPlan.plan }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) throw new Error(data.error || 'Erro ao gerar Pix.');

    pixWaitText.textContent = 'Aguardando pagamento Pix...';
    pixQrImg.parentElement.classList.remove('hidden');
    pixCopyInput.closest('.field').classList.remove('hidden');
    pixQrImg.src = data.qrCodeBase64 ? `data:image/png;base64,${data.qrCodeBase64}` : '';
    pixCopyInput.value = data.qrCode || '';
    sessionStorage.setItem('vc_pending_order', JSON.stringify({ orderId: data.orderId, token: data.accessToken }));
    showStep('pix');
    startOrderPolling(data.orderId, data.accessToken);
  } catch (err) {
    showError(err.message);
  } finally {
    setCheckoutButtonsDisabled(false);
    payPixBtn.textContent = SITE_I18N[currentLang].payPix;
  }
}

async function handleCardCheckout() {
  const email = buyerEmailInput.value.trim();
  if (!email || !email.includes('@')) {
    showError(currentLang === 'en' ? 'Enter a valid email address.' : 'Digite um e-mail válido para continuar.');
    buyerEmailInput.focus();
    return;
  }
  showError('');
  setCheckoutButtonsDisabled(true);
  payCardBtn.textContent = currentLang === 'en' ? 'Opening Mercado Pago...' : 'Abrindo Mercado Pago...';

  try {
    const resp = await fetch(`${API_BASE}/api/checkout/card`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, plan: selectedPlan.plan }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok || !data.checkoutUrl) throw new Error(data.error || 'Erro ao abrir checkout.');
    sessionStorage.setItem('vc_pending_order', JSON.stringify({ orderId: data.orderId, token: data.accessToken }));
    window.location.href = data.checkoutUrl;
  } catch (err) {
    showError(err.message);
    setCheckoutButtonsDisabled(false);
    payCardBtn.textContent = SITE_I18N[currentLang].payCard;
  }
}

async function handleStripeCheckout() {
  const email = buyerEmailInput.value.trim();
  if (!email || !email.includes('@')) {
    showError(currentLang === 'en' ? 'Please enter a valid email address.' : 'Digite um e-mail válido para continuar.');
    buyerEmailInput.focus();
    return;
  }
  showError('');
  setCheckoutButtonsDisabled(true);
  payStripeBtn.textContent = 'Opening Stripe Checkout...';

  try {
    const resp = await fetch(`${API_BASE}/api/checkout/stripe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, plan: selectedPlan.plan, locale: 'en' }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok || !data.checkoutUrl) throw new Error(data.error || 'Could not start Stripe Checkout.');
    sessionStorage.setItem('vc_pending_order', JSON.stringify({ orderId: data.orderId, token: data.accessToken }));
    window.location.href = data.checkoutUrl;
  } catch (err) {
    showError(err.message);
    setCheckoutButtonsDisabled(false);
    openCheckoutForPlan(selectedPlan.plan);
    showError(err.message);
  }
}

document.querySelectorAll('[data-buy]').forEach((btn) => {
  btn.addEventListener('click', () => openCheckoutForPlan(btn.dataset.buy));
});

payPixBtn?.addEventListener('click', handlePixCheckout);
payCardBtn?.addEventListener('click', handleCardCheckout);
payStripeBtn?.addEventListener('click', handleStripeCheckout);

copyPixBtn?.addEventListener('click', () => {
  if (!pixCopyInput.value) return;
  navigator.clipboard.writeText(pixCopyInput.value);
  copyPixBtn.textContent = 'Copiado!';
  setTimeout(() => (copyPixBtn.textContent = 'Copiar Pix'), 1500);
});

copyApprovedCodeBtn?.addEventListener('click', () => {
  navigator.clipboard.writeText(approvedCodeEl.textContent);
  copyApprovedCodeBtn.textContent = currentApprovedLang === 'en' ? 'Copied!' : 'Código copiado!';
  setTimeout(
    () => (copyApprovedCodeBtn.textContent = currentApprovedLang === 'en' ? 'Copy license key' : 'Copiar código'),
    1600
  );
});

function closeModal() {
  stopPolling();
  buyModal.classList.add('hidden');
}

closeModalBtn?.addEventListener('click', closeModal);
buyModal?.addEventListener('click', (e) => {
  if (e.target === buyModal) closeModal();
});

// Retorno automático da Stripe ou Mercado Pago Cartão (?order=...&token=...)
(() => {
  const qp = new URLSearchParams(window.location.search);
  const orderId = qp.get('order');
  const token = qp.get('token');
  const lang = qp.get('lang');
  if (orderId && token) {
    if (lang === 'en' || lang === 'pt') applySiteLanguage(lang);
    modalTitle.textContent = lang === 'en' ? 'Confirming your payment...' : 'Confirmando seu pagamento...';
    pixWaitText.textContent = lang === 'en' ? 'Confirming payment...' : 'Confirmando pagamento...';
    showStep('pix');
    pixQrImg.parentElement.classList.add('hidden');
    pixCopyInput.closest('.field').classList.add('hidden');
    buyModal.classList.remove('hidden');
    startOrderPolling(orderId, token);
    window.history.replaceState({}, '', window.location.pathname);
  }
})();
