# Kuusi — website copy (draft)

Structure: two parallel entry points (Kuusi View, AI Agent), `.agent` nested as a
technical/differentiator point inside AI Agent rather than a third top-level pillar.
Facts pulled from `README.md`, `packages/jupyterlab-kuusi/src/index.ts` (the five
registered views), and the AI plugin (`src/ai/`, ACP backends, insert-into-document,
Queue card, `.agent` persistence in `server_extension.py`). Not yet published anywhere.

---

## Hero

**Kuusi**
*Your `.ipynb` and `.md` files, rendered five ways — and an AI agent that edits
alongside you instead of chatting at you from a sidebar.*

Two entry points below. Pick the one you came for.

[ Explore Kuusi View ]   [ Explore AI Agent ]

<sub>Jupyter-native. No Tiptap, React Flow, or separate JSON sidecar — Kuusi reads
Jupyter's own cells and renders them.</sub>

---

## Section 1 — Kuusi View

### Headline
**One file. Five views. Zero lock-in.**

### Subhead
Open the same `.ipynb` or `.md` as a reading page, a slide deck, a page-turning
book, a spatial mind map, or a stack of flashcards — using Jupyter's own
CodeCell / MarkdownCell renderers, not a custom rich-text editor bolted on top.

### The five views
- **Mind Map** — headings become branches on a pannable, zoomable, XMind-style
  canvas. Tab/Enter insert nodes, drag to reorder, editor ↔ canvas position stays
  in sync when both panes are open.
- **Article** — a reading page with Theme / Page / Header & Footer / Text /
  Paragraph / Headings / Code / Image styling. Scroll continuously or flip through
  paged paper (A4/Letter); export to PDF or image.
- **Book** — the paged Article experience with page-turn navigation, for when you
  want the feel of a document, not a canvas.
- **Slides** — the same source becomes a live deck, split on headings or `---`;
  overflow paginates automatically. Same typography and image controls as Article.
- **Card** — turns headings into flashcards, with spaced-repetition-style ordering
  for review.

### Why it's different
- **Native, not simulated.** Code cells stay runnable code cells. Markdown cells
  stay Markdown. Nothing is converted into a proprietary editor model.
- **One typography system, every view.** Change Text / Paragraph / Headings /
  Code / Image once; Article, Slides, Book, Card, and Mind Map all pick it up.
- **Edit either side.** Move the caret in the editor, the view follows. Click a
  node, slide, or page, the editor follows back.
- **Export that isn't a screenshot.** Paged Article prints as real text through
  the system PDF dialog (not a flattened image), plus PNG / JPEG / WebP / HTML.

### CTA
`pip install jupyterlab-kuusi` → open any `.ipynb` or `.md` → **Kuusi View** in
the toolbar.

---

## Section 2 — AI Agent

### Headline
**An agent that writes into your document — not a chat window next to it.**

### Subhead
Kuusi's AI panel lives inside JupyterLab, next to whatever you're already editing.
Ask it something, and the Markdown in its reply drops straight into your open
notebook cell or Markdown file with one click — the agent is editing alongside
you, not holding a transcript you have to copy out of.

### Key points
- **Bring your own backend.** Talk to **Claude, Cursor, Antigravity, or Codex** through
  the Agent Client Protocol (ACP) — pick whichever agent you already use.
- **Insert, don't copy-paste.** A reply's Markdown blocks insert directly into
  the document you last had focused — a notebook cell or a Markdown editor —
  with a single click on the block.
- **A queue, not a wall of messages.** Hold a message, reorder what's pending,
  and the queue persists — built for asking several things without losing track
  of any of them.
- **It's where you already are.** No separate app, no separate browser tab: the
  agent sits in the same JupyterLab window as the file it's helping with.

### `.agent` — your conversations are files, not database rows
- Every conversation is saved as a plain **`.agent` file**, sitting right there
  in your own working folder next to the notebook or Markdown file it's about.
- That means your AI history is **yours**: readable, versionable (put it in git
  if you want), movable — not something trapped behind a vendor's login.
- A detail for people who care about where their data lives, more than a feature
  you need to know about on day one.

### Status
Early access — turned on with one setting (`enableAiChat`) in Kuusi's settings
panel.

### CTA
Already on Kuusi? Open **Settings → Kuusi → enable AI Chat**, then look for the
chat icon in the view toolbar.

---

## Footer content (reuse from README)

- Feedback: [Jupyter Discourse](https://discourse.jupyter.org/t/kuusi-jupyterlab-notebook-mind-map-feedback-welcome/38802)
- Community: [X.com @KuusiMindMap](https://x.com/KussiMindMap)
- PyPI: [pypi.org/project/jupyterlab-kuusi/](https://pypi.org/project/jupyterlab-kuusi/)
- GitHub: [github.com/xianghancao/kuusi/](https://github.com/xianghancao/kuusi/)
- Requirements: JupyterLab 4.x, Python 3.10+
- License: BSD-3-Clause

---

## Open questions for you (not written into the copy above)

1. **Book and Card are not in `README.md` yet** (only Article / Slides / Mind Map
   are documented there), but both are registered views in current source
   (`bookSettingsPlugin`, `cardSettingsPlugin` in `index.ts`). I included them
   above because they're real and shipped in source — flag if you'd rather hold
   them back until the README itself is updated, to avoid the website saying
   more than the docs do.
2. **PyPI 0.2.x core tier vs. full tier** — README notes that on PyPI 0.2.x only
   Mind Map is active; Article/Slides/Book/Card register from 0.3.0. If the site
   goes live before 0.3.0 ships, the "Five views" claim needs a footnote like the
   README's "full tier / source" caveat, or the CTA needs to point at source
   install instead of plain `pip install`.
3. **AI Agent's "early access" framing** — softer than README's "experimental,
   off by default," on purpose (per our earlier discussion about not burying it).
   Confirm you're fine shipping that framing before 0.3.0 if it's still gated
   behind a settings toggle at that point.
