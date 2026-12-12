// ==UserScript==
// @name         ChrisTorng Blog - Exclude Own Analytics
// @namespace    https://christorng.idv.tw/
// @version      2026-12-13_1.0.1
// @description  Maintain a browser cookie for excluding the site maintainer from Cloudflare Web Analytics.
// @author       ChrisTorng
// @homepage     https://github.com/ChrisTorng/christorng.github.io
// @downloadURL  https://github.com/ChrisTorng/christorng.github.io/raw/main/scripts/CloudflareAnalyticsExclude.user.js
// @updateURL    https://github.com/ChrisTorng/christorng.github.io/raw/main/scripts/CloudflareAnalyticsExclude.user.js
// @match        https://christorng.idv.tw/
// @run-at       document-start
// @grant        none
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
})({"name":"ChrisTorng Blog - Exclude Own Analytics","version":"2026-12-13_1.0.1","namespace":"https://christorng.idv.tw/","bundledIn":null});
// END TM SCRIPT VERSION REGISTRY

(function () {
    'use strict';

    // Renew on homepage visits; the cookie applies to the entire site.
    document.cookie = 'cf_analytics_ignore=1; Path=/; Max-Age=34560000; SameSite=Lax; Secure';
})();
