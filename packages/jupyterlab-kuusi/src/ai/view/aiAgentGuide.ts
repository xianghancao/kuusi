// In-app guide: how to install and sign in ACP agents for Kuusi AI.
// Opened from the missing-agent banner ("Add agent") and the command palette.
// A main-area tab: a list of agents on the left, the selected agent's steps on the right.

import { MainAreaWidget } from "@jupyterlab/apputils";
import type { JupyterFrontEnd } from "@jupyterlab/application";
import { Widget } from "@lumino/widgets";

import { AI_BACKENDS, backendIcon, isKnownBackend } from "../aiBackends";
import { aiChatIcon } from "../aiIcon";
import { hostActions } from "../../hostActions";
import { runCommandInTerminal } from "../../kuusiTerminalRun";
import { nameHost } from "../core/nameHost";

export const AGENT_GUIDE_COMMAND = "kuusi-ai:agent-guide";

const GUIDE_ID = "jp-KuusiAi-agentGuide";

/** One install method (a tab): its install command and its update command. */
type InstallTab = {
  label: string;
  install: string;
  /** Omitted when the docs give no update command for this method. */
  update?: string;
  /** Shown first when the browser's platform matches. */
  platform?: "windows" | "other";
};

type GuideStep = {
  title: string;
  body: string;
  command?: string;
  /** Alternative install methods, as tabs — the layout of the Codex docs. */
  tabs?: InstallTab[];
  link?: { href: string; label: string };
};

type GuideSection = {
  id: string;
  title: string;
  binary: string;
  /** One-line summary shown when the card is collapsed. */
  summary: string;
  /** Subscription vs API (or equivalent) — one short line. */
  authNote: string;
  steps: GuideStep[];
  docsUrl: string;
  docsLabel: string;
};

