/* ==========================================================================
   Arc UI Interactive Primitives for Finora
   - Gliding Highlight Dropdown Menus
   - Theme Manager (Light / Dark)
   - Toast Stack
   - Minimalist Brand SVG helper
   ========================================================================== */

(function () {
  const THEME_KEY = 'finora_theme';

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem(THEME_KEY, t);
    document.querySelectorAll('[data-theme-label]').forEach((el) => {
      el.textContent = t === 'dark' ? 'Tema escuro' : 'Tema claro';
    });
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) {
      applyTheme(saved);
    } else {
      applyTheme('light');
    }
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  }

  // Gliding Dropdown Menu controller (uiarc.dev style)
  function initDropdowns(root = document) {
    const dropdowns = root.querySelectorAll('.arc-dropdown');
    dropdowns.forEach((dd) => {
      if (dd.dataset.arcBound === '1') return;
      dd.dataset.arcBound = '1';

      const trigger = dd.querySelector('.arc-dropdown-trigger');
      const menu = dd.querySelector('.arc-dropdown-menu');
      if (!trigger || !menu) return;

      let highlight = menu.querySelector('.arc-dropdown-highlight');
      if (!highlight) {
        highlight = document.createElement('span');
        highlight.className = 'arc-dropdown-highlight';
        highlight.setAttribute('aria-hidden', 'true');
        menu.prepend(highlight);
      }

      const items = () => Array.from(menu.querySelectorAll('.arc-dropdown-item:not(:disabled)'));
      let hideTimer = null;

      function moveHighlight(item) {
        if (!item) return;
        clearTimeout(hideTimer);
        highlight.style.opacity = '1';
        highlight.style.transform = `translateY(${item.offsetTop}px)`;
        highlight.style.height = `${item.offsetHeight}px`;
        highlight.classList.toggle('is-danger', item.classList.contains('is-danger'));
      }

      function clearHighlight() {
        hideTimer = setTimeout(() => {
          highlight.style.opacity = '0';
        }, 70);
      }

      menu.addEventListener('pointermove', (e) => {
        const item = e.target.closest('.arc-dropdown-item:not(:disabled)');
        if (item && menu.contains(item)) {
          moveHighlight(item);
        }
      });

      menu.addEventListener('pointerleave', clearHighlight);

      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const wasOpen = dd.classList.contains('is-open');
        closeAllDropdowns();
        if (!wasOpen) {
          dd.classList.add('is-open');
          trigger.setAttribute('aria-expanded', 'true');
          highlight.style.opacity = '0';
        }
      });

      menu.addEventListener('click', (e) => {
        const item = e.target.closest('.arc-dropdown-item:not(:disabled)');
        if (item) {
          dd.classList.remove('is-open');
          trigger.setAttribute('aria-expanded', 'false');
        }
      });

      trigger.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
          if (!dd.classList.contains('is-open')) {
            e.preventDefault();
            closeAllDropdowns();
            dd.classList.add('is-open');
            trigger.setAttribute('aria-expanded', 'true');
            const first = items()[0];
            if (first) {
              first.focus();
              moveHighlight(first);
            }
          }
        }
      });

      menu.addEventListener('keydown', (e) => {
        const list = items();
        const idx = list.indexOf(document.activeElement);
        if (e.key === 'Escape') {
          e.preventDefault();
          dd.classList.remove('is-open');
          trigger.setAttribute('aria-expanded', 'false');
          trigger.focus();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          const next = list[(idx + 1) % list.length];
          if (next) {
            next.focus();
            moveHighlight(next);
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          const prev = list[(idx - 1 + list.length) % list.length];
          if (prev) {
            prev.focus();
            moveHighlight(prev);
          }
        }
      });
    });
  }

  function closeAllDropdowns() {
    document.querySelectorAll('.arc-dropdown.is-open').forEach((dd) => {
      dd.classList.remove('is-open');
      const trig = dd.querySelector('.arc-dropdown-trigger');
      if (trig) trig.setAttribute('aria-expanded', 'false');
    });
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.arc-dropdown')) {
      closeAllDropdowns();
    }
  });

  // Toast preferences & helper ('bottom-right' | 'top-right' | 'hidden')
  const TOAST_PREF_KEY = 'finora_toast_pref';

  function getToastPref() {
    try {
      const saved = localStorage.getItem(TOAST_PREF_KEY);
      if (saved === 'top-right' || saved === 'bottom-right' || saved === 'hidden') return saved;
    } catch (e) {}
    return 'bottom-right';
  }

  function setToastPref(pref) {
    const val = pref === 'top-right' || pref === 'hidden' ? pref : 'bottom-right';
    try {
      localStorage.setItem(TOAST_PREF_KEY, val);
    } catch (e) {}
    const stack = document.querySelector('.arc-toast-stack');
    if (stack) {
      if (val === 'hidden') {
        stack.remove();
      } else {
        stack.className = `arc-toast-stack ${val === 'top-right' ? 'pos-top-right' : 'pos-bottom-right'}`;
      }
    }
    return val;
  }

  function toast(message, type = 'default') {
    const pref = getToastPref();
    if (pref === 'hidden') return;

    let stack = document.querySelector('.arc-toast-stack');
    const posClass = pref === 'top-right' ? 'pos-top-right' : 'pos-bottom-right';
    if (!stack) {
      stack = document.createElement('div');
      stack.className = `arc-toast-stack ${posClass}`;
      document.body.appendChild(stack);
    } else {
      stack.className = `arc-toast-stack ${posClass}`;
    }
    const el = document.createElement('div');
    el.className = 'arc-toast';
    const dotColor =
      type === 'success'
        ? 'var(--success)'
        : type === 'danger'
        ? 'var(--danger)'
        : type === 'warning'
        ? 'var(--warning)'
        : 'var(--foreground)';
    el.innerHTML = `<span style="width:8px;height:8px;border-radius:50%;background:${dotColor};flex-shrink:0"></span><span>${message}</span>`;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  // Live BRL Currency Input Mask (R$ 1.234,56)
  function formatMoneyInput(num) {
    const val = Number(num) || 0;
    return (
      'R$ ' +
      val.toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  }

  function parseMoney(raw) {
    if (typeof raw === 'number') return raw;
    const str = String(raw || '').trim();
    if (!str) return 0;
    // If formatted with comma as decimal separator (Brazilian format)
    if (str.includes(',')) {
      const cleaned = str.replace(/[^\d,-]/g, '').replace(',', '.');
      const n = parseFloat(cleaned);
      return isNaN(n) ? 0 : n;
    }
    const cleaned = str.replace(/[^\d.-]/g, '');
    const n = parseFloat(cleaned);
    return isNaN(n) ? 0 : n;
  }

  function maskMoneyFromDigits(str) {
    const digits = String(str || '').replace(/\D/g, '');
    if (!digits) return '';
    const cents = parseInt(digits, 10);
    return formatMoneyInput(cents / 100);
  }

  function initMoneyInputs(root = document) {
    root.querySelectorAll('.arc-money').forEach((input) => {
      if (input.dataset.moneyBound === '1') return;
      input.dataset.moneyBound = '1';

      // Format initial value if numeric
      if (input.value !== '' && !input.value.startsWith('R$')) {
        const initNum = parseMoney(input.value);
        input.value = initNum > 0 ? formatMoneyInput(initNum) : input.value === '0' ? formatMoneyInput(0) : '';
      }

      let isFormatting = false;
      input.addEventListener('input', (e) => {
        if (isFormatting || e.isComposing) return;
        const masked = maskMoneyFromDigits(input.value);
        if (masked !== input.value) {
          isFormatting = true;
          input.value = masked;
          isFormatting = false;
        }
        input.dispatchEvent(new Event('moneychange', { bubbles: true }));
      });

      input.addEventListener('paste', (e) => {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData).getData('text');
        const num = parseMoney(text);
        input.value = formatMoneyInput(num);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });

      input.addEventListener('focus', () => {
        setTimeout(() => {
          const len = input.value.length;
          input.setSelectionRange(len, len);
        }, 0);
      });
    });
  }

  // =========================================================================
  // Spring-Physics Interactive Packed Bubbles (inspired by @divan_raj)
  // =========================================================================
  function mountBubbleCluster(container, items, opts = {}) {
    if (!container) return;
    if (container._bubbleRaf) cancelAnimationFrame(container._bubbleRaf);
    container.innerHTML = '';

    const valid = (items || []).filter((it) => it && (it.value > 0 || it.alwaysShow));
    if (valid.length === 0) {
      container.innerHTML = `<div class="bubble-empty">${opts.emptyText || 'Adicione registros para visualizar as bolhas interativas.'}</div>`;
      return;
    }

    const rect = container.getBoundingClientRect();
    const W = Math.max(240, rect.width || container.clientWidth || 340);
    const H = opts.height || 230;
    container.style.height = `${H}px`;

    const maxVal = Math.max(...valid.map((v) => Number(v.value) || 1), 1);
    const minR = opts.minR || 46;
    const maxR = opts.maxR || Math.min(68, Math.floor(H * 0.34));

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const palette = isDark
      ? [
          { bg: '#27272a', fg: '#f4f4f5' }, // charcoal
          { bg: '#1e293b', fg: '#e2e8f0' }, // deep slate
          { bg: '#3f3f46', fg: '#fafafa' }, // zinc
          { bg: '#1c2b24', fg: '#d1fae5' }, // dark emerald tint
          { bg: '#18181b', fg: '#e4e4e7' }, // obsidian
        ]
      : [
          { bg: '#18181b', fg: '#fafafa' }, // finora ink
          { bg: '#e4e4e7', fg: '#18181b' }, // soft zinc
          { bg: '#d4d4d8', fg: '#18181b' }, // mineral gray
          { bg: '#3f3f46', fg: '#fafafa' }, // graphite
          { bg: '#f4f4f5', fg: '#18181b' }, // pearl surface
        ];

    const cx = W / 2;
    const cy = H / 2;
    const nodes = valid.map((it, i) => {
      const ratio = Math.sqrt((Number(it.value) || 1) / maxVal);
      const r = Math.round(minR + (maxR - minR) * ratio);
      const angle = (i / valid.length) * Math.PI * 2 - Math.PI / 4;
      const spread = valid.length === 1 ? 0 : Math.min(W, H) * 0.24;
      const tone = it.bg ? { bg: it.bg, fg: it.fg || '#ffffff' } : palette[i % palette.length];

      const el = document.createElement('div');
      el.className = 'physics-bubble';
      el.title = `${it.label}: ${it.displayValue ?? it.value}`;
      el.style.width = `${r * 2}px`;
      el.style.height = `${r * 2}px`;
      el.style.background = tone.bg;
      el.style.color = tone.fg;
      el.innerHTML = `
        <span class="pb-val tabular">${it.displayValue ?? it.value}</span>
        <span class="pb-lbl">${it.label}</span>
      `;
      container.appendChild(el);

      return {
        el,
        r,
        x: cx + Math.cos(angle) * spread,
        y: cy + Math.sin(angle) * spread,
        vx: 0,
        vy: 0,
        scale: 1,
      };
    });

    // Initial relaxation iterations so bubbles start neatly packed
    for (let step = 0; step < 40; step++) {
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        a.x += (cx - a.x) * 0.06;
        a.y += (cy - a.y) * 0.06;
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = b.x - a.x || 0.1;
          const dy = b.y - a.y || 0.1;
          const dist = Math.hypot(dx, dy) || 0.1;
          const minDist = a.r + b.r + 6;
          if (dist < minDist) {
            const push = (minDist - dist) * 0.5;
            const nx = dx / dist;
            const ny = dy / dist;
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;
          }
        }
        a.x = Math.max(a.r + 6, Math.min(W - a.r - 6, a.x));
        a.y = Math.max(a.r + 6, Math.min(H - a.r - 6, a.y));
      }
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let pointer = { active: false, x: -999, y: -999 };
    let hoveredIdx = -1;

    container.onpointermove = (e) => {
      const r = container.getBoundingClientRect();
      pointer = { active: true, x: e.clientX - r.left, y: e.clientY - r.top };
      hoveredIdx = -1;
      nodes.forEach((n, idx) => {
        if (Math.hypot(pointer.x - n.x, pointer.y - n.y) <= n.r + 4) {
          hoveredIdx = idx;
        }
      });
    };

    container.onpointerleave = () => {
      pointer.active = false;
      hoveredIdx = -1;
    };

    function renderNodes() {
      nodes.forEach((n, idx) => {
        const isHov = idx === hoveredIdx;
        n.el.style.zIndex = isHov ? '10' : '1';
        n.el.style.transform = `translate3d(${(n.x - n.r).toFixed(2)}px, ${(n.y - n.r).toFixed(2)}px, 0) scale(${n.scale.toFixed(3)})`;
      });
    }

    if (reducedMotion) {
      renderNodes();
      return;
    }

    function tick() {
      if (!document.body.contains(container)) return;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const isHov = i === hoveredIdx;
        const targetScale = isHov ? 1.09 : 1;
        a.scale += (targetScale - a.scale) * 0.16;

        // Gentle pull to center
        a.vx += (cx - a.x) * 0.012;
        a.vy += (cy - a.y) * 0.012;

        // Cursor proximity nudge for non-hovered neighbors
        if (pointer.active && !isHov) {
          const dx = a.x - pointer.x;
          const dy = a.y - pointer.y;
          const d = Math.hypot(dx, dy) || 1;
          const influence = a.r + 74;
          if (d < influence) {
            const force = ((influence - d) / influence) * 1.45;
            a.vx += (dx / d) * force;
            a.vy += (dy / d) * force;
          }
        }
      }

      // Pairwise collision avoidance
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const dx = b.x - a.x || 0.1;
          const dy = b.y - a.y || 0.1;
          const dist = Math.hypot(dx, dy) || 0.1;
          const minDist = a.r * a.scale + b.r * b.scale + 6;
          if (dist < minDist) {
            const overlap = (minDist - dist) * 0.18;
            const nx = dx / dist;
            const ny = dy / dist;
            a.vx -= nx * overlap;
            a.vy -= ny * overlap;
            b.vx += nx * overlap;
            b.vy += ny * overlap;
          }
        }
      }

      // Integrate & clamp within container bounds
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        a.vx *= 0.82;
        a.vy *= 0.82;
        a.x += a.vx;
        a.y += a.vy;
        const pad = a.r * a.scale + 6;
        if (a.x < pad) { a.x = pad; a.vx *= -0.4; }
        if (a.x > W - pad) { a.x = W - pad; a.vx *= -0.4; }
        if (a.y < pad) { a.y = pad; a.vy *= -0.4; }
        if (a.y > H - pad) { a.y = H - pad; a.vy *= -0.4; }
      }

      renderNodes();
      container._bubbleRaf = requestAnimationFrame(tick);
    }

    renderNodes();
    container._bubbleRaf = requestAnimationFrame(tick);
  }

  // FLIP Layout Morph Helper (for smooth Table <-> Cards transitions)
  function flipLayout(container, selector, mutateFn) {
    if (!container) {
      mutateFn();
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const firstRects = new Map();
    if (!reduced) {
      container.querySelectorAll(selector).forEach((el) => {
        if (el.dataset.flipId) {
          firstRects.set(el.dataset.flipId, el.getBoundingClientRect());
        }
      });
    }

    mutateFn();

    if (reduced || firstRects.size === 0) return;

    container.querySelectorAll(selector).forEach((el) => {
      const id = el.dataset.flipId;
      const first = firstRects.get(id);
      if (!first) return;
      const last = el.getBoundingClientRect();
      const dx = first.left - last.left;
      const dy = first.top - last.top;
      const sx = first.width / (last.width || 1);
      const sy = first.height / (last.height || 1);
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.02 && Math.abs(sy - 1) < 0.02) return;

      el.style.transition = 'none';
      el.style.transformOrigin = 'top left';
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
      el.getBoundingClientRect();
      el.style.transition = 'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1)';
      el.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';
    });
  }

  // Minimalist Finora Date Picker for all input[type="date"]
  let activeDpEl = null;
  let activeDpInput = null;
  let dpViewYear = new Date().getFullYear();
  let dpViewMonth = new Date().getMonth();
  const DP_MONTHS = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ];

  function closeDatePicker() {
    if (activeDpEl) {
      activeDpEl.remove();
      activeDpEl = null;
    }
    activeDpInput = null;
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function renderDatePicker() {
    if (!activeDpEl || !activeDpInput) return;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    const selectedStr = /^\d{4}-\d{2}-\d{2}$/.test(activeDpInput.value) ? activeDpInput.value : '';

    const firstDay = new Date(dpViewYear, dpViewMonth, 1).getDay();
    const daysInMonth = new Date(dpViewYear, dpViewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(dpViewYear, dpViewMonth, 0).getDate();

    const cells = [];
    for (let i = firstDay - 1; i >= 0; i -= 1) {
      const d = prevMonthDays - i;
      const dt = new Date(dpViewYear, dpViewMonth - 1, d);
      const iso = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
      cells.push(`<button type="button" class="finora-dp-day is-out" data-dp-iso="${iso}">${d}</button>`);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${dpViewYear}-${pad2(dpViewMonth + 1)}-${pad2(d)}`;
      const cls = [
        'finora-dp-day',
        iso === todayStr ? 'is-today' : '',
        iso === selectedStr ? 'is-selected' : '',
      ].filter(Boolean).join(' ');
      cells.push(`<button type="button" class="${cls}" data-dp-iso="${iso}">${d}</button>`);
    }
    const rem = (7 - (cells.length % 7)) % 7;
    for (let d = 1; d <= rem; d += 1) {
      const dt = new Date(dpViewYear, dpViewMonth + 1, d);
      const iso = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
      cells.push(`<button type="button" class="finora-dp-day is-out" data-dp-iso="${iso}">${d}</button>`);
    }

    activeDpEl.innerHTML = `
      <div class="finora-dp-head">
        <button type="button" class="finora-dp-nav" data-dp-shift="-1" aria-label="Mês anterior">‹</button>
        <div class="finora-dp-title">${DP_MONTHS[dpViewMonth]} ${dpViewYear}</div>
        <button type="button" class="finora-dp-nav" data-dp-shift="1" aria-label="Próximo mês">›</button>
      </div>
      <div class="finora-dp-weekdays">
        <span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span>
      </div>
      <div class="finora-dp-grid">${cells.join('')}</div>
      <div class="finora-dp-foot">
        <button type="button" class="finora-dp-foot-btn" data-dp-today>Hoje</button>
        <button type="button" class="finora-dp-foot-btn" data-dp-close>Fechar</button>
      </div>
    `;
  }

  function openDatePickerFor(input) {
    if (!input || input.disabled || input.readOnly) return;
    if (activeDpInput === input && activeDpEl) return;
    closeDatePicker();
    activeDpInput = input;

    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(input.value || ''));
    if (m) {
      dpViewYear = parseInt(m[1], 10);
      dpViewMonth = parseInt(m[2], 10) - 1;
    } else {
      const now = new Date();
      dpViewYear = now.getFullYear();
      dpViewMonth = now.getMonth();
    }

    activeDpEl = document.createElement('div');
    activeDpEl.className = 'finora-dp';
    activeDpEl.setAttribute('role', 'dialog');
    activeDpEl.setAttribute('aria-label', 'Selecionar data');
    document.body.appendChild(activeDpEl);
    renderDatePicker();

    const rect = input.getBoundingClientRect();
    const dpW = 276;
    const dpH = activeDpEl.offsetHeight || 310;
    let left = rect.left;
    if (left + dpW > window.innerWidth - 10) left = Math.max(10, window.innerWidth - dpW - 10);
    let top = rect.bottom + 6;
    if (top + dpH > window.innerHeight - 10) top = Math.max(10, rect.top - dpH - 6);
    activeDpEl.style.left = `${Math.round(left)}px`;
    activeDpEl.style.top = `${Math.round(top)}px`;

    activeDpEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const shiftBtn = ev.target.closest('[data-dp-shift]');
      if (shiftBtn) {
        dpViewMonth += parseInt(shiftBtn.dataset.dpShift, 10);
        if (dpViewMonth < 0) {
          dpViewMonth = 11;
          dpViewYear -= 1;
        } else if (dpViewMonth > 11) {
          dpViewMonth = 0;
          dpViewYear += 1;
        }
        renderDatePicker();
        return;
      }
      const dayBtn = ev.target.closest('[data-dp-iso]');
      if (dayBtn && activeDpInput) {
        activeDpInput.value = dayBtn.dataset.dpIso;
        activeDpInput.dispatchEvent(new Event('input', { bubbles: true }));
        activeDpInput.dispatchEvent(new Event('change', { bubbles: true }));
        closeDatePicker();
        return;
      }
      if (ev.target.closest('[data-dp-today]') && activeDpInput) {
        const now = new Date();
        activeDpInput.value = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
        activeDpInput.dispatchEvent(new Event('input', { bubbles: true }));
        activeDpInput.dispatchEvent(new Event('change', { bubbles: true }));
        closeDatePicker();
        return;
      }
      if (ev.target.closest('[data-dp-close]')) {
        closeDatePicker();
      }
    });
  }

  let datePickersBound = false;
  function initDatePickers() {
    if (datePickersBound) return;
    datePickersBound = true;
    document.addEventListener('click', (e) => {
      const dateInput = e.target.closest('input[type="date"]');
      if (dateInput) {
        e.preventDefault();
        openDatePickerFor(dateInput);
        return;
      }
      if (activeDpEl && !e.target.closest('.finora-dp')) {
        closeDatePicker();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && activeDpEl) closeDatePicker();
    });
    window.addEventListener('resize', closeDatePicker);
  }

  const BTN_LOADING_KEY = 'finora_btn_loading_effect';
  function getBtnLoadingPref() {
    try {
      const v = localStorage.getItem(BTN_LOADING_KEY);
      return v === null ? true : v !== '0';
    } catch (_) {
      return true;
    }
  }
  function setBtnLoadingPref(enabled) {
    const on = enabled !== false;
    try { localStorage.setItem(BTN_LOADING_KEY, on ? '1' : '0'); } catch (_) {}
    document.documentElement.classList.toggle('finora-no-btn-loading', !on);
    return on;
  }
  async function withBtnLoading(btn, loadingText, asyncFn) {
    if (!btn || btn.classList.contains('btn-loading')) {
      return typeof asyncFn === 'function' ? await asyncFn() : undefined;
    }
    const originalHtml = btn.innerHTML;
    const wasDisabled = btn.disabled;
    btn.disabled = true;
    btn.classList.add('btn-loading');
    btn.innerHTML = `<span>${loadingText || 'Processando...'}</span>`;
    try {
      return await asyncFn();
    } finally {
      btn.classList.remove('btn-loading');
      btn.innerHTML = originalHtml;
      btn.disabled = wasDisabled;
    }
  }

  window.ArcUI = {
    initTheme,
    applyTheme,
    toggleTheme,
    initDropdowns,
    closeAllDropdowns,
    toast,
    getToastPref,
    setToastPref,
    getBtnLoadingPref,
    setBtnLoadingPref,
    withBtnLoading,
    formatMoneyInput,
    parseMoney,
    initMoneyInputs,
    initDatePickers,
    mountBubbleCluster,
    flipLayout,
  };
  window.withBtnLoading = withBtnLoading;

  initTheme();
  setBtnLoadingPref(getBtnLoadingPref());
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initDropdowns();
      initMoneyInputs();
      initDatePickers();
    });
  } else {
    initDropdowns();
    initMoneyInputs();
    initDatePickers();
  }
})();
