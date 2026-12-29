# Kuusi in VS Code: a tutorial

[中文版](./vscode-guide.zh-CN.md)

Ten minutes, one Markdown file. At the end you can plan in a mind map, print an
article, give a talk and review with cards, all from the same text.

## Install

The extension is a preview and not in the Marketplace yet. If somebody gave you
a `.vsix` file, open the **Extensions** view, choose **…** at its top and then
**Install from VSIX…**. To build it yourself, see
[DEVELOPMENT.md](../packages/kuusi-vscode/DEVELOPMENT.md).

## 1. Open a file

Save this as `forest.md`, or use a file of your own that has a few headings:

```markdown
# The Boreal Forest

A belt of conifers runs around the north of the world.

## The trees

### Spruce

- Grows up under older trees
- Shallow roots

### Pine

- Needs light

## The climate

Snow covers the ground for half the year.
```

Click the tree at the top right of the editor. Kuusi opens beside it. (Or
right-click the file and choose **Open with Kuusi to the Side**.)

## 2. Plan in the Mind Map

![Mind Map beside the editor](./assets/vscode/mind-map.png)

Choose **Mind Map** at the top of the panel. Every heading is a node, and the
text below it belongs to the node.

- **⤢** in the zoom bar shows the whole map.
- Double-click a node to edit it. Click beside it when you are done.
- With a node selected, **Tab** adds a child and **Enter** a neighbour.
- Drag a node to move it. Its section moves in the file, too.

Now type a new heading in the editor. The node appears as you type.

It is one file, not two: the tab shows unsaved changes, and Save and Undo work
as always.

## 3. Read and print the Article

![Article view](./assets/vscode/article.png)

**Article** lays the text out as pages. The round icon at the top left opens the
style menu: theme, paper, margins, page numbers, fonts.

For a PDF choose **Export → PDF**. The pages open in your browser with its Print
dialog; choose **Save as PDF** there.

## 4. Give a talk with Slides

![Slides view](./assets/vscode/slides.png)

**Slides** starts a slide at each heading, and at each `---` line. Text that does
not fit goes on to a next slide. The button at the bottom right fills the panel
with the slide; **Notes** shows your notes.

## 5. Review with Cards

![Cards view](./assets/vscode/cards.png)

**Cards** turns headings into questions. Think of the answer, choose **Flip**,
then **Correct** or **Incorrect**. In the style menu, the order *Priority* brings
back what you know least.

## 6. Work with an AI agent

![AI chat](./assets/vscode/ai-chat.png)

You need one coding agent on your computer: Claude, Codex, GitHub Copilot,
Cursor, Antigravity or OpenCode. Kuusi has no account and no keys of its own; the
agent uses your sign-in.

1. Click into your document where a new part should go.
2. Click the speech bubble at the top right of the Kuusi panel. Without a Kuusi
   panel, press **Ctrl+Shift+P** (**Cmd+Shift+P** on a Mac) and run
   **Kuusi: New AI Chat**.
3. If the agent is missing, click the question mark (**Guide**) in the chat. It has the commands for
   each one, and **Run** starts them in a terminal.
4. Write, for example: *Compare spruce and pine in @forest.md as a small table.*
   `@` attaches a file.
5. Point at the table in the answer and click **+**. It lands in your document,
   after the paragraph with the cursor.

At first the agent asks before it changes a file, and you allow or reject it in
the chat. The bar above the message box changes that.

The chat is a file, `chat.agent`, next to your document. Close it and open it
again to go on. It contains everything that was said: leave it out of Git if
that is private (`*.agent` in `.gitignore`).

## Make it yours

The gear at the top right of the panel opens **Kuusi Settings**. Under **Views
and order** choose which views you see; the first one opens by default. **Book**,
with pages to turn, is off until you turn it on there.

## When something is odd

| What you see | What helps |
|---|---|
| No tree in the editor's toolbar | The file has to be Markdown: look at the language at the bottom right. |
| The agent is not found though it is installed | Start VS Code from a terminal in which the agent runs (`code .`), or restart it after installing. |
| "Restricted Mode" in the chat | Run **Workspaces: Manage Workspace Trust** and trust the folder. |
| Blank lines changed after editing in the Mind Map | Kuusi puts one blank line between sections. Undo takes it back. |

Still stuck? [Open an issue](https://github.com/xianghancao/kuusi/issues). What
Kuusi reads from Markdown (formulas, notes, page breaks) is in the
[Markdown guide](./markdown-guide.md).
