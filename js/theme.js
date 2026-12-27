/* Display preference only: movie records and backup keys are unchanged. */
(() => {
  'use strict';
  const key = 'cinelva-theme-v1';
  const sourceHref = document.currentScript?.src ? new URL('../credits.html#data-status', document.currentScript.src).href : 'credits.html#data-status';
  const globalSearchHref = document.currentScript?.src ? new URL('cinelva-global-search.js?v=20261227-light', document.currentScript.src).href : '';
  const filmMediumHref = document.currentScript?.src ? new URL('cinelva-film-medium.js?v=20261204-director-features', document.currentScript.src).href : '';
  const feedbackHref = document.currentScript?.src ? new URL('../feedback.html', document.currentScript.src).href : 'feedback.html';
  const termsHref = document.currentScript?.src ? new URL('../terms.html', document.currentScript.src).href : 'terms.html';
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
    if (meta) meta.content = theme === 'dark' ? '#0a0c0f' : '#ffffff';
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
  // Two overlapping cards, A and あ: readable whichever language you read.
  const LANGUAGE_ICON = '<svg viewBox="0 0 28 24" width="28" height="24" aria-hidden="true" focusable="false"><rect x="10.5" y="7.5" width="16" height="15" rx="3.5" fill="none" stroke="currentColor" stroke-width="1.6"/><text x="18.6" y="19" text-anchor="middle" font-size="10.5" font-weight="700" fill="currentColor">&#12354;</text><rect x="1" y="1" width="15.5" height="14.5" rx="3.5" fill="currentColor"/><path d="M5 12.2 8.75 4.2l3.75 8M6.3 9.7h4.9" fill="none" stroke="var(--bg,var(--page,#fff))" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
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
      link.innerHTML = LANGUAGE_ICON;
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
    if (!document.body?.classList?.contains('feedbackPage') && ![...host.querySelectorAll('a[href]')].some(link => link.href === feedbackHref)) {
      const feedbackLink = document.createElement('a');
      feedbackLink.href = feedbackHref;
      feedbackLink.textContent = 'ご意見・ご要望';
      host.append(feedbackLink);
    }
    if (![...host.querySelectorAll('a[href]')].some(link => link.href === termsHref)) {
      const termsLink = document.createElement('a');
      termsLink.href = termsHref;
      termsLink.textContent = '利用規約';
      host.append(termsLink);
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
