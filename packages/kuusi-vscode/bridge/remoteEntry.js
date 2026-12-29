// The page's side: a JupyterLab extension written by hand as a
// module-federation container, so it needs no build. It replaces the storage
// drive with VS Code and keeps the open document's text in step with it.
(() => {
  const NAME = "kuusi-vscode-bridge";
  const { api, boot } = window.kuusiHost;
  const { splice } = window.KuusiSync;
  let shared;

  const load = async (name) => {
    const versions = Object.values(shared[name] ?? {});
    if (!versions.length) throw new Error(`${NAME}: ${name} is not shared`);
    return (await versions[0].get())();
  };

  let nextId = 0;
  const waiting = new Map();
  const listeners = new Set();
  const request = (type, body) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      waiting.set(id, { resolve, reject });
      api.postMessage({ type, id, ...body });
    });
  window.addEventListener("message", ({ data }) => {
    if (data?.type === "reply" && waiting.has(data.id)) {
      const { resolve, reject } = waiting.get(data.id);
      waiting.delete(data.id);
      data.error ? reject(new Error(data.error)) : resolve(data.value);
    } else if (data?.type === "update") {
      listeners.forEach((listener) => listener(data.text));
    }
  });
  const report = (text) => api.postMessage({ type: "log", text });
  window.addEventListener("error", (e) => report(`error: ${e.message}`));
  window.addEventListener("unhandledrejection", (e) => report(`rejection: ${e.reason?.stack ?? e.reason}`));

  const toBase64 = (blob) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).replace(/^[^,]*,/, ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });

  /** Put images and fonts into the page: only this panel can load their URLs. */
  const embedFiles = async (html) => {
    // Pages name this panel as their base address; it means nothing elsewhere.
    html = html.replace(/<base href="[^"]*">/, "");
    const base = document.baseURI;
    const urls = new Set();
    for (const [, , src] of html.matchAll(/\s(src|href)="([^"]+)"/g)) urls.add(src);
    for (const [, , url] of html.matchAll(/url\((&quot;|["']?)([^"')]+?)\1\)/g)) urls.add(url);
    const data = new Map();
    await Promise.all([...urls].map(async (url) => {
      if (/^(data:|#|mailto:)/.test(url)) return;
      const absolute = new URL(url.replace(/&amp;/g, "&"), base);
      // Links and pictures on the web work anywhere.
      if (!absolute.hostname.endsWith("vscode-cdn.net") && absolute.protocol !== "blob:") return;
      try {
        const response = await fetch(absolute);
        if (!response.ok) return;
        const blob = await response.blob();
        data.set(url, `data:${blob.type || "application/octet-stream"};base64,${await toBase64(blob)}`);
      } catch (error) {
        report(`export: ${absolute.pathname.split("/").pop()}: ${error.message}`);
      }
    }));
    // Longest first, so that no URL is replaced inside a longer one.
    for (const url of [...data.keys()].sort((a, b) => b.length - a.length)) html = html.split(url).join(data.get(url));
    return html;
  };

  /** Kuusi AI: the agents run in the extension, one numbered line to each chat. */
  const chats = new Map();
  let nextChat = 0;
  window.addEventListener("message", ({ data }) => {
    const socket = chats.get(data?.id);
    if (!socket) return;
    if (data.type === "aiOpened") socket.onopen?.();
    else if (data.type === "ai") socket.onmessage?.({ data: data.data });
  });
  const ai = {
    hostName: "VS Code",
    connect: (agentId) => {
      const id = ++nextChat;
      const socket = {
        onopen: null, onclose: null, onerror: null, onmessage: null,
        send: (data) => api.postMessage({ type: "ai", id, data }),
        close: () => {
          if (chats.delete(id)) api.postMessage({ type: "aiClose", id });
        },
      };
      chats.set(id, socket);
      api.postMessage({ type: "aiOpen", id, agentId });
      return socket;
    },
    agents: () => request("aiAgents"),
    lastUsed: () => request("aiLastUsed"),
    insert: (markdown) => request("aiInsert", { markdown }),
    newChat: (beside) => api.postMessage({ type: "aiNewChat", beside }),
    run: (command) => request("aiRun", { command }),
  };

  window.kuusiHostActions = {
    ai,
    markdownOnly: true,
    save: (filename, blob) => {
      void (async () => {
        const data = /html/.test(blob.type) ? new Blob([await embedFiles(await blob.text())]) : blob;
        await request("save", { filename, base64: await toBase64(data) });
      })().catch((error) => report(`save: ${error.message}`));
    },
    print: async (title, html) => {
      await request("print", { title, html: await embedFiles(html) });
    },
  };

  // Set once the document is open; the drive's save() goes through it.
  let flush = async () => {};
  // The same, after the Mind Map has written its latest edits into the text: it
  // does that a moment after typing, or at once when a save starts.
  let settle = async () => {};

  // JupyterLab stops the keys it knows (Save, Quick Open, …) before VS Code's
  // listener on this window sees them. Give every Ctrl/Cmd combination to VS
  // Code, except those for editing text, which stay with the view.
  const editing = new Set(["a", "c", "v", "x", "y", "z", "enter", "backspace", "delete", "home", "end",
    "arrowup", "arrowdown", "arrowleft", "arrowright", "control", "meta", "shift", "alt"]);
  const inText = new Set(["b", "i", "u", "k", "e", "/", "[", "]"]);
  window.addEventListener("keydown", (event) => {
    if (event.kuusiForwarded || !(event.ctrlKey || event.metaKey) || event.isComposing) return;
    const key = event.key.toLowerCase();
    if (editing.has(key)) return;
    const typing = event.target.closest?.("input, textarea, [contenteditable=true]");
    if (typing && !event.shiftKey && inText.has(key)) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    const copy = new KeyboardEvent("keydown", {
      key: event.key, code: event.code, keyCode: event.keyCode, which: event.which, location: event.location,
      ctrlKey: event.ctrlKey, metaKey: event.metaKey, shiftKey: event.shiftKey, altKey: event.altKey,
      repeat: event.repeat, cancelable: true,
    });
    copy.kuusiForwarded = true;
    // Text typed just before Save has to be in the document first.
    const settled = key === "s" ? settle() : flush();
    void settled.catch((error) => report(`before ${key}: ${error}`)).then(() => window.dispatchEvent(copy));
  }, true);

  const createDrive = (Signal, serverSettings) => {
    // One fixed time: VS Code owns the file, so JupyterLab must never
    // think that it changed on disk.
    const time = new Date().toISOString();
    const model = (path, extra) => ({
      name: path.split("/").pop(), path, type: "file", format: "text", mimetype: "text/markdown",
      content: null, writable: true, created: time, last_modified: time, ...extra,
    });
    const directory = (path) => model(path, { type: "directory", format: "json", mimetype: "", content: [] });
    const unsupported = async () => { throw new Error("Not available in VS Code yet"); };
    return {
      name: "", serverSettings, isDisposed: false,
      dispose() { this.isDisposed = true; },
      get fileChanged() { return (this._changed ??= new Signal(this)); },
      async get(path, options) {
        if (path === "" || boot.file.startsWith(`${path}/`)) return directory(path);
        if (path === boot.file && options?.content === false) return model(path);
        const { text, base64 } = await request("read", { path });
        return text === undefined
          ? model(path, { format: "base64", mimetype: "application/octet-stream", content: base64 })
          : model(path, { content: text });
      },
      async getDownloadUrl(path) {
        return boot.filesUrl + path.split("/").map(encodeURIComponent).join("/");
      },
      async save(path, options) {
        if (path !== boot.file) return unsupported();
        // Pass the text on to VS Code; writing the file is VS Code's Save.
        await flush();
        return model(path, { content: options?.content ?? null });
      },
      async listCheckpoints() { return []; },
      async createCheckpoint() { return { id: "vscode", last_modified: time }; },
      restoreCheckpoint: async () => {}, deleteCheckpoint: async () => {},
      newUntitled: unsupported, delete: unsupported, rename: unsupported, copy: unsupported,
    };
  };

  /** The page is a chat: a `.agent` file, which the extension reads and writes. */
  const openChat = async (app, docManager) => {
    const widget = docManager.openOrReveal(boot.file, "Kuusi AI Agent");
    await docManager.contextForWidget(widget).ready;
    // Saved as it goes; Save does it at once.
    settle = async () => widget.content.save();
    // The agent guide opens over the chat: show the tabs to get back.
    const showTabs = () => {
      const several = [...app.shell.widgets("main")].length > 1;
      if (several === document.body.classList.contains("kuusi-vscode-tabs")) return;
      document.body.classList.toggle("kuusi-vscode-tabs", several);
      widget.parent.fit(); // The row of tabs has another height now.
    };
    app.shell.layoutModified.connect(showTabs);
    showTabs();
  };

  const syncText = (context) => {
    const source = context.model.sharedModel;
    /** Text both sides agreed on last. */
    let base = source.getSource();
    let timer = 0;
    let sending = Promise.resolve();

    const send = async () => {
      clearTimeout(timer);
      timer = 0;
      const text = source.getSource();
      if (text === base) return;
      const from = base;
      base = text;
      await request("edit", { text, base: from });
    };
    flush = () => (sending = sending.then(send, send));
    settle = async () => {
      await context.save();
      await flush();
    };

    context.model.contentChanged.connect(() => {
      if (source.getSource() === base) return;
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), 120);
    });
    listeners.add((text) => {
      clearTimeout(timer);
      base = text;
      const change = splice(source.getSource(), text);
      if (change) source.updateSource(change.start, change.end, change.text);
    });
  };

  const openMarkdown = async (app, docManager, registry) => {
    const editor = docManager.openOrReveal(boot.file, "Editor");
    const context = docManager.contextForWidget(editor);
    await context.ready;
    syncText(context);
    // As the settings say: the first view that is turned on opens.
    const { viewOrder, enabledViews } = (await registry.load("jupyterlab-kuusi:default-openers")).composite;
    const viewId = viewOrder.find((id) => enabledViews.includes(id)) ?? "article";
    await app.commands.execute("jupyterlab-kuusi:switch-render-view", { path: boot.file, viewId });
  };

  const start = async () => {
    const [{ IDefaultDrive, ServerConnection }, { Signal }, { IDocumentManager }, { IThemeManager }, { ISettingRegistry }] =
      await Promise.all([
        load("@jupyterlab/services"), load("@lumino/signaling"),
        load("@jupyterlab/docmanager"), load("@jupyterlab/apputils"), load("@jupyterlab/settingregistry"),
      ]);

    const drive = {
      id: `${NAME}:drive`, autoStart: true, provides: IDefaultDrive,
      activate: () => createDrive(Signal, ServerConnection.makeSettings()),
    };

    const page = {
      id: `${NAME}:page`, autoStart: true, requires: [IDocumentManager, ISettingRegistry], optional: [IThemeManager],
      activate: (app, docManager, registry, themes) => {
        docManager.autosave = false;

        // Every panel has its own copy of the settings: when one changes them,
        // the others read them again, or they would write their old ones back.
        const reloading = new Set();
        registry.pluginChanged.connect((_, plugin) => {
          if (plugin.startsWith("jupyterlab-kuusi:") && !reloading.has(plugin)) api.postMessage({ type: "settingsChanged", plugin });
        });
        window.addEventListener("message", ({ data }) => {
          if (data?.type === "openSettings") {
            void app.commands.execute("jupyterlab-kuusi:open-default-openers-settings");
          } else if (data?.type === "settingsChanged" && registry.plugins[data.plugin]) {
            reloading.add(data.plugin);
            registry.reload(data.plugin).catch((e) => report(`settings: ${e.message}`)).finally(() => reloading.delete(data.plugin));
          }
        });

        const applyTheme = async () => {
          const dark = /vscode-(dark|high-contrast)(?!-light)/.test(document.body.className);
          const theme = dark ? "JupyterLab Dark" : "JupyterLab Light";
          if (!themes || themes.theme === theme) return;
          await themes.setTheme(theme);
          // setTheme() is done when the choice is stored; the styles follow.
          for (let i = 0; i < 60 && document.body.dataset.jpThemeLight !== String(!dark); i++) await new Promise((r) => setTimeout(r, 16));
        };

        const style = document.createElement("style");
        style.textContent = `
          /* VS Code has the source editor; the switcher only switches views. */
          .jp-KuusiRenderViewSwitcher-button:not([data-view-id]) { display: none; }
          /* One tab of VS Code is one document, so JupyterLab's own tabs go. */
          body:not(.kuusi-vscode-tabs) .lm-DockPanel-tabBar { min-height: 0 !important; max-height: 0 !important; border: 0 !important; overflow: hidden; }
          /* With the agent guide open: only the guide can be closed. */
          .lm-TabBar-addButton, .lm-TabBar-tab:first-child .lm-TabBar-tabCloseIcon { display: none !important; }
          #jp-main-dock-panel { padding: 0 !important; }
          /* A column beside the editor: keep the views out of the "…" menu. */
          @media (max-width: 440px) {
            .jp-KuusiRenderViewSwitcher-button { padding-inline: 6px !important; font-size: 11px !important; }
            .jp-KuusiRenderViewSwitcher { margin-inline: 0 !important; }
          }`;
        document.head.appendChild(style);

        void app.restored.then(async () => {
          app.shell.collapseLeft();
          app.shell.collapseRight();
          for (const child of app.shell.layout.widgets) {
            if (/^(jp-top-panel|jp-menu-panel|jp-bottom-panel|jp-top-bar|jp-title-panel)/.test(child.id)) child.hide();
          }
          for (const area of ["left", "right"]) {
            if (app.shell.isSideTabBarVisible(area)) app.shell.toggleSideTabBarVisibility(area);
          }

          if (boot.chat) await openChat(app, docManager);
          else await openMarkdown(app, docManager, registry);

          await applyTheme().catch((error) => report(`theme: ${error.message}`));
          new MutationObserver(() => void applyTheme()).observe(document.body, { attributes: true, attributeFilter: ["class"] });
          const loading = document.getElementById("kuusi-loading");
          loading?.classList.add("is-done");
          setTimeout(() => loading?.remove(), 150);
          api.postMessage({ type: "ready" });
        }).catch((error) => report(`start: ${error?.stack ?? error}`));
      },
    };
    return { __esModule: true, default: [drive, page] };
  };

  (window._JUPYTERLAB ??= {})[NAME] = {
    init: (scope) => { shared = scope; },
    get: async () => {
      const module = await start();
      return () => module;
    },
  };
})();
