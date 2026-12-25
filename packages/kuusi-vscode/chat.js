// Kuusi AI in VS Code: `.agent` files open as chats. The page is the one from
// JupyterLab; the agents run here, through ai-server.js, which build.sh makes
// from packages/kuusi-ai-server.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vscode = require("vscode");
const { agentInstallStatus, ChatSession, peekManifest } = require("./ai-server.js");

const CHAT_VIEW_TYPE = "kuusi.agent";

const refuseUntrusted = async () => {
  throw new Error("This folder is in Restricted Mode, where Kuusi starts no agents. " +
    "Run “Workspaces: Manage Workspace Trust” to trust it, then click Connect.");
};

const isInside = (parent, file) => {
  const relative = path.relative(parent, file);
  return !relative.startsWith("..") && !path.isAbsolute(relative);
};

class ChatEditor {
  /** `showPage(panel, folder, boot)` fills the panel; `target` takes inserted blocks. */
  constructor({ showPage, target, log }) {
    Object.assign(this, { showPage, target, log });
    /** Open sessions and the file of each. */
    this.sessions = new Map();
    this.terminal = null;
  }

  openCustomDocument(uri) {
    return { uri, dispose() {} };
  }

  resolveCustomEditor({ uri }, panel) {
    const { webview } = panel;
    const folder = vscode.workspace.getWorkspaceFolder(uri)?.uri ?? vscode.Uri.joinPath(uri, "..");
    const send = (message) => {
      try {
        void webview.postMessage(message);
      } catch {
        // The panel is gone.
      }
    };

    /** By the page's number for it. */
    const own = new Map();
    /** A chat opens when the one before it is saved: they share the file. */
    let last = Promise.resolve();
    const close = (id) => {
      const session = own.get(id);
      own.delete(id);
      if (session) last = Promise.all([last, this.close(session)]);
    };

    const actions = {
      aiOpen: async ({ id, agentId }) => {
        await last;
        const session = new ChatSession((event) => send({ type: "ai", id, data: JSON.stringify(event) }), {
          cwd: folder.fsPath,
          workingDir: fs.mkdtempSync(path.join(os.tmpdir(), "kuusi-agent-")),
          agentPath: uri.fsPath,
          agentId,
          title: path.basename(uri.path, ".agent"),
          ...(vscode.workspace.isTrusted ? {} : { connect: refuseUntrusted }),
        });
        own.set(id, session);
        this.sessions.set(session, uri.fsPath);
        send({ type: "aiOpened", id });
        await session.start();
      },
      ai: ({ id, data }) => own.get(id)?.handle(JSON.parse(data)),
      aiClose: ({ id }) => close(id),
      aiNewChat: ({ beside }) => this.newChat(uri, beside ? vscode.ViewColumn.Beside : panel.viewColumn),
    };
    const requests = {
      read: async ({ path: relative }) => {
        const file = vscode.Uri.joinPath(folder, relative);
        if (!isInside(folder.fsPath, file.fsPath)) throw new Error(`Outside the folder: ${relative}`);
        return { base64: Buffer.from(await vscode.workspace.fs.readFile(file)).toString("base64") };
      },
      aiAgents: agentInstallStatus,
      aiLastUsed: () => {
        const { agent_id, model } = fs.statSync(uri.fsPath).size ? peekManifest(uri.fsPath) : {};
        return { agent_id, model };
      },
      aiInsert: ({ markdown }) => this.target.insert(markdown),
      aiRun: ({ command }) => this.run(command, folder),
    };

    const subscription = webview.onDidReceiveMessage(async (message) => {
      try {
        if (actions[message.type]) {
          await actions[message.type](message);
        } else if (requests[message.type]) {
          const { id } = message;
          try {
            send({ type: "reply", id, value: await requests[message.type](message) });
          } catch (error) {
            send({ type: "reply", id, error: String(error?.message ?? error) });
          }
        }
      } catch (error) {
        this.log.appendLine(`chat: ${error?.stack ?? error}`);
        if (message.type === "aiOpen") {
          send({ type: "ai", id: message.id, data: JSON.stringify({ type: "error", message: String(error?.message ?? error) }) });
        }
      }
    });
    panel.onDidDispose(() => {
      subscription.dispose();
      [...own.keys()].forEach(close);
    });

    this.showPage(panel, folder, { chat: true, file: path.posix.relative(folder.path, uri.path) });
  }

  async close(session) {
    this.sessions.delete(session);
    try {
      await session.close();
    } catch (error) {
      this.log.appendLine(`chat: could not save: ${error?.stack ?? error}`);
      void vscode.window.showErrorMessage(`Kuusi could not save the chat: ${error?.message ?? error}`);
    }
  }

  /** Save and end the chats in these files, before the files move. */
  release(uris) {
    const wanted = [...this.sessions].filter(([, file]) => uris.some((uri) => isInside(uri.fsPath, file)));
    return Promise.all(wanted.map(([session]) => this.close(session)));
  }

  closeAll() {
    return Promise.all([...this.sessions.keys()].map((session) => this.close(session)));
  }

  /** A new `.agent` file beside `near`, or in the first folder, opened as a chat. */
  async newChat(near, viewColumn) {
    const folder = near?.scheme === "file" || near?.scheme === "vscode-remote"
      ? vscode.Uri.joinPath(near, "..")
      : vscode.workspace.workspaceFolders?.[0]?.uri;
    if (!folder) {
      void vscode.window.showInformationMessage("Open a folder first: a Kuusi chat is a file in it, and the agent works there.");
      return;
    }
    for (let i = 1; ; i++) {
      const uri = vscode.Uri.joinPath(folder, i === 1 ? "chat.agent" : `chat-${i}.agent`);
      try {
        fs.writeFileSync(uri.fsPath, "", { flag: "wx" });
      } catch (error) {
        if (error.code === "EEXIST") continue;
        void vscode.window.showErrorMessage(`Kuusi could not create a chat: ${error.message}`);
        return;
      }
      await vscode.commands.executeCommand("vscode.openWith", uri, CHAT_VIEW_TYPE, viewColumn);
      return;
    }
  }

  /** Commands of the agent guide: the user clicked Run beside one they can read. */
  run(command, folder) {
    if (!this.terminal || this.terminal.exitStatus !== undefined) {
      this.terminal = vscode.window.createTerminal({ name: "Kuusi AI", cwd: folder });
    }
    this.terminal.show();
    this.terminal.sendText(command);
  }
}

module.exports = { ChatEditor, CHAT_VIEW_TYPE };
