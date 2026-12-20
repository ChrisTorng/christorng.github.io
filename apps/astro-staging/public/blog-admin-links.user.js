// ==UserScript==
// @name         ChrisTorng Blog 管理連結
// @namespace    https://christorng.idv.tw/
// @version      1.1.2
// @description  不改變公開頁排版的浮動管理連結；登入與權限仍由網站驗證。
// @match        https://christorng.idv.tw/*
// @match        https://blog-staging.christorng.idv.tw/*
// @updateURL    https://raw.githubusercontent.com/ChrisTorng/christorng.github.io/integration/apps/astro-staging/public/blog-admin-links.user.js
// @downloadURL  https://raw.githubusercontent.com/ChrisTorng/christorng.github.io/integration/apps/astro-staging/public/blog-admin-links.user.js
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

// BEGIN TM SCRIPT VERSION REGISTRY
;(function register(record) {
    try {
        document.addEventListener('tm-webdiag:versions:request:v1', event => {
            if (typeof event.detail !== 'string' || !/^[a-zA-Z0-9-]{8,100}$/.test(event.detail)) return;
            document.dispatchEvent(new CustomEvent('tm-webdiag:versions:response:v1', {
                detail: JSON.stringify({ request: event.detail, ...record })
            }));
        });
    } catch (_) { /* Diagnostics must never prevent the script from running. */ }
})({"name":"ChrisTorng Blog 管理連結","version":"1.1.2","namespace":"https://christorng.idv.tw/","bundledIn":null});
// END TM SCRIPT VERSION REGISTRY