const SECTIONS: GuideSection[] = [
  {
    id: "claude",
    title: "Claude",
    binary: "claude-agent-acp",
    summary: "Claude Code + Node ACP adapter",
    authNote:
      "Billing: Claude Pro/Max subscription, or ANTHROPIC_API_KEY (API credits). Kuusi stores no key.",
    docsUrl: "https://www.npmjs.com/package/@agentclientprotocol/claude-agent-acp",
    docsLabel: "claude-agent-acp on npm",
    steps: [
      {
        title: "Install Claude Code",
        body: "Pick the method for your system (as in the official Claude Code docs). The native installer updates itself in the background; the others do not:",
        tabs: [
          {
            label: "npm",
            install: "npm install -g @anthropic-ai/claude-code@latest",
            update: "npm install -g @anthropic-ai/claude-code@latest",
          },
          {
            label: "macOS/Linux",
            install: "curl -fsSL https://claude.ai/install.sh | bash",
            update: "claude update",
            platform: "other",
          },
          {
            label: "Windows",
            install: "irm https://claude.ai/install.ps1 | iex",
            update: "claude update",
            platform: "windows",
          },
          {
            label: "Windows CMD",
            install:
              "curl -fsSL https://claude.ai/install.cmd -o install.cmd && install.cmd && del install.cmd",
            update: "claude update",
          },
          {
            label: "Homebrew",
            install: "brew install --cask claude-code",
            update: "brew upgrade claude-code",
          },
          {
            label: "WinGet",
            install: "winget install Anthropic.ClaudeCode",
            update: "winget upgrade Anthropic.ClaudeCode",
          },
        ],
        link: {
          href: "https://code.claude.com/docs/en/setup",
          label: "Claude Code — setup (apt, dnf, apk too)",
        },
      },
      {
        title: "Sign in",
        body: "Run `claude` once and follow the browser prompt (or `/login` inside it). Needs a Pro, Max, Team, Enterprise or Console account; the free claude.ai plan does not include Claude Code:",
        command: "claude",
      },
      {
        title: "Install the ACP adapter",
        body: "Claude Code does not ship ACP — install the adapter with the same npm as JupyterLab:",
        command: "npm install -g @agentclientprotocol/claude-agent-acp",
        link: {
          href: "https://github.com/agentclientprotocol/claude-agent-acp",
          label: "GitHub — claude-agent-acp",
        },
      },
      {
        title: "Confirm PATH",
        body: "Jupyter must see Node, the adapter, and Claude:",
        command: "which node && which claude-agent-acp && which claude",
      },
    ],
  },
  {
    id: "cursor",
    title: "Cursor",
    binary: "cursor-agent",
    summary: "Cursor agent CLI (`cursor-agent acp`)",
    authNote:
      "Billing: Cursor account (CLI login) or CURSOR_API_KEY. Kuusi stores no key.",
    docsUrl: "https://cursor.com/docs/cli/installation",
    docsLabel: "Cursor CLI install",
    steps: [
      {
        title: "Install the Cursor agent CLI",
        body: "macOS / Linux / WSL. Windows and update commands are on Cursor's install page — none are listed here, as that page could not be read when this guide was written. This CLI already speaks ACP (`cursor-agent acp`) — unlike Claude or Codex, there's no separate adapter to install:",
        tabs: [
          {
            label: "macOS/Linux",
            install: "curl https://cursor.com/install -fsS | bash",
            platform: "other",
          },
        ],
        link: {
          href: "https://cursor.com/docs/cli/installation",
          label: "cursor.com/docs — CLI",
        },
      },
      {
        title: "Sign in",
        body: "Authenticate the CLI (or set CURSOR_API_KEY for the Jupyter process):",
        command: "agent login",
      },
      {
        title: "Confirm PATH",
        body: "From the same environment as JupyterLab:",
        command: "which cursor-agent",
      },
    ],
  },
  {
    id: "antigravity",
    title: "Antigravity",
    binary: "agy",
    summary: "Google Antigravity CLI in ACP mode (`agy acp`)",
    authNote:
      "Billing: Google login or a Gemini API key. Kuusi stores no key. Antigravity CLI replaced Gemini CLI, which Google no longer lets personal accounts use. Google Cloud / Enterprise accounts: see Google's authentication docs.",
    docsUrl: "https://antigravity.google/docs/ide/extensions/acp/",
    docsLabel: "Antigravity ACP",
    steps: [
      {
        title: "Install Antigravity CLI",
        body: "Pick the method for your system (as in the Antigravity download page). The CLI already includes an ACP server (`agy acp`) — no separate adapter to install. `agy` is a standalone binary, not an npm package:",
        tabs: [
          {
            label: "macOS/Linux",
            install: "curl -fsSL https://antigravity.google/cli/install.sh | bash",
            platform: "other",
          },
          {
            label: "Windows PowerShell",
            install: "irm https://antigravity.google/cli/install.ps1 | iex",
            platform: "windows",
          },
          {
            label: "Windows CMD",
            install:
              "curl -fsSL https://antigravity.google/cli/install.cmd -o install.cmd && install.cmd && del install.cmd",
            platform: "windows",
          },
        ],
        link: {
          href: "https://antigravity.google/download",
          label: "Antigravity download",
        },
      },
      {
        title: "Sign in",
        body: "Run `agy` once and sign in with your Google account (or use a Gemini API key). `agy acp` shares the same saved credentials:",
        command: "agy",
      },
      {
        title: "Confirm PATH",
        body: "From the same environment as JupyterLab:",
        command: "which agy",
      },
    ],
  },
  {
    id: "codex",
    title: "Codex",
    binary: "codex-acp",
    summary: "OpenAI Codex via ACP adapter",
    authNote:
      "Billing: ChatGPT / Codex login (`codex login`), or OPENAI_API_KEY. Kuusi stores no key.",
    docsUrl: "https://www.npmjs.com/package/@agentclientprotocol/codex-acp",
    docsLabel: "codex-acp on npm",
    steps: [
      {
        title: "Install the Codex CLI",
        body: "Pick the method for your system (the same install and update commands as the official Codex docs). Needed for `codex` and sign-in:",
        tabs: [
          {
            label: "npm",
            install: "npm install -g @openai/codex",
            update: "npm install -g @openai/codex",
          },
          {
            label: "macOS/Linux",
            install: "curl -fsSL https://chatgpt.com/codex/install.sh | sh",
            update: "curl -fsSL https://chatgpt.com/codex/install.sh | sh",
            platform: "other",
          },
          {
            label: "Windows",
            install:
              'powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"',
            update:
              'powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"',
            platform: "windows",
          },
          {
            label: "Homebrew",
            install: "brew install --cask codex",
            update: "brew upgrade --cask codex",
          },
        ],
        link: {
          href: "https://developers.openai.com/codex/cli",
          label: "Codex CLI — official install guide",
        },
      },
      {
        title: "Sign in",
        body: "Run `codex` once in a project folder and choose “Sign in with ChatGPT” (or another method), or run the command below. You can set OPENAI_API_KEY for the Jupyter process instead:",
        command: "codex login",
      },
      {
        title: "Install the Codex ACP adapter",
        body: "Kuusi talks to Codex through this adapter, not the CLI directly. Needs Node 20+. The package bundles a compatible Codex CLI:",
        command: "npm install -g @agentclientprotocol/codex-acp",
        link: {
          href: "https://github.com/agentclientprotocol/codex-acp",
          label: "GitHub — codex-acp",
        },
      },
      {
        title: "Confirm PATH",
        body: "From the same environment as JupyterLab:",
        command: "which codex-acp && codex-acp --version",
      },
    ],
  },
  {
    id: "copilot",
    title: "GitHub Copilot",
    binary: "copilot",
    summary: "GitHub Copilot CLI ACP server (`copilot --acp --stdio`, public preview)",
    authNote:
      "Billing: an active GitHub Copilot subscription (or your own model provider). ACP support is in public preview and may change. Kuusi stores no token.",
    docsUrl:
      "https://docs.github.com/en/copilot/reference/copilot-cli-reference/acp-server",
    docsLabel: "Copilot CLI — ACP server",
    steps: [
      {
        title: "Install the Copilot CLI",
        body: "Pick the method for your system (as in GitHub's install guide). `copilot update` updates any install. This CLI already includes an ACP server (`copilot --acp --stdio`, public preview) — no separate adapter to install:",
        tabs: [
          {
            label: "npm",
            install: "npm install -g @github/copilot",
            update: "copilot update",
          },
          {
            label: "macOS/Linux",
            install: "curl -fsSL https://gh.io/copilot-install | bash",
            update: "copilot update",
            platform: "other",
          },
          {
            label: "Windows",
            install: "winget install GitHub.Copilot",
            update: "copilot update",
            platform: "windows",
          },
          {
            label: "Homebrew",
            install: "brew install --cask copilot-cli",
            update: "copilot update",
          },
        ],
        link: {
          href: "https://docs.github.com/en/copilot/how-tos/set-up/install-copilot-cli",
          label: "Install GitHub Copilot CLI",
        },
      },
      {
        title: "Sign in",
        body: "Run `copilot login` (or `/login` on first launch). A fine-grained token with “Copilot Requests” in COPILOT_GITHUB_TOKEN / GH_TOKEN also works for the Jupyter process:",
        command: "copilot login",
      },
      {
        title: "Confirm PATH",
        body: "Kuusi starts `copilot --acp --stdio`. From the same environment as JupyterLab:",
        command: "which copilot && copilot version",
      },
    ],
  },
  {
    id: "opencode",
    title: "OpenCode",
    binary: "opencode",
    summary: "OpenCode ACP agent (`opencode acp`)",
    authNote:
      "Billing: whichever model provider you connect (OpenCode supports many), or an OpenCode plan. Kuusi stores no key.",
    docsUrl: "https://opencode.ai/docs/acp/",
    docsLabel: "OpenCode — ACP",
    steps: [
      {
        title: "Install OpenCode",
        body: "Pick the method for your system (as in the OpenCode docs; they list no update command, and say Windows package managers are not supported). This CLI already has an ACP agent (`opencode acp`) — no separate adapter to install:",
        tabs: [
          {
            label: "npm",
            install: "npm install -g @opencode/cli",
            update: "npm install -g @opencode/cli@latest",
            platform: "windows",
          },
          {
            label: "macOS/Linux",
            install: "curl -fsSL https://opencode.ai/v2/install | bash",
            platform: "other",
          },
          {
            label: "Homebrew",
            install: "brew install anomalyco/tap/opencode-v2",
          },
        ],
        link: {
          href: "https://opencode.ai/docs/",
          label: "OpenCode — install",
        },
      },
      {
        title: "Sign in",
        body: "Connect a model provider from a terminal before starting the chat (OpenCode also offers /connect inside its UI):",
        command: "opencode auth login",
      },
      {
        title: "Confirm PATH",
        body: "Kuusi starts `opencode acp`. From the same environment as JupyterLab:",
        command: "which opencode",
      },
    ],
  },
];

