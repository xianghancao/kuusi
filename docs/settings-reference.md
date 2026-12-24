# Kuusi settings reference

> Generated from `packages/jupyterlab-kuusi/schema/*.json` by
> `packages/jupyterlab-kuusi/scripts/gen_settings_reference.py`. Do not edit by hand.

Kuusi settings are ordinary JupyterLab settings. Change them from the Kuusi menus,
from **Settings → Settings Editor**, or by editing the user file named in each section
(a JSON object with only the keys you want to change). Values outside the allowed
range or list are corrected to the default when the settings are read.

Settings belong to the user and the view, **not to a document**: the same file looks
different on a machine with different settings.

## Article

- **Settings id:** `jupyterlab-kuusi:article`
- **User file:** `~/.jupyter/lab/user-settings/jupyterlab-kuusi/article.jupyterlab-settings`
- **About:** Reading appearance for Markdown and notebook Article views.

| Setting | Values | Default | Description |
|---|---|---|---|
| `theme` | one of `notebook`, `essay`, `magazine`, `night`, `academic`, `minimal` | `"notebook"` | Article theme — Named preset for page measure, padding, background, and paragraph spacing. Text and heading styles stay under their own menus. |
| `measure` | one of `narrow`, `reading`, `wide`, `full` | `"reading"` | Article measure — Column width of the Article reading pane. |
| `padding` | number, 0.5 to 8 | `2` | Article padding — Horizontal page inset of the Article column in rem (1 rem ≈ 4.2 mm); the top margin is 1.125× and the bottom 2× this value. |
| `columnAlign` | one of `left`, `center` | `"center"` | Article column alignment — Horizontal placement of the reading column in the pane. |
| `columns` | one of `1`, `2` | `1` | Article columns — Number of text columns (1 or 2). In paged layout each page has its own columns. |
| `pageLayout` | one of `scroll`, `paged` | `"paged"` | Article page layout — Scroll for continuous reading, or paged for print-style paper preview (PDF-like). |
| `paperSize` | one of `a4`, `a3`, `a5`, `b5`, `letter`, `legal` | `"a4"` | Article paper size — Paper size used when page layout is paged. |
| `paperOrientation` | one of `portrait`, `landscape` | `"portrait"` | Article paper orientation — Portrait or landscape paper when page layout is paged. |
| `paperBorderWidth` | number, 0 to 12 | `1` | Article paper edge width — Border thickness around each paper sheet in px (0–12). |
| `paperBorderColor` | string (empty = automatic) | `""` | Article paper edge color — CSS hex color for the paper sheet edge. Empty uses a soft default. |
| `paperShadow` | boolean | `true` | Article paper shadow — Cast a drop shadow around each paper sheet. |
| `paperShadowWidth` | number, 0 to 64 | `28` | Article paper shadow width — Soft shadow blur radius around each paper sheet in px (0–64). |
| `imageWidth` | one of `natural`, `wide`, `full` | `"wide"` | Article image width — How wide images may grow inside the Article column. |
| `imageAlign` | one of `left`, `center`, `right` | `"center"` | Article image alignment — Horizontal placement when images sit on their own line. |
| `imageWrap` | one of `none`, `left`, `right` | `"none"` | Article image wrap — Whether following text wraps beside the image. |
| `imageBorderStyle` | one of `none`, `solid`, `dashed`, `dotted`, `double` | `"none"` | Article image border style |
| `imageBorderWidth` | number, 0 to 12 | `1` | Article image border width — Image border thickness in px (0–12). |
| `imageBorderColor` | string (empty = automatic) | `""` | Article image border color — CSS hex color, or empty to follow the page foreground. |
| `imageRadius` | number, 0 to 32 | `0` | Article image corner radius — Image corner radius in px (0–32). |
| `background` | one of `theme`, `paper`, `newspaper`, `eye-care`, `ink`, `sepia`, `mist` | `"theme"` | Article paper background — Color of the paper the article is printed on. |
| `backgroundPattern` | one of `none`, `plain`, `grid`, `dots`, `lines`, `notebook` | `"none"` | Article paper pattern — Texture overlay on the paper, not the pane behind it. |
| `viewBackground` | one of `theme`, `paper`, `newspaper`, `eye-care`, `ink`, `sepia`, `mist` | `"theme"` | Article view background — Solid color of the pane behind the paper. |
| `viewBackgroundColor` | string (empty = automatic) | `""` | Article view background color — CSS hex color (#rgb / #rrggbb) for the pane behind the paper. Empty uses viewBackground. |
| `font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` | `"notebook"` | Article body font — Font family for Article body text. |
| `fontSize` | number, 8 to 37.5 | `14` | Article body font size — Body size for the Article reading pane. |
| `color` | string (empty = automatic) | `""` | Article body color — Body text color. Empty follows the page foreground. |
| `letterSpacing` | number, 0 to 3 | `0` | Article letter spacing — Tracking for body text, in pt (0–3). |
| `lineHeight` | number, 0.9 to 3 | `1.55` | Article leading — Line-height multiplier for Article body paragraphs (0.9–3). |
| `paragraphSpacing` | number, 0 to 48 | `10` | Article paragraph spacing — Vertical space between body paragraphs, in pt (0–48). |
| `paragraphIndent` | number, 0 to 72 | `0` | Article paragraph indent — First-line indent for body paragraphs, in pt (0–72). |
| `paragraphAlign` | one of `left`, `justify` | `"left"` | Article paragraph alignment — Horizontal alignment for body paragraphs. |
| `linkStyle` | one of `default`, `underline`, `accent` | `"default"` | Article link style — How hyperlinks are emphasized in the Article body. |
| `codeStyle` | one of `plain`, `muted`, `contrast` | `"muted"` | Article code style — Appearance of inline code and fenced code blocks. |
| `codeTheme` | one of `notebook`, `python`, `javascript`, `r`, `julia`, `sql`, `rust`, `matlab`, `shell` | `"notebook"` | Article code palette — Syntax colors for highlighted code. Notebook follows JupyterLab theme colors. |
| `codeFont` | one of `mono`, `menlo`, `consolas`, `monaco`, `source-code-pro`, `fira-code`, `jetbrains-mono`, `cascadia` | `"mono"` | Article code font — Monospace face for inline and fenced code. |
| `codeFontSize` |  | `"xs"` | Article code font size — Size step for code text. |
| `codeFrame` | boolean |  | Article code frame — Draw a border around fenced code blocks. Unset follows the code style (Plain and Contrast are framed). |
| `codeFrameColor` | string (empty = automatic) | `""` | Article code frame color — CSS hex color, or empty to follow the page foreground. |
| `codeFrameRadius` | number, 0 to 24 | `6` | Article code corner radius — Corner radius of code blocks, in px (0–24). |
| `codeFrameBorder` | number, 0 to 8 | `1` | Article code frame stroke — Border width of the code frame, in px (0–8). |
| `codeFrameWidth` | number, 40 to 100 | `100` | Article code block width — Maximum width of code blocks, as percent of the column (40–100). |
| `tableStyle` | one of `plain`, `grid`, `lines`, `banded`, `booktabs`, `ruled` | `"booktabs"` | Table style — Word- and LaTeX-inspired table presets (default Booktabs). |
| `tableBorderWidth` | number, 0.25 to 3 | `0.75` | Table border width — Rule / grid stroke thickness in pt (0.25–3). |
| `tableTransparency` | number, 0 to 100 | `100` | Table background transparency — Transparency of table cell fills in percent: 100 lets the page show through, 0 keeps opaque rows. |
| `tableHeaderRowBold` | boolean | `true` | Bold table header row — Make the first row (column headers) bold. |
| `tableHeaderColumnBold` | boolean | `false` | Bold table first column — Make the first column (row headers) bold. |
| `tableHeaderRowAlign` | one of `auto`, `left`, `center`, `right` | `"auto"` | Article table header row alignment — Text alignment of the table header row; auto keeps the table style's own. |
| `tableHeaderColumnAlign` | one of `auto`, `left`, `center`, `right` | `"auto"` | Article table header column alignment — Text alignment of the first column; auto keeps the table style's own. |
| `tableColumnWidth` | one of `auto`, `equal` | `"auto"` | Article table column width — Table column sizing: auto fits each column to its content, equal gives every column the same width. |
| `tableWidth` | number, 40 to 100 | `100` | Article table width — Overall table width as a percent of the text column (40–100). |
| `listStyle` | one of `compact`, `normal`, `relaxed` | `"normal"` | List style — Vertical density for unordered and ordered lists. |
| `blockquoteWeight` | one of `light`, `normal`, `strong` | `"normal"` | Blockquote weight — Border and emphasis weight for blockquotes. |
| `hrWeight` | one of `light`, `normal`, `strong` | `"normal"` | Divider weight — Stroke weight for horizontal rules. |
| `hrThickness` | number, 0 to 8 | `0` | Divider thickness — Thickness of horizontal rules in px; 0 follows the divider weight. |
| `hrStyle` | one of `solid`, `dashed`, `dotted`, `double` | `"solid"` | Divider line style — Line style of horizontal rules. |
| `hrColor` | string (empty = automatic) | `""` | Divider color — Color of horizontal rules, as a CSS color; empty keeps the divider weight's own. |
| `headers` | object | see below | Article headers — Per-level heading styles (H1–H6): font, size, color, and alignment. |
| `headers.h1` | object |  |  |
| `headers.h1.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h1.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h1.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h1.align` | one of `left`, `center`, `right` |  |  |
| `headers.h2` | object |  |  |
| `headers.h2.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h2.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h2.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h2.align` | one of `left`, `center`, `right` |  |  |
| `headers.h3` | object |  |  |
| `headers.h3.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h3.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h3.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h3.align` | one of `left`, `center`, `right` |  |  |
| `headers.h4` | object |  |  |
| `headers.h4.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h4.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h4.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h4.align` | one of `left`, `center`, `right` |  |  |
| `headers.h5` | object |  |  |
| `headers.h5.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h5.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h5.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h5.align` | one of `left`, `center`, `right` |  |  |
| `headers.h6` | object |  |  |
| `headers.h6.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h6.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h6.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h6.align` | one of `left`, `center`, `right` |  |  |
| `pageHeaderText` | string (empty = automatic) | `""` | Article page header — Running header on every page in paged layout. Placeholders: {title}, {page}, {pages}. |
| `pageHeaderAlign` | one of `left`, `center`, `right` | `"center"` | Article page header alignment |
| `pageFooterText` | string (empty = automatic) | `""` | Article page footer — Running footer on every page in paged layout. Placeholders: {title}, {page}, {pages}. |
| `pageFooterAlign` | one of `left`, `center`, `right` | `"left"` | Article page footer alignment |
| `pageNumber` | one of `none`, `page`, `page-of-total`, `dashes`, `bracket`, `word`, `word-of-total`, `roman-lower`, `roman-upper` | `"none"` | Article page numbers — Page number format in paged layout: none, 3, 3 / 12, – 3 –, [3], Page 3, Page 3 of 12, iii or III. |
| `pageFurnitureFont` | string (empty = automatic) | `""` | Article header and footer font — Font of the page header and footer text; empty follows the body font. |
| `pageFurnitureSize` | number, 6 to 24 | `9` | Article header and footer size — Size of the page header and footer text in pt (6–24). |
| `pageFurnitureColor` | string (empty = automatic) | `""` | Article header and footer color — CSS hex color of the page header and footer text, or empty for the faded page foreground. |
| `pageNumberFontSize` | number, 6 to 24 | `9` | Article page number size — Font size of the page number in paged layout, in pt (6–24). |
| `pageNumberPosition` | one of `header`, `footer` | `"footer"` | Article page number position |
| `pageNumberAlign` | one of `left`, `center`, `right` | `"center"` | Article page number alignment |
| `pageNumberStart` | one of `first`, `second` | `"first"` | Article page number start — Number from the first page, or skip the first and start on page 2. |
| `showTextCount` | boolean | `false` | Show character / word count — Display character and word counts beside zoom. |
| `showPageCount` | boolean | `false` | Show page count — Display the article page count beside zoom. |
| `showFileSize` | boolean | `false` | Show file size — Display the document file size beside zoom. |
| `pageHeaderRule` | boolean | `false` | Header rule — Draw a thin line under the running header. |
| `pageFooterRule` | boolean | `false` | Footer rule — Draw a thin line above the running footer. |
| `pageFirstDifferent` | boolean | `false` | Different first page — Leave header and footer text empty on the first page. |
| `tableRepeatHeader` | boolean | `true` | Repeat table headers — Repeat table header rows on every page a table spans. |
| `coverPage` | boolean | `false` | Cover page — Insert a cover page (title and date) before the contents. |
| `coverTitle` | string (empty = automatic) | `""` | Cover title — Title on the cover page; empty uses the document name. |
| `coverAuthor` | string (empty = automatic) | `""` | Cover author — Author line on the cover page; empty leaves it out. |
| `coverDate` | string (empty = automatic) | `""` | Cover date — Date text on the cover page; empty uses today's date. |
| `codeLineNumbers` | boolean | `false` | Code line numbers — Number the lines of code blocks. |
| `imageCaptions` | boolean | `false` | Image captions — Show an image's alt text as a numbered caption beneath it. |
| `hyphenate` | boolean | `false` | Hyphenation — Break long words at syllables so justified text sets more evenly. |
| `linkFootnotes` | boolean | `false` | Link footnotes — Number links in the text and list their addresses at the end. |
| `pdfBookmarks` | boolean | `true` | PDF bookmarks — Write one bookmark per heading into exported PDFs. |
| `pageHeaderMirror` | boolean | `false` | Mirror header on even pages — Swap left and right header/footer alignment on even pages (book spreads). |
| `codeTabSize` | number, 2 to 8 | `4` | Code tab width — Spaces per tab in code blocks. |
| `marginTopMm` | number, 0 to 60 | `0` | Top margin — Top page margin in mm; 0 follows the padding setting. |
| `marginBottomMm` | number, 0 to 60 | `0` | Bottom margin — Bottom page margin in mm; 0 follows the padding setting. |
| `marginLeftMm` | number, 0 to 60 | `0` | Left margin — Left page margin in mm; 0 follows the padding setting. |
| `marginRightMm` | number, 0 to 60 | `0` | Right margin — Right page margin in mm; 0 follows the padding setting. |
| `marginGutterMm` | number, 0 to 30 | `0` | Gutter — Extra inner margin for binding, added to the left margin (mm). |
| `orphanLines` | number, 1 to 4 | `2` | Orphan / widow lines — Minimum lines of a paragraph left at the bottom or carried to the top of a page. |
| `indentChars` | number, 0 to 4 | `0` | First-line indent (characters) — First-line indent in characters, for Chinese paragraphs (2 = two characters). |
| `imageScale` | number, 10 to 100 | `100` | Article image scale — Display size of images as a percentage of the size chosen by Article image width. |
| `imageUniformWidth` | boolean | `false` | Uniform image width — Constrain all images to the same column-relative width set by imageUniformWidthPercent. |
| `imageUniformWidthPercent` | number, 10 to 100 | `100` | Uniform image width percent — Width of all images as a percentage of the text column when imageUniformWidth is enabled. |
| `tableFontPercent` | number, 60 to 100 | `100` | Table text size — Table text size as a percentage of body text. |
| `watermarkText` | string (empty = automatic) | `""` | Watermark — Diagonal text drawn behind every page, such as DRAFT. |
| `columnRule` | boolean | `true` | Column rule — Draw a line between the two columns. |
| `columnRuleStyle` | one of `solid`, `dashed`, `dotted`, `double` | `"solid"` | Column rule style — Line style of the column rule. |
| `columnRuleWidth` | number, 0.5 to 4 | `1` | Column rule width — Thickness of the column rule in px. |
| `columnRuleColor` | string (empty = automatic) | `""` | Column rule color — Color of the column rule; empty follows the text color. |
| `tableBandColor` | string (empty = automatic) | `""` | Table band color — Color of banded table rows; empty follows the text color. |
| `pdfQuality` | one of `standard`, `high` | `"standard"` | PDF image quality — JPEG quality of exported PDF pages. |
| `headingNumbering` | one of `none`, `decimal`, `roman`, `chinese` | `"none"` | Heading numbering — Number headings 1 / 1.1, or I / 1.1 ("chinese" is the old name for "roman"). |
| `headingNumberStart` | one of `h1`, `h2` | `"h1"` | Heading number start — First heading level that gets a number; H2 leaves the document title (H1) unnumbered. |
| `headingNumberDepth` | one of `h1`, `h2`, `all` | `"all"` | Heading number depth — Heading levels that get a number: H1 only, H1 and H2, or all. |
| `chapterBreak` | one of `none`, `h1`, `h2` | `"none"` | Chapter page break — Start every H1 (or H1 and H2) on a new page. |
| `tocShow` | boolean | `false` | Contents page — Insert a table of contents at the start of the document. |
| `tocDepth` | number, 1 to 4 | `3` | Contents depth — Heading levels listed in the contents. |
| `tocShowH1` | boolean | `false` | Show Heading 1 in contents — List Heading 1 (usually the document title) in the contents. |
| `tocShowTitle` | boolean | `true` | Show contents title — Show the heading above the contents list. |
| `tocTitle` | string (empty = automatic) | `""` | Contents title — Heading of the contents page; empty uses the localized default. |
| `strongColor` | string (empty = automatic) | `""` | Article bold color — Color for bold (**strong**) body text. Empty inherits the body color. |
| `codeBackground` | string (empty = automatic) | `""` | Article code background color — Background of fenced code blocks, as a CSS color; empty keeps the code theme's own. |
| `blockquoteBackground` | string (empty = automatic) | `""` | Article quote background color — Background of block quotes, as a CSS color; empty keeps the quote weight's own. |
| `blockquoteColor` | string (empty = automatic) | `""` | Article quote text color — Text color of block quotes, as a CSS color; empty keeps the quote weight's own. |
| `blockquoteBarColor` | string (empty = automatic) | `""` | Article quote bar color — Color of the vertical bar of block quotes, as a CSS color; empty keeps the quote weight's own. |

## Book

- **Settings id:** `jupyterlab-kuusi:book`
- **User file:** `~/.jupyter/lab/user-settings/jupyterlab-kuusi/book.jupyterlab-settings`
- **About:** Facing-pages (open-book) reading appearance for Markdown and notebook Book views.

| Setting | Values | Default | Description |
|---|---|---|---|
| `theme` | one of `notebook`, `essay`, `magazine`, `night`, `academic`, `minimal` | `"essay"` | Book theme — Named look that stamps paper, typography, and headings (column layout stays). |
| `columns` | one of `1`, `2` | `2` | Book spread — Pages visible at once: 1 (single) or 2 (facing pages). |
| `pageSize` | one of `a4`, `b5`, `a5`, `letter`, `pocket` | `"a5"` | Book page size — Physical size of one page (each page in a facing spread): A4, B5, A5, Letter or Pocket (B6). |
| `imageScale` | number, 10 to 100 | `100` | Book image scale — Display size of images as a percentage of the size chosen by Book image width. |
| `columnGap` | number, 1 to 4 | `2.5` | Book spine gap — Space between facing pages, in rem (1–4). |
| `columnFill` | one of `balance`, `auto` | `"auto"` | Book column fill — Legacy setting; facing pages always fill in reading order. |
| `columnRule` | boolean | `false` | Book spine rule — Draw a thin vertical rule in the spine between pages. |
| `padding` | number, 0.5 to 8 | `2.5` | Book padding — Page inset in rem. |
| `background` | one of `theme`, `paper`, `newspaper`, `eye-care`, `ink`, `sepia`, `mist` | `"sepia"` | Book paper background |
| `backgroundPattern` | one of `none`, `plain`, `grid`, `dots`, `lines`, `notebook` | `"none"` | Book paper pattern |
| `viewBackground` | one of `theme`, `paper`, `newspaper`, `eye-care`, `ink`, `sepia`, `mist` | `"paper"` | Book view background |
| `viewBackgroundColor` | string (empty = automatic) | `""` | Book view background color |
| `font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` | `"georgia"` | Book body font |
| `fontSize` | ['number', 'string'] | `15` | Book body font size — Body size in points. Older named sizes (xs, sm, ...) are still read. |
| `color` | string (empty = automatic) | `""` | Book body color |
| `strongColor` | string (empty = automatic) | `""` | Book bold color — Color for bold (**strong**) body text. Empty inherits the body color. |
| `letterSpacing` | number, 0 to 3 | `0.35` | Book letter spacing |
| `lineHeight` | number, 0.9 to 2.4 | `1.85` | Book leading |
| `paragraphSpacing` | number, 0 to 48 | `18` | Book paragraph spacing |
| `paragraphIndent` | number, 0 to 72 | `28` | Book paragraph indent |
| `paragraphAlign` | one of `left`, `justify` | `"left"` | Book paragraph alignment |
| `linkStyle` | one of `default`, `underline`, `accent` | `"underline"` | Book link style |
| `headers` | object |  | Book headers |
| `headers.h1` | object |  |  |
| `headers.h1.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h1.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h1.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h1.align` | one of `left`, `center`, `right` |  |  |
| `headers.h2` | object |  |  |
| `headers.h2.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h2.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h2.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h2.align` | one of `left`, `center`, `right` |  |  |
| `headers.h3` | object |  |  |
| `headers.h3.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h3.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h3.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h3.align` | one of `left`, `center`, `right` |  |  |
| `headers.h4` | object |  |  |
| `headers.h4.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h4.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h4.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h4.align` | one of `left`, `center`, `right` |  |  |
| `headers.h5` | object |  |  |
| `headers.h5.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h5.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h5.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h5.align` | one of `left`, `center`, `right` |  |  |
| `headers.h6` | object |  |  |
| `headers.h6.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h6.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h6.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h6.align` | one of `left`, `center`, `right` |  |  |
| `codeStyle` | one of `plain`, `muted`, `contrast` | `"plain"` | Book code style |
| `codeTheme` | one of `notebook`, `python`, `javascript`, `r`, `julia`, `sql`, `rust`, `matlab`, `shell` | `"notebook"` | Book code palette — Language-inspired syntax colors (Notebook follows JupyterLab). |
| `codeFont` | one of `mono`, `menlo`, `consolas`, `monaco`, `source-code-pro`, `fira-code`, `jetbrains-mono`, `cascadia` | `"mono"` | Book code font |
| `codeFontSize` |  | `"xxs"` | Book code font size |
| `codeFrame` | boolean | `false` | Book code frame |
| `codeFrameColor` | string (empty = automatic) | `""` | Book code frame color |
| `codeBackground` | string (empty = automatic) | `""` | Book code background color |
| `blockquoteBackground` | string (empty = automatic) | `""` | Book quote background color |
| `blockquoteColor` | string (empty = automatic) | `""` | Book quote text color |
| `blockquoteBarColor` | string (empty = automatic) | `""` | Book quote bar color |
| `codeFrameRadius` | number, 0 to 24 | `6` | Book code corner radius |
| `codeFrameBorder` | number, 0 to 8 | `1` | Book code frame stroke |
| `codeFrameWidth` | number, 40 to 100 | `100` | Book code block width |
| `tableStyle` | one of `plain`, `grid`, `lines`, `banded`, `booktabs`, `ruled` | `"booktabs"` | Table style — Word- and LaTeX-inspired table presets (default Booktabs). |
| `tableBorderWidth` | number, 0.25 to 3 | `0.75` | Table border width — Rule / grid stroke thickness in pt (0.25–3). |
| `tableTransparency` | number, 0 to 100 | `100` | Table background transparency — Transparency of table cell fills in percent: 100 lets the page show through, 0 keeps opaque rows. |
| `tableHeaderRowBold` | boolean | `true` | Bold table header row — Make the first row (column headers) bold. |
| `tableHeaderColumnBold` | boolean | `false` | Bold table first column — Make the first column (row headers) bold. |
| `tableHeaderRowAlign` | one of `auto`, `left`, `center`, `right` | `"auto"` | Book table header row alignment |
| `tableHeaderColumnAlign` | one of `auto`, `left`, `center`, `right` | `"auto"` | Book table header column alignment |
| `tableColumnWidth` | one of `auto`, `equal` | `"auto"` | Book table column width |
| `tableWidth` | number, 40 to 100 | `100` | Book table width — Overall table width as a percent of the text column (40–100). |
| `listStyle` | one of `compact`, `normal`, `relaxed` | `"relaxed"` | List style — Vertical density for unordered and ordered lists. |
| `blockquoteWeight` | one of `light`, `normal`, `strong` | `"light"` | Blockquote weight — Border and emphasis weight for blockquotes. |
| `hrWeight` | one of `light`, `normal`, `strong` | `"light"` | Divider weight — Stroke weight for horizontal rules. |
| `hrThickness` | number, 0 to 8 | `0` | Divider thickness — Thickness of horizontal rules in px; 0 follows the divider weight. |
| `hrStyle` | one of `solid`, `dashed`, `dotted`, `double` | `"solid"` | Divider line style — Line style of horizontal rules. |
| `hrColor` | string (empty = automatic) | `""` | Divider color — Color of horizontal rules, as a CSS color; empty keeps the divider weight's own. |
| `imageWidth` | one of `natural`, `wide`, `full` | `"wide"` | Book image width |
| `imageAlign` | one of `left`, `center`, `right` | `"center"` | Book image alignment |
| `imageWrap` | one of `none`, `left`, `right` | `"none"` | Book image wrap |
| `imageBorderStyle` | one of `none`, `solid`, `dashed`, `dotted`, `double` | `"none"` | Book image border style |
| `imageBorderWidth` | number, 0 to 12 | `1` | Book image border width |
| `imageBorderColor` | string (empty = automatic) | `""` | Book image border color |
| `imageRadius` | number, 0 to 32 | `2` | Book image corner radius |
| `showTextCount` | boolean | `false` | Show character / word count — Display character and word counts beside zoom. |
| `showPageCount` | boolean | `false` | Show page count — Display the page count beside zoom. |
| `showFileSize` | boolean | `false` | Show file size — Display the document file size beside zoom. |
| `pageNumberStart` | one of `first`, `second` | `"first"` | Book page number start — Number from the first spread, or skip the first and start on spread 2. |

## Slides

- **Settings id:** `jupyterlab-kuusi:markdown-slides`
- **User file:** `~/.jupyter/lab/user-settings/jupyterlab-kuusi/markdown-slides.jupyterlab-settings`
- **About:** Live slide deck appearance for Markdown Slides view.

| Setting | Values | Default | Description |
|---|---|---|---|
| `theme` | one of `classic`, `night`, `forest`, `ocean`, `slate`, `paper`, `metropolis`, `madrid`, `berlin`, `copenhagen`, `singapore` | `"classic"` | Slides theme — Color theme for the slide stage. |
| `ratio` | one of `16:9`, `4:3`, `1:1` | `"16:9"` | Slides aspect ratio — Stage aspect ratio. |
| `splitMode` | one of `auto`, `rules`, `headings` | `"auto"` | Slide split mode — How Markdown is split into slides: outline (# / ## / ### each start a slide; --- optional), rules only, or headings only. |
| `padding` | one of `compact`, `normal`, `loose` | `"normal"` | Slide padding — Preset padding inside the slide stage (sets both axes). |
| `paddingX` | number, 0 to 96 | `32` | Slide horizontal padding — Left and right padding inside the slide stage, in px. |
| `paddingY` | number, 0 to 96 | `32` | Slide vertical padding — Top and bottom padding inside the slide stage, in px. |
| `titlePaddingTop` | number, 0 to 96 | `32` | Title page top margin — Top padding on the title page, in px. |
| `titlePaddingRight` | number, 0 to 96 | `32` | Title page right margin — Right padding on the title page, in px. |
| `titlePaddingBottom` | number, 0 to 96 | `32` | Title page bottom margin — Bottom padding on the title page, in px. |
| `titlePaddingLeft` | number, 0 to 96 | `32` | Title page left margin — Left padding on the title page, in px. |
| `titleAlign` | one of `auto`, `left`, `center`, `right` | `"auto"` | Title page heading alignment — Horizontal alignment of the title page heading. Auto keeps the theme's own. |
| `titleBodyAlign` | one of `auto`, `left`, `center`, `right` | `"auto"` | Title page body alignment — Horizontal alignment of everything under the title page heading (author, date, body). Auto keeps the theme's own. |
| `contentAlign` | one of `top`, `center`, `bottom` | `"top"` | Content alignment — Vertical alignment of content inside the slide stage. |
| `listDensity` | one of `compact`, `normal`, `loose` | `"normal"` | List density (deprecated) — Deprecated: use paragraphSpacing. Read once to seed paragraph spacing. |
| `font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` | `"notebook"` | Slides body font — Font family for slide body text. |
| `fontSize` | number, 8 to 37.5 | `14` | Slides body font size — Body size for slide text. |
| `lineHeight` | number, 0.9 to 2.4 | `1.45` | Slides leading — Line-height multiplier for slide body text (0.9–2.4). |
| `textColor` | string (empty = automatic) | `""` | Slides body color — Body text color. Empty follows the slide foreground. |
| `letterSpacing` | number, 0 to 3 | `0` | Slides letter spacing — Tracking for body text, in pt (0–3). |
| `paragraphSpacing` | number, 0 to 48 |  | Slides paragraph spacing — Vertical space between body paragraphs, in pt (0–48). |
| `paragraphIndent` | number, 0 to 72 | `0` | Slides paragraph indent — First-line indent for body paragraphs, in pt (0–72). |
| `paragraphAlign` | one of `left`, `justify` | `"left"` | Slides paragraph alignment — Horizontal alignment for body paragraphs. |
| `linkStyle` | one of `default`, `underline`, `accent` | `"default"` | Slides link style — How hyperlinks are emphasized on slides. |
| `headers` | object |  | Slides headers — Per-level heading styles (H1–H6): font, size, color, and alignment. |
| `headers.h1` | object |  |  |
| `headers.h1.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h1.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h1.color` | string |  | CSS hex color, or empty to follow the slide text color. |
| `headers.h1.align` | one of `left`, `center`, `right` |  |  |
| `headers.h2` | object |  |  |
| `headers.h2.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h2.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h2.color` | string |  | CSS hex color, or empty to follow the slide text color. |
| `headers.h2.align` | one of `left`, `center`, `right` |  |  |
| `headers.h3` | object |  |  |
| `headers.h3.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h3.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h3.color` | string |  | CSS hex color, or empty to follow the slide text color. |
| `headers.h3.align` | one of `left`, `center`, `right` |  |  |
| `headers.h4` | object |  |  |
| `headers.h4.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h4.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h4.color` | string |  | CSS hex color, or empty to follow the slide text color. |
| `headers.h4.align` | one of `left`, `center`, `right` |  |  |
| `headers.h5` | object |  |  |
| `headers.h5.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h5.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h5.color` | string |  | CSS hex color, or empty to follow the slide text color. |
| `headers.h5.align` | one of `left`, `center`, `right` |  |  |
| `headers.h6` | object |  |  |
| `headers.h6.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h6.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h6.color` | string |  | CSS hex color, or empty to follow the slide text color. |
| `headers.h6.align` | one of `left`, `center`, `right` |  |  |
| `codeStyle` | one of `plain`, `muted`, `contrast` | `"muted"` | Slides code style — Appearance of inline code and fenced code blocks. |
| `codeTheme` | one of `notebook`, `python`, `javascript`, `r`, `julia`, `sql`, `rust`, `matlab`, `shell` | `"notebook"` | Slides code palette — Syntax colors for highlighted code. Notebook follows JupyterLab theme colors. |
| `codeFont` | one of `mono`, `menlo`, `consolas`, `monaco`, `source-code-pro`, `fira-code`, `jetbrains-mono`, `cascadia` | `"mono"` | Slides code font — Monospace face for code on slides. |
| `codeFontSize` |  | `"xs"` | Slides code font size — Size step for code text. |
| `accentColor` | string (empty = automatic) | `""` | Slide accent color — Override accent / chrome color. Empty follows the theme. |
| `headingScale` | one of `sm`, `md`, `lg` | `"md"` | Heading scale (deprecated) — Deprecated: use headers. Read once to seed H1/H2 sizes. |
| `showNavButtons` | boolean | `true` | Show navigation buttons — Show previous / next buttons under the stage. |
| `showPageNumber` | boolean | `true` | Show page number — Show the page number on the slide footer (not the under-stage nav). |
| `pageNumberStyle` | one of `page`, `page-of-total`, `dash` | `"page-of-total"` | Slide page number style — Format for the on-slide footer page number. |
| `pageNumberAlign` | one of `left`, `center`, `right` | `"right"` | Slide page number alignment — Horizontal placement of the on-slide footer page number. |
| `pageNumberStart` | one of `first`, `second` | `"first"` | Slide page number start — Number from the first slide, or skip the first and start on slide 2. |
| `showHeader` | boolean | `true` | Show slide header — Show the Beamer-style header bar on the stage. |
| `headerStart` | one of `first`, `second` | `"first"` | Slide header start — Show the header from the first slide, or skip the first and start on slide 2. |
| `headerSource` | one of `h1`, `h2`, `h3`, `custom` | `"h1"` | Slide header source — Header text from a running H1/H2/H3, or a custom string. |
| `headerCustomText` | string (empty = automatic) | `""` | Custom slide header — Header text when source is Custom. Empty hides the title. |
| `headerHeight` | number, 20 to 80 | `32` | Slide header height — Height of the in-stage header bar in px. |
| `headerFont` | string (empty = automatic) | `""` | Slide header font — Font of the header bar text; empty follows the slide font. |
| `headerFontSize` | number, 8 to 32 | `13` | Slide header text size — Header text size in px. |
| `footerText` | string (empty = automatic) | `""` | Slide footer text (deprecated) — Deprecated: migrated into footerLeftText. Kept so older settings still load. |
| `footerLeftText` | string (empty = automatic) | `""` | Slide footer left text — Left footer template with {title}, {chapter}, {section}, {subsection}, {page}, {total} and {date}. |
| `footerCenterText` | string (empty = automatic) | `""` | Slide footer center text — Center footer template with {title}, {chapter}, {section}, {subsection}, {page}, {total} and {date}. |
| `footerRightText` | string (empty = automatic) | `""` | Slide footer right text — Right footer template with {title}, {chapter}, {section}, {subsection}, {page}, {total} and {date}. |
| `footerFont` | string (empty = automatic) | `""` | Slide footer font — Font of the footer text and page number; empty follows the slide font. |
| `footerFontSize` | number, 8 to 32 | `11` | Slide footer text size — Footer text size in px. |
| `headerColor` | string (empty = automatic) | `""` | Slide header color — CSS hex color of the header bar, or empty to follow the accent color. |
| `headerTextColor` | string (empty = automatic) | `""` | Slide header text color — CSS hex color of the header text, or empty for white. |
| `headerOpacity` | number, 10 to 100 | `100` | Slide header opacity — Header bar opacity in percent. |
| `footerRuleWidth` | number, 0 to 6 | `1` | Slide footer divider width — Thickness of the line above the footer in px (0 hides it). |
| `footerColor` | string (empty = automatic) | `""` | Slide footer text color — CSS hex color of the footer text, or empty to follow the theme. |
| `footerBackground` | string (empty = automatic) | `""` | Slide footer background — CSS hex color behind the footer, or empty for none. |
| `footerOpacity` | number, 10 to 100 | `100` | Slide footer opacity — Footer opacity in percent. |
| `progressHeight` | number, 1 to 16 | `3` | Progress bar thickness — Thickness of the progress bar in px. |
| `progressColor` | string (empty = automatic) | `""` | Progress bar color — CSS hex color of the progress bar, or empty to follow the accent color. |
| `progressOpacity` | number, 10 to 100 | `100` | Progress bar opacity — Progress bar opacity in percent. |
| `progressShadow` | boolean | `false` | Progress bar glow — Soft glow under the progress bar. |
| `showFooter` | boolean | `true` | Show footer bar — Show the Beamer-style footer strip on the stage. |
| `footerStart` | one of `first`, `second` | `"first"` | Slide footer start — Show the footer from the first slide, or skip the first and start on slide 2. |
| `showProgress` | boolean | `false` | Show progress bar — Show a thin progress bar along the bottom of the stage. |
| `stageShadow` | boolean | `true` | Stage shadow — Cast a drop shadow under the slide stage. |
| `stageRadius` | number, 0 to 24 | `10` | Stage corner radius — Corner radius of the slide stage in px (0 = sharp / Beamer-like, up to 24). |
| `codeFrame` | boolean | `true` | Slides code frame — Draw a border around fenced code blocks. |
| `codeFrameColor` | string (empty = automatic) | `""` | Slides code frame color — CSS hex color, or empty to follow the slide foreground. |
| `codeFrameRadius` | number, 0 to 24 | `8` | Slides code corner radius — Corner radius of code blocks, in px (0–24). |
| `codeFrameBorder` | number, 0 to 8 | `1` | Slides code frame stroke — Border width of the code frame, in px (0–8). |
| `codeFrameWidth` | number, 40 to 100 | `100` | Slides code block width — Maximum width of code blocks, as percent of the slide (40–100). |
| `tableStyle` | one of `plain`, `grid`, `lines`, `banded`, `booktabs`, `ruled` | `"booktabs"` | Table style — Word- and LaTeX-inspired table presets (default Booktabs). |
| `tableBorderWidth` | number, 0.25 to 3 | `0.75` | Table border width — Rule / grid stroke thickness in pt (0.25–3). |
| `tableTransparency` | number, 0 to 100 | `100` | Table background transparency — Transparency of table cell fills in percent: 100 lets the page show through, 0 keeps opaque rows. |
| `tableHeaderRowBold` | boolean | `true` | Bold table header row — Make the first row (column headers) bold. |
| `tableHeaderColumnBold` | boolean | `false` | Bold table first column — Make the first column (row headers) bold. |
| `tableHeaderRowAlign` | one of `auto`, `left`, `center`, `right` | `"auto"` | Slides table header row alignment — Text alignment of the table header row; auto keeps the table style's own. |
| `tableHeaderColumnAlign` | one of `auto`, `left`, `center`, `right` | `"auto"` | Slides table header column alignment — Text alignment of the first column; auto keeps the table style's own. |
| `tableColumnWidth` | one of `auto`, `equal` | `"auto"` | Slides table column width — Table column sizing: auto fits each column to its content, equal gives every column the same width. |
| `tableWidth` | number, 40 to 100 | `100` | Slides table width — Overall table width as a percent of the slide content (40–100). |
| `tableFontPercent` | number, 60 to 100 | `100` | Table text size — Table text size as a percentage of slide body text. |
| `listStyle` | one of `compact`, `normal`, `relaxed` | `"normal"` | List style — Vertical density for unordered and ordered lists. |
| `blockquoteWeight` | one of `light`, `normal`, `strong` | `"normal"` | Blockquote weight — Border and emphasis weight for blockquotes. |
| `hrWeight` | one of `light`, `normal`, `strong` | `"normal"` | Divider weight — Stroke weight for horizontal rules. |
| `hrThickness` | number, 0 to 8 | `0` | Divider thickness — Thickness of horizontal rules in px; 0 follows the divider weight. |
| `hrStyle` | one of `solid`, `dashed`, `dotted`, `double` | `"solid"` | Divider line style — Line style of horizontal rules. |
| `hrColor` | string (empty = automatic) | `""` | Divider color — Color of horizontal rules, as a CSS color; empty keeps the divider weight's own. |
| `imageWidth` | one of `natural`, `wide`, `full` | `"wide"` | Slides image width — How wide images may grow on a slide. |
| `imageAlign` | one of `left`, `center`, `right` | `"center"` | Slides image alignment — Horizontal placement when images sit on their own line. |
| `imageWrap` | one of `none`, `left`, `right` | `"none"` | Slides image wrap — Whether following text wraps beside the image. |
| `imageBorderStyle` | one of `none`, `solid`, `dashed`, `dotted`, `double` | `"none"` | Slides image border style |
| `imageBorderWidth` | number, 0 to 12 | `1` | Slides image border width — Image border thickness in px (0–12). |
| `imageBorderColor` | string (empty = automatic) | `""` | Slides image border color — CSS hex color, or empty to follow the slide foreground. |
| `imageRadius` | number, 0 to 32 | `0` | Slides image corner radius — Image corner radius in px (0–32). |
| `showTextCount` | boolean | `false` | Show character / word count — Display character and word counts beside zoom. |
| `showPageCount` | boolean | `false` | Show page count — Display the slide count beside zoom. |
| `showFileSize` | boolean | `false` | Show file size — Display the document file size beside zoom. |
| `strongColor` | string (empty = automatic) | `""` | Slides bold color — Color for bold (**strong**) body text. Empty inherits the body color. |
| `codeBackground` | string (empty = automatic) | `""` | Slides code background color — Background of fenced code blocks, as a CSS color; empty keeps the code theme's own. |
| `blockquoteBackground` | string (empty = automatic) | `""` | Slides quote background color — Background of block quotes, as a CSS color; empty keeps the quote weight's own. |
| `blockquoteColor` | string (empty = automatic) | `""` | Slides quote text color — Text color of block quotes, as a CSS color; empty keeps the quote weight's own. |
| `blockquoteBarColor` | string (empty = automatic) | `""` | Slides quote bar color — Color of the vertical bar of block quotes, as a CSS color; empty keeps the quote weight's own. |
| `imageScale` | number, 10 to 100 | `100` | Slides image scale — Display size of images as a percentage of the size chosen by Slides image width. |
| `noteFont` | string (empty = automatic) | `""` | Slide notes font — Font of the speaker-notes strip; empty follows the slide font. |
| `noteFontSize` | number, 8 to 32 | `14` | Slide notes text size — Speaker-notes strip text size in px. |
| `noteColor` | string (empty = automatic) | `""` | Slide notes text color — Text color of the speaker-notes strip, as a CSS color; empty follows the theme. |
| `noteBackground` | string (empty = automatic) | `""` | Slide notes background color — Background of the speaker-notes strip, as a CSS color; empty uses the theme's own panel shade. |
| `noteBorderStyle` | one of `none`, `solid`, `dashed`, `dotted`, `double` | `"none"` | Slide notes border — Border style of the speaker-notes strip. |
| `noteBorderWidth` | number, 0 to 12 | `1` | Slide notes border width — Border width of the speaker-notes strip in px. |
| `noteBorderColor` | string (empty = automatic) | `""` | Slide notes border color — Border color of the speaker-notes strip, as a CSS color; empty follows the theme accent. |
| `noteShadow` | boolean | `false` | Slide notes shadow — Drop shadow under the speaker-notes strip. |
| `noteOpacity` | number, 10 to 100 | `100` | Slide notes opacity — Opacity of the speaker-notes strip as a percentage. |
| `noteRadius` | number, 0 to 32 | `10` | Slide notes corner radius — Corner roundness of the speaker-notes strip in px. |

## Card

- **Settings id:** `jupyterlab-kuusi:card`
- **User file:** `~/.jupyter/lab/user-settings/jupyterlab-kuusi/card.jupyterlab-settings`
- **About:** Flashcard (Card) view settings — which heading level is a card's front, the deck order, the desk background, the card's own border/shadow/radius/width, which bits of UI show, the flip effect, and the shared Text / Paragraph / Elements typography for the back of each card.

| Setting | Values | Default | Description |
|---|---|---|---|
| `frontHeadingLevel` | one of `2`, `3`, `4` | `2` | Card front heading level — Which heading level (##, ### or ####) starts a new card; its text is the front, the content under it is the back. |
| `order` | one of `sequential`, `shuffle`, `priority` | `"sequential"` | Card order — Sequential (document order), Shuffle (random order), or Priority (cards you get wrong, or haven't seen in a while, more often). Never changes the source file. |
| `theme` | one of `classic`, `paper`, `night`, `sepia`, `forest`, `ocean`, `mono` | `"classic"` | Card theme — Which theme the desk and card colors started from. Picking a theme sets the desk, the card's face, border and corners, and the text colors and font together. |
| `cardColor` | string (empty = automatic) | `""` | Card face color — Color of the card's face. Empty follows JupyterLab's own color. |
| `frontColor` | string (empty = automatic) | `""` | Card front text color — Color of the text on the front of a card. Empty inherits. |
| `background` | one of `theme`, `paper`, `newspaper`, `eye-care`, `ink`, `sepia`, `mist` | `"theme"` | Card desk background — Pane color behind the deck. |
| `backgroundColor` | string (empty = automatic) | `""` | Card desk background color — Custom CSS color for the pane behind the deck; empty follows the preset above. |
| `cardBorderColor` | string (empty = automatic) | `""` | Card border color — CSS color of the card's own border; empty follows the theme border color. |
| `cardBorderWidth` | number, 0 to 4 | `1` | Card border width |
| `cardRadius` | number, 0 to 32 | `12` | Card corner radius |
| `cardShadow` | one of `none`, `light`, `normal`, `strong` | `"normal"` | Card shadow |
| `cardWidth` | number, 480 to 840 | `640` | Card width — Maximum width of the deck, in px (480–840). |
| `cardPaddingY` | number, 12 to 48 | `28` | Card padding (top/bottom) — Space above and below the card's text, in px (12–48). |
| `cardPaddingX` | number, 12 to 48 | `32` | Card padding (left/right) — Space left and right of the card's text, in px (12–48). |
| `cardsPerRow` | one of `1`, `3`, `4`, `5` | `1` | Cards per row — 1 shows one card at a time; 3, 4 or 5 lay that many cards side by side (fewer when the pane is narrow), each flipping on its own — for skimming a deck fast. |
| `frontAlign` | one of `left`, `center`, `right` | `"center"` | Card front text alignment — Horizontal alignment of the text on the front of a card. |
| `backAlign` | one of `auto`, `left`, `center`, `right` | `"auto"` | Card back text alignment — Horizontal alignment of the text on the back of a card. Auto follows the paragraph and heading alignment settings. |
| `showStats` | boolean | `true` | Show stats line — Show the Correct / Incorrect / Accuracy line below the deck. |
| `flipEnabled` | boolean | `true` | Flip — Off shows the back straight away — a review pass, not a quiz. |
| `showFlipHint` | boolean | `true` | Show flip hint — Show the "Flip" hint in the corner of an unflipped card. |
| `flipEffect` | one of `reveal`, `fade`, `flip3d`, `dualColumn` | `"reveal"` | Flip effect — Reveal: the back expands below the front. Fade: the same, cross-faded in. Flip3d: the whole card rotates, the back replacing the front. DualColumn: Dual column's own page turn, confined to the right pane. |
| `dualColumnEnabled` | boolean | `false` | Dual column — Show the front and back side by side as two fixed columns, instead of one flipping card. |
| `dualColumnDividerColor` | string (empty = automatic) | `""` | Divider color — CSS color of the line between the two Dual column panes. Empty follows the theme border color. |
| `dualColumnDividerWidth` | number, 0 to 4 | `1` | Divider width — Thickness of the Dual column divider, in px (0–4). |
| `dualColumnDividerStyle` | one of `solid`, `dashed`, `dotted`, `double` | `"dashed"` | Divider style — Line style of the Dual column divider. |
| `dualColumnAxis` | one of `vertical`, `horizontal` | `"vertical"` | Page turn axis — Which way the Dual column "Page turn" flip effect hinges: vertical (left/right, like a book page) or horizontal (top/down, like a calendar page). |
| `imageScale` | number, 10 to 100 | `100` | Card image scale — Display size of images as a percentage of the size chosen by Card image width. |
| `font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` | `"arial"` | Card body font |
| `fontSize` | ['number', 'string'] | `14` | Card body font size — Body size in points. Older named sizes (xs, sm, ...) are still read. |
| `color` | string (empty = automatic) | `""` | Card body color |
| `strongColor` | string (empty = automatic) | `""` | Card bold color — Color for bold (**strong**) body text. Empty inherits the body color. |
| `letterSpacing` | number, 0 to 3 | `0` | Card letter spacing |
| `lineHeight` | number, 0.9 to 2.4 | `1.55` | Card leading |
| `paragraphSpacing` | number, 0 to 48 | `10` | Card paragraph spacing |
| `paragraphIndent` | number, 0 to 72 | `0` | Card paragraph indent |
| `paragraphAlign` | one of `left`, `justify` | `"left"` | Card paragraph alignment |
| `linkStyle` | one of `default`, `underline`, `accent` | `"default"` | Card link style |
| `headers` | object |  | Card headers — Styling for any sub-headings inside the back of a card. |
| `headers.h1` | object |  |  |
| `headers.h1.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h1.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h1.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h1.align` | one of `left`, `center`, `right` |  |  |
| `headers.h2` | object |  |  |
| `headers.h2.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h2.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h2.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h2.align` | one of `left`, `center`, `right` |  |  |
| `headers.h3` | object |  |  |
| `headers.h3.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h3.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h3.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h3.align` | one of `left`, `center`, `right` |  |  |
| `headers.h4` | object |  |  |
| `headers.h4.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h4.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h4.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h4.align` | one of `left`, `center`, `right` |  |  |
| `headers.h5` | object |  |  |
| `headers.h5.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h5.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h5.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h5.align` | one of `left`, `center`, `right` |  |  |
| `headers.h6` | object |  |  |
| `headers.h6.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h6.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h6.color` | string |  | CSS hex color, or empty to follow the page foreground. |
| `headers.h6.align` | one of `left`, `center`, `right` |  |  |
| `codeStyle` | one of `plain`, `muted`, `contrast` | `"muted"` | Card code style |
| `codeTheme` | one of `notebook`, `python`, `javascript`, `r`, `julia`, `sql`, `rust`, `matlab`, `shell` | `"notebook"` | Card code palette — Language-inspired syntax colors (Notebook follows JupyterLab). |
| `codeFont` | one of `mono`, `menlo`, `consolas`, `monaco`, `source-code-pro`, `fira-code`, `jetbrains-mono`, `cascadia` | `"mono"` | Card code font |
| `codeFontSize` |  | `"xs"` | Card code font size |
| `codeFrame` | boolean | `false` | Card code frame |
| `codeFrameColor` | string (empty = automatic) | `""` | Card code frame color |
| `codeBackground` | string (empty = automatic) | `""` | Card code background color |
| `blockquoteBackground` | string (empty = automatic) | `""` | Card quote background color |
| `blockquoteColor` | string (empty = automatic) | `""` | Card quote text color |
| `blockquoteBarColor` | string (empty = automatic) | `""` | Card quote bar color |
| `codeFrameRadius` | number, 0 to 24 | `6` | Card code corner radius |
| `codeFrameBorder` | number, 0 to 8 | `1` | Card code frame stroke |
| `codeFrameWidth` | number, 40 to 100 | `100` | Card code block width |
| `tableStyle` | one of `plain`, `grid`, `lines`, `banded`, `booktabs`, `ruled` | `"booktabs"` | Table style — Word- and LaTeX-inspired table presets (default Booktabs). |
| `tableBorderWidth` | number, 0.25 to 3 | `0.75` | Table border width — Rule / grid stroke thickness in pt (0.25–3). |
| `tableTransparency` | number, 0 to 100 | `100` | Table background transparency — Transparency of table cell fills in percent: 100 lets the page show through, 0 keeps opaque rows. |
| `tableHeaderRowBold` | boolean | `true` | Bold table header row — Make the first row (column headers) bold. |
| `tableHeaderColumnBold` | boolean | `false` | Bold table first column — Make the first column (row headers) bold. |
| `tableHeaderRowAlign` | one of `auto`, `left`, `center`, `right` | `"auto"` | Card table header row alignment |
| `tableHeaderColumnAlign` | one of `auto`, `left`, `center`, `right` | `"auto"` | Card table header column alignment |
| `tableColumnWidth` | one of `auto`, `equal` | `"auto"` | Card table column width |
| `tableWidth` | number, 40 to 100 | `100` | Card table width — Overall table width as a percent of the text column (40–100). |
| `listStyle` | one of `compact`, `normal`, `relaxed` | `"normal"` | List style — Vertical density for unordered and ordered lists. |
| `blockquoteWeight` | one of `light`, `normal`, `strong` | `"normal"` | Blockquote weight — Border and emphasis weight for blockquotes. |
| `hrWeight` | one of `light`, `normal`, `strong` | `"normal"` | Divider weight — Stroke weight for horizontal rules. |
| `hrThickness` | number, 0 to 8 | `0` | Divider thickness — Thickness of horizontal rules in px; 0 follows the divider weight. |
| `hrStyle` | one of `solid`, `dashed`, `dotted`, `double` | `"solid"` | Divider line style — Line style of horizontal rules. |
| `hrColor` | string (empty = automatic) | `""` | Divider color — Color of horizontal rules, as a CSS color; empty keeps the divider weight's own. |
| `imageWidth` | one of `natural`, `wide`, `full` | `"wide"` | Card image width |
| `imageAlign` | one of `left`, `center`, `right` | `"center"` | Card image alignment |
| `imageWrap` | one of `none`, `left`, `right` | `"none"` | Card image wrap |
| `imageBorderStyle` | one of `none`, `solid`, `dashed`, `dotted`, `double` | `"none"` | Card image border style |
| `imageBorderWidth` | number, 0 to 12 | `1` | Card image border width |
| `imageBorderColor` | string (empty = automatic) | `""` | Card image border color |
| `imageRadius` | number, 0 to 32 | `0` | Card image corner radius |

## Mind Map

- **Settings id:** `jupyterlab-kuusi:plugin`
- **User file:** `~/.jupyter/lab/user-settings/jupyterlab-kuusi/plugin.jupyterlab-settings`
- **About:** jupyterlab-kuusi settings.

| Setting | Values | Default | Description |
|---|---|---|---|
| `theme` | one of `notebook`, `soft`, `outline`, `paper`, `board`, `black`, `minimal` | `"notebook"` | Mind map theme — Named preset that applies Line, Node, Background, and Font settings together. |
| `font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` | `"notebook"` | Mind map body font — Font family for Body nodes. |
| `editFont` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` | `"notebook"` | Mind map edit font — Font family while editing cell source (before render). |
| `displayFont` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` | `"notebook"` | Mind map display font — Font family for rendered markdown/HTML output. |
| `editFontSize` | number, 8 to 37.5 | `14` | Mind map edit font size — Body size while editing cell source, in CSS px (8–16). |
| `displayFontSize` | number, 8 to 37.5 | `14` | Mind map display font size — Body size for rendered markdown/HTML output, in CSS px (8–16). |
| `unifyEditDisplayFont` | boolean | `false` | Unify edit and display fonts — Keep edit and display font family and size the same. |
| `matchNotebookFont` | boolean | `false` | Match notebook fonts — Use the same font family as the classic notebook (ipynb). |
| `color` | string (empty = automatic) | `""` | Mind map body color — Body text color. Empty follows the node foreground. |
| `letterSpacing` | number, 0 to 3 | `0` | Mind map letter spacing — Tracking for Body nodes, in pt (0–3). |
| `lineHeight` | number, 0.9 to 2.4 | `1.5` | Mind map leading — Line-height multiplier for Body nodes (0.9–2.4). |
| `paragraphSpacing` | number, 0 to 48 | `0.5` | Mind map paragraph spacing — Vertical space between paragraphs inside a node, in pt (0–48). |
| `paragraphIndent` | number, 0 to 72 | `0` | Mind map paragraph indent — First-line indent inside Body nodes, in pt (0–72). |
| `paragraphAlign` | one of `left`, `justify` | `"left"` | Mind map paragraph alignment |
| `linkStyle` | one of `default`, `underline`, `accent` | `"default"` | Mind map link style |
| `headers` | object | see below | Mind map headings — H1–H3 style tree frames. H4–H6 style titles inside a card. Defaults match Body so existing maps do not jump. |
| `headers.h1` | object |  |  |
| `headers.h1.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h1.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h1.color` | string |  | CSS hex color, or empty to follow the node foreground. |
| `headers.h1.align` | one of `left`, `center`, `right` |  |  |
| `headers.h2` | object |  |  |
| `headers.h2.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h2.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h2.color` | string |  | CSS hex color, or empty to follow the node foreground. |
| `headers.h2.align` | one of `left`, `center`, `right` |  |  |
| `headers.h3` | object |  |  |
| `headers.h3.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h3.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h3.color` | string |  | CSS hex color, or empty to follow the node foreground. |
| `headers.h3.align` | one of `left`, `center`, `right` |  |  |
| `headers.h4` | object |  |  |
| `headers.h4.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h4.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h4.color` | string |  | CSS hex color, or empty to follow the node foreground. |
| `headers.h4.align` | one of `left`, `center`, `right` |  |  |
| `headers.h5` | object |  |  |
| `headers.h5.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h5.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h5.color` | string |  | CSS hex color, or empty to follow the node foreground. |
| `headers.h5.align` | one of `left`, `center`, `right` |  |  |
| `headers.h6` | object |  |  |
| `headers.h6.font` | one of `notebook`, `system-ui`, `arial`, `helvetica`, `segoe-ui`, `verdana`, `tahoma`, `trebuchet`, `georgia`, `times`, `palatino`, `garamond`, `cambria`, `songti`, `heiti`, `kaiti`, `fangsong` |  |  |
| `headers.h6.fontSize` |  |  | A size step, or a custom size in CSS px. |
| `headers.h6.color` | string |  | CSS hex color, or empty to follow the node foreground. |
| `headers.h6.align` | one of `left`, `center`, `right` |  |  |
| `codeStyle` | one of `plain`, `muted`, `contrast` | `"muted"` | Mind map code style — Appearance of inline code and fenced code blocks inside nodes. |
| `codeTheme` | one of `notebook`, `python`, `javascript`, `r`, `julia`, `sql`, `rust`, `matlab`, `shell` | `"notebook"` | Mind map code palette — Syntax colors for highlighted code. Notebook follows JupyterLab theme colors. |
| `codeFont` | one of `mono`, `menlo`, `consolas`, `monaco`, `source-code-pro`, `fira-code`, `jetbrains-mono`, `cascadia` | `"mono"` | Mind map code font — Monospace face for code inside nodes. |
| `codeFontSize` |  | `"xs"` | Mind map code font size — Size step for code text. |
| `codeFrame` | boolean | `false` | Mind map code frame — Draw a border around fenced code blocks inside nodes. |
| `codeFrameColor` | string (empty = automatic) | `""` | Mind map code frame color — CSS hex color, or empty to follow the node foreground. |
| `codeFrameRadius` | number, 0 to 24 | `6` | Mind map code corner radius — Corner radius of code blocks, in px (0–24). |
| `codeFrameBorder` | number, 0 to 8 | `1` | Mind map code frame stroke — Border width of the code frame, in px (0–8). |
| `codeFrameWidth` | number, 40 to 100 | `100` | Mind map code block width — Maximum width of code blocks, as percent of the node (40–100). |
| `tableStyle` | one of `plain`, `grid`, `lines`, `banded`, `booktabs`, `ruled` | `"booktabs"` | Table style — Word- and LaTeX-inspired table presets (default Booktabs). |
| `tableBorderWidth` | number, 0.25 to 3 | `0.75` | Table border width — Rule / grid stroke thickness in pt (0.25–3). |
| `tableTransparency` | number, 0 to 100 | `100` | Table background transparency — Transparency of table cell fills in percent: 100 lets the page show through, 0 keeps opaque rows. |
| `tableHeaderRowBold` | boolean | `true` | Bold table header row — Make the first row (column headers) bold. |
| `tableHeaderColumnBold` | boolean | `false` | Bold table first column — Make the first column (row headers) bold. |
| `tableHeaderRowAlign` | one of `auto`, `left`, `center`, `right` | `"auto"` | Mind Map table header row alignment — Text alignment of the table header row; auto keeps the table style's own. |
| `tableHeaderColumnAlign` | one of `auto`, `left`, `center`, `right` | `"auto"` | Mind Map table header column alignment — Text alignment of the first column; auto keeps the table style's own. |
| `tableColumnWidth` | one of `auto`, `equal` | `"auto"` | Mind Map table column width — Table column sizing: auto fits each column to its content, equal gives every column the same width. |
| `tableWidth` | number, 40 to 100 | `100` | Mind Map table width — Overall table width as a percent of the node content (40–100). |
| `listStyle` | one of `compact`, `normal`, `relaxed` | `"normal"` | List style — Vertical density for unordered and ordered lists. |
| `blockquoteWeight` | one of `light`, `normal`, `strong` | `"normal"` | Blockquote weight — Border and emphasis weight for blockquotes. |
| `hrWeight` | one of `light`, `normal`, `strong` | `"normal"` | Divider weight — Stroke weight for horizontal rules. |
| `hrThickness` | number, 0 to 8 | `0` | Divider thickness — Thickness of horizontal rules in px; 0 follows the divider weight. |
| `hrStyle` | one of `solid`, `dashed`, `dotted`, `double` | `"solid"` | Divider line style — Line style of horizontal rules. |
| `hrColor` | string (empty = automatic) | `""` | Divider color — Color of horizontal rules, as a CSS color; empty keeps the divider weight's own. |
| `imageWidth` | one of `natural`, `wide`, `full` | `"wide"` | Mind map image width — How wide images may grow inside a node. |
| `imageAlign` | one of `left`, `center`, `right` | `"center"` | Mind map image alignment |
| `imageWrap` | one of `none`, `left`, `right` | `"none"` | Mind map image wrap |
| `imageBorderStyle` | one of `none`, `solid`, `dashed`, `dotted`, `double` | `"none"` | Mind map image border style |
| `imageBorderWidth` | number, 0 to 12 | `1` | Mind map image border width — Image border thickness in px (0–12). |
| `imageBorderColor` | string (empty = automatic) | `""` | Mind map image border color — CSS hex color, or empty to follow the node foreground. |
| `imageRadius` | number, 0 to 32 | `0` | Mind map image corner radius — Image corner radius in px (0–32). |
| `layoutDensity` | one of `compact`, `normal`, `loose` | `"normal"` | Node layout spacing |
| `siblingGap` | number, 0 to 100 | `22` | Sibling node boundary gap — Boundary distance between sibling nodes in the mind map layout. |
| `childGap` | number, 0 to 400 | `52` | Child node boundary gap — Boundary distance between parent and child nodes in the mind map layout. |
| `equalNodeWidth` | boolean | `false` | Equal width — When true, every mind map node uses the same width. When false, nodes can be resized individually. |
| `adaptiveNodeWidth` | boolean | `false` | Fit content — When true, node width follows content (capped by Node width). With Equal width, all nodes share the widest content width, still capped. |
| `nodeWidth` | number, 160 to 960 | `700` | Node width — Default mind map node width in pixels. When Fit content is on, this is the maximum width. |
| `treeDirection` | one of `TB`, `BT`, `LR`, `RL` | `"LR"` | Tree direction |
| `background` | one of `default`, `business-blue`, `eye-care`, `newspaper`, `sea-blue`, `tech-blue`, `grass-green`, `avocado`, `stone-gray`, `red-wall`, `ink`, `custom` | `"default"` | Canvas background color |
| `backgroundPattern` | one of `none`, `plain`, `grid`, `grid-dense`, `dots`, `dots-dense`, `gradient` | `"none"` | Canvas background pattern |
| `backgroundColor` | string | `"#d6ecff"` | Custom canvas background color |
| `showUpdatedTimestamp` | boolean | `true` | Show mind map updated time — Display the notebook file last-modified time in the bottom-left corner of the mind map. |
| `showNodeCount` | boolean | `true` | Show mind map node count — Display the node count beside zoom in the bottom-right corner. |
| `showCellNumbers` | boolean | `true` | Show cell numbers — Display the 1-based cell index on each notebook mind map card. |
| `showTextCount` | boolean | `false` | Show character / word count — Display character and word counts beside zoom. |
| `showPageCount` | boolean | `false` | Show page count — Display page count beside zoom. |
| `showFileSize` | boolean | `false` | Show file size — Display the notebook file size beside zoom. |
| `appearance` | object | `{}` | Line and node appearance |
| `appearance.edgeStyle` | one of `solid`, `dashed`, `dotted`, `long-dash`, `dash-dot`, `dense-dot`, `sparse-dash` | `"solid"` |  |
| `appearance.edgeRoute` | one of `straight`, `curve`, `orthogonal`, `rounded-orthogonal` | `"orthogonal"` | Edge route — How connectors bend between parent and child nodes. |
| `appearance.edgeArrowDirection` | one of `none`, `end`, `start`, `both` | `"none"` |  |
| `appearance.edgeArrowStyle` | one of `triangle`, `stealth`, `diamond`, `circle`, `open` | `"triangle"` |  |
| `appearance.edgeWidth` | string | `"3pt"` |  |
| `appearance.edgeColor` | string (empty = automatic) | `""` |  |
| `appearance.edgeTaper` | boolean | `false` | Taper lines with depth — Connector lines get thinner toward the leaves. |
| `appearance.edgeMinWidth` | string | `"1pt"` | Minimum line width — Lower bound for tapered connector lines. |
| `appearance.edgeBranchColors` | one of `off`, `rainbow`, `pastel`, `mono` | `"off"` | Branch colors — Color each first-level branch's connectors differently. |
| `appearance.nodeFillColor` | string (empty = automatic) | `""` | Map node fill — Default fill for mind map nodes. Empty uses the theme. Per-node overrides use cell metadata. |
| `appearance.nodeFillTransparency` | number, 0 to 100 | `0` | Map node fill transparency — Transparency of mind map node fills in percent (0 = opaque, 100 = see-through). |
| `appearance.nodeBorderStyle` | one of `solid`, `dashed`, `dotted` | `"solid"` |  |
| `appearance.nodeBorderWidth` | string | `"1px"` |  |
| `appearance.nodeBorderColor` | string (empty = automatic) | `""` |  |
| `appearance.nodeBorderCorner` | one of `sharp`, `rounded`, `ellipse` | `"rounded"` |  |
| `appearance.nodeBorderRadius` | string | `"8px"` |  |
| `appearance.selectionGlowColor` | string (empty = automatic) | `""` | Selection glow color — Glow color for the selected mind map node. Empty uses the theme brand color. |
| `appearance.selectionGlowWidth` | string | `"2px"` | Selection glow width — Glow ring width for the selected mind map node. |
| `appearance.hoverGlowColor` | string (empty = automatic) | `""` | Hover glow color — Edge glow when the pointer is over a mind map node. Empty follows the map node border color when set; otherwise blue (#1976d2). |
| `appearance.hoverGlowWidth` | string | `"1px"` | Hover glow width — Glow ring and soft halo size when hovering a mind map node (same presets as node border width). |
| `appearance.levelStyles` | object | `{}` | Per-level node style — Fill and border overrides for the map root, level 1, level 2, and deeper nodes. Empty fields follow the map-wide setting. |
| `appearance.levelStyles.root` | object | `{}` |  |
| `appearance.levelStyles.l1` | object | `{}` |  |
| `appearance.levelStyles.l2` | object | `{}` |  |
| `appearance.levelStyles.deep` | object | `{}` |  |
| `appearance.nodePaddingX` | string (empty = automatic) | `""` | Node padding (horizontal) — Left inset of mind map cards. Empty uses the theme. |
| `appearance.nodePaddingY` | string (empty = automatic) | `""` | Node padding (vertical) — Top and bottom inset of mind map cards. Empty uses the theme. |
| `strongColor` | string (empty = automatic) | `""` | Mind map bold color — Color for bold (**strong**) body text. Empty inherits the body color. |
| `zoomMinPercent` | number, 5 to 100 | `20` | Minimum zoom (%) — Lowest zoom percentage the canvas allows. |
| `zoomMaxPercent` | number, 100 to 800 | `200` | Maximum zoom (%) — Highest zoom percentage the canvas allows. |
| `wheelZoomSpeed` | number, 0.25 to 3 | `1` | Wheel zoom speed — Multiplier for wheel and pinch zoom intensity. |
| `wheelBehavior` | one of `pan`, `zoom` | `"pan"` | Mouse wheel — Whether the plain mouse wheel pans or zooms the canvas. |
| `openView` | one of `selected`, `root`, `fit`, `last` | `"selected"` | On open — Where the camera goes when a mind map opens. |
| `codeBackground` | string (empty = automatic) | `""` | Mind Map code background color — Background of fenced code blocks, as a CSS color; empty keeps the code theme's own. |
| `blockquoteBackground` | string (empty = automatic) | `""` | Mind Map quote background color — Background of block quotes, as a CSS color; empty keeps the quote weight's own. |
| `blockquoteColor` | string (empty = automatic) | `""` | Mind Map quote text color — Text color of block quotes, as a CSS color; empty keeps the quote weight's own. |
| `blockquoteBarColor` | string (empty = automatic) | `""` | Mind Map quote bar color — Color of the vertical bar of block quotes, as a CSS color; empty keeps the quote weight's own. |
| `imageScale` | number, 10 to 100 | `100` | Mind map image scale — Display size of images as a percentage of the size chosen by Mind map image width. |

## Markdown preview and editor

- **Settings id:** `jupyterlab-kuusi:markdown-preview`
- **User file:** `~/.jupyter/lab/user-settings/jupyterlab-kuusi/markdown-preview.jupyterlab-settings`
- **About:** Linked navigation between Markdown editor and preview.

| Setting | Values | Default | Description |
|---|---|---|---|
| `autoReload` | boolean | `true` | Editor auto reload — When enabled, keep the Markdown preview open and synced to the editor cursor while editing. |
| `activeLineStyle` | one of `default`, `highlight`, `bold`, `bar`, `off` | `"default"` | Markdown editor line number highlight — How the line number of the cursor's line is marked: default, highlight, bold, bar or off. |
| `activeLineColor` | string (empty = automatic) | `""` | Markdown editor line number color — Color of the highlighted line number as a CSS hex color; empty uses the Kuusi green. |
| `capsuleAutoCollapse` | boolean | `true` | Auto collapse capsule — Fold the view capsules (Article, Book, Slides, Mind Map) into a round Kuusi mark until the pointer reaches them. |
| `previewAutoReload` | boolean | `true` | Preview auto reload — When enabled, reload the Markdown preview when the file changes on disk. |

## Kuusi Settings (default openers, notebook colours, auto reload)

- **Settings id:** `jupyterlab-kuusi:default-openers`
- **User file:** `~/.jupyter/lab/user-settings/jupyterlab-kuusi/default-openers.jupyterlab-settings`
- **About:** Choose which file types open with Kuusi by default in the file browser.

| Setting | Values | Default | Description |
|---|---|---|---|
| `useKuusiForNotebook` | boolean | `true` | Notebooks (.ipynb) — Enable Kuusi View for notebooks (Article / Mind Map from the toolbar). |
| `useKuusiForMarkdown` | boolean | `true` | Markdown (.md) — Enable Kuusi View for Markdown (Article / Slides / Mind Map from the toolbar). |
| `useKuusiForAgent` | boolean | `true` | AI Agent (.agent) — Open .agent chat files with Kuusi AI Agent from the file browser. Off opens them in the plain Editor. |
| `cellBarColor` | string (empty = automatic) | `""` | Command-mode cell bar color — CSS hex color of the bar beside the selected notebook cell in command mode. Empty keeps JupyterLab's own color. |
| `autoReloadDefault` | boolean | `true` | Auto reload notebooks by default — Reload notebook views when the .ipynb file changes on disk. |
| `markdownAutoReloadDefault` | boolean | `true` | Auto reload Markdown by default — Reload Markdown views when the .md file changes on disk. |
| `cellBarEditColor` | string (empty = automatic) | `""` | Edit-mode cell bar color — CSS hex color of the bar beside the notebook cell being edited. Empty follows the command-mode bar color. |
| `cellBorderColor` | string (empty = automatic) | `""` | Selected cell border color — CSS hex color of the border round the selected notebook cell. Empty keeps JupyterLab's own color. |
| `enabledViews` | list of `article`, `mindmap`, `slides`, `card`, `book`, `cells` | `["article", "mindmap", "slides", "card"]` | Enabled views — Views shown in the view menu. Book and Cells are off by default (still experimental); turn them on here. |
| `splitViewOnOpen` | boolean | `true` | Open views beside the editor — Switching from Editor to a view (Article, Book, Mind Map, Slides) in the view menu splits the pane, with the view opening beside the editor. Turn this off to open the view as a plain tab next to the editor instead. The Launcher's "Kuusi" entry and "Toggle split editor and view" always split either way. |
| `enableAiChat` | boolean | `false` | Kuusi AI Agent (experimental) — Show Kuusi AI Agent in the Launcher and command palette. Off by default (experimental): talk to Claude, Cursor, Antigravity, or Codex via ACP and insert replies block-by-block. |
| `aiAgent` | one of `claude`, `cursor`, `antigravity`, `codex`, `copilot`, `opencode` | `"claude"` | Kuusi AI: default agent backend — Which ACP agent a new chat starts on. 'claude' → claude-agent-acp; 'cursor' → cursor-agent acp; 'antigravity' → agy acp; 'codex' → codex-acp; 'copilot' → copilot --acp --stdio; 'opencode' → opencode acp. Each agent must be installed and signed in. You can also switch per chat from the input-bar picker. |
| `aiDefaultMode` | one of `default`, `plan`, `acceptEdits`, `auto`, `bypassPermissions` | `"default"` | Kuusi AI: default mode for new chats — Permission posture a new chat starts in. 'default' (Manual) asks before edits; 'plan' is read-only; 'acceptEdits' auto-writes. |
| `aiSendMode` | one of `enter`, `modEnter`, `button` | `"button"` | Kuusi AI: how to send a message — Which keystroke sends the prompt from the chat input. 'enter' = Enter sends (Shift+Enter is a newline); 'modEnter' = Cmd/Ctrl+Enter sends (Enter is a newline); 'button' = only the Send button sends (Enter is a newline). Default is 'button'. |
| `aiActivityCollapse` | one of `auto`, `expanded` | `"auto"` | Kuusi AI: collapse activities — Whether a finished turn's activities (thinking and tool calls) auto-collapse to a one-line 'Worked · N steps' summary. 'auto' (default) collapses them; 'expanded' keeps them open. |
| `aiQueueMode` | boolean | `false` | Kuusi AI: queue mode — Send a message while the agent is still working (or while the queue already has one waiting) and it is queued instead of sent. Edit, remove, send immediately or drag to reorder the waiting messages above the input. Off by default. |
| `autosaveInterval` | number, 10 to 60 | `30` | Notebook & Markdown auto-save interval (seconds) — How often Kuusi auto-saves your open notebook and Markdown files, in seconds (10–60). Backed by JupyterLab's single document autosave timer, so notebook and Markdown share this one value. A shorter interval loses less on a crash. Default 30. |
| `aiAutosaveInterval` | number, 10 to 60 | `30` | AI chat auto-save interval (seconds) — How often Kuusi auto-saves the AI chat to its .agent file, in seconds (10–60). Independent of the notebook/Markdown interval. Default 30. |
| `aiInsertButtonColor` | string (empty = automatic) | `""` | Kuusi AI: insert button color — CSS hex color of the [+] button that inserts an AI reply block into the active document. Empty keeps the neutral default. |
| `aiInsertButtonStyle` | one of `hover`, `always`, `filled`, `plain` | `"hover"` | Kuusi AI: insert button style — Look of the [+] insert button. 'hover' shows it on hover (default); 'always' keeps it visible; 'filled' is a solid colored button; 'plain' is just the glyph with no border. |
| `aiBlockBorder` | boolean | `false` | Kuusi AI: reply block border — Draw a border around each AI reply block that has a [+] insert button. Off by default. |
| `aiBlockBorderColor` | string (empty = automatic) | `""` | Kuusi AI: reply block border color — CSS hex color of the reply block border. Empty falls back to the insert button color, or the theme border when that is also empty. |
| `aiBlockBorderWidth` | number, 1 to 6 | `1` | Kuusi AI: reply block border thickness — Thickness of the reply block border in pixels (1–6). Default 1. |
| `aiBlockBorderStyle` | one of `solid`, `dashed`, `dotted`, `double` | `"solid"` | Kuusi AI: reply block border style — Line style of the reply block border. Default solid. |
| `aiBlockBackgroundColor` | string (empty = automatic) | `""` | Kuusi AI: reply block background color — CSS hex color of the reply block background, independent of the border. Empty keeps it transparent (default). |
| `aiBlockShadow` | boolean | `false` | Kuusi AI: reply block shadow — Draw a soft shadow around each AI reply block that has a [+] insert button. Tinted with the insert button color when set. Off by default. |
| `aiBlockRadius` | number, 0 to 24 | `6` | Kuusi AI: reply block corner radius — Corner radius of the AI reply block frame in pixels (0 = sharp, larger = rounder). Applies when the border and/or shadow is on. Default 6. |
| `aiUserMsgStyle` | one of `terminal`, `bubble`, `plain` | `"terminal"` | Kuusi AI: sent message style — Look of your sent message in the chat. 'terminal' (default) is a '>'-prefixed echo, left-aligned; 'bubble' is a right-aligned coloured bubble; 'plain' is just the text. |
| `aiUserMsgColor` | string (empty = automatic) | `""` | Kuusi AI: sent message color — CSS hex color of your sent message — the message text and '>' marker (terminal / plain), or the bubble background (bubble). Empty keeps the theme defaults. |
| `aiStrongColor` | string (empty = automatic) | `""` | Kuusi AI: bold text color — CSS hex color for bold (**strong**) text in AI reply blocks. Empty inherits the body color. |
| `aiEmColor` | string (empty = automatic) | `""` | Kuusi AI: italic text color — CSS hex color for italic (*em*) text in AI reply blocks. Empty inherits the body color. |
| `aiShowTimestamps` | boolean | `true` | Kuusi AI: show message timestamps — Show the date and time above each user message and AI reply in the chat. On by default. |
| `aiInputBorderColor` | string (empty = automatic) | `""` | Kuusi AI: input box border color — CSS hex color of the chat input box's border. Empty keeps the theme border. |
| `aiInputBackgroundColor` | string (empty = automatic) | `""` | Kuusi AI: input box background color — CSS hex color of the chat input box's background. Empty keeps the theme layout color. |
| `aiInputBackgroundOpacity` | number, 10 to 100 | `100` | Kuusi AI: input box background opacity — Opacity of the chat input box's background in percent (10–100). The border and the text you type stay fully opaque. Default 100. |
| `aiMenuBorderColor` | string (empty = automatic) | `""` | Kuusi AI: pop-up menu border color — CSS hex color of the border of the pop-up menus above the chat input (agent switcher, @-mention file list). Empty keeps the theme border. |
| `aiMenuBackgroundColor` | string (empty = automatic) | `""` | Kuusi AI: pop-up menu background color — CSS hex color of the background of the pop-up menus above the chat input (agent switcher, @-mention file list). Empty keeps the theme layout color. |
| `aiMenuTextColor` | string (empty = automatic) | `""` | Kuusi AI: pop-up menu text color — CSS hex color of the item text in the pop-up menus above the chat input (agent switcher, @-mention file list). Empty keeps the theme text color. |
| `aiPanelBackgroundColor` | string | `"#2d6a4f"` | Kuusi AI: Queue / session panel background color — CSS hex color of the background of the Queue card and the session ("Ready") drawer above the chat input. Empty keeps the theme layout color. Default matches the chat input box's own default background. |
| `aiPanelBackgroundOpacity` | number, 10 to 100 | `20` | Kuusi AI: Queue / session panel background opacity — Opacity of the Queue card / session drawer background in percent (10–100). Default 20. |
| `outlineMenuOpacity` | number, 10 to 100 | `100` | Outline menu background opacity — Opacity of the Outline dropdown's background in percent (10–100), shared by the Article/Markdown view, the Notebook toolbar and the Editor toolbar. Default 100. |
| `viewOrder` | list of `article`, `mindmap`, `slides`, `card`, `book`, `cells` | `["article", "mindmap", "slides", "card", "book", "cells"]` | View button order — Left-to-right order of the Article / Mind Map / Slides / Cards / Book / Cells buttons in the view menu. The first one opens by default. |
