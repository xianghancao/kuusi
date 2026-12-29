# Kuusi

*Kuusi* (Finnish for spruce) — one notebook or Markdown file, several ways to see it. Jupyter-native **Article**, **Slides**, **Mind Map** and **Cards** views (plus experimental **Book** and **Cells**) for `.ipynb` and `.md`, and an experimental **Kuusi AI** chat that works with a coding agent on the document you have open. The mind map rearranges cells on a spatial canvas by heading hierarchy, using **Jupyter's own cell renderers** (CodeCell / MarkdownCell — not a custom rich-text editor).

**[Website](https://xianghancao.github.io/kuusi/)** · **[Try it in your browser](https://xianghancao.github.io/kuusi/demo/lab/index.html?path=example.ipynb)** — no install; code cells do not run and Kuusi AI is not included.

  
<p align="center">
  <img src="docs/assets/0.3.1/kuusi-views.png" alt="One notebook in four views: Article, Mind Map, Slides and Cards" width="880"/>
</p>

<p align="center"><em>One notebook, four views — Article, Mind Map, Slides and Cards</em></p>

<p align="center">
  <img src="docs/assets/0.2.6/kuusi-overview-light.png" alt="Kuusi mind map overview (light)" width="720"/>
</p>

<p align="center"><em>Overview — headings become branches; code and markdown cells attach as nodes</em></p>

<p align="center">
  <img src="docs/assets/0.2.6/kuusi-overview-dark.png" alt="Kuusi mind map overview (dark)" width="720"/>
</p>

<p align="center"><em>Same notebook on a dark canvas with glass toolbars</em></p>

<p align="center">
  <img src="docs/assets/0.3.1/launcher.png" alt="Kuusi section of the JupyterLab Launcher: Notebook, Markdown, AI Agent and Kuusi Settings" width="720"/>
</p>

<p align="center"><em>Launcher → Kuusi — Notebook and Markdown (each opens in your default Kuusi view), the experimental AI Agent tile (shown once Kuusi AI is turned on in settings) and Kuusi Settings</em></p>

## The views

Kuusi opens one notebook (`.ipynb`) or Markdown file in several views. They all read the same source, so switching never copies or converts anything; pick one in the view switcher at the top of the file. Article, Mind Map, Slides and Cards are on by default; Book and Cells are experimental and off by default (turn them on in **Launcher → Kuusi → Settings → Views and order**).

### Article

<p align="center">
  <img src="docs/assets/0.3.1/view-article.png" alt="Article view: a notebook as one reading page" width="360"/>
</p>

A reading page for your notebook or Markdown file. Cells are flattened into one page, with Theme, Page, Header & footer, Text, Paragraph and Elements menus. Scroll continuously, or use paged paper with a contents page, numbered chapters, running heads, page numbers and a watermark. Export to PDF, PNG, JPEG, WebP or HTML.

### Mind Map

<p align="center">
  <img src="docs/assets/0.3.1/view-mindmap.png" alt="Mind Map view: headings as branches on a canvas" width="360"/>
</p>

Headings become branches on a pannable, zoomable canvas, and the cells under a heading attach to it as nodes. The nodes are Jupyter's own cell renderers, so code and Markdown cells behave as they do in a notebook. Tab and Enter add nodes, and dragging reorders them, which reorders the file.

### Slides

<p align="center">
  <img src="docs/assets/0.3.1/view-slides.png" alt="Slides view: the same source as a live deck" width="360"/>
</p>

The same source as a live deck, split on headings or `---`. Overflowing slides paginate, and the typography menus are shared with Article. A Notes button shows speaker notes.

### Cards

<p align="center">
  <img src="docs/assets/0.3.1/view-cards.png" alt="Cards view: headings as flashcards" width="360"/>
</p>

Headings become flashcards: one card at a time or a row of three to five, with a flip effect. Review in Sequential, Shuffle or Priority (weakest first) order, marking each card Correct or Incorrect.

### Cells *(experimental)*

For Markdown files only: the file shown as a real Jupyter notebook. The file is split into cells and displayed with JupyterLab's own notebook widget. There is no kernel, so running a cell only renders it. Edits go back to the file, and an untouched document is written back byte for byte.

### Outline

Every view has an **Outline** button at the far left of its toolbar. It lists the headings (a depth row picks H1–H6); click one to jump there.

## Kuusi AI *(experimental)*

Talk to a coding agent about the document you have open, without leaving JupyterLab. Turn it on with `enableAiChat` (Settings → Kuusi AI); it then appears in the Launcher and the command palette.

<p align="center">
  <img src="docs/assets/0.3.1/ai-chat.png" alt="Kuusi AI: a new chat behind a reply that arrives as Markdown blocks, each with insert buttons" width="560"/>
</p>

<p align="center"><em>A new chat, and a reply that arrives as Markdown blocks you can insert into the open document</em></p>

- **Bring your own agent.** Kuusi AI talks to local agents over the [Agent Client Protocol](https://agentclientprotocol.com): Claude, Cursor, Antigravity, Codex, GitHub Copilot and OpenCode. Kuusi stores no keys; each agent signs in on its own. The in-app **Add an agent** guide shows how to install and sign in to each one.
- **Replies go into your document.** A reply's Markdown blocks insert into the open file block by block, with one click, so the agent edits alongside you instead of staying in a side panel.
- **Choose how much it may do.** A new chat starts in Manual (asks before edits), Plan (read-only) or Accept edits mode.
- **Chats are files.** A conversation is saved as a `.agent` file (an open bundle format, see [docs/agent-specification.md](docs/agent-specification.md)), so you can reopen, review and keep it with the project.
- **Local models and DeepSeek.** Run a local model (Ollama, LM Studio, vLLM) or DeepSeek through OpenCode; the guide has a page on it.

## Kuusi in VS Code *(preview)*

The same views beside the VS Code editor, for `.md` files, and Kuusi AI chats. No Python needed. Not in the Marketplace yet.

<p align="center">
  <img src="docs/assets/vscode/tour.gif" alt="VS Code: typing a heading adds a branch to the mind map; then the same file as an article, slides and cards" width="720"/>
</p>

Tutorial: [English](docs/vscode-guide.md) · [中文](docs/vscode-guide.zh-CN.md). To build it, see [DEVELOPMENT.md](packages/kuusi-vscode/DEVELOPMENT.md).

## Version

| Component | Version |
|-----------|---------|
| **Kuusi** | `0.3.4` |
| `kuusi-kernel` | `0.3.4` |
| `jupyterlab-kuusi` | `0.3.4` |
| `kuusi-vscode` (preview) | `0.3.4` |

See [CHANGELOG.md](./CHANGELOG.md) for release notes.

## Release tiers

From **0.3.0**, `pip install jupyterlab-kuusi` turns on the **full** tier for everyone: Article, Book, Mind Map, Slides, Cards, and Cells all register, plus export and Markdown preview (Article/Slides/Mind Map/Cards are enabled by default in the view switcher; Book/Cells are experimental and opt-in — see [Views](#views-article-book-mind-map-slides-cards-cells)). Live PDF, Image hub, TeX compile, Voice, transfer-speed monitor, and ZIP live outside Kuusi in `~/Documents/GoogleDrive/Life_OS/academic-toolkit/`.

**Still on 0.2.x?** That release registered **core** only (Mind Map, plus Settings in the Launcher's Kuusi tiles) — the View stack was bundled in the wheel but did not activate. `pip install -U jupyterlab-kuusi` to move to full tier.

**Maintainers / QA (force a tier locally):** in the browser console, run `localStorage.setItem('jupyterlab-kuusi:release-tier-override', 'core')` (or `'full'`) and reload JupyterLab. Remove the key to go back to the installed version's own tier.

## Links
* Website: [xianghancao.github.io/kuusi](https://xianghancao.github.io/kuusi/)
* Feedback: [Discourse](https://discourse.jupyter.org/t/kuusi-jupyterlab-notebook-mind-map-feedback-welcome/38802) 
* Community: [X.com @KussiMindMap](https://x.com/KussiMindMap)
* PyPI: [pypi.org/project/jupyterlab-kuusi/](https://pypi.org/project/jupyterlab-kuusi/)
* Github: [github.com/xianghancao/kuusi/](https://github.com/xianghancao/kuusi/) 
* Changelog: [Kuusi/CHANGELOG](https://github.com/xianghancao/kuusi/blob/main/CHANGELOG.md)

## Features

- **Kuusi View** — editor plus a render pane for `.ipynb` and `.md`: **Article**, **Slides**, **Mind Map** and **Cards** are on by default; **Book** and **Cells** are experimental and off by default (enable them in Settings; see [Views](#views-article-book-mind-map-slides-cards-cells))
- **Kuusi AI** (experimental, off by default: `enableAiChat`) — chat with Claude, Cursor, Antigravity, Codex, GitHub Copilot or OpenCode via the Agent Client Protocol; a reply's Markdown blocks insert straight into the open document with one click, so the agent edits alongside you instead of staying stuck in a side chat panel. Chats are saved as `.agent` files
- **Article** — reading page with Theme / Page / Header & footer / Text / Paragraph / Headings / Code / Image capsules; scroll or paged paper; export PDF and images
- **Slides** — live deck from the same source (headings or `---`); overflow paginates; same typography and Image capsules
- **Book** (experimental) — the Article page with page-turn navigation instead of continuous scroll
- **Cards** — headings become flashcards; Sequential / Shuffle / Priority (weakest-first) review order
- **Cells** (experimental) — a Markdown file shown as a real Jupyter notebook, with no kernel
- **Outline** — an Outline button at the far left of every view's toolbar lists the headings (H1–H6) and jumps to one
- **Native Jupyter cells** on a pannable, zoomable mind-map canvas
- **Heading-driven tree** — `#`–`###` roots/branches, nesting to depth 20 (levels 4+ keep Body chrome via metadata), other cells attach as Body under the current frame
- **Edit & structure** — Tab/Enter insert nodes, drag-and-drop reorder; editor ↔ view position sync when both panes are open
- **Appearance** — shared Text / Paragraph / Headings / Code / Image capsules across views; mind map also has Theme / Line / Node / Background
- **Format toolbar** (edit mode) — headings, inline styles, lists, tables, images, links
- **Shortcuts, zoom, fullscreen** — XMind-style navigation; shortcuts from the page-header mind map icon; version and community links in **Launcher → Kuusi → Settings**
- **Language** — Kuusi chrome follows JupyterLab (`jupyterlab_kuusi` catalogs; Simplified Chinese included)

## Installation

### Requirements

| Component | Minimum |
|-----------|---------|
| **JupyterLab** | 4.x |
| **Python** | 3.10+ |

### Install with pip

```bash
pip install jupyterlab-kuusi
jupyter lab
```

Upgrade to the latest release:

```bash
pip install -U jupyterlab-kuusi
```

No Node.js is required for the PyPI install.

### Verify

```bash
jupyter labextension list | grep -i kuusi
```

You should see `jupyterlab-kuusi` enabled.

### Uninstall

```bash
pip uninstall jupyterlab-kuusi
```

### Open Kuusi

Open any `.ipynb` (try [`examples/example.ipynb`](examples/example.ipynb)) or `.md` (try [`examples/slides-deck.md`](examples/slides-deck.md)), then either:

- Click **Kuusi View** in the editor toolbar, or
- **Right-click the file → Open With** a Kuusi factory (Article, Slides, Mind Map)

The editor stays on the left. The render pane switches with **Article / Mind Map / Slides**. You can keep the classic notebook and a Kuusi view open on the same file side by side.

### Feedback

Questions, bugs, and feature ideas: [Jupyter Discourse topic](https://discourse.jupyter.org/t/kuusi-jupyterlab-notebook-mind-map-feedback-welcome/38802). Updates: [X @KussiMindMap](https://x.com/KussiMindMap). Clear reproducible bugs are also welcome on [GitHub Issues](https://github.com/xianghancao/kuusi/issues).

### Install from source (developers)

For local development or contributing, you need **Node.js ≥ 20**, **npm ≥ 10**, and **Git**. Clone the repo, activate the Python environment where JupyterLab is installed, then run:

```bash
git clone https://github.com/xianghancao/kuusi.git
cd Kuusi
npm run jlab:install
jupyter lab
```

`npm run jlab:install` builds the extension, installs it with pip, and rebuilds JupyterLab. It uses the `jupyter` on your `PATH` (and the Python that runs it), so activate the environment you start JupyterLab from first (`conda activate …`).

Two tools are involved, and each does half the job: **npm** compiles the TypeScript into a labextension (`packages/jupyterlab-kuusi/jupyterlab_kuusi/labextension/`), and **pip** installs the package into your Python environment and copies that labextension to `<env>/share/jupyter/labextensions/`, which is the only place JupyterLab reads. After changing source, run **both** again (or `npm run jlab:install`) and reload JupyterLab; building with npm alone leaves JupyterLab on the old copy.

To pin a different environment for one command:

```bash
KUUSI_PYTHON=/path/to/python KUUSI_JUPYTER=/path/to/jupyter npm run jlab:install
```

Manual steps:

```bash
git clone https://github.com/xianghancao/kuusi.git
cd Kuusi
npm install
npm run build:extension
pip install -e packages/jupyterlab-kuusi
jupyter lab
```

Run these from the **repository root** so the `kuusi-kernel` workspace package is available. See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full workflow.

## Quick start

If you already installed Kuusi:

```bash
jupyter lab
```

Then open `examples/example.ipynb` or `examples/slides-deck.md` and click **Kuusi View** as described above.

## Using Kuusi

### Views (Article, Book, Mind Map, Slides, Cards, Cells)

After **Kuusi View**, the switcher picks the render. Article, Mind Map, Slides and Cards are on by default; Book and Cells are experimental and off by default — enable them in **Launcher → Kuusi → Settings → Views and order**:

| View | Notebook (`.ipynb`) | Markdown (`.md`) |
|------|---------------------|------------------|
| **Article** | Cells flattened into one reading page | Markdown preview |
| **Book** *(experimental)* | Article's page, with page-turn navigation | Article's page, with page-turn navigation |
| **Mind Map** | Heading tree on the canvas | Heading tree on the canvas |
| **Slides** | Same source as a live deck | Split on headings or `---` |
| **Cards** | Headings become flashcards | Headings become flashcards |
| **Cells** *(experimental)* | — (a notebook already is cells) | The file shown as a real Jupyter notebook, no kernel |

Moving the editor caret (or the notebook’s active cell) scrolls or pages an open view. Clicking Article, changing slide, or selecting a mind-map node moves the editor to the matching place.

**Shared capsules** (Article / Book / Mind Map / Slides / Cards; Cells uses the notebook's own toolbar): Text · Paragraph · Headings · Code · Image. Article / Book / Slides also have Theme · Page · Header & footer. Mind Map keeps Tree · Layout · Theme · Line · Node · Background. Cards also has its own Theme, Desk and Card menus (background, card face, border, shadow, flip effect, one card or a row of 3–5) and a Sequential / Shuffle / Priority review order.

| Capsule | What it does |
|---------|----------------|
| **Theme** | Reading / deck presets |
| **Page** | Article: scroll vs paged paper, size, column, padding, background. Slides: ratio, split, align, padding |
| **Header & footer** | Running title / page numbers (Article paged; Slides stage chrome) |
| **Text / Paragraph / Headings / Code** | Shared typography |
| **Image** | Align (left / center / right), wrap (block, left + wrap, right + wrap), size (natural / wide / full), border (style, color, weight, corner) |

**Article paged** (Page → Layout → Paged): paper sheets with a gap. Headings stay with the next block; paragraphs avoid orphan/widow lines; long code, tables, and lists split across pages (tables repeat the header). Images and display math do not split.

**Export** (view toolbar): PDF (a paged Article prints page by page as real text through the system dialog; "PDF (image, with bookmarks)" keeps the page-image PDF), PNG, JPEG, WebP, HTML, or download the source file.

Mind Map appearance and shortcuts follow.

### Mind Map — Header (row 1)

Jupyter document toolbar: save, insert, cut/copy/paste, run, kernel, cell type, etc.

### Mind Map — Header (row 2)

| Area | Controls |
|------|----------|
| **Left** | **+**, **Mind map icon** (shortcuts), **Tree**, **Layout**, **Theme**, **Text**, **Paragraph**, **Headings**, **Code**, **Image**, **Line**, **Node**, **Background** |
| **Right** | Markdown **format** toolbar (visible in edit mode), see below |

#### Left toolbar

| Control | What it does |
|---------|----------------|
| **+** | Create a new notebook in the same folder and open it as a mind map |
| **Mind map icon** | Opens the **keyboard shortcuts** guide (navigation, formatting, notes) |
| **Tree** | Layout direction: ↓ ↑ → ← |
| **Layout** | Node spacing: Compact / Normal / Loose |
| **Theme** | Presets that stamp Line / Node / Background / Text: Notebook, Soft, Outline, Paper, Board, Black, Minimal |
| **Text** | Body-node font, size, color, tracking, leading. **Edit** / **Link** tabs keep the source-edit font (unify + match notebook) |
| **Paragraph** | Spacing, indent, alignment, and links inside a card |
| **Headings** | H1–H3 tree frames; H4–H6 titles inside a card |
| **Code / Image** | Same capsules as Article / Slides, applied inside a node |
| **Line** | Connector line style, width, color |
| **Node** | Width (equal width switch), fill, border, corner, hover glow, selection glow |
| **Background** | Canvas pattern and color (including Ink for Black theme) |

All of the above (except zoom and fullscreen) are **saved automatically** and restored on refresh.

**Version, PyPI update badge, step-by-step Upgrade guide (copyable commands), GitHub / PyPI links, Community (Discourse + X), install command, and default file openers** — **Launcher → Kuusi → Settings** (not the mind map page header).

#### Right format toolbar (edit mode, markdown cells)

| Control | What it does |
|---------|----------------|
| **+ Insert** | Adds something new: table (pick its size), LaTeX math (templates, Greek letters, symbols), image and link (Markdown or HTML), quote, code block |
| **Aa** | Bold, italic, underline, strikethrough, inline code, highlight, font color, block quote, code block, clear formatting |
| **Heading** | Outline heading level H1–H6 (changes mind map structure) |
| **List** | Bulleted, dashed, numbered, check list |

> **Heading** changes the outline tree. **Aa** and inline styles affect cell content only, not structure.

### Canvas

| Action | Behavior |
|--------|----------|
| **Single click** | Select node (persistent highlight) |
| **Double click** | Edit cell |
| **F2** | Enter edit mode |
| **Escape** | Exit edit mode |
| **Drag handle** (left edge) | Reorder in the outline tree |
| **Wheel** | Pan |
| **Ctrl/Cmd + wheel** | Zoom |
| **Bottom-right** | Node count, **Zoom: N%** (click to open slider with 20% ticks, 20%–200%), **Fullscreen** |

### Outline rules

1. The first `#` heading in the notebook becomes a **root** node.
2. Deeper headings nest under the nearest higher-level heading.
3. Non-heading cells belong to the current heading context.
4. Content before the first `#` (or orphan `##+` without an H1 parent) is ignored in the map.
5. **Tab** inserts a child node; **Enter** inserts a sibling. New empty nodes keep the correct tree level even without a `#` heading in the source yet.

## Architecture

```
.ipynb / .md
    → Kuusi View: Article | Slides | Mind Map
    → kuusi-kernel: heading outline + dagre (mind map)
    → jupyterlab-kuusi: Article / Slides render + canvas with native cell widgets
```

No Tiptap, React Flow, or separate JSON sidecar in this line.

## Roadmap

Planned work after `0.3.0`.

### Collapse branches

Core mind map capability. Much of the kernel and widget plumbing already exists (`collapsedIds` in layout, edges, and navigation); the remaining work is mostly UI and polish.

- Chevron on parent nodes to fold / unfold a branch
- Keyboard shortcut (e.g. Space on a selected topic)
- Badge showing hidden child count when collapsed
- Relayout after collapse so hidden subtrees free space
- Optional: collapse all / expand all / collapse to level N

### Style themes

Theme presets now compose Line / Node / Background / Font settings (Notebook, Soft, Outline, Paper, Board, Black, Minimal). Optional next step: preview swatches in the Theme menu.

### Later — Mind Map export extras

Article and Slides already export PDF / PNG / JPEG / WebP. Optional mind-map-only extras:

- **SVG** — structure-only export (titles + connectors from layout data)
- Viewport vs entire-map PNG for very large canvases

## Development

Requires the [installation requirements](#requirements) above. See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full workflow.

```bash
# Version sync + kernel and extension unit tests + TypeScript build check
npm run test

# Production labextension build (requires JupyterLab)
npm run test:release-build

# JupyterLab smoke E2E (requires: npm run jlab:install + Playwright Chromium)
npm run test:e2e
```

From the repository root:

```bash
# One-shot build + install into the active Python environment
npm run jlab:install

# Watch mode (separate terminal)
npm run jlab:dev
jupyter lab
```

Build individual packages:

```bash
npm run build:kernel
npm run build:extension:lib
npm run build:extension      # dev labextension (local install)
npm run build:release        # production labextension (PyPI / release)
```

Verify the extension:

```bash
npm run jlab:verify
```

## Publishing to PyPI

Releases use [Trusted Publishing](https://docs.pypi.org/trusted-publishers/) — push a version tag and GitHub Actions uploads `jupyterlab-kuusi` to PyPI. No API token in the repo.

### One-time setup

1. On [pypi.org](https://pypi.org) → **Publishing** → add a **pending publisher** (or create it on the project after the first upload):
   - **PyPI project name:** `jupyterlab-kuusi`
   - **Owner:** `xianghancao`
   - **Repository:** `Kuusi`
   - **Workflow name:** `publish-pypi.yml`
   - **Environment name:** `pypi`
2. In GitHub → **Settings → Environments** → create environment **`pypi`** (optional: require reviewers).

### Release steps

```bash
# 1. Bump every version string to the same X.Y.Z
npm run check:versions

# 2. Update CHANGELOG.md / README version table, commit
git add -A && git commit -m "Release X.Y.Z …"

# 3. Tag and push (triggers .github/workflows/publish-pypi.yml)
git tag vX.Y.Z
git push origin main
git push origin vX.Y.Z
```

You can also run the workflow manually via **Actions → Publish PyPI → Run workflow**.

After it succeeds:

```bash
pip install -U jupyterlab-kuusi
```

## Repository layout

```
packages/
  kuusi-kernel/         # outline tree, layout, navigation
  jupyterlab-kuusi/     # JupyterLab extension + UI
docs/
  assets/               # Versioned README screenshots (e.g. 0.2.6/)
examples/
  example.ipynb         # notebook tour (Article / Slides / Mind Map)
  slides-deck.md        # Markdown slides fixture
scripts/
CHANGELOG.md
CONTRIBUTING.md
```

## Contributing

Bug reports and feature ideas are welcome via [Issues](https://github.com/xianghancao/kuusi/issues). **External pull requests are not accepted** before 1.0 — see [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

BSD-3-Clause (`jupyterlab-kuusi`, `kuusi-kernel`)
