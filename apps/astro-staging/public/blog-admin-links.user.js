// ==UserScript==
// @name         ChrisTorng Blog 管理連結
// @namespace    https://christorng.idv.tw/
// @version      1.0.0
// @description  在已安裝的裝置顯示管理連結；登入與權限仍由網站驗證。
// @match        https://christorng.idv.tw/*
// @match        https://blog-staging.christorng.idv.tw/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  const origin = window.location.origin;
  const staging = origin === 'https://blog-staging.christorng.idv.tw';
  if (!staging && origin !== 'https://christorng.idv.tw') return;
  if (window.top !== window.self) return;

  const noteEditor = '/notes/editor/';
  const bookmarkAdmin = '/bookmarks/admin/';
  const entrySelector = '[data-blog-entry][data-kind][data-id][data-slug][data-staged]';

  function scope(pathname) {
    const pathnameWithoutSlash = pathname.replace(/\/$/, '') || '/';
    if (/\.(?:xml|json|txt)$/i.test(pathnameWithoutSlash)) return [];
    if (/^\/(?:notes|bookmarks)(?:\/|$)/.test(pathnameWithoutSlash)) {
      const [, kind, ...segments] = pathnameWithoutSlash.split('/');
      if (segments.some(segment => /^(?:admin|editor|api)$/i.test(segment))) return [];
      return [kind];
    }
    if (pathnameWithoutSlash === '/' ||
        /^\/(?:tags\/[^/]+(?:\/page\/[1-9]\d*)?|page\/[1-9]\d*)$/.test(pathnameWithoutSlash)) {
      return ['notes', 'bookmarks'];
    }
    return [];
  }

  function anchor(label, path, params) {
    const link = document.createElement('a');
    link.textContent = label;
    link.href = params ? path + '?' + new URLSearchParams(params).toString() : path;
    return link;
  }

  function entryLink({kind, id, slug, staged}) {
    if (staging && staged === 'false') {
      if (!/^[a-z0-9-]{1,150}$/.test(slug)) return null;
      return anchor('建立測試副本', '/staging-copy/', {kind, slug});
    }
    if (staging && staged !== 'true') return null;
    if (!id || id.length > 200 || /\s/.test(id)) return null;
    return kind === 'notes'
      ? anchor('編輯隨筆', noteEditor, {id})
      : anchor('編輯書籤', bookmarkAdmin, {edit: id});
  }

  function inject() {
    const kinds = scope(window.location.pathname);
    if (!kinds.length) return;
    const main = document.querySelector('main[data-blog-admin-area]') || document.querySelector('main');
    if (!main) return;
    if (!main.querySelector('[data-blog-admin-section-links]')) {
      const section = document.createElement('p');
      section.dataset.blogAdminSectionLinks = '';
      section.setAttribute('aria-label', 'Blog 管理連結');
      const links = [];
      if (kinds.includes('notes')) links.push(anchor('新增隨筆', noteEditor));
      if (kinds.includes('bookmarks')) links.push(
        anchor('書籤管理', bookmarkAdmin), anchor('快速處理', bookmarkAdmin + 'quick/')
      );
      links.forEach((link, i) => {
        if (i) section.append(' · ');
        section.append(link);
      });
      main.prepend(section);
    }

    for (const entry of main.querySelectorAll(entrySelector)) {
      if (!kinds.includes(entry.dataset.kind) || entry.querySelector(':scope > [data-blog-admin-entry-link]')) continue;
      const link = entryLink(entry.dataset);
      if (!link) continue;
      const controls = document.createElement('p');
      controls.dataset.blogAdminEntryLink = '';
      controls.append(link);
      entry.append(controls);
    }
  }

  inject();
  document.addEventListener('astro:page-load', inject);
})();