const appendParagraph = (parent: HTMLElement, text: string): void => {
  const p = document.createElement("p");
  p.textContent = text;
  parent.appendChild(p);
};

const appendCommand = (
  parent: HTMLElement,
  command: string,
  app: JupyterFrontEnd,
  runnable = true,
): void => {
  const wrap = document.createElement("div");
  wrap.className = "jp-KuusiAi-agentGuide-cmdWrap";

  const pre = document.createElement("pre");
  pre.className = "jp-KuusiAi-agentGuide-cmd";
  const code = document.createElement("code");
  code.textContent = command;
  pre.appendChild(code);

  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "jp-KuusiAi-agentGuide-copy";
  copy.textContent = "Copy";
  copy.title = "Copy command";
  copy.setAttribute("aria-label", "Copy command");
  copy.addEventListener("click", () => {
    void (async () => {
      try {
        await navigator.clipboard.writeText(command);
        copy.textContent = "Copied";
        window.setTimeout(() => {
          copy.textContent = "Copy";
        }, 1200);
      } catch {
        copy.textContent = "Failed";
        window.setTimeout(() => {
          copy.textContent = "Copy";
        }, 1500);
      }
    })();
  });

  const run = document.createElement("button");
  run.type = "button";
  run.className = "jp-KuusiAi-agentGuide-run";
  run.textContent = "Run";
  run.title = "Open a terminal and run this command";
  run.setAttribute("aria-label", "Open a terminal and run this command");
  run.addEventListener("click", () => {
    void (async () => {
      try {
        await runCommandInTerminal(app, command);
      } catch {
        run.textContent = "Failed";
        window.setTimeout(() => {
          run.textContent = "Run";
        }, 1500);
      }
    })();
  });

  const actions = document.createElement("div");
  actions.className = "jp-KuusiAi-agentGuide-cmdActions";
  if (runnable) {
    actions.append(run);
  }
  actions.append(copy);

  wrap.append(pre, actions);
  parent.appendChild(wrap);
};

