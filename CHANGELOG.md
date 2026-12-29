# Changelog

All notable changes to Kuusi are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.3.4] - 2026-12-29

### Added

- **Kuusi Settings**: the About page links to the website.
- **Kuusi for VS Code** (preview): Mind Map, Article, Slides and Cards beside the editor for `.md` files, and Kuusi AI chats, without Python. Not in the Marketplace yet. From this version on it has the same version number as the JupyterLab extension. Tutorial: [English](https://github.com/xianghancao/kuusi/blob/main/docs/vscode-guide.md), [中文](https://github.com/xianghancao/kuusi/blob/main/docs/vscode-guide.zh-CN.md).

### Fixed

- **Kuusi AI**: a `.agent` file that cannot be read, because it is damaged or not fully synced yet, is left as it is. Opening and closing it replaced it with an empty chat. The chat now says that the file could not be read.
- **Kuusi AI**: a chat with an unusual line break in it (U+2028, U+2029 or U+0085, as pasted from some web pages and documents) can be saved again.
- **Article**: **Export → PDF** no longer prints white text on black pages under a dark JupyterLab theme. Pages whose background follows the theme print light; a background you chose, such as Ink, prints as it is.
- **Slides**: in a narrow pane the page buttons move above the zoom bar, which covered them.
- **View switcher**: views switch when the button is pressed, like tabs. A click made while the toolbar was still arranging itself, such as right after opening a view, could be lost.
- **Kuusi Settings**: readable in a narrow window; its pages are then a row on top instead of a column that squeezed the text.
- **View toolbar**: the "…" menu of a narrow view no longer lists **Export** and **Sync** twice.
- **Format toolbar**: the caret stays in place after Quote, List, a heading or an insert. It jumped to the start of the text, and what was typed next landed there.
- **Cells**: in a narrow pane a cell no longer touches the selection bar on its left, and the empty line above it is gone.
- **Mind Map, Cells**: every heading starts a node, as in Markdown itself. Headings without a blank line between them ended up in one node. Headings underlined with `===` or `---` count too; `#` lines in code, HTML, formulas and front matter do not. Headings typed into a Mind Map node become nodes when you leave it.
- **Mind Map**: editing a node near the edge no longer pushes the map and its buttons sideways, and a node changed in the source editor right after being edited in the map no longer disappears.
- **Kuusi Settings**: no longer opens on another page than the last one when the mouse happens to be where its tabs appear.
- **Kuusi AI**: the agent guide is readable in a narrow pane; the list of agents is then on top instead of beside the text.
- **Article, Book, Slides**: pages shrink to fit a narrow pane instead of being cut off at the sides. Fitting stopped at 40% zoom; it now goes down to 20%.

### Changed

- **Kuusi AI**: the buttons above a chat are icons, so that they fit in a narrow pane together with the connection. Point at one to see its name.
- **Format toolbar**: four buttons instead of eight. **Math**, **Table**, **Image** and **Link** are now pages of **+ Insert**, which repeated them; nothing they offered is gone. **+ Insert** adds something new, **Aa**, the heading button and **List** change text that is there.

## [0.3.3] - 2026-12-24

### Fixed

- **Mind Map, Cells**: typing no longer loses letters in a Markdown file. In a Mind Map node, a short pause ended editing and dropped what came next; in the source editor with the view open beside it, letters could vanish and line breaks appear, because the view wrote its older copy back. Going back to the source editor after editing a node no longer moves the focus into the map after the first letter.
- **View switcher**: a click on a view is no longer sometimes ignored. Any command change rebuilt the buttons, and a rebuild between pressing and releasing the mouse lost the click.
- **View switcher**: changing views no longer flickers, most visibly when switching to **Slides**. The new view was split off the editor before the old one closed, so for a moment there were three panes and it laid itself out a sliver wide. It now takes the old view's place.
- **Book**: the page turn now turns a page. A single leaf swings around the spine with the page you are leaving on its front and the arriving one on its back, and it follows a drag. Before, a blank sheet covered the whole spread, and after the first opening it was drawn out of sight.
- **Book**: every page now has the same margins. The side facing the spine had none (text on the right page touched the paper's edge), and from the second opening on, each page started a little higher and showed a slice of the previous one at its top.

### Changed

- **Book** comes after **Cards** in the view switcher by default. It stays off by default (Settings → Enabled views). An order you set yourself is kept.

## [0.3.2] - 2026-12-24

### Fixed

- **JupyterLab 4.7**: `jupyter labextension list` no longer marks Kuusi as incompatible. The accepted `@jupyterlab/toc` range stopped at JupyterLab 4.6.
- **Kuusi AI**: the session drawer and the queue keep their scrollbar visible when there is more below (macOS hid it until you scrolled).
- **Toolbar menus**: a tall menu (such as **+ Insert**) in a short window no longer slides up over the toolbar; it stays below (or above) its button and scrolls.
- **Kuusi AI**: a queued prompt being dragged to a new place now follows the pointer. It stayed in its old slot, hidden behind the row that moved up into it. A queue long enough to scroll now scrolls when the row is held at its top or bottom edge.
- **Kuusi AI**: renaming a `.agent` file no longer leaves a second copy under the old name. The chat's session kept the path it was opened with, so the next autosave (and the save on close) packed the conversation to the old name again. The chat now tells the server when the file is renamed or moved, and saves go to the new path.
- **Kuusi AI**: bold next to Chinese punctuation now renders. `**Credit portfolio（信贷组合）**可以…` showed its asterisks because CommonMark does not let a closing `**` follow punctuation and precede a letter, and Chinese has no spaces to satisfy it. The chat repairs such spans when it displays a reply (code and math are left alone); the text inserted into a document is unchanged, so the same line still shows asterisks in a plain Jupyter Markdown cell.
- **Settings → Upgrade**: the install command names the Python running this server (as before) but now quotes the path, so a path with spaces (`C:\Program Files\…`, a home folder with a space) works; uses `uv pip install --python …` when that Python has no pip (a uv venv); and replaces itself with the exact command once the server answers, instead of staying on the generic `pip install` if the panel was opened first.
- **Kuusi AI**: a display formula is no longer split into two blocks, each with a stray `$$`. The reply was cut where the formula had a blank line inside it, or where one line was just `=` (Markdown reads that as a heading underline). The whole `$$ … $$` is now one block, and the blank lines inside it are dropped — LaTeX does not allow them, and the chat's renderer showed such a formula as plain text.
- **Kuusi AI**: a reply's image with a relative path (`![fig](Notes/figures/plot.png)`) now shows instead of a broken-image icon. The chat renders Markdown with a registry that had no URL resolver, so the browser looked for the file relative to the page address; it now resolves the path against the Jupyter root directory (where the agent runs) and loads it through the Contents API. Paths that start with `/` or point outside the Jupyter root are still not resolved.

### Added

- **Online demo**: try the views in a browser without installing anything, from the website. It runs on JupyterLite; edits are kept in your browser, code cells do not run, and Kuusi AI is not included.
- **Kuusi AI**: a **Split** button next to **New** starts a new chat to the right of the current one, so two agents can be compared side by side. Each chat keeps its own input box, queue and session.
- **Kuusi AI**: every sent prompt has **Copy** and **Edit** buttons under it. Edit puts the text back in the input box to change and send as a new prompt; the earlier prompt and its reply stay as they are.
- **Kuusi AI**: the status bar above the input shows how full the model's context window is (orange from 80%); open it for the token numbers. It appears after the first reply, for agents that report it.
- **Kuusi AI**: an **Actions** section in the status-bar drawer with preset prompts — Summarize chat, Polish text, Make slides, Make mind map. A click puts the prompt into the input box to adjust and send; the slides and mind map ones ask the agent to save a new Markdown file.
- **Insert menu**: type `/` at the start of a line in a Markdown editor, a notebook Markdown cell, or a Mind Map / Cells node to open a menu of things to insert — Heading 1–6, bulleted, numbered and to-do lists, quote, table, code block, inline and display math, image and link — grouped as Basic, Layout, Math and code, and Media. Keep typing to narrow it (`/todo`, `/head 2`), then **Enter** or **Tab** to insert, **↑/↓** to move, **Esc** to close. Everything it writes is plain Markdown. It stays out of code cells and fenced code blocks.
- **Insert menu (toolbar)**: the Markdown format toolbar (Markdown editor, notebook cells, Mind Map and Cells nodes) starts with a **+ Insert** button. It opens a **Recommended** grid of the most-used blocks (Body, H1–H4, bulleted / numbered / to-do list, quote, code, link, image, table, inline and display math) above the full list grouped Basic / Layout / Math and code / Media — the same items as the `/` menu.

## [0.3.1] - 2026-12-21

### Added

- **Kuusi AI**: the "Add an agent" guide has a page on **Local & DeepSeek models** — running a local model (Ollama, LM Studio, vLLM) or DeepSeek through OpenCode, and DeepSeek through Claude Code.
- **Kuusi AI**: the "Add an agent" setup guide has a **Run** button next to each install/sign-in/PATH-check command, alongside Copy — opens (or reuses) a terminal and types the command in for you, so you don't have to switch windows and paste it yourself.
- **Settings → Version → Upgrade**: the pip-upgrade commands now have the same **Run** button, and the primary install command names the exact Python running this Jupyter server (e.g. `/opt/miniconda3/bin/python3.14 -m pip install -U jupyterlab-kuusi`) instead of plain `pip`, which can resolve to a different environment in the terminal it runs in.
- **Kuusi AI**: the "Add an agent" guide's Node.js prerequisite now has an actual install command (nvm on macOS/Linux, winget on Windows) with Run/Copy, not just a check command and a link to nodejs.org.
- **Outline button**: the classic Notebook and plain Markdown Editor toolbars get an "Outline" button at the far left (before Save) listing the document's headings; click one to jump to its cell or line. Article and Markdown rendered views get the same button in their own toolbar, jumping to the heading in the page.
- **Outline button**: a sticky H1–H6 row at the top of the list sets how deep it goes (H2 by default); the panel is narrower and each level indents by 4 characters instead of a fixed 14px.
- **Outline button**: a drag handle at the top lets the menu float free of its toolbar button to anywhere on screen; Settings → Default files → Outline menu adds a background opacity slider (10–100%, default 100), shared by the Article/Markdown view, the Notebook toolbar and the Editor toolbar.
- **Kuusi AI**: Settings → Kuusi AI → Reply block frame now has a dedicated border color, thickness (1–6px) and style (solid/dashed/dotted/double), plus an independent background color — on top of the existing border/shadow toggles and corner radius. All off/empty by default (no background, no border), so a reply block looks the same as before until you turn one on.
- **Outline button**: a close button at the top-left of the menu; clicking a heading now jumps without closing the menu — only the close button, Escape, or an outside click does.
- **Outline button**: drag the menu's bottom or right edge to resize it manually; the chosen size survives switching H1–H6 depth and stays put on the next reposition, the same way a dragged-free position already does.
- **Kuusi AI**: a new "Outline" toolbar button lists every prompt sent in the chat; click one to jump to it in the transcript. Unlike the other Outline menus, this one is inline (pushes the transcript down), not a floating dropdown, since it sits beside live-streaming content rather than over a static document. Covers both newly sent prompts and ones replayed from a reopened `.agent` file's saved history.

- **Outline button**: every Kuusi view (Article, Book, Slides, Card, Cells, Mind Map) now shows Outline as an icon at the far left of its toolbar, before the view switcher — the same icon as on the Notebook and Editor toolbars, instead of a text pill after the switcher.
- **Slides**: Page ▸ Title page has **Heading alignment** and **Body alignment** (Auto / Left / Center / Right), so the title page's heading and its body (author, date, text) can be centered independently.
- **Editor**: the Kuusi Edit toolbar's **Aa** menu has **Smaller text** (`<small>`) and **Larger text** (`<big>`), toggled like Underline and Highlight and removed by Clear formatting.
- **Cells**: a **Number cells** button on the toolbar shows `[n]` in every cell's prompt column; off by default, remembered per browser.
- **Kuusi AI**: the drawer's Activity section is split into **Agent Activity** (tool calls, as before) and **User Activity** — when prompts were sent in this chat, as a GitHub-style calendar or a bar chart over the last 14 days, whichever you pick.
- **Kuusi AI**: the Claude, Cursor and Gemini cards got the same structure (Claude: macOS/Linux, Windows, Windows CMD, Homebrew, WinGet, npm; Gemini: npm, Homebrew, MacPorts; Cursor: macOS/Linux), with an Update command wherever the docs give one.
- **Kuusi AI**: the Codex card in the "Add an agent" guide is reorganised after the official Codex install page — Install the Codex CLI (tabs for macOS/Linux, Windows, npm and Homebrew, each with its Install and Update command, your platform first), then Sign in, then the ACP adapter, then Confirm PATH.
- **Card**: Appearance has **Front text alignment** (Left / Center / Right, Center by default as before) and **Back text alignment** (Auto / Left / Center / Right) as two separate settings; Auto keeps the paragraph and heading alignment, the others set every line on the back.
- **Kuusi AI**: two more agents — **GitHub Copilot** (`copilot --acp --stdio`, ACP public preview; needs a Copilot subscription) and **OpenCode** (`opencode acp`) — in the backend picker, the `aiAgent` setting and the "Add an agent" guide (install tabs, sign-in, PATH check). Their picker marks are GitHub's Copilot Octicon (MIT) and OpenCode's brand symbol from opencode.ai/brand, each in a light and a dark variant.
- **Kuusi AI**: the agent picker shows which agents can be used. Each row has a badge — **Ready** (connected successfully from this browser before), **Installed** (found on the server's PATH, sign-in not yet confirmed) or **Set up** (not installed; dimmed, and clicking it opens the guide on that agent instead of switching). The picker button carries a green dot when the current agent is connected and a red one when it is not installed. Install status comes from a new `GET kuusi-ai/agents` route.
- **Outline button**: the "Float" toggle is now a push-pin. The menu starts pinned under its button (pin pressed); click the pin — or drag the handle — to unpin it and let it float. Expand / collapse all moved from the top row to just above the heading list, as in Jupyter's table of contents.
- **Cells**: the floating Kuusi edit toolbar (Aa, Body, List, Math, Table, Image, Link) now appears over the cells, as on a plain notebook, and edits the selected cell.
- **Outline menu**: the default width is 60% of what it was (the right edge still drags wider), corners are less round, and heading text is cut with an ellipsis (full text in the tooltip). While pinned it sits under its button and cannot be moved (the drag grip is hidden); only unpinned does it float and drag, and pinning again snaps it back under the button.
- **Outline menu**: **Expand all** now also shows every level (it switches the depth filter to H4+); before, with the default H2 depth nothing was folded and it appeared to do nothing. A new **locate** button after Expand / Collapse all scrolls the list to the heading the cursor is in, unfolding its parents and widening the depth if needed.
- **Outline menu**: the heading list uses the same 13px size as JupyterLab's own table of contents, regular weight (the current heading stays bold) and the brightest UI text color, instead of the chrome menus' 11px semi-bold; the depth, tool and fold buttons are brighter too.
- **Outline menu**: opens below the toolbar, flush with its bottom edge, instead of over it; it is now 172px wide (twice the briefly shorter default) and at most 3/4 of the height it had before.
- **Outline menu**: the close button and drag grip now show only while the menu floats; pinned, the whole top row is gone and the menu is shorter. The grip is centered on the menu (it sat off-center beside the close button).
- **Capsule menus**: one skeleton across views — Theme · Desk · *view* · Text · Paragraph · Elements — where the third menu holds what is specific to that view. Slides: **Page → Slide**. Mind Map: Layout, Node and Line are now one **Map** menu (three captioned groups), placed after Desk. Card: the old Deck and Appearance menus became **Desk** (the desk background) and **Card** (Deck, shape, flip, stats, dual column).
- **Fullscreen**: every view's corner button — Slides' play button included — is now the square-corners fullscreen mark (four brackets out to enter, in to leave). In fullscreen a **menu** button appears to the left of it: click it to show the capsule menu (Theme, Desk, … ), click again to hide it. The capsule starts hidden each time, so the stage stays clean; the menu button is how you change settings mid-show. While a slideshow plays, only the fullscreen and menu buttons stay (the zoom and status pills are hidden as before).
- **Slides**: the speaker-notes button under the stage is a note icon with the word "Notes" in a pill, instead of a bare "▤" at half opacity that did not say what it opened.
- **Card**: a new **Layout** in Card ▸ Deck — one card at a time (as before) or **3, 4 or 5 cards in a row**, for skimming a deck fast (vocabulary and the like). Each card flips on its own and has its own Correct / Incorrect; **Flip all** shows or hides every back on screen; the arrows page a whole row; the pane shows fewer cards when it is too narrow for the number you picked. Setting: `cardsPerRow`.
- **Card**: a **Theme** menu (first in the capsule) with seven themes — Classic, Paper, Night, Sepia, Forest, Ocean, Mono. A theme sets the desk, the card's face, border and corners, the front's color, and the back's text color and font together; hover previews, click applies, and any change afterwards marks the menu "customized" (with Restore). New in Card ▸ Shape: **Card color** and **Front text color** (settings `cardColor`, `frontColor`, `theme`). Resetting Desk or Card now goes back to the theme's look, not to Classic.
- **Cards**: the view is now called **Cards** in the view switcher, the view settings and the README, like Slides and Cells (a view of a set of things); the capsule menu for the card itself stays **Card**. File-type handler names ("Kuusi Markdown Card", "Kuusi Notebook Card") are unchanged, so existing default-opener settings keep working.
- **Cells**: the view has its own tab icon (stacked cells) instead of the generic Kuusi mark.

### Changed

- **Kuusi AI**: **Gemini is replaced by Antigravity** (`agy acp`). Google no longer lets personal accounts use Gemini CLI — its ACP session is rejected — and points to the Antigravity CLI instead. The agent id changes from `gemini` to `antigravity`; a saved `aiAgent` setting or `.agent` chat that still says `gemini` falls back to the default agent, so pick Antigravity again once.
- **Kuusi AI**: the "Add an agent" guide is a main-area tab again, with the agents in a list on the left and one agent's page on the right instead of one long page. npm now comes first among the install methods, and the notes say which CLIs already speak ACP.
- **Cards**: no longer marked experimental, and now on by default in the view switcher (Settings → Enabled views). Book and Cells stay off by default. Existing users keep the views they already chose; turn Cards on in **Launcher → Kuusi → Settings → Views and order** if it is not showing.
- **Slides**: the corner button is the same expand/collapse icon as every other view's fullscreen button (it still starts the slideshow; only the tooltip says so).
- **Article**: the Outline button moved off the capsule's "appearance" cluster (behind Theme/Desk/Page) and onto the render-view toolbar itself, right next to the Article/Mind Map/Slides switcher — reachable in one click instead of two.

### Fixed

- **Slides**: the overview (all pages) thumbnails now look like the real slides. They held only the bare slide body, so they lacked the header, footer, page number, progress bar and every style keyed on the stage (title / section / columns layouts); each thumbnail is now built from the same stage the live view draws.
- **Mind Map**: the capsule menu row is 30px tall like every other view (the undo / redo buttons were 26px and stretched it to 34px).
- **Fullscreen**: the capsule menu sat 28px lower in Article, Book and Card than in Mind Map and Slides (it hung below the document toolbar, which fullscreen hides); it now sits at the very top in every view.
- **Cells**: typing at a normal pace in a cell no longer stops the input after a few characters. The view wrote each edit to the file and then, 150 ms later, reloaded the cells from that text — dropping whatever had been typed meanwhile and replacing the cell's editor, so later keystrokes went to a dead editor. It now recognises the file change as its own echo and leaves the cells alone.
- **Article**: with Page ▸ Layout set to **Scroll**, fullscreen (and any zoom above 100%) pushed the text off the left edge and made the end of the document unreachable; the scaled column is now centered and scrolls to its end.
- **Kuusi AI**: a prompt no longer gets stuck showing "Working…" forever after the agent's subprocess hangs (most often after the chat has sat idle for a while and its connection to the model provider stalls) — the server now notices when the agent goes silent for too long, surfaces an error, and restarts it so your next message goes through instead of silently landing in the Queue card.
- **Kuusi AI Queue**: dragging a queued prompt to reorder it is pointer-based now instead of native HTML5 drag-and-drop, which could silently never start on a trackpad gesture (no error, the row just didn't move) — same technique as the Outline menu's drag handle. Hovering a queued prompt now highlights it.
- **Mind Map**: switching away from it (to Article, Book or Slides) no longer logs an uncaught "Widget is not attached" error — its notebook pane is now detached the normal way, while still genuinely connected, instead of only noticing after the fact that it already isn't.
- **Render-view switching**: closing the view being left now waits for Lumino's `disposed` signal instead of trusting `widget.close()`'s return — observed directly to leave a widget still fully attached. A separate, still-open issue: switching views repeatedly can log a `removeChild` error from deep inside Lumino's own dock layout; it reproduces with any two views (not specific to Mind Map) and hasn't broken rendering in testing so far.

## [0.3.0] - 2026-12-09

### Changed

- **Full tier**: the View stack (Article, Book, Mind Map, Slides, Card) and export now register on every PyPI install, not just the source tree — PyPI 0.2.x shipped Mind Map only.
- **Views**: Article and Slides are now enabled by default, alongside Mind Map (previously opt-in); Article opens first when there's no view history yet. Book and Card stay off by default and marked "Experimental".

### Added

- **Card View**: appearance/chrome toolbar — desk background, card border/shadow/radius/width, flip effect, and stats/flip-hint visibility.
- **Card View**: the back face now shares the Text / Paragraph / Elements typography capsule with Article/Book/Slides/Mind Map, so a typography change applies across all views the same way Book's does.
- **Card View**: deck order is Sequential / Shuffle / **Priority** (new) — Priority reviews the weakest cards first (most net mistakes), tie-broken by least-recently-seen, recomputed each lap.
- **Slides**: independent title-page margins (Title page section); a Table font size slider; separate "Slide header/footer start" (first/second page); the footer is now left/center/right text instead of one field (old single-footer setting still migrates automatically).
- **Kuusi AI**: a `.agent` chat now remembers which backend (Claude/Cursor/Gemini/Codex) and model it last used and restores both on reopen, instead of always falling back to the global defaults.
- **Kuusi AI**: the Queue card and session ("Ready") drawer background color and opacity are now adjustable (Settings → Kuusi AI → Queue & session panel), defaulting to the same green/20% as the chat input box.

### Fixed

- **Mind Map**: Markdown ↔ notebook sync is now an incremental cell diff instead of a full reset, so unchanged nodes keep their identity and the canvas no longer flashes on every edit (e.g. the AI "+" insert).
- **Mind Map / Notebook outline**: dragging a Body cell to a heading level (or pasting a subtree with changed levels) now actually adds the `#` marker to its Markdown source — previously a non-heading cell could look promoted in the outline while its source stayed plain text.
- **Slides export/print**: exported and printed PDFs now render at a fixed design size per aspect ratio (16:9/4:3/1:1) instead of following the canvas's current on-screen zoom, so the page proportions no longer drift after you've zoomed the deck; printing uses a real popup window (falls back to a hidden iframe if the popup is blocked); the saved PDF's filename now follows the deck's title.
- **Format toolbar** (Notebook / Mind Map editors): dropdown menus (text style, color, math, table) sometimes did nothing on click — a brief focus loss while clicking was mistaken for leaving edit mode, which closed the menu first. Clicks on menu items, swatches, and table cells no longer steal focus.
- **Article (paged layout)**: the page sheet no longer occasionally collapses to a few pixels wide when switching into paged mode.
- **Kuusi AI**: copying from a "Show Markdown source" block no longer wraps the copied text in code-fence markers.
- **Kuusi AI**: the top toolbar buttons (New / Save / Guide / Search / Settings) no longer stay visually "pressed in" after a click.
- **Kuusi AI**: Queue items can be dragged to reorder again (a mousedown on the row's text was starting a text selection instead of the drag); queued-item age now shows `<1m`/`<5m`/`<15m`/`<30m`/`<45m` before falling back to `<1h`.
- **Kuusi AI**: switching "Mode" in the chat drawer now calls ACP's real `session/set_mode` instead of the unrelated `set_config_option` mechanism — fixes Cursor's Agent/Plan/Ask switch (and any "Auto"-style permission posture) silently doing nothing.
- **Kuusi AI**: a short (≤3 line) referenced cell/selection in a sent message was illegible under the "bubble" sent-message style (its text had no color of its own and inherited one that matched its own card background).

## [0.2.9] - 2026-11-08

### Added

- **Kuusi AI Agent**: multi-agent ACP backend (Claude and Cursor), chat drawer, file/cell drop onto the composer, and an agent setup guide.
- **Slides speaker notes** chrome in **Desk → Note** (font, colours, border, shadow, opacity, corner radius). The old Elements → Note tab is gone.
- **Slides padding**: keep Compact / Normal / Loose presets, plus separate vertical and horizontal px sliders (Page → Padding).
- **Slides vector PDF** print path (same idea as Article page-by-page export).

### Fixed

- **Article PDF / print**: pages no longer all show page 1 (print align was locking onto the first sheet in the full clone); missing content from the hollow-clone path is fixed by sharing Overview’s full live clone.
- **Article overview** thumbnails match the live desk again.
- **Notebook browsing**: the viewport no longer jumps to the end of the document while the selected cell stays put (windowed remount / position sync / `scrollIntoView`).
- jupyter-myst frontmatter no longer duplicates headings; notebook command-mode cell bar colour restored where it had drifted.
- AI status bar no longer shows the “esc to stop” hint.

### Changed

- GitHub Release is created when a version tag is published; docs use the lowercase repository name in links.

## [0.2.8] - 2026-10-17

### Added

- **Image scale** slider (Elements → Image → Size) in Article, Book, Slides and Mind Map. It scales percentage widths too (MyST `:width:`, HTML `width="40%"`).
- **Page overview** (Article and Slides): press **G** or use the ▦ button for a grid of page thumbnails; click one to jump to it. Article needs the Paged layout.
- **Header & footer** is its own menu in Article and Slides (it used to sit inside Page). Both get font, size and colour; Slides also gets bar height, opacity, divider thickness, footer background, a footer text template (`{title}`, `{chapter}`, `{section}`, `{subsection}`, `{page}`, `{total}`, `{date}`), and a **Progress** section (thickness, colour, opacity, glow).
- Article: the typesetting options (line spacing presets, orphan lines, hyphenation, first-line indent) moved from Page into **Paragraph**.
- Article fullscreen: the swipe direction is two buttons (↔ / ↕), shown only in fullscreen.
- Slides render MyST `:::{figure}` / `:::{image}` directives (width, alignment, caption) and never split them across pages.
- Kuusi Settings → **Notebook**: colour of the command-mode cell bar, colour of the selected cell border, and a default for **auto reload**.
- **Table column width** (Elements → Table): **Auto fit** sizes each column to its content (new default; JupyterLab's own tables were fixed equal columns), **Equal** gives every column the same width.
- **Divider** (Elements → Quote): thickness slider (0 follows the weight preset), line style (solid, dashed, dotted, double) and color.
- **Auto collapse capsule**: the Article, Book, Slides and Mind Map capsules fold into a round Kuusi mark and unfold when the pointer (or keyboard focus, or an open menu) reaches them. Turn it off from the capsule's logo menu (saved in settings, on by default).

### Fixed

- **Kuusi vanished under a Chinese language pack** (`jupyterlab-language-pack-zh-CN`): the zh_CN catalog had the wrong layout, so the plugin failed to activate and both the menu entry and "Open With" disappeared. The catalog now uses JupyterLab's layout, and a catalog that cannot be loaded no longer stops the plugin.
- Notebook auto reload no longer reverts a file whose content did not change (sync clients and indexers touch files after a save), and a real reload keeps the active cell, caret and scroll position instead of jumping to line 1.
- Article fullscreen: zoom looked dead because the page strip was stretched to the whole document and slid off screen.
- Article: no blank scroll area below the last page when zoomed out; the gap above the first page and below the last match.
- Two-column Article exported as one column when the print viewport was narrower than the paper.
- PDF export: a grey strip down the left side and the page shifted right.
- Slides: body text no longer runs under the footer; the footer and page number show even without a deck title; pictures keep their proportions under the height cap.
- The selected notebook cell's bar was green in command mode (same as edit mode); it is Jupyter's blue again unless you set a colour.
- Article's Minimal theme now uses the Mist view colour.
- Notebook editor kept its old width after the split divider was dragged; it now follows the pane.
- Saving a Markdown file no longer sends the editor's caret to line 1 while an Article / Book / Slides / Mind Map view is open.
- Book: in a narrow pane the two-page spread was shifted right and its right page cut off; it is now centered in the pane at any width.
- Holding the split divider made the Article text flash squeezed and garbled; the pages are no longer re-laid out on every divider step.

### Changed

- The default gap between the Article sheet and the edge of its view is halved.

## [0.2.7] - 2026-10-12

**Mind Map** is the default Kuusi view. **Article**, **Book** and **Slides** ship in the package but are switched off by default while they are in testing (turn them on under **Settings → Default files**; they carry a Beta / Experimental tag there). Release-tier gating is no longer applied to plugins, and the Live PDF, TeX, voice recorder, image hub, channel monitor, and ZIP tools are gone from this package (see **Removed**).

### Added

- **Kuusi View** for notebooks and Markdown: editor plus a render pane, switched with **Article / Mind Map / Slides**.
- **Article** reading view: Theme, Page (scroll or paged paper), Header & footer, Text, Paragraph, Headings, Code, and **Image** capsules.
- **Article paged layout**: paper sheets with a desk gap; headings stay with the next block; orphan/widow lines; tall code, tables, and lists split across pages (tables repeat the header; numbered lists keep counting). Images and display math stay intact. Running header, footer, and page numbers on each sheet.
- **Slides** view (Markdown and notebook): the same typography capsules as Article, plus page ratio / split / header & footer.
- **Image** capsule (Article and Slides): alignment (left / center / right), wrap (block, left + wrap, right + wrap), size (natural / wide / full), and border (style, color, weight, corner).
- **Export** on every render view: PDF, PNG, JPEG, WebP, HTML, and download of the source file (a paged Article's PDF is a real-text vector PDF; see Added).
- **Editor ↔ view position sync**: moving the caret or active cell scrolls or pages an open Article / Slides / Mind Map; clicking the view (or changing slide) moves the editor without stealing focus.
- Markdown **mind map**: drop an image onto a node; the file is saved next to the document.
- Mind Map uses the same **Text / Paragraph / Elements** capsules as Article and Slides. Body cards take **Text → Body**; H1–H3 tree frames take **Text → H1–H3**; H4–H6 style titles inside a card. The source-edit font is under **Elements → Text**.
- **Simplified Chinese UI**: domain `jupyterlab_kuusi` with zh_CN gettext catalogs. The chrome follows the JupyterLab language; a frontend map fills strings if the official locale loader misses the pack.
- Theme menu: **Restore theme defaults** — reapplies this theme’s page, background, and appearance. Text and Headings stay as you left them.
- **View menu settings** (Settings → Default files): choose which views appear in the view menu — Article, Book, Mind Map, Slides — and their left-to-right order. Only Mind Map is on by default (Article is tagged Beta, Book and Slides Experimental); the first enabled view opens by default.
- **Capsule menus**: Esc closes an open menu and returns focus to its button; Up / Down / Home / End move between tabs; opening a menu moves focus into it; hover waits a moment before switching tabs; menu scroll position and focus survive a rebuild; open menus follow their button when the panel is resized and scroll when taller than the window.
- **Page menus** group their long tab list (Layout · Surface · Header & footer · Display).
- **Customized dot** on the Theme, Page, and (Mind Map) Layout buttons when settings differ from the theme defaults, plus **Reset page settings** at the bottom of those menus.
- **Theme hover preview**: rest on a theme to see it on the canvas; moving away restores it, clicking applies it. Previews are never saved.
- **Text → Apply text style to all views** copies font, colors, tracking, paragraph spacing / indent / alignment, link style, and heading font / color / alignment to the other views (sizes and line height stay per view).
- **Option legends**: small diagrams on menu choices that are hard to picture from a label — page layout, paper size and orientation, columns, page-number format / start / position, text and paragraph alignment, image alignment / wrap / size / border, link style, list spacing, table style, quote and rule weight. The Text, Paragraph and Elements menus are shared, so Slides and Mind Map get them too.
- **Mind Map — node levels**: Node → **Levels** sets fill, border color / width, and corner radius separately for the root, level 1, level 2, and deeper nodes. A node's own fill still wins; text contrast follows the level fill.
- **Mind Map — lines**: Line → **Taper** makes connectors thinner with depth (minimum width configurable); **Branch colors** (rainbow / pastel / mono) colors each first-level branch, and arrows follow the branch color.
- **Mind Map — node padding**: Node → **Padding** sets horizontal and vertical card insets.
- **Mind Map — fit to window**: ⤢ button beside the zoom controls and **Shift+1** fit the whole map in view.
- **Mind Map — View** (Layout → View): zoom range (minimum 5–100%, maximum 100–800%), mouse wheel behavior (pans, or zooms with Shift to pan) and zoom speed, and what happens on open (center selected node, center root, fit whole map, restore last view per file).
- **Mind Map — touch**: two-finger pinch zoom and pan; a card needs a short press before it drags (a swipe pans the canvas); larger resize and zoom targets on coarse pointers.
- Mind Map canvas respects **prefers-reduced-motion**, and controls show keyboard focus rings.
- **Article — contents page**: Page → Contents inserts a table of contents (dot leaders and page numbers that follow the page-number start) before the text; depth H1–H1…H4 and an optional title. The text after it starts on a new page.
- **Article — heading numbers**: Page → Chapters numbers headings `1`, `1.1`, `1.1.1` or `I`, `1.1` (Roman chapters), from Heading 1 or Heading 2, down to Heading 1, 1–2 or all levels; the numbers appear in the contents and the PDF bookmarks.
- **Article — chapter page break**: start every Heading 1 (or Heading 1–2) on a new page.
- **Article — PDF bookmarks**: exported PDFs carry a nested outline (one entry per heading, linked to its page) and the document title.
- **Article — Chinese fonts**: 宋体, 黑体, 楷体 and 仿宋 under a new Chinese group in every font menu.
- **Article — more paper**: A3, A5, B5 and Legal beside A4 and Letter; the PDF and print page size follow.
- **Article — header & footer**: `{chapter}` and `{date}` placeholders, a rule line under the header and above the footer, and a different (empty) first page.
- **Article — table headers**: Elements → Table → Headers → **Repeat table headers** turns header repetition on long tables on or off.
- **Article — margins**: Page → Margins sets top, bottom, left and right margins in mm (Auto follows Padding) plus a binding gutter.
- **Article — typesetting**: Page → Typesetting adds line-spacing presets (1 / 1.15 / 1.5 / 2), orphan / widow lines, hyphenation, and a first-line indent in characters for Chinese paragraphs.
- **Article — cover page and watermark**: an optional title page (its own Page → Cover page menu: title, author and date) before the contents, and diagonal watermark text on every page.
- **Article — blocks**: code line numbers and tab width, image captions (“Figure N. alt text”), link footnotes (numbered links with an address list at the end), table text size and banded-row color.
- **Article — PDF export**: Page → PDF export turns bookmarks on or off and picks image quality; mirrored header / footer alignment on even pages for bound documents.
- **Article — vector PDF**: Export → **PDF…** prints the paged Article page by page as real text through the system print dialog (“Save as PDF”): sharp, selectable, small. **Add bookmarks and links…** then adds a bookmark tree, contents-page jumps and clickable hyperlinks to the saved file (a macOS print drops them). PDF/HTML file names no longer carry `.ipynb` / `.md`. Image export (PNG / JPEG / WebP) saves the page in view (Article), the open spread (Book) or the current slide.
- **Article — contents**: contents rows are links (in the view and in the PDF); **Show title** and **Show Heading 1** switches.
- **Article — heading numbers**: first numbered level (H1 or H2) and numbered depth (H1, H1–2, all).
- **Article — page numbers**: eight formats (3, 3 / 12, – 3 –, [3], Page 3, Page 3 of 12, iii, III) and a font size.
- **Elements**: code background color; quote background, text and bar colors; table header row / column alignment and background transparency; line numbers, tab width, image captions, table font size and band color, and link footnotes now live in Code / Image / Table / Links. The code and image outlines are both called **Border**.
- **Text menu**: Body and H1–H6 sizes are a seven-step slider plus a point field (Slides keeps its own presets); fonts are a drop-down; fonts, colors and alignment preview live on hover. One text scale for Article, Book and Mind Map.
- **Article themes** each set code, table, list, quote, rule, image and paper border / shadow too.
- **Mind Map**: node fill transparency slider.
- **Views**: a **Sync** menu beside Export (Markdown files) holds **Live preview**; the Markdown editor and notebook toolbars have a **⋯** menu with **Auto reload** and, in the Markdown editor, the cursor-line number style and color.
- **Settings → Feedback**: write a message and send it by email to kuusi.mindmap@gmail.com (or copy it); nothing is uploaded.
- **Pane zoom**: dragging the divider keeps enlarging Article, Book and Slides past 100% (up to 200%).

### Changed

- **Body font size is shown and entered in points** (Article, Book, Slides, Mind Map): 12 pt is the same size as Word's 12 pt (16 px). Stored values stay in px, so existing settings look the same; the default 14 px now reads 10.5 pt, and the range is 6–28 pt.
- **Launcher → Kuusi** shows **Mind Map** and **Settings**. **Book** and **Slides** tiles appear only once you turn those views on under **Settings → Default files**.
- Article image width moved from Page → Images into the **Image** capsule.
- **Article → Page**: Padding now reaches 8 rem (≈ 34 mm; it stopped at 17 mm) and shows its printed size in mm; leading starts at 0.9 (0.5 made lines overlap); Measure explains that it only applies to the scrolling layout, Paper that it switches to the paged layout, and Header / Footer list their placeholders. The Page menu is taller to fit its grouped tabs.
- Export trigger matches the view-switcher pill (fully rounded).
- Dark / light Jupyter themes: Article and Slides page colors follow the Lab theme so body text stays readable.
- Slides settings (theme, type, page chrome) update CSS and header/footer in place. The deck rebuilds only when **split mode** changes.
- Kuusi UI strings no longer stay forced to English; they use the `jupyterlab_kuusi` catalog (and the zh_CN fallback).
- Theme menus have **Restore theme defaults**. Picking a theme does not change fonts or heading styles.
- Release tier gating (`core` / `full`) is no longer applied to plugins; there is no 0.3.0 switch to wait for.
- Article, Book, and Slides share one capsule-header implementation and one Theme menu implementation.
- **Article paged layout** (single column) now lets the browser break pages natively (`column-height`, Chromium 145+) — about 5× faster on a 300-page document and the same page packing — and falls back to the JS paginator elsewhere. Set `localStorage["jupyterlab-kuusi:article-pagination"]` to `"js"` to force the fallback. Code blocks wrap in paged Article (a scrolling block cannot be split across pages).
- Article source ↔ view position sync reads block boundaries from the `marked` lexer instead of a hand-written scanner (exact line ranges; front matter, setext headings and HTML blocks line up).
- **Text** and **Headings** are one capsule on every view: the **Text** menu has **Body** (font, size, colors, tracking, leading) and **H1–H6**. On Mind Map, the node-editing font moved from Text to **Elements → Text**, so each view has one capsule fewer.
- Kuusi Settings strings, the Mind Map cut / copy / paste tooltips, and the view-order panel are translated (zh_CN).
- Mind Map: Cut moves focus to the neighbouring topic and re-seeds the root if the map empties; pasting code cells into a Markdown mind map keeps them as fenced Markdown instead of dropping them on save; **Ctrl/⌘+C** copies selected text inside a card instead of the whole subtree; clicking empty space in the capsule closes open menus.
- **Fonts**: the default is Arial and the sans-serif list is Arial, Verdana, Tahoma and Trebuchet MS, all on both Mac and Windows. “System UI”, “Notebook”, Helvetica Neue and Segoe UI are no longer offered (macOS printed the system font as outlines, so PDFs had no selectable text); saved choices become Arial. Mind Map keeps its own “match the notebook font” switch.
- **Article / Book / Slides are opt-in**: only Mind Map is on by default; the others carry Beta / Experimental tags in Settings.

### Fixed

- Close-tab leaks: Markdown mind-map model-sync handlers, default-opener toolbar subscriptions, and portaled format / Article / Slides menus now disconnect or restore on dispose.
- Mind Map drag: a cancelled pointer (touch takeover, window blur) no longer drops the node; **Esc** cancels a drag; right / middle click no longer starts one; multi-selections from different parents all close their gaps; a failed drop re-syncs the canvas.
- Markdown mind map: opening a file no longer rewrites it (blank-line runs, CRLF, missing final newline) or marks it modified; saving from a hidden mind map can no longer overwrite edits made in the source editor; every edit no longer triggers an extra full reload.
- Mind Map opened in a background tab now centers when it is first shown.
- Article paged layout: code blocks no longer run up to 8 px into the bottom margin when split; a heading is no longer left alone at the bottom of a page when its paragraph or table moves on; the JS paginator no longer rebuilds the block list on every step (a 300-page document took ~1.5 s, now ~0.5 s) and cannot loop on a block that will not settle; a very long article is no longer silently left unpaged after 4000 steps.
- Article stays smooth while you drag the split divider: the pane-fit zoom follows the pane continuously instead of jumping in 10% steps, and moving the divider (or changing only the zoom) no longer re-paginates the whole article every frame (a 78-page document dropped from ~56 ms to ~17 ms per frame).
- Settings schemas documented the wrong units for letter spacing, paragraph spacing and first-line indent (they are pt, not em). Article's schema defaults (background pattern, leading, paragraph spacing, code size) now equal the code defaults, so a fresh install no longer shows the Theme / Page "customized" dot. `npm run bench:article:defaults` guards this.
- Article images and files with a literal `%` in the path (`50%.png`) resolve instead of failing.
- Article source map no longer drifts: on a 1100-block document the old scanner lost 7 blocks and misaligned 413.
- Mind Map Markdown toolbar paste no longer drops pasted code cells.
- Article: the page keeps its top margin and sits centred in the desk; tables wrap long words, paths and links inside their cell; table text follows the page color on dark papers; the whole app no longer scrolls up when a contents row is clicked; the sidebar outline and thumbnails keep their scroll position; two-column pages scroll in fullscreen; the HTML export is no longer blank.
- The **Kuusi View** button no longer stays sunken after a click; the contact address is `kuusi.mindmap@gmail.com` (it was `@google.com`).

### Removed

- **Live PDF** (SyncTeX) and the **TeX compile** workspace (TeX / Live PDF now live in academic-toolkit), the **voice recorder**, the **image hub** viewer, the Jupyter **channel monitor**, and workspace **Compress / extract ZIP**, along with their server endpoints and settings schemas. They shipped inactive in 0.2.6.

## [0.2.6] - 2026-09-17

### Added

- **Release tier (core vs full)**: PyPI **0.2.x** activates **core** only — notebook **Mind Map** plus Launcher **Kuusi → Mind Map** and **Settings**. Live PDF, TeX workspace, Markdown preview, Image viewer, Voice recorder, **Transfer speed** (channel monitor), and **Compress** (ZIP) ship in the labextension but stay inactive until **0.3.0** (semver `minor >= 3` → **full** tier). Matching server APIs (TeX compile, channel monitor, compress) are disabled on core as well.
- Kuusi **Settings** (Launcher → **Settings**): card layout with tabs for default file openers, **About** / version (local + PyPI latest), community, and repository; gear badge when a newer PyPI release exists.
- **Launcher → Kuusi** section: **Mind Map** (new notebook in the current folder) and **Settings** on core; additional tiles appear on full tier only.
- Mind Map page toolbar: **mind map icon** (left) opens the **keyboard shortcuts** guide (mind map, formatting, and notes); version, install command, and community links live under **Settings**, not in the page header.
- **Full tier (bundled, inactive on 0.2.x PyPI)**: Live PDF + SyncTeX, TeX compile workspace, Kuusi Markdown preview, image hub, voice recorder, Jupyter **channel monitor** (`jupyterlab-kuusi/channel-monitor/` and standalone `python -m jupyterlab_kuusi.channel_monitor`), workspace **Compress / extract ZIP** (context menu, command palette, launcher tile).

### Changed

- Default openers on **core**: only **Notebooks → Kuusi Mind Map** is configurable; other Kuusi default viewers are ignored until full tier.
- Appearance → **Node**: **Hover glow width** control; **Selection glow width** uses the same presets and preview as border width; status bar timestamp and node/zoom labels follow mind-map chrome font tokens.

### Developer notes

- Local full-tier QA: `localStorage.setItem('jupyterlab-kuusi:release-tier-override', 'full')` then reload JupyterLab.

## [0.2.5] - 2026-08-14

### Added

- Node → Width **Fit content**: card width follows content (capped by Node / Max width); with Equal width, all cards share the widest content width (still capped); measure uses unwrapped content width so short titles do not wrap to two lines; same-parent siblings share a parent-facing edge (left-aligned for LR)
- Empty / untitled notebooks auto-seed an **H1 root** when opened in Kuusi (blank code cell is promoted), so the canvas is never empty
- Page toolbar **Undo / Redo** controls (between Add and Tree), wired to notebook history with stack-aware enable state
- Font size slider labels show approximate px next to the step (e.g. `M · 18px`)
- Format toolbar **Math** menu (after List): secondary tabs for Wrap / Templates / Greek / Symbols (`$`/`$$`, formula tiles, letters, symbols)
- External Markdown paste maps ATX headings into a child outline under the selection (nesting to depth 20; levels beyond H3 keep Body chrome); plain lines without `#` stay flat topics; consecutive **list** items stay in one Body node
- Dropping on a card’s **rear** (bottom for LR/RL, trailing side for TB/BT) nests as a **child**; sibling “after” uses the gap between cards
- Child-drop preview: translucent placeholder sits in the **child lane** behind the target (where the node will land), not on top of the parent; empty space behind a card also counts as nest-as-child
- Format toolbar **Heading**: H1–H3 + Body; trigger shows current level (`H2` / `Body`); nesting deeper than H3 persists with Body chrome (to depth 20); drag-reorder remaps outline levels automatically
- Format toolbar **Heading → Body**: clear outline heading (`#` + metadata) for plain body text

### Fixed

- Kuusi window fullscreen: reparent into a dedicated shell again so Lumino dock absolute positioning no longer breaks the layout
- After a successful node drag, keep selection on the dragged node(s) and leave the viewport pan unchanged
- Opening Kuusi reliably centers the notebook’s active cell (waits for split pane size; re-centers while docking settles)
- Background Pattern: **Grid dense** and **Dots dense** (finer spacing than Grid / Dots)
- Notebook ↔ Kuusi selection sync **centers** the target node (open and clicking a notebook cell)

### Changed

- Theme menu lists each preset **vertically** with a right-side thumbnail (canvas + nodes)
- Status bar fullscreen is two controls: **JupyterLab fullscreen** (jupyter icon) and **Kuusi window fullscreen** (expand)
- Clicking **Kuusi** opens a left/right split (notebook | mind map) instead of replacing the tab; fullscreen stays manual
- Visual outline chrome is **H1–H3**; structural nesting persists to depth **20** via `metadata.kuusi.outlineLevel` (levels 4–20 keep Body chrome and round-trip on reopen)
- Collapse / expand control uses the node border color for its stroke and glyph; fill is that color at 30% opacity
- ⌘/Ctrl+click multi-selects nodes; dragging any selected node moves the whole selection with the same drop logic
- Drag any part of a node card to reorder (except collapse control and right-edge resize)
- Sibling drop preview: cards slide apart to open a slot (iOS-style) instead of top/bottom blue bars; “inside” still shows a ring
- Sibling insert preview: the near side of B/C stays put; the far side slides a full slot (pointer below → upper moves up; pointer above → lower moves down)
- Drag placeholder keeps connectors: edges follow the translucent card and preview the link to the drop parent
- Dragging into the gap between two siblings opens space on both sides (neighbors each move half a slot)
- Dropping far above the top sibling or far below the bottom sibling still counts as insert at first/last
- Layout packs sibling subtrees (no overlap) and centers them on the parent; edges use orthogonal gutters so lines do not cut through nodes
- Secondary dropdown menus max width **460px** (was 560px)
- Collapse control border radius follows Node → Corner
- Sibling gap **0** packs sibling cards flush (no extra layout padding / density floor)
- Line → **Route**: Straight / Curve / Orthogonal / Rounded orthogonal connector paths
- Font → **Link**: toggles to unify edit/display fonts, and to match notebook (ipynb) fonts (both off by default)

### Fixed

- After markdown render / card resize, connectors retarget to the live card center (warm layouts also run one correction measure pass)
- Toolbar secondary menus (Tree / Line / Node / Font / …) clamp and shift to stay inside a narrow Kuusi panel instead of being clipped off-screen
- Large maps: sibling packing no longer leaves nodes in negative coordinates, which clipped SVG connectors out of the viewBox
- External plain-text paste prefers the OS clipboard over stale in-app cell data; Kuusi copy/cut also mirrors cells to the system clipboard
- Kuusi UI strings stay **English** (no Jupyter language-pack mix) until a dedicated locale pack exists
- Copied topic subtrees paste as **children** of the selected node (not siblings); heading levels remap under the target
- Document click handlers for toolbar menus are registered once per mind-map widget and removed on dispose (no longer accumulate after reopen)
- Settings updates write only changed keys and apply once; non-geometry changes (line style, theme colors, background) skip full remeasure/layout
- Selecting nodes syncs Appearance → Node → Fill in place instead of remounting the Line/Node dropdown shells
- Layout/drag/keyboard paths use lightweight cell snapshots (source + kuusi metadata) instead of full notebook `toJSON()`, with an outline cache; warm layouts skip remeasure passes and only hide newly collapsed nodes
- Math format menu opens left-aligned (`right: 0`) so it is not clipped off the right edge of the format cluster
- Drop bands for LR/RL trees: top/bottom = sibling, center = child
- Double-click-to-edit after whole-card drag: delay pointer capture until drag starts, and detect double-tap on pointerup (capture was retargeting dblclick to the viewport)
- Collapse control on trackpads: light tap no longer starts width resize (collapse hit target wins over the right-edge handle)
- Clicking canvas blank while editing reliably renders Markdown and exits edit mode (edit-entry guard no longer blocks user commit)
- After render, node cursor shows grab/pointer instead of staying as a text (I-beam) caret
- Manual pan / node drag no longer triggers stray viewport re-centering when the pointer is released
- JupyterLab ¶ heading anchor links hidden on mind-map nodes (CSS + post-render strip)
- Vertical format toolbar: Aa / Math sub-menus open to the left and stay inside the panel when the header wraps

### Changed

- Format toolbar **Aa** menu uses the same symbol chip grid as Math (B, I, U, …)
- Collapse control shows a hover glow using the node border color
- Removed the left ⋮⋮ drag handle; the whole card remains draggable (except collapse and resize zones)

## [0.2.4] - 2026-07-25

### Added

- Branch **collapse / expand** on parent nodes (chevron + hidden-count badge); **Space** toggles
- Opening Kuusi **centers** the notebook’s current / active cell (one-shot; expands collapsed ancestors if needed)
- Node **width** slider, **Equal width** switch, and **right-edge drag** to resize cards
- Appearance → **Node**: map fill, selected-node fill, border controls, selection glow
- Theme presets: **Notebook** / **Soft** / **Outline** / **Paper** / **Board** / **Black** / **Minimal** (stamp Line + Node + Background + Font)
- Background color **Ink** (used by Black theme)
- Kuusi menu **Community** tab: Discourse feedback topic + X (@KussiMindMap)
- Subtree **Delete** / **Copy** / **Cut** / **Paste**; paste external plain text as child topics
- Line / Node color pickers: **White** swatch

### Changed

- Appearance **Border** → **Node**; page toolbar **Style** → **Theme**; format **Title** → **Heading**
- Page toolbars are frosted-glass capsules; menus use a shared **secondary sidebar** shell
- Kuusi menu: **About** · **Version** · **Repository** · **Community** · **Install** · **Shortcut**
- Font: **Edit** / **Display** tabs; size scale **XXS→XXL** (7 steps)
- Zoom UI: click-to-reveal vertical **20%–200%** slider; pinch / Ctrl+wheel roughly **2×** faster
- Boolean controls use a pill switch; choice rows stay as tiles
- README screenshots under `docs/assets/0.2.4/` (no demo GIF)

### Fixed

- Opening Kuusi from the notebook toolbar no longer crashes
- Selected nodes keep an opaque card fill under JupyterLab selection styles
- Toolbar dropdowns open reliably; narrow header stacks the Aa capsule vertically
- Secondary / product menu text readable in Jupyter Light and Dark
- Enter / Tab insert opens edit mode immediately; Enter on **H1 root** inserts a child (not a floating H1)
- Display font/size changes remeasure and relayout (no overlapping cards)
- Board (and other explicit fills) auto-contrast node text on Jupyter Dark
- Glass capsules use lower fill opacity so backdrop blur is visible
- Zoom slider stays open while dragging; Aa font-color swatches compacted

## [0.2.3] - 2026-07-18

### Added

- Red update badge on the Kuusi logo when the installed version is behind the latest release
- GitHub Actions workflow to publish `jupyterlab-kuusi` to PyPI on `v*` tags (Trusted Publishing)

### Changed

- Install docs lead with `pip install jupyterlab-kuusi` (PyPI); source install is for developers
- Edge arrow markers use SVG user-space units so arrows stay attached to connectors under zoom/pan

### Fixed

- Arrowheads detaching from connector lines (wrong start `refX` + `strokeWidth` markers with CSS `pt` widths)
- Labextension CI build failing on Yarn immutable lockfile checks

## [0.2.2] - 2026-07-18

### Added

- Independent **background pattern** (`plain` / `grid` / `dots` / `gradient`) separate from background color themes
- Edge **arrow direction** and **arrow style** (replaces line cap)
- Node **border corner** modes (`sharp` / `rounded` / `ellipse`) with adjustable radius
- Extra line / border width presets (up to 10pt)
- Soft **hover glow** on non-selected nodes

### Changed

- Rebranded from **Lumen** to **Kuusi** (Finnish for spruce): packages `kuusi-kernel` / `jupyterlab-kuusi`, UI classes `jp-Kuusi*`, document factory **Kuusi Mind Map**
- Parent–child layout gap maximum raised to **200**
- Trackpad pinch / Ctrl+wheel zoom uses exponential scaling with a balanced sensitivity
- Tab inserts a new child **after the current subtree** (at the bottom of siblings)
- Title (heading) button writes markdown `#` markers so structure changes are visible in the notebook
- Fullscreen button targets the document DOM node (avoids federated `instanceof` failures) and uses the Fullscreen API with vendor prefixes
- Status bar z-index and fullscreen hit target improved
- `build:lib` cleans `lib/` first to avoid stale incremental TypeScript output
- Install script uninstalls leftover `jupyterlab-lumen`
- Version sync check (`npm run check:versions`) and production release build check (`npm run test:release-build`)
- Standardized on **npm** only (`package-lock.json`); removed Yarn lockfile and config
- Local install keeps dev labextension build; release/PyPI path uses production `build:labextension`
- Consolidated Playwright smoke test under `e2e/jupyterlab-smoke.mjs`

### Fixed

- Fullscreen control no longer silently no-ops under JupyterLab module federation
- Typing in the classic notebook no longer flashes split-view (in-place cell measure instead of off-screen remount)

### Removed

- Ad-hoc debug Playwright scripts under `scripts/debug-*.mjs` and `scripts/test-*.mjs`
- Stale archived prototype references from README (directory already absent from the repo)

## [0.2.0] - 2026-07-03

First public release of the Jupyter-native mind map stack (`kuusi-kernel` + `jupyterlab-kuusi`). Replaces the archived React/Tiptap prototype.

### Added

- **Kuusi Mind Map** document factory for `.ipynb` files in JupyterLab 4
- **Heading-driven outline tree** in `kuusi-kernel` (`#` = root, nested `##`–`######`, content cells attach to current heading)
- **Spatial canvas** with native Jupyter CodeCell / MarkdownCell widgets (not a custom editor)
- **Pan and zoom** (10%–200% presets, Ctrl/Cmd + wheel), fullscreen toggle
- **Drag-and-drop** node reordering with before / inside / after drop zones
- **Two-way notebook sync** — structural edits update the shared `INotebookModel`
- **Notebook ↔ Kuusi focus sync** — selecting a cell in the classic editor pans to the matching node
- **Tree direction** toolbar: TB, BT, LR, RL
- **Style** themes: Classic, Soft, Contrast
- **Line / Border** appearance controls (style, width, color)
- **Font** toolbar (notebook default + sans-serif and serif families)
- **Layout** density: Compact, Normal, Loose (XMind-style spacing)
- **Background** presets: Default, Plain (dark), Grid, Dots, Gradient, Business Blue, Eye Care, Newspaper
- **Markdown format toolbar** (edit mode): Title H1–H6, Aa styles, lists, table grid, image/link (Markdown + HTML), font color
- **Guide** dropdown with mind-map and formatting keyboard shortcuts
- **Product menu** (Kuusi logo): current version, latest version check, GitHub repository link
- **Empty node insertion** via Tab (child) / Enter (sibling) with correct outline hierarchy via `metadata.kuusi.headingLevel`
- **Persistent user settings** (theme, font, layout, tree direction, background, appearance) via JupyterLab `ISettingRegistry`
- **Offline-friendly version check** with `localStorage` cache and graceful fallback
- **i18n groundwork** — UI strings routed through JupyterLab `TranslationBundle`
- Example notebook at `examples/example.ipynb`
- **Automated tests**: kernel unit tests (`npm run test:kernel`), extension build check (`npm run test:build`), JupyterLab smoke E2E (`npm run test:e2e`), GitHub Actions CI

### Changed

- Logo uses gold gradient with the Jupyter UI font (no cursive/webfont)
- Empty nodes show a blank title instead of `markdown cell N`

### Removed

- Dependency on the archived React/Tiptap prototype stack (Tiptap, React Flow, legacy JSON sidecar)

## [0.1.x and earlier]

Pre-0.2.0 prototypes are not part of this changelog.

[Unreleased]: https://github.com/xianghancao/kuusi/compare/v0.2.7...HEAD
[0.2.7]: https://github.com/xianghancao/kuusi/compare/v0.2.6...v0.2.7
[0.2.6]: https://github.com/xianghancao/kuusi/compare/v0.2.5...v0.2.6
[0.2.5]: https://github.com/xianghancao/kuusi/compare/v0.2.4...v0.2.5
[0.2.4]: https://github.com/xianghancao/kuusi/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/xianghancao/kuusi/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/xianghancao/kuusi/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/xianghancao/kuusi/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/xianghancao/kuusi/releases/tag/v0.2.0
