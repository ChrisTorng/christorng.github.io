# RSS 測試站驗收 | 2026-12-06

22:57（台灣時間）已部署至測試站，以相同的確切產物在隔離 Worker 跑 HTTP。[完整框架 CI](https://github.com/ChrisTorng/christorng.github.io/actions/runs/47663631729)及[私有候選 CI](https://github.com/ChrisTorng/blog-articles/actions/runs/47663649694)均通過。比對使用固定公開快照，沒有抓正式站 RSS 或掃正式 D1。測試站仍由 Cloudflare Access 保護。

| 訂閱範圍 | 測試站網址 | 本次快照筆數／行為 |
| --- | --- | --- |
| 所有文章與隨筆 | [首頁 RSS](https://blog-staging.christorng.idv.tw/feed.xml) | 85 筆、不含書籤；上限 100 |
| AI 文章與隨筆 | [AI 混合 RSS](https://blog-staging.christorng.idv.tw/tags/ai/feed.xml) | 67 筆、不含書籤 |
| 文章 | [文章 RSS](https://blog-staging.christorng.idv.tw/blogs/feed.xml) | 20 筆；只含文章 |
| 隨筆 | [隨筆 RSS](https://blog-staging.christorng.idv.tw/notes/feed.xml) | 4 筆；只含已發布隨筆 |
| 書籤 | [書籤 RSS](https://blog-staging.christorng.idv.tw/bookmarks/feed.xml) | 100 筆；只含公開書籤 |
| AI 書籤 | [AI 書籤 RSS](https://blog-staging.christorng.idv.tw/bookmarks/tags/ai/feed.xml) | 100 筆；使用各分類的原始公開範圍 |

## 已通過

- 逐一比對首頁、文章、隨筆、書籤四種範圍及所有快照中的分類，共 **43 個 feed**。含跨 feed 重複出現的項目，共 **1,504 筆輸出**：XML 解析、MIME、self 連結、範圍、GUID、發布日期、分類、項目正式路徑與解碼後的內文皆通過。時間相同不強制排序；日期順序為新到舊。
- 實測 5 個舊 RSS 網址（混合首頁、AI 混合、隨筆 AI、書籤 AI、舊中文音樂分類）均直接 301 到預期來源。
- 另有隔離測試涵蓋草稿不外洩、測試隨筆發布／編輯／刪除更新 RSS，以及數學圖片的網址與替代文字。頁首 RSS 右上角標示目前範圍。

- RSS 的頻道名稱、描述與頁首標籤使用同一訂閱範圍，`channel/link` 回到相應的列表或分類；43 個目標列表均回傳 200。獨立的 feedparser 也從隔離 HTTP 正常讀取全部 43 個 feed。

## 尚未完成／不等同於正式上線
- 尚未從站外訂閱，或測第三方媒體在讀者端的表現。一般外部閱讀器會被測試站的 Access 擋下，不應為測試解除保護。
- 尚未用一篇真的修改後發布的文章，完整核對線上 HTML 與 RSS 的更新。已在隔離產物驗證合成稿及草稿排除。
- 不同於 RSS 驗收，舊書籤的部分歷史別名、站主登入後管理與播放、正式切換及回復方案仍待完成。正式站維持原狀。