const appendDocsLink = (
  parent: HTMLElement,
  href: string,
  label: string,
): void => {
  const p = document.createElement("p");
  p.className = "jp-KuusiAi-agentGuide-linkRow";
  const link = document.createElement("a");
  link.className = "jp-KuusiAi-agentGuide-docs";
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = label;
  p.appendChild(link);
  parent.appendChild(p);
};

/** Tabs of install methods; each shows an Install and an Update command. */
const appendInstallTabs = (
  parent: HTMLElement,
  tabs: InstallTab[],
  agentName: string,
  app: JupyterFrontEnd,
): void => {
  const isWindows = /win/i.test(navigator.platform || navigator.userAgent);
  const first = Math.max(
    0,
    tabs.findIndex((tab) => tab.platform === (isWindows ? "windows" : "other")),
  );

  const bar = document.createElement("div");
  bar.className = "jp-KuusiAi-agentGuide-tabs";
  bar.setAttribute("role", "tablist");
  const panel = document.createElement("div");
  panel.className = "jp-KuusiAi-agentGuide-tabPanel";
  const buttons: HTMLButtonElement[] = [];

  const select = (index: number): void => {
    buttons.forEach((button, i) => {
      button.classList.toggle("is-active", i === index);
      button.setAttribute("aria-selected", String(i === index));
    });
    const tab = tabs[index]!;
    panel.replaceChildren();
    // Several methods update with the very command that installs.
    const rows: Array<[string, string]> = [["Install", tab.install]];
    if (tab.update) {
      rows.push(["Update", tab.update]);
    }
    for (const [label, command] of rows) {
      const heading = document.createElement("p");
      heading.className = "jp-KuusiAi-agentGuide-tabLabel";
      heading.textContent = `${label} ${agentName}`;
      panel.appendChild(heading);
      appendCommand(panel, command, app);
    }
  };

  tabs.forEach((tab, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "jp-KuusiAi-agentGuide-tab";
    button.setAttribute("role", "tab");
    button.textContent = tab.label;
    button.addEventListener("click", () => select(index));
    buttons.push(button);
    bar.appendChild(button);
  });

  parent.append(bar, panel);
  select(first);
};

const OPENCODE_CUSTOM_PROVIDER = `{
  "$schema": "https://opencode.ai/config.json",
  "providers": {
    "deepseek": {
      "name": "DeepSeek",
      "env": ["DEEPSEEK_API_KEY"],
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://api.deepseek.com/v1" },
      "models": { "<model-name-from-DeepSeek-docs>": {} }
    }
  }
}`;

