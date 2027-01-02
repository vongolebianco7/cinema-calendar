/* Display preference only: movie records and backup keys are unchanged. */
(() => {
  'use strict';
  const key = 'cinelva-theme-v1';
  const sourceHref = document.currentScript?.src ? new URL('/en/credits#data-status', document.currentScript.src).href : 'credits.html#data-status';
  const globalSearchHref = document.currentScript?.src ? new URL('/js/cinelva-global-search.js?v=20270101-fold', document.currentScript.src).href : '';
  const fieldClearHref = document.currentScript?.src ? new URL('cinelva-field-clear.js?v=20270101b', document.currentScript.src).href : '';
  const filmMediumHref = document.currentScript?.src ? new URL('/js/cinelva-film-medium.js?v=20261204-director-features', document.currentScript.src).href : '';
  const feedbackHref = document.currentScript?.src ? new URL('/en/feedback', document.currentScript.src).href : 'feedback.html';
  const termsHref = document.currentScript?.src ? new URL('/terms', document.currentScript.src).href : 'terms.html';
  const specialsHref = document.currentScript?.src ? new URL('/en/specials', document.currentScript.src).href : 'specials.html';
  const analyticsHref = document.currentScript?.src ? new URL('/js/cinelva-analytics.js', document.currentScript.src).href : '';
  const root = document.documentElement;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  let preference = 'system';
  let select;
  const valid = value => value === 'light' || value === 'dark' ? value : 'system';
  try { preference = valid(localStorage.getItem(key)); } catch (_) { /* Private browsing. */ }
  function apply() {
    const theme = preference === 'system' ? (media.matches ? 'dark' : 'light') : preference;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    if (select) select.value = preference;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'dark' ? '#0a0c0f' : '#ffffff';
  }
  apply();
  media.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    preference = valid(event.newValue);
    apply();
  });
  // On Android the back gesture closes the open menu or day sheet instead of leaving the page.
  function closeOnBack(panel, close) {
    if (!panel || typeof window.CloseWatcher !== 'function') return;
    let watcher = null;
    new MutationObserver(() => {
      const open = panel.classList.contains('show');
      if (open && !watcher) { watcher = new CloseWatcher(); watcher.onclose = () => { watcher = null; if (panel.classList.contains('show')) close(); }; }
      else if (!open && watcher) { const old = watcher; watcher = null; old.onclose = null; old.destroy(); }
    }).observe(panel, { attributes: true, attributeFilter: ['class'] });
  }
  document.addEventListener('DOMContentLoaded', () => {
    closeOnBack(document.querySelector('.gDrawer'), () => document.getElementById('gDrawerClose')?.click());
    closeOnBack(document.getElementById('modal'), () => window.hideModal?.());
  });
  // Shows which page the drawer is on, and makes the group breaks easier to see.
  function markCurrentDrawerLink(host) {
    if (!host.matches?.('.gDrawer')) return;
    if (!document.getElementById('cinelvaDrawerCurrentStyle')) {
      const style = document.createElement('style');
      style.id = 'cinelvaDrawerCurrentStyle';
      style.textContent = '.gDrawer{overflow-y:auto;overscroll-behavior:contain}.gDrawer .gDrawerGroup{display:block;margin:24px 0 2px;padding:0 4px;border:0;background:none;color:#8a8a8a;font-size:12px;font-weight:700;letter-spacing:.06em}html[data-theme="dark"] .gDrawer .gDrawerGroup{background:none;color:#9a9a9a}.gDrawer .gDrawerHead+.gDrawerGroup{margin-top:0}.gDrawer a[aria-current="page"]{position:relative}.gDrawer a[aria-current="page"]::after{content:"";position:absolute;right:6px;top:50%;width:10px;height:10px;margin-top:-4px;border-radius:50%;background:rgba(0,0,0,.28)}html[data-theme="dark"] .gDrawer a[aria-current="page"]::after{background:rgba(255,255,255,.4)}';
      document.head.appendChild(style);
    }
    const norm = path => path.replace(/\.html$/, '').replace(/\/index$/, '').replace(/\/+$/, '');
    const here = norm(location.pathname);
    host.querySelectorAll('a[href]:not(.gBrand)').forEach(link => {
      let url; try { url = new URL(link.href); } catch (_) { return; }
      if (url.origin !== location.origin || url.hash) return;
      if (norm(url.pathname) === here) link.setAttribute('aria-current', 'page');
    });
  }
  /* EN / 日本語 switch: the same page in the other language, keeping the film or search in the address. */
  // Two overlapping cards; the solid one in front is the language you are reading now.
  const LANGUAGE_ICONS = {
    ja: '<svg viewBox="0 0 28 24" width="28" height="24" aria-hidden="true" focusable="false"><path d="M18.4 7.5H23a3.5 3.5 0 0 1 3.5 3.5v8a3.5 3.5 0 0 1-3.5 3.5h-9a3.5 3.5 0 0 1-3.5-3.5v-1.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path fill="currentColor" fill-rule="evenodd" d="M18.95 11 15.6 19.4h1.85l.7-1.9h3.3l.7 1.9H24L20.65 11zM19.8 12.9l1.1 3.1h-2.2z"/><path fill="currentColor" fill-rule="evenodd" d="M4.5 1H13a3.5 3.5 0 0 1 3.5 3.5V12a3.5 3.5 0 0 1-3.5 3.5H4.5A3.5 3.5 0 0 1 1 12V4.5A3.5 3.5 0 0 1 4.5 1zM11.63 6.15 10.18 5.81C10.16 5.98 10.12 6.28 10.07 6.52H9.85C9.27 6.52 8.65 6.6 8.08 6.74L8.16 5.65C9.63 5.59 11.22 5.45 12.39 5.23L12.38 3.85C11.07 4.16 9.78 4.31 8.33 4.37L8.45 3.72C8.49 3.54 8.54 3.32 8.61 3.09L7.06 3.05C7.07 3.25 7.05 3.54 7.04 3.77L6.97 4.41H6.49C5.76 4.41 4.71 4.31 4.3 4.24L4.33 5.63C4.89 5.65 5.82 5.7 6.44 5.7H6.82C6.78 6.19 6.74 6.69 6.72 7.2C5.05 7.99 3.78 9.59 3.78 11.12C3.78 12.33 4.52 12.85 5.39 12.85C6.02 12.85 6.66 12.66 7.24 12.38L7.4 12.87L8.77 12.45C8.67 12.16 8.58 11.86 8.49 11.57C9.4 10.81 10.35 9.56 11 7.94C11.82 8.26 12.24 8.89 12.24 9.61C12.24 10.78 11.31 11.95 9.01 12.2L9.79 13.45C12.73 13.01 13.72 11.37 13.72 9.68C13.72 8.3 12.8 7.21 11.42 6.76ZM9.67 7.74C9.27 8.7 8.74 9.42 8.16 10C8.08 9.41 8.03 8.76 8.03 8.04V8C8.49 7.86 9.04 7.75 9.67 7.74ZM6.93 11.01C6.5 11.26 6.07 11.4 5.74 11.4C5.36 11.4 5.19 11.2 5.19 10.81C5.19 10.13 5.79 9.23 6.68 8.62C6.7 9.44 6.8 10.27 6.93 11.01Z"/></svg>',
    en: '<svg viewBox="0 0 28 24" width="28" height="24" aria-hidden="true" focusable="false"><path d="M18.4 7.5H23a3.5 3.5 0 0 1 3.5 3.5v8a3.5 3.5 0 0 1-3.5 3.5h-9a3.5 3.5 0 0 1-3.5-3.5v-1.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path fill="currentColor" d="M21.78 13.86 20.58 13.58C20.57 13.73 20.53 13.97 20.49 14.17H20.31C19.83 14.17 19.32 14.24 18.84 14.35L18.91 13.45C20.12 13.4 21.45 13.28 22.41 13.1L22.4 11.96C21.32 12.22 20.25 12.35 19.05 12.39L19.15 11.85C19.19 11.7 19.23 11.53 19.29 11.33L18 11.3C18.01 11.47 17.99 11.7 17.98 11.89L17.93 12.42H17.53C16.93 12.42 16.06 12.35 15.72 12.29L15.75 13.43C16.21 13.45 16.98 13.49 17.49 13.49H17.81C17.77 13.89 17.74 14.31 17.72 14.73C16.34 15.38 15.29 16.7 15.29 17.98C15.29 18.97 15.9 19.41 16.62 19.41C17.15 19.41 17.67 19.25 18.15 19.01L18.28 19.42L19.41 19.07C19.34 18.83 19.26 18.59 19.19 18.34C19.94 17.72 20.73 16.68 21.26 15.34C21.94 15.61 22.28 16.13 22.28 16.72C22.28 17.69 21.52 18.66 19.61 18.86L20.26 19.9C22.69 19.54 23.51 18.18 23.51 16.78C23.51 15.64 22.75 14.74 21.6 14.37ZM20.16 15.18C19.83 15.97 19.4 16.57 18.91 17.05C18.84 16.56 18.8 16.02 18.8 15.42V15.39C19.19 15.27 19.64 15.19 20.16 15.18ZM17.9 17.88C17.54 18.09 17.19 18.2 16.91 18.2C16.59 18.2 16.46 18.04 16.46 17.72C16.46 17.16 16.95 16.41 17.69 15.91C17.71 16.59 17.79 17.27 17.9 17.88Z"/><path fill="currentColor" fill-rule="evenodd" d="M4.5 1H13a3.5 3.5 0 0 1 3.5 3.5V12a3.5 3.5 0 0 1-3.5 3.5H4.5A3.5 3.5 0 0 1 1 12V4.5A3.5 3.5 0 0 1 4.5 1zM7.7 3.6 4 12.7h2l.8-2.1h3.9l.8 2.1h2L9.8 3.6zM8.75 5.7 10.1 9H7.4z"/></svg>'
  };
  function mountLanguage() {
    const nav = document.querySelector('.gTop .gNav'), menu = nav?.querySelector('.gMenuBtn');
    if (!menu) return;
    const english = /^\/en(\/|$)/.test(location.pathname);
    if (!document.getElementById('cinelvaLanguageStyle')) {
      const style = document.createElement('style');
      style.id = 'cinelvaLanguageStyle';
      style.textContent = '.gTop .gLang{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;min-width:32px;min-height:44px;color:inherit;font-size:15px;font-weight:700;text-decoration:none;white-space:nowrap}.gTop .gLang:focus-visible{outline:2px solid currentColor;outline-offset:-4px;border-radius:8px}@media(max-width:599px){html body .gTop .gNav{gap:4px!important}.gTop .gSearch::placeholder{font-size:13px}.gTop .gLang{margin:0 -4px}html[lang="en"] .gTop .gLang{margin:0 -4px 0 4px}.gTop .gSearch{padding-right:0!important}.gTop .gSearchBtn{width:30px!important;min-width:30px!important}}@media(max-width:374px){.gTop .gSearch::placeholder{font-size:12px}}html body .gTop .gNav:not(:has(.gSearchForm)) .gLang{margin-left:auto}';
      document.head.appendChild(style);
    }
    let link = nav.querySelector('.gLang');
    if (!link) {
      link = document.createElement('a');
      link.className = 'gLang';
      link.lang = link.hreflang = english ? 'ja' : 'en';
      link.title = english ? 'View in Japanese' : 'View in English';
      link.innerHTML = LANGUAGE_ICONS[english ? 'en' : 'ja'];
      link.setAttribute('aria-label', english ? 'Japanese version' : 'English version');
      menu.before(link);
    }
    const update = () => { link.href = (english ? location.pathname.slice(3) || '/' : '/en' + location.pathname) + location.search + location.hash; };
    update();
    link.addEventListener('pointerdown', update); link.addEventListener('click', update);
  }
  function mount() {
    mountLanguage();
    if (analyticsHref && !window.CinelvaAnalytics) { const analyticsScript=document.createElement('script'); analyticsScript.src=analyticsHref; document.head.appendChild(analyticsScript); }
    if (fieldClearHref && document.querySelector('input')) { const clearScript = document.createElement('script'); clearScript.src = fieldClearHref; clearScript.async = false; document.head.appendChild(clearScript); }
    if (globalSearchHref && !window.CinelvaGlobalSearch && document.querySelector('.gSearchForm')) {
      if (!window.CinelvaFilmMedium) { const mediumScript=document.createElement('script');mediumScript.src=filmMediumHref;mediumScript.async=false;document.head.appendChild(mediumScript); }
      const searchScript = document.createElement('script');searchScript.src = globalSearchHref;searchScript.async = false;document.head.appendChild(searchScript);
    }
    const host = document.querySelector('.gDrawer') || document.querySelector('main');
    if (!host) return;
  if (host.matches?.('.gDrawer') && ![...host.querySelectorAll('a[href]')].some(link => link.href === specialsHref)) {
    const specialsLink = document.createElement('a');
    specialsLink.href = specialsHref;
    specialsLink.textContent = 'Quizzes';
    const experienceLink = [...host.querySelectorAll('a[href]')].find(link => /experience\.html$/.test(new URL(link.href).pathname));
    if (experienceLink) experienceLink.after(specialsLink);
    else host.append(specialsLink);
  }
    if (!document.body?.classList?.contains('feedbackPage') && ![...host.querySelectorAll('a[href]')].some(link => link.href === feedbackHref)) {
      const feedbackLink = document.createElement('a');
      feedbackLink.href = feedbackHref;
      feedbackLink.textContent = 'Feedback';
      host.append(feedbackLink);
    }
    if (![...host.querySelectorAll('a[href]')].some(link => link.href === termsHref)) {
      const termsLink = document.createElement('a');
      termsLink.href = termsHref;
      termsLink.textContent = 'Terms of use';
      host.append(termsLink);
    }
    const sourceLink = document.createElement('a');
    sourceLink.className = 'cinelvaSourcesLink'; sourceLink.href = sourceHref; sourceLink.textContent = 'Data sources';
    host.append(sourceLink);
    const label = document.createElement('label');
    label.className = 'cinelvaTheme';
    label.innerHTML = '<span>Theme</span><select aria-label="Theme"><option value="system">Match device</option><option value="light">Light</option><option value="dark">Dark</option></select>';
    host.append(label);
    markCurrentDrawerLink(host);
    select = label.querySelector('select');
    select.value = preference;
    apply(); // The theme-color meta tag may appear after this head script.
    select.addEventListener('change', () => {
      preference = valid(select.value);
      try {
        if (preference === 'system') localStorage.removeItem(key);
        else localStorage.setItem(key, preference);
      } catch (_) { /* The current page still honors the choice. */ }
      apply();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
