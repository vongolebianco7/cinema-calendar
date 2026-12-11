/* Display preference only: movie records and backup keys are unchanged. */
(() => {
  'use strict';
  const key = 'cinelva-theme-v1';
  const sourceHref = document.currentScript?.src ? new URL('../credits.html#data-status', document.currentScript.src).href : 'credits.html#data-status';
  const globalSearchHref = document.currentScript?.src ? new URL('cinelva-global-search.js?v=20261211-noself', document.currentScript.src).href : '';
  const filmMediumHref = document.currentScript?.src ? new URL('cinelva-film-medium.js?v=20261204-director-features', document.currentScript.src).href : '';
  const feedbackHref = document.currentScript?.src ? new URL('../feedback.html', document.currentScript.src).href : 'feedback.html';
  const specialsHref = document.currentScript?.src ? new URL('../specials.html', document.currentScript.src).href : 'specials.html';
  const analyticsHref = document.currentScript?.src ? new URL('cinelva-analytics.js', document.currentScript.src).href : '';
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
    if (meta) meta.content = theme === 'dark' ? '#0a0c0f' : '#f8f6f1';
  }
  apply();
  media.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    preference = valid(event.newValue);
    apply();
  });
  // Shows which page the drawer is on, and makes the group breaks easier to see.
  function markCurrentDrawerLink(host) {
    if (!host.matches?.('.gDrawer')) return;
    if (!document.getElementById('cinelvaDrawerCurrentStyle')) {
      const style = document.createElement('style');
      style.id = 'cinelvaDrawerCurrentStyle';
      style.textContent = '.gDrawer{overflow-y:auto;overscroll-behavior:contain}.gDrawer .gDrawerGroup{display:table;margin:22px 0 2px;padding:3px 12px;border:0;border-radius:999px;background:rgba(184,147,79,.2);color:#6b4d0c;font-size:12px;font-weight:800;letter-spacing:.08em}html[data-theme="dark"] .gDrawer .gDrawerGroup{background:rgba(215,173,62,.2);color:#e8cd7a}.gDrawer .gDrawerHead+.gDrawerGroup{margin-top:0}.gDrawer a[aria-current="page"]{position:relative}.gDrawer a[aria-current="page"]::after{content:"";position:absolute;right:6px;top:50%;width:10px;height:10px;margin-top:-5px;border-radius:50%;background:rgba(184,147,79,.55)}html[data-theme="dark"] .gDrawer a[aria-current="page"]::after{background:rgba(232,205,122,.6)}';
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
  function mount() {
    if (analyticsHref && !window.CinelvaAnalytics) { const analyticsScript=document.createElement('script'); analyticsScript.src=analyticsHref; document.head.appendChild(analyticsScript); }
    if (globalSearchHref && !window.CinelvaGlobalSearch && document.querySelector('.gSearchForm')) {
      if (!window.CinelvaFilmMedium) { const mediumScript=document.createElement('script');mediumScript.src=filmMediumHref;mediumScript.async=false;document.head.appendChild(mediumScript); }
      const searchScript = document.createElement('script');searchScript.src = globalSearchHref;searchScript.async = false;document.head.appendChild(searchScript);
    }
    const host = document.querySelector('.gDrawer') || document.querySelector('main');
    if (!host) return;
  if (host.matches?.('.gDrawer') && ![...host.querySelectorAll('a[href]')].some(link => link.href === specialsHref)) {
    const specialsLink = document.createElement('a');
    specialsLink.href = specialsHref;
    specialsLink.textContent = 'クイズ・診断';
    const experienceLink = [...host.querySelectorAll('a[href]')].find(link => /experience\.html$/.test(new URL(link.href).pathname));
    if (experienceLink) experienceLink.after(specialsLink);
    else host.append(specialsLink);
  }
    if (![...host.querySelectorAll('a[href]')].some(link => link.href === feedbackHref)) {
      const feedbackLink = document.createElement('a');
      feedbackLink.href = feedbackHref;
      feedbackLink.textContent = 'ご意見・ご要望';
      host.append(feedbackLink);
    }
    const sourceLink = document.createElement('a');
    sourceLink.className = 'cinelvaSourcesLink'; sourceLink.href = sourceHref; sourceLink.textContent = '情報源と収録日時';
    host.append(sourceLink);
    const label = document.createElement('label');
    label.className = 'cinelvaTheme';
    label.innerHTML = '<span>表示テーマ</span><select aria-label="表示テーマ"><option value="system">端末に合わせる</option><option value="light">ライト</option><option value="dark">ダーク</option></select>';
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