/** Page for people who want a local model or DeepSeek rather than a vendor's own cloud. */
const buildModelsPane = (app: JupyterFrontEnd): HTMLElement => {
  const pane = document.createElement("section");
  pane.className = "jp-KuusiAi-agentGuide-card jp-KuusiAi-agentGuide-pane";
  const h2 = document.createElement("h2");
  h2.textContent = "Local models and DeepSeek";
  pane.appendChild(h2);
  appendParagraph(
    pane,
    "Kuusi AI only starts an ACP agent; the agent decides which model answers. " +
      "To use a local model or DeepSeek, run it through OpenCode (or Claude Code for DeepSeek), then pick that agent in the chat. " +
      "Model names and endpoints change often — copy them from the linked docs, not from here.",
  );

  const section = (title: string, body: string): HTMLElement => {
    const h3 = document.createElement("h3");
    h3.textContent = title;
    pane.appendChild(h3);
    appendParagraph(pane, body);
    return h3;
  };

  section(
    "Local model (Ollama, LM Studio, vLLM) with OpenCode",
    "Install OpenCode (see its page), then start your local server. OpenCode finds Ollama at 127.0.0.1:11434, " +
      "LM Studio at 127.0.0.1:1234 and vLLM at 127.0.0.1:8000 by itself — no account needed. For Ollama:",
  );
  appendCommand(pane, "ollama serve\nollama pull qwen3:8b", app);
  appendParagraph(
    pane,
    "Then run `opencode` once in a terminal, use /models to choose the local model, and check it answers. " +
      "The model must support tool calls; small models often cannot edit files reliably. " +
      "Then switch to OpenCode in the Kuusi chat.",
  );
  appendDocsLink(pane, "https://opencode.ai/docs/providers/", "OpenCode providers");

  section(
    "DeepSeek with OpenCode",
    "In OpenCode run /connect and enter your DeepSeek API key if DeepSeek is listed, then /models to choose a model. " +
      "If it is not listed, add DeepSeek as an OpenAI-compatible provider in your OpenCode config file and set DEEPSEEK_API_KEY:",
  );
  appendCommand(pane, OPENCODE_CUSTOM_PROVIDER, app, false);
  appendDocsLink(pane, "https://api-docs.deepseek.com/", "DeepSeek API docs");

  section(
    "DeepSeek with Claude Code",
    "DeepSeek offers an Anthropic-compatible endpoint. Set these before you start `jupyter lab` — Kuusi starts " +
      "Claude Code from the Jupyter server, so variables set in another terminal do not reach it. " +
      "Use the model names from DeepSeek's guide:",
  );
  appendCommand(
    pane,
    "export ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic\nexport ANTHROPIC_AUTH_TOKEN=<your DeepSeek API key>",
    app,
    false,
  );
  appendDocsLink(
    pane,
    "https://api-docs.deepseek.com/quick_start/agent_integrations/claude_code/",
    "DeepSeek: Integrate with Claude Code",
  );
  return pane;
};

