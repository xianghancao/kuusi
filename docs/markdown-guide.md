# Writing Markdown for Kuusi views

What Kuusi reads from a Markdown file (or a notebook's Markdown cells), and what it
leaves to settings. Written for people and for AI assistants that edit the file while a
Kuusi view is open. Everything here was checked against the code; where Kuusi does
**not** read something, it says so.

For view settings (fonts, paper, colours…) see [settings-reference.md](./settings-reference.md).
Settings belong to the user and the view, not to the document.

## Which view reads what

| View | Reads from the file | Everything else comes from |
|---|---|---|
| **Slides** | YAML front matter, `<!-- -->` slide directives, `:::` containers, the split rules below | Slides settings |
| **Article**, **Book** | Plain Markdown (headings, lists, tables, code, images, math); MyST directives if `jupyterlab-myst` is installed | Article / Book settings |
| **Mind Map** | The document outline (not described here; see the shortcuts guide inside the view) | Mind Map settings |

Front matter is **not** used for Article or Book layout: page size, columns, cover page,
contents page, header and footer text all come from the Article / Book settings.

## Plain Markdown (all views)

- Standard Markdown tables, fenced code blocks, links, inline and display maths.
- **Images:** a path relative to the document (`![alt](pic.png)`) or a `data:` URI.
  In a notebook, an image pasted into a Markdown cell (`![alt](attachment:name.png)`)
  is shown in Article, Book, Slides and Mind Map.
- Page breaks: Article and Book have **no Markdown page-break marker**. Breaks come from
  the layout, from *Chapter page break* (`chapterBreak`: `none`, `h1`, `h2`), and after
  the cover and contents pages. Slides has its own split rules (below).

## Slides

### Front matter

```yaml
---
title: Deck title
author: Name
date: 2026
shortTitle: Short title
theme: metropolis
footer: true
---
```

| Key | Meaning |
|---|---|
| `title`, `author`, `date` | Used for the generated title page. |
| `shortTitle` (or `short-title`) | Text for the footer; defaults to `title`. |
| `theme` | One of `classic`, `night`, `forest`, `ocean`, `slate`, `paper`, `metropolis`, `madrid`, `berlin`, `copenhagen`, `singapore`. Applies to this deck only, never saved to settings. |
| `footer` (or `paginate`) | `true` / `false` (also `yes`, `no`, `on`, `off`). |
| `titlePage` (or `title-page`) | Insert a title slide from the front matter. |

Only simple `key: value` lines are read. A front-matter block is removed before splitting.

### How the file is split into slides

The split mode is a setting (`splitMode`): `auto` (default), `headings` or `rules`.

- **`auto`:** every `#`, `##` or `###` heading starts a slide (a slide that starts with
  `#` uses the title layout). A line that is only `---` forces an extra break; the
  continuation slide repeats the current heading.
- **`headings`:** same, but `---` is ignored.
- **`rules`:** only lines that are exactly `---` split slides.
- A slide that does not fit is paginated automatically; the pieces are separate pages.
- Fenced code blocks and `:::` containers are never split in the middle.

### Slide directives

HTML comments at the very top of a slide (a leading `_` is optional):

```markdown
<!-- _class: title -->      <!-- _class: section -->
<!-- _class: columns -->    <!-- _class: default -->
<!-- _footer: false -->     <!-- _footer: true -->
```

- `class` and `layout` are the same key; values: `default`, `title`, `section`,
  `columns` (`titlepage` / `title-page` also mean `title`).
- `footer` and `paginate` are the same key; they turn the footer on or off for that slide.

### Containers

```markdown
::: block Note
Information box.
:::

::: alert Careful
Highlighted warning.
:::

::: example Try this
Worked example.
:::

::: columns
::: column
Left
:::
::: column
Right
:::
:::
```

`block`, `alert`, `example`, `columns` and `column` are the only container names.

### Speaker notes

```markdown
::: note
Remember to mention the roadmap before moving on.
:::
```

The block is removed before the slide renders — its text never appears on the
slide. Open the under-stage **▤** button (or press **N**) to read the current
slide's notes while editing. Several `::: note` blocks on one slide are joined
with a blank line between them.

### Figures

Slides draws MyST-style figures itself (no extra package needed):

```markdown
:::{figure} pic.png
:align: center
:width: 55%
:alt: Short description

Caption text, *Markdown allowed*.
:::
```

- Options: `:width:` (a percentage, a length, or a bare number meaning pixels),
  `:align:` (`left`, `center`, `right`; default `center`), `:alt:`.
- `{image}` works the same without a caption. The back-tick form
  (three back-ticks then `{figure}`) is also read.
- The block is kept on one page.

### Header and footer text

*Header → custom text* and *Footer text* accept `{title}`, `{chapter}` (nearest `#`),
`{section}` (nearest `##`), `{subsection}` (nearest `###`), `{page}`, `{total}` (or
`{pages}`) and `{date}`. An empty footer text shows the deck title.

## Article and Book

### Header and footer text

*Header* and *Footer* text accept `{title}` (document name), `{chapter}` (current
chapter), `{date}`, `{page}` and `{pages}`.

### MyST syntax and `jupyterlab-myst`

Article and Book render the document with JupyterLab's Markdown renderer. With the
`jupyterlab-myst` package installed, MyST syntax such as `:::{figure}` and
`:::{note}` is rendered. **Without it everything else still works** (paged layout,
maths, tables, images, export), but MyST-only syntax is shown as plain text.
Slides does not depend on it for figures.

## Notebooks

- A notebook is flattened into one Markdown document for Article, Book and Slides:
  Markdown cells as they are, code cells as fenced blocks, then their outputs
  (images, HTML, text).
- Text outputs and tracebacks are shown as code blocks; ANSI colour codes are removed.

## Editing a file while a view is open

- With **auto reload** on (the default; each file can be switched in its **…** menu), a
  change on disk refreshes the open views. A change that only touches the file's
  timestamp does not reload anything, and a real reload keeps the cursor and scroll
  position.
- Auto reload skips a file with unsaved changes in the editor.
