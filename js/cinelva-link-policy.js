// Link policy for third-party sites whose terms forbid linking without permission.
// Links to these domains are shown as plain text (the URL stays readable) instead of
// clickable anchors. Remove a domain from the list once permission is granted.
(function () {
  'use strict';
  var NO_LINK_DOMAINS = ['aeoncinema.com'];
  var BASE = typeof location !== 'undefined' ? location.href : 'https://cinelva.app/';

  function isRestricted(href) {
    if (!href) return false;
    var host;
    try { host = new URL(href, BASE).hostname.toLowerCase(); } catch (e) { return false; }
    for (var i = 0; i < NO_LINK_DOMAINS.length; i++) {
      var d = NO_LINK_DOMAINS[i];
      if (host === d || host.slice(-(d.length + 1)) === '.' + d) return true;
    }
    return false;
  }

  function unlink(a) {
    if (!a || a.dataset.cinelvaUnlinked) return;
    var href = a.getAttribute('href');
    if (!isRestricted(href)) return;
    var span = document.createElement('span');
    span.className = (a.className ? a.className + ' ' : '') + 'cinelvaUnlinked';
    span.dataset.cinelvaUnlinked = '1';
    span.dataset.sourceUrl = new URL(href, BASE).href;
    var label = (a.textContent || '').trim();
    span.textContent = label && label !== span.dataset.sourceUrl ? label + '（' + span.dataset.sourceUrl + '）' : span.dataset.sourceUrl;
    a.replaceWith(span);
  }

  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.tagName === 'A') unlink(root);
    var anchors = root.querySelectorAll('a[href]');
    for (var i = 0; i < anchors.length; i++) unlink(anchors[i]);
  }

  function start() {
    var style = document.createElement('style');
    style.textContent = '.cinelvaUnlinked{overflow-wrap:anywhere;cursor:text}';
    document.head.appendChild(style);
    // Block clicks that slip through before the observer runs.
    document.addEventListener('click', function (event) {
      var a = event.target && event.target.closest ? event.target.closest('a[href]') : null;
      if (a && isRestricted(a.getAttribute('href'))) { event.preventDefault(); unlink(a); }
    }, true);
    scan(document.body);
    new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var added = records[i].addedNodes;
        for (var j = 0; j < added.length; j++) if (added[j].nodeType === 1) scan(added[j]);
      }
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { isRestricted: isRestricted, NO_LINK_DOMAINS: NO_LINK_DOMAINS };
  if (typeof document === 'undefined') return;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