/** Build the guide: agent list on the left, one agent's page on the right. */
export const fillAgentGuide = (
  host: HTMLElement,
  app: JupyterFrontEnd,
  focusAgent?: string,
): ((id: string) => void) => {
  host.replaceChildren();

  const nav = document.createElement("nav");
  nav.className = "jp-KuusiAi-agentGuide-nav";
  nav.setAttribute("aria-label", "Agents");
  const main = document.createElement("div");
  main.className = "jp-KuusiAi-agentGuide-main";
  host.append(nav, main);

  const panes = new Map<string, HTMLElement>();
  const navButtons = new Map<string, HTMLButtonElement>();
  const select = (id: string): void => {
    if (!panes.has(id)) {
      return;
    }
    panes.forEach((pane, key) => {
      pane.hidden = key !== id;
    });
    navButtons.forEach((btn, key) => {
      btn.classList.toggle("is-active", key === id);
      btn.setAttribute("aria-current", key === id ? "true" : "false");
    });
    main.scrollTop = 0;
  };
  const addNavItem = (id: string, label: string, icon?: string): void => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "jp-KuusiAi-agentGuide-navItem";
    btn.dataset.agent = id;
    if (icon) {
      const mark = document.createElement("span");
      mark.className = "jp-KuusiAi-agentGuide-pillIcon";
      mark.innerHTML = icon;
      mark.setAttribute("aria-hidden", "true");
      btn.appendChild(mark);
    }
    const text = document.createElement("span");
    text.textContent = label;
    btn.appendChild(text);
    btn.addEventListener("click", () => select(id));
    nav.appendChild(btn);
    navButtons.set(id, btn);
  };

  const hero = document.createElement("header");
  hero.className = "jp-KuusiAi-agentGuide-hero";
  const h1 = document.createElement("h1");
  h1.textContent = "Add an agent";
  hero.appendChild(h1);
  appendParagraph(
    hero,
    "Kuusi AI talks to local ACP agents. Pick one below, install it on the same PATH as JupyterLab, " +
      "sign in, then use Switch agent in the chat. Supported: " +
      AI_BACKENDS.map((b) => b.label).join(", ") +
      ".",
  );
  const setupPane = document.createElement("div");
  setupPane.className = "jp-KuusiAi-agentGuide-pane";
  setupPane.appendChild(hero);
  panes.set("setup", setupPane);
  addNavItem("setup", "Before you start");

  const prereq = document.createElement("section");
  prereq.className = "jp-KuusiAi-agentGuide-card jp-KuusiAi-agentGuide-prereq";
  prereq.id = "kuusi-ai-guide-prereq";
  const prereqTitle = document.createElement("h2");
  prereqTitle.textContent = "Before you start";
  prereq.appendChild(prereqTitle);
  appendParagraph(
    prereq,
    "Shared setup for every agent. Do this once, then open the card for the backend you want.",
  );
  const prereqList = document.createElement("ul");
  prereqList.className = "jp-KuusiAi-agentGuide-prereqList";

  const isWindows = /win/i.test(navigator.platform || navigator.userAgent);
  const nodeInstallCommand = isWindows
    ? "winget install OpenJS.NodeJS.LTS"
    : 'curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh | bash && \\. "$HOME/.nvm/nvm.sh" && nvm install 22';

  type PrereqItem = {
    title: string;
    body: string;
    commands?: { label: string; command: string }[];
    link?: { href: string; label: string };
  };

  const bullets: PrereqItem[] = [
    {
      title: "Same environment as JupyterLab",
      body: "Install CLIs into the PATH that runs `jupyter lab` (conda env `bin`, Homebrew, etc.). A missing binary usually means Jupyter cannot see it.",
    },
    {
      title: "Node.js 20+ (Claude, Codex)",
      body: "Those agents ship as npm packages — Cursor’s CLI does not need Node. Skip ahead if `node -v` already reports 20 or newer.",
      commands: [
        { label: "Install:", command: nodeInstallCommand },
        { label: "Then check it's on PATH:", command: "node -v && which node" },
      ],
      link: { href: "https://nodejs.org/", label: "nodejs.org" },
    },
    {
      title: "Restart after install",
      body: "Restart the Jupyter server (or JupyterLab) so PATH and login state are picked up.",
    },
  ];
  for (const item of bullets) {
    const li = document.createElement("li");
    const strong = document.createElement("strong");
    strong.textContent = item.title;
    li.appendChild(strong);
    appendParagraph(li, item.body);
    for (const { label, command } of item.commands ?? []) {
      appendParagraph(li, label);
      appendCommand(li, command, app);
    }
    if (item.link) {
      appendDocsLink(li, item.link.href, item.link.label);
    }
    prereqList.appendChild(li);
  }
  prereq.appendChild(prereqList);
  setupPane.appendChild(prereq);
  main.appendChild(setupPane);

  const focus =
    focusAgent && isKnownBackend(focusAgent) && SECTIONS.some((s) => s.id === focusAgent)
      ? focusAgent
      : undefined;

  for (const section of SECTIONS) {
    const card = document.createElement("div");
    card.className = "jp-KuusiAi-agentGuide-card jp-KuusiAi-agentGuide-pane";
    card.dataset.agent = section.id;
    card.id = `kuusi-ai-guide-${section.id}`;
    panes.set(section.id, card);
    addNavItem(section.id, section.title, backendIcon(section.id));

    const summary = document.createElement("div");
    summary.className = "jp-KuusiAi-agentGuide-summary";

    const iconWrap = document.createElement("span");
    iconWrap.className = "jp-KuusiAi-agentGuide-summaryIcon";
    iconWrap.innerHTML = backendIcon(section.id);
    iconWrap.setAttribute("aria-hidden", "true");

    const titles = document.createElement("span");
    titles.className = "jp-KuusiAi-agentGuide-summaryText";
    const name = document.createElement("span");
    name.className = "jp-KuusiAi-agentGuide-summaryName";
    name.textContent = section.title;
    const binary = document.createElement("code");
    binary.className = "jp-KuusiAi-agentGuide-binary";
    binary.textContent = section.binary;
    const blurb = document.createElement("span");
    blurb.className = "jp-KuusiAi-agentGuide-summaryBlurb";
    blurb.textContent = section.summary;
    titles.append(name, binary, blurb);

    summary.append(iconWrap, titles);
    card.appendChild(summary);

    const body = document.createElement("div");
    body.className = "jp-KuusiAi-agentGuide-cardBody";

    const auth = document.createElement("p");
    auth.className = "jp-KuusiAi-agentGuide-authNote";
    auth.textContent = section.authNote;
    body.appendChild(auth);

    const list = document.createElement("ol");
    list.className = "jp-KuusiAi-agentGuide-steps";
    for (const step of section.steps) {
      const li = document.createElement("li");
      const strong = document.createElement("strong");
      strong.textContent = step.title;
      li.appendChild(strong);
      appendParagraph(li, step.body);
      if (step.tabs) {
        appendInstallTabs(li, step.tabs, section.title, app);
      }
      if (step.command) {
        appendCommand(li, step.command, app);
      }
      if (step.link) {
        appendDocsLink(li, step.link.href, step.link.label);
      }
      list.appendChild(li);
    }
    body.appendChild(list);

    appendDocsLink(body, section.docsUrl, section.docsLabel);
    appendParagraph(
      body,
      `When PATH is good, return to the chat and switch agent to ${section.title}.`,
    );

    card.appendChild(body);
    main.appendChild(card);
  }

  const models = buildModelsPane(app);
  models.hidden = true;
  main.appendChild(models);
  panes.set("models", models);
  addNavItem("models", "Local & DeepSeek models");

  const after = document.createElement("section");
  after.className =
    "jp-KuusiAi-agentGuide-card jp-KuusiAi-agentGuide-after jp-KuusiAi-agentGuide-pane";
  const afterTitle = document.createElement("h2");
  afterTitle.textContent = "After installing";
  after.appendChild(afterTitle);
  appendParagraph(
    after,
    "Return to the chat. If the notice is still visible, click Switch agent and pick the backend you installed, " +
      "or reopen the chat. Kuusi checks PATH when the chat opens and when you switch agents.",
  );
  after.hidden = true;
  main.appendChild(after);
  panes.set("after", after);
  addNavItem("after", "After installing");

  const { ai: aiHost } = hostActions();
  if (aiHost) {
    const texts = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const text = texts.currentNode as Text;
      if (!text.parentElement?.closest("pre")) {
        text.data = nameHost(text.data, aiHost.hostName);
      }
    }
  }

  select(focus ?? "setup");
  return select;
};

