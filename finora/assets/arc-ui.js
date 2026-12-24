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

  // Toast helper
  function toast(message, type = 'default') {
    let stack = document.querySelector('.arc-toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'arc-toast-stack';
      document.body.appendChild(stack);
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

  window.ArcUI = {
    initTheme,
    applyTheme,
    toggleTheme,
    initDropdowns,
    closeAllDropdowns,
    toast,
    formatMoneyInput,
    parseMoney,
    initMoneyInputs,
  };

  initTheme();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initDropdowns();
      initMoneyInputs();
    });
  } else {
    initDropdowns();
    initMoneyInputs();
  }
})();
