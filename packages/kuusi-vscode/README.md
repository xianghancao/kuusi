# Kuusi for VS Code (preview)

One Markdown file, several ways to see it, beside your editor.

![Typing a heading adds a branch to the mind map; then the same file as an article, slides and cards](https://raw.githubusercontent.com/xianghancao/kuusi/main/docs/assets/vscode/tour.gif)

- **Mind Map**: headings as branches; edit, add and move nodes
- **Article**: a paged reading view with themes, for PDF and print
- **Slides**: a live deck from the same headings
- **Cards**: flashcards for review
- **AI chat**: talk to Claude, Codex, Copilot, Cursor and others about your files

## Start

1. Open a `.md` file.
2. Click the tree at the top right of the editor, or right-click the file and
   choose **Open with Kuusi to the Side**.
3. Pick a view at the top of the panel.

The view and the editor stay in step in both directions. Your file is the only
copy: unsaved changes, Save and Undo are VS Code's own.

The round icon at the top left of a view opens its style: theme, page, text and
more. The gear at the top right of the panel, or **Kuusi: Open Settings**,
chooses which views to show and their order.

**Tutorial:** [English](https://github.com/xianghancao/kuusi/blob/main/docs/vscode-guide.md) ·
[中文](https://github.com/xianghancao/kuusi/blob/main/docs/vscode-guide.zh-CN.md)

## AI chat

![A chat beside a Markdown file: the answer is a table, with a button to insert it](https://raw.githubusercontent.com/xianghancao/kuusi/main/docs/assets/vscode/ai-chat.png)

Click the speech bubble at the top right of a Kuusi panel, or run **Kuusi: New
AI Chat** from the Command Palette. Kuusi starts a coding agent
you have installed (Claude, Codex, GitHub Copilot, Cursor, Antigravity or
OpenCode) and signed in to; the question mark in the chat shows how to add one.

- **+** beside a part of the answer puts it into your document, after the
  paragraph with the cursor.
- `@` in a message attaches a file of the folder.
- By default the agent asks before it changes files. The bar above the message box shows the
  current mode and changes it.
- A chat is a `.agent` file in your folder. Open it later to go on. It holds
  everything you and the agent said, so think before you commit or share it.

## Privacy

The views run on your computer and send nothing anywhere. Pictures that your
Markdown links to on the web are loaded from there. In an AI chat, your messages
and the files the agent reads go to the service behind that agent, under your
own account. In Restricted Mode no agent is started.

## Good to know

- This is a preview for `.md` files. Notebooks open in
  [Kuusi for JupyterLab](https://pypi.org/project/jupyterlab-kuusi/).
- **Export → PDF** opens the pages in your browser and starts its Print dialog;
  choose **Save as PDF** there. VS Code panels cannot print.
- Editing in the Mind Map tidies the blank lines between sections of the file.
- Each open view or chat uses about as much memory as a browser tab.
- Desktop VS Code only, not vscode.dev.

[Website](https://xianghancao.github.io/kuusi/) · Questions and bugs: [GitHub](https://github.com/xianghancao/kuusi/issues).