class AgentGuideContent extends Widget {
  private readonly _select: (id: string) => void;

  constructor(app: JupyterFrontEnd, focusAgent?: string) {
    super();
    this.addClass("jp-KuusiAi-agentGuide");
    this.node.tabIndex = -1;
    this._select = fillAgentGuide(this.node, app, focusAgent);
  }

  /** Show an agent's page (nav click or re-open). */
  focusAgent(agentId?: string): void {
    if (agentId && isKnownBackend(agentId)) {
      this._select(agentId);
    }
  }
}

/** Open (or focus) the Add-an-agent guide in the main area. */
export const openAgentGuide = (
  app: JupyterFrontEnd,
  focusAgent?: string,
): void => {
  const existing = Array.from(app.shell.widgets("main")).find(
    (w) => w.id === GUIDE_ID,
  );
  if (existing) {
    app.shell.activateById(GUIDE_ID);
    const content = (existing as MainAreaWidget).content;
    if (content instanceof AgentGuideContent) {
      content.focusAgent(focusAgent);
    }
    return;
  }

  const content = new AgentGuideContent(app, focusAgent);
  const widget = new MainAreaWidget({ content });
  widget.id = GUIDE_ID;
  widget.title.label = "Add an agent";
  widget.title.caption =
    "Install Claude, Cursor, Antigravity, Codex, GitHub Copilot, or OpenCode for Kuusi AI";
  widget.title.icon = aiChatIcon;
  widget.title.closable = true;

  app.shell.add(widget, "main");
  app.shell.activateById(GUIDE_ID);
};
