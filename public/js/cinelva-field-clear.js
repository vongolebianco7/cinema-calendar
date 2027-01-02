/* One way to empty any text field: a small × at its right end, shown while something is written.
   The button lies over the field without taking part in the layout, so no page needs room for it. */
(() => {
  'use strict';
  const FIELDS = 'input:not([type]),input[type="search"],input[type="text"],input[type="email"],input[type="url"]';
  // The map has its own; the honeypot, pickers and read-only fields are not for writing.
  const SKIP = '#mapQuery,[tabindex="-1"],[readonly],[data-no-clear]';
  const label = document.documentElement.lang === 'en' ? 'Clear' : '入力を消す';
  const made = new WeakMap();
  const style = document.createElement('style');
  style.textContent = '.fieldClear{all:unset;box-sizing:border-box;background:none!important;border:0!important;box-shadow:none!important;min-height:0!important;min-width:0!important;padding:0!important;margin:0!important;position:absolute;z-index:2;display:grid;place-items:center;width:40px;cursor:pointer;color:inherit;opacity:.6;-webkit-tap-highlight-color:transparent}.fieldClear[hidden]{display:none}.fieldClear:focus-visible{outline:2px solid currentColor;outline-offset:-4px;border-radius:12px}.fieldClear svg{width:16px;height:16px}input[data-clear]::-webkit-search-cancel-button{display:none;-webkit-appearance:none}input[data-clear="on"]{padding-right:40px!important}';
  document.head.append(style);
  function place(input, button) {
    const on = !!input.value && !input.disabled && input.offsetParent !== null;
    if (button.hidden === on) { button.hidden = !on; input.dataset.clear = on ? 'on' : ''; }
    if (!on) return;
    // Both are measured from the same ancestor, which the button is positioned against.
    // While a screen turns the place may be out of date for a moment: never beyond the edge.
    button.style.left = `min(${input.offsetLeft + input.offsetWidth - 40}px, calc(100% - 40px))`; button.style.top = `${input.offsetTop}px`; button.style.height = `${input.offsetHeight}px`;
  }
  function attach(input) {
    if (made.has(input) || !input.matches(FIELDS) || input.matches(SKIP) || !input.parentNode) return;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'fieldClear'; button.hidden = true; button.setAttribute('aria-label', label);
    button.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
    // The field keeps its focus, and with it the keyboard.
    button.addEventListener('pointerdown', e => e.preventDefault());
    button.addEventListener('mousedown', e => e.preventDefault());
    button.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
      place(input, button); input.focus();
    });
    input.after(button); made.set(input, button); input.dataset.clear = '';
    const again = () => place(input, button);
    input.addEventListener('input', again); input.addEventListener('change', again); input.addEventListener('focus', again);
    if (window.ResizeObserver) new ResizeObserver(again).observe(input);
    again();
  }
  const scan = () => document.querySelectorAll(FIELDS).forEach(attach);
  const settle = () => document.querySelectorAll('input[data-clear]').forEach(input => { const button = made.get(input); if (button) place(input, button); });
  function start() {
    scan();
    // Fields that are made later, and text that a page writes itself (a search opened from a link).
    document.addEventListener('focusin', e => { if (e.target.matches?.(FIELDS)) attach(e.target); settle(); });
    window.addEventListener('resize', settle); window.addEventListener('load', () => { scan(); settle(); });
    document.addEventListener('click', () => setTimeout(settle, 0)); setTimeout(() => { scan(); settle(); }, 1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
