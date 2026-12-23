# ChrisTorng 學習天地

[正式網站](https://christorng.idv.tw/)：文章、隨筆、書籤、專案與個人學習心得。正式網站採 Astro／Cloudflare；此 repo 維護網站的框架與功能，不是文章來源。

## 內容維護

| Repo | 用途 |
| --- | --- |
| [blog-articles](https://github.com/ChrisTorng/blog-articles)（私人） | MDX 正式文章、草稿、關於我／專案等頁面；從 `main` 自動發布。 |
| [blog-assets](https://github.com/ChrisTorng/blog-assets) | 圖片與最佳化資產。 |
| [blog-media](https://github.com/ChrisTorng/blog-media) | 音訊、影片。 |
| [blog-notes](https://github.com/ChrisTorng/blog-notes) | 隨筆 Worker、D1、編輯器 API 與 RSS。 |
| [blog-bookmarks](https://github.com/ChrisTorng/blog-bookmarks) | 書籤 Worker、D1、管理 API、RSS 及每日郵件。 |

文章使用私有作者 repo 的 `Preview.cmd` 預覽；正式資料位於 `articles/`，未發表草稿放 `private-drafts/`，不會發布。同步 main 後由自動流程建置、驗證與發布。隨筆／書籤由後台直接發布，Kit 依發布流程與訂閱分類寄送。

## 開發與部署

正式 Astro 的程式位於 `apps/astro-staging/`，使用專案鎖定的套件與正式發布 workflow；勿將私有草稿、憑證或資料庫內容加入公開 repo。純 Worker 資料修改與網站介面修改分開部署。

此 repo 仍保留凍結公開文章快照的 Next.js 備援站（GitHub Pages／Vercel），並非正式文章發布入口。若要單獨執行備援開發環境，先執行 `npm run legacy:hydrate`，再依既有 Windows 啟動流程 `npm run start:all`；此流程啟動 Blog、media、assets、notes、bookmarks 五個本機服務。不得在 Next.js 正在執行時清除其建置快取。

## 授權

- 程式：[MIT](LICENSE)。
- 內容：[CC BY-NC-ND 4.0](data/LICENSE)。