(() => {
  'use strict';
  const production = 'https://christorng.idv.tw';
  const origin = window.location.origin;
  const staging = origin === 'https://blog-staging.christorng.idv.tw';
  if ((!staging && origin !== production) || window.top !== window.self) return;

  const target = 'ChrisTorngBlogAdmin';
  const storageKey = 'blog-admin-links:hidden:v1';
  const entrySelector = '[data-blog-entry][data-kind][data-id][data-slug][data-staged]';
  const noteEditor = '/notes/editor/';
  const bookmarkAdmin = '/bookmarks/admin/';
  const authorLinks = [
    ['Blog 後台總覽', bookmarkAdmin + 'hub/'],
    ['書籤管理', bookmarkAdmin],
    ['快速處理', bookmarkAdmin + 'quick/'],
    ['摘要修復', bookmarkAdmin + 'repair/'],
    ['分流', bookmarkAdmin + 'triage/'],
    ['隨筆編輯', noteEditor],
    ['文章郵件管理', noteEditor + 'newsletter/'],
    ['草稿預覽', '/drafts/']
  ];
  let hidden = false;
  try { hidden = window.localStorage.getItem(storageKey) === '1'; } catch {}

  function scope(pathname) {
    const p = pathname.replace(/\/$/, '') || '/';
    if (/\.(?:xml|json|txt)$/i.test(p)) return null;
    if (/^\/(?:notes|bookmarks)(?:\/|$)/.test(p)) {
      const [, kind, ...segments] = p.split('/');
      if (segments.some(segment => /^(?:admin|editor|api)$/i.test(segment))) return null;
      return [kind];
    }
    if (p === '/' || /^\/(?:tags\/[^/]+(?:\/page\/[1-9]\d*)?|page\/[1-9]\d*)$/.test(p)) return ['notes', 'bookmarks'];
    return /^\/(?:blogs|about|projects)(?:\/|$)/.test(p) ? [] : null;
  }

  function anchor(label, path, params, host = '') {
    const link = document.createElement('a');
    link.textContent = label;
    link.href = host + path + (params ? '?' + new URLSearchParams(params).toString() : '');
    // A named target reuses the same admin tab. noopener/noreferrer would
    // make a non-special named target behave like _blank instead.
    link.target = target;
    link.rel = 'opener';
    return link;
  }

  function entryLink({kind, id, staged}) {
    if (!['notes', 'bookmarks'].includes(kind) || !id || id.length > 200 || /\s/.test(id)) return null;
    if (staging && !['true','false'].includes(staged)) return null;
    const host = staging && staged === 'false' ? production : '';
    const label = kind === 'notes' ? '編輯隨筆' : '編輯書籤';
    const link = kind === 'notes'
      ? anchor(label, noteEditor, {id}, host)
      : anchor(label, bookmarkAdmin, {edit:id}, host);
    link.title = label + (host ? '（正式資料）' : staging ? '（測試資料）' : '') + '，另開管理分頁';
    return link;
  }

  function style() {
    if (document.getElementById('tm-blog-admin-style')) return;
    const sheet = document.createElement('style');
    sheet.id = 'tm-blog-admin-style';
    sheet.textContent = [
      '[data-blog-admin-section-links]{position:fixed!important;inset:auto max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) auto!important;z-index:1000;display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:6px;max-width:calc(100vw - 16px);margin:0!important;font:12px/1.3 system-ui,sans-serif;pointer-events:none}',
      '[data-blog-admin-section-links] a,[data-blog-admin-section-links] button,[data-blog-admin-menu] summary,[data-blog-admin-entry-link] a{pointer-events:auto;color:inherit!important;background:Canvas;color:CanvasText!important;border:1px solid currentColor;border-radius:5px;padding:3px 6px;text-decoration:none!important;white-space:nowrap;opacity:.48;font:inherit;cursor:pointer}',
      '[data-blog-admin-section-links] a:hover,[data-blog-admin-section-links] button:hover,[data-blog-admin-menu] summary:hover,[data-blog-admin-entry-link] a:hover,[data-blog-admin-section-links] :focus-visible,[data-blog-admin-entry-link] :focus-visible{opacity:1}',
      '[data-blog-admin-entry-link]{position:absolute!important;inset:auto 0 auto auto;top:0;margin:0!important;z-index:2;display:block;font:12px/1.3 system-ui,sans-serif;pointer-events:none}',
      '[data-blog-admin-position]{position:relative}',
      'html[data-blog-admin-hidden="true"] [data-blog-admin-entry-link],html[data-blog-admin-hidden="true"] [data-blog-admin-section-links] a,html[data-blog-admin-hidden="true"] [data-blog-admin-menu]{display:none!important}',
      '[data-blog-admin-section-links] button{min-height:28px}',
      '[data-blog-admin-menu]{position:relative;pointer-events:auto}',
      '[data-blog-admin-menu] summary{display:flex;align-items:center;min-height:20px;list-style:none}',
      '[data-blog-admin-menu] summary::-webkit-details-marker{display:none}',
      '[data-blog-admin-menu] nav{position:absolute;right:0;bottom:calc(100% + 6px);display:grid;gap:4px;min-width:9em;max-width:calc(100vw - 20px);max-height:min(55vh,18rem);overflow:auto;padding:5px;background:Canvas;color:CanvasText;border:1px solid currentColor;border-radius:5px}',
      '[data-blog-admin-menu]:not([open]) nav{display:none}',
      '[data-blog-admin-menu] nav a{opacity:1;line-height:1.6}',
      '[data-blog-admin-entry-link][data-blog-admin-bottom]{top:auto;bottom:0}',
      '[data-blog-admin-entry-link][data-blog-admin-compact] a{font-size:0}',
      '[data-blog-admin-entry-link][data-blog-admin-compact] a::after{content:"✎";font-size:16px}'
    ].join('\n');
    document.head.append(sheet);
  }

  function applyHidden() {
    document.documentElement.dataset.blogAdminHidden = String(hidden);
    for (const button of document.querySelectorAll('[data-blog-admin-toggle]')) {
      button.textContent = hidden ? '顯示管理' : '隱藏管理';
      button.setAttribute('aria-pressed', String(!hidden));
    }
  }

  // Use the empty right end of the date row where possible; try the bottom
  // row instead when a title or metadata occupies that space.
  function place(entry, controls) {
    if (hidden || !controls.isConnected) return;
    controls.removeAttribute('data-blog-admin-bottom');
    controls.removeAttribute('data-blog-admin-compact');
    const occupied = [];
    const walker = document.createTreeWalker(entry, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.textContent.trim() || controls.contains(node)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      occupied.push(...range.getClientRects());
    }
    for (const el of entry.querySelectorAll('img,button,input,select,textarea,video,iframe,svg')) {
      if (!controls.contains(el)) occupied.push(el.getBoundingClientRect());
    }
    const overlap = () => {
      const a = controls.getBoundingClientRect();
      return occupied.some(b => b.width && b.height && a.left < b.right + 3 && a.right > b.left - 3 && a.top < b.bottom + 3 && a.bottom > b.top - 3);
    };
    if (!overlap()) return;
    controls.dataset.blogAdminBottom = '';
    if (!overlap()) return;
    controls.dataset.blogAdminCompact = '';
    controls.removeAttribute('data-blog-admin-bottom');
    if (!overlap()) return;
    controls.dataset.blogAdminBottom = '';
  }

  function inject() {
    const kinds = scope(window.location.pathname);
    const main = document.querySelector('main[data-blog-admin-area]') || document.querySelector('main');
    if (!main || !kinds) return;
    style();
    if (!main.querySelector('[data-blog-admin-section-links]')) {
      const section = document.createElement('div');
      section.dataset.blogAdminSectionLinks = '';
      section.setAttribute('aria-label', 'Blog 管理連結');
      const links = [];
      // The general administration shortcuts always manage the real site.
      const host = staging ? production : '';
      if (kinds.includes('notes')) links.push(anchor('新增隨筆', noteEditor, undefined, host));
      if (kinds.includes('bookmarks')) links.push(anchor('書籤管理', bookmarkAdmin, undefined, host),
        anchor('快速處理', bookmarkAdmin + 'quick/', undefined, host));
      links.forEach(link => section.append(link));
      const direct = new Set(links.map(link => new URL(link.href, origin).pathname));
      const menu = document.createElement('details');
      menu.dataset.blogAdminMenu = '';
      const summary = document.createElement('summary');
      summary.textContent = '站務選單';
      const nav = document.createElement('nav');
      nav.dataset.blogAdminMenuLinks = '';
      nav.setAttribute('aria-label', '站務選單');
      for (const [label, path] of authorLinks) {
        if (!direct.has(path)) nav.append(anchor(label, path, undefined, host));
      }
      menu.append(summary);
      menu.append(nav);
      section.append(menu);
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.dataset.blogAdminToggle = '';
      toggle.addEventListener('click', () => {
        hidden = !hidden;
        if (hidden) menu.open = false;
        try { window.localStorage.setItem(storageKey, hidden ? '1' : '0'); } catch {}
        applyHidden();
        if (!hidden) layout();
      });
      section.append(toggle);
      main.prepend(section);
    }

    for (const entry of main.querySelectorAll(entrySelector)) {
      if (!kinds.includes(entry.dataset.kind) || entry.querySelector(':scope > [data-blog-admin-entry-link]')) continue;
      const link = entryLink(entry.dataset);
      if (!link) continue;
      if (window.getComputedStyle(entry).position === 'static') entry.dataset.blogAdminPosition = '';
      const controls = document.createElement('div');
      controls.dataset.blogAdminEntryLink = '';
      controls.append(link);
      entry.append(controls);
    }

    // Compatibility with the existing production bookmark detail renderer.
    // Its known edit URL contains the actual ID, not a guessed slug.
    if (!staging && kinds.includes('bookmarks') && !main.querySelector(entrySelector)) {
      for (const old of main.querySelectorAll('article a[href^="/bookmarks/admin/?edit="]')) {
        const entry = old.closest('article');
        const id = new URL(old.href, origin).searchParams.get('edit');
        const link = entryLink({kind:'bookmarks',id,staged:'true'});
        if (!entry || !link || entry.querySelector(':scope > [data-blog-admin-entry-link]')) continue;
        old.style.display = 'none';
        if (window.getComputedStyle(entry).position === 'static') entry.dataset.blogAdminPosition = '';
        const controls = document.createElement('div');
        controls.dataset.blogAdminEntryLink = '';
        controls.append(link);
        entry.append(controls);
      }
    }
    applyHidden();
    layout();
  }

  function layout() {
    if (hidden) return;
    for (const controls of document.querySelectorAll('[data-blog-admin-entry-link]')) {
      if (controls.parentElement) place(controls.parentElement, controls);
    }
  }
  let pending = false;
  function scheduleLayout() {
    if (pending) return;
    pending = true;
    window.requestAnimationFrame(() => { pending = false; layout(); });
  }
  inject();
  document.addEventListener('astro:page-load', inject);
  window.addEventListener('resize', scheduleLayout);
  window.addEventListener('load', scheduleLayout);
  document.fonts?.ready.then(scheduleLayout);
})();
