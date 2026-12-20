# Content presentation contract

The same entry keeps its title, optional subtitle, publication timestamp, category IDs, canonical URL, image/alt text and established media order across surfaces. Rendering may adapt to the capabilities of each delivery medium; the category label and entry identity must not be inferred from a URL slug or an email tag.

| Surface | Articles and notes | Bookmarks |
| --- | --- | --- |
| Web list (home, type, category) | Shared title and metadata presentation; visible date followed by localized category links, one metadata group; title and optional subtitle are distinct. Keep type badges separate from categories. | The displayed Taiwan date and localized category links share the metadata row, just as articles and notes do. Preserve the bookmark source, media, original title and summary order. |
| Web detail | Use the note detail heading and reading column for both. Keep exactly one page H1 and a separate optional subtitle. Provide the section list link and identical previous/next destinations at the top and bottom. | Preserve the bookmark-specific body and source links, with the same metadata row and scoped detail navigation. |
| Rich RSS body | Date and localized categories remain intelligible without CSS. Keep canonical href, machine pubDate/category/GUID and media fallbacks; never render previous/next or the email CTA. | Show dates and visible localized bookmark categories together before the card title. Preserve star behavior; the recommended feed does not add XML `<category>` metadata or offer a category-specific recommended feed. |
| Kit | One article/note heading presentation and one online link in the heading region; use the same visible date and localized category names without altering the established audience IDs. | Both digest editions put the date and localized category names in each card's metadata row. Show one online link in the edition header, never in individual cards. Preserve the separate linked total in the recommended edition, title links and all/recommended ordering. |

The entry type determines its list destination and neighbors, independent of entering from Home, a category, or a search result. On web, the previous entry stays on the left and the next on the right, including when just one link exists. If the labels cannot fit without crowding, place them on separate rows and keep their alignment. Narrow layouts must not scroll sideways. Preserve the original navigation direction, destination and native link semantics. Mail/RSS do not gain this web navigation.

Keep date labels consistent with the existing Taiwan calendar day and YYYY/M/D format without changing stored publication timestamps. The localized label does not change category slugs, filter IDs, search identities, subscriber targeting or feed identifiers. Leave long body typography and media content to their purpose-specific renderer instead of duplicating the shared entry UI.

## Required regression coverage

- Homepage mixed list, article and note lists including category routes, and bookmark list.
- Actual article and note detail with long titles, one-item navigation and both directions; bookmark detail with original source link.
- 320px and 390px with long labels and multiple categories, and desktop with both short labels fitting and two long labels stacking. Also check focus and theme color contrast as part of production review.
- Parse mixed/type/category RSS as XML. Assert visible labels and canonical links; verify a feed reader that discards CSS still sees the intended field order.
- Render representative Kit HTML locally, without sending. Verify heading/meta order, narrow-width overflow, article/note/bookmark semantics and email-only CTA count without any audience or schedule change.
