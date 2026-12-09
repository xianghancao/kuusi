// In-app guide: how to install and sign in ACP agents for Kuusi AI.
// Opened from the missing-agent banner ("Add agent") and the command palette.

import { MainAreaWidget } from "@jupyterlab/apputils";
import type { JupyterFrontEnd } from "@jupyterlab/application";
import type { Terminal } from "@jupyterlab/services";
import { Widget } from "@lumino/widgets";

import { AI_BACKENDS, backendIcon, isKnownBackend } from "../aiBackends";
import { aiChatIcon } from "../aiIcon";

export const AGENT_GUIDE_COMMAND = "kuusi-ai:agent-guide";

const GUIDE_ID = "jp-KuusiAi-agentGuide";

type GuideStep = {
  title: string;
  body: string;
  command?: string;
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
        body: "Install the `claude` CLI, then sign in (browser / `/login`):",
        command: "curl -fsSL https://claude.ai/install.sh | bash",
        link: {
          href: "https://code.claude.com/docs/en/quickstart#step-1-install-claude-code",
          label: "Install Claude Code",
        },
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
        body: "On macOS / Linux / WSL:",
        command: "curl https://cursor.com/install -fsS | bash",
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
    id: "gemini",
    title: "Gemini",
    binary: "gemini",
    summary: "Gemini CLI in ACP mode (`gemini --acp`)",
    authNote:
      "Billing: Google login, or GEMINI_API_KEY / GOOGLE_AI_API_KEY. Kuusi stores no key.",
    docsUrl: "https://geminicli.com/docs/cli/acp-mode/",
    docsLabel: "Gemini ACP mode",
    steps: [
      {
        title: "Install Gemini CLI",
        body: "Needs Node 20+. npm or Homebrew:",
        command: "npm install -g @google/gemini-cli",
        link: {
          href: "https://geminicli.com/docs/get-started/installation/",
          label: "Gemini CLI installation",
        },
      },
      {
        title: "Sign in",
        body: "Run once for Google login, or set an API key on the Jupyter server:",
        command: "gemini",
      },
      {
        title: "Confirm PATH",
        body: "From the same environment as JupyterLab:",
        command: "which gemini",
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
        title: "Install the Codex ACP adapter",
        body: "Needs Node 20+. The package bundles a compatible Codex CLI:",
        command: "npm install -g @agentclientprotocol/codex-acp",
        link: {
          href: "https://github.com/agentclientprotocol/codex-acp",
          label: "GitHub — codex-acp",
        },
      },
      {
        title: "Sign in",
        body: "Authenticate Codex, or set OPENAI_API_KEY for the Jupyter process:",
        command: "codex login",
      },
      {
        title: "Confirm PATH",
        body: "From the same environment as JupyterLab:",
        command: "which codex-acp && codex-acp --version",
      },
    ],
  },
];

const appendParagraph = (parent: HTMLElement, text: string): void => {
  const p = document.createElement("p");
  p.textContent = text;
  parent.appendChild(p);
};

/** One terminal, reused across every "Run" click in a guide session — so
 * working through several steps opens one tab the user can watch, not a new
 * one per command. Recreated if the user closed it (or it shut down). */
let sharedSetupTerminal: Widget | null = null;

/** Duck-types the `.content.session` (or `.session`) a terminal widget
 * exposes — avoids depending on `@jupyterlab/terminal` just for this shape. */
const terminalSession = (widget: Widget): Terminal.ITerminalConnection | null => {
  const content = (widget as unknown as { content?: unknown }).content ?? widget;
  const session = (content as { session?: unknown }).session;
  return (session as Terminal.ITerminalConnection | undefined) ?? null;
};

/** Open (or reuse) a terminal and type `command` into it followed by Enter —
 * same trust model as the user pasting it themselves: it runs as them, in
 * their own shell, and they watch it happen. */
const runCommandInTerminal = async (
  app: JupyterFrontEnd,
  command: string,
): Promise<void> => {
  if (!sharedSetupTerminal || sharedSetupTerminal.isDisposed) {
    sharedSetupTerminal = (await app.commands.execute(
      "terminal:create-new",
    )) as Widget;
  } else {
    app.shell.activateById(sharedSetupTerminal.id);
  }
  const session = terminalSession(sharedSetupTerminal);
  if (!session) {
    throw new Error("Terminal session unavailable");
  }
  session.send({ type: "stdin", content: [`${command}\r`] });
};

const appendCommand = (
  parent: HTMLElement,
  command: string,
  app: JupyterFrontEnd,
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
  actions.append(run, copy);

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

const scrollToAgentCard = (host: HTMLElement, agentId: string): void => {
  const card = host.querySelector(
    `.jp-KuusiAi-agentGuide-card[data-agent="${agentId}"]`,
  ) as HTMLDetailsElement | null;
  if (!card) {
    return;
  }
  card.open = true;
  card.scrollIntoView({ behavior: "smooth", block: "start" });
};

/** Build the scrollable guide body (English, matches the chat banner). */
export const fillAgentGuide = (
  host: HTMLElement,
  app: JupyterFrontEnd,
  focusAgent?: string,
): void => {
  host.replaceChildren();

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
  host.appendChild(hero);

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
  const bullets = [
    {
      title: "Same environment as JupyterLab",
      body: "Install CLIs into the PATH that runs `jupyter lab` (conda env `bin`, Homebrew, etc.). A missing binary usually means Jupyter cannot see it.",
    },
    {
      title: "Node.js 20+ (Claude, Gemini, Codex)",
      body: "Those agents ship as npm packages. Cursor’s CLI does not require Node.",
      command: "node -v && which node",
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
    if ("command" in item && item.command) {
      appendCommand(li, item.command, app);
    }
    if ("link" in item && item.link) {
      appendDocsLink(li, item.link.href, item.link.label);
    }
    prereqList.appendChild(li);
  }
  prereq.appendChild(prereqList);
  host.appendChild(prereq);

  const focus =
    focusAgent && isKnownBackend(focusAgent) && SECTIONS.some((s) => s.id === focusAgent)
      ? focusAgent
      : undefined;

  for (const section of SECTIONS) {
    const card = document.createElement("details");
    card.className = "jp-KuusiAi-agentGuide-card";
    card.dataset.agent = section.id;
    card.id = `kuusi-ai-guide-${section.id}`;
    card.open = focus === section.id;

    const summary = document.createElement("summary");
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
    host.appendChild(card);
  }

  const after = document.createElement("section");
  after.className = "jp-KuusiAi-agentGuide-card jp-KuusiAi-agentGuide-after";
  const afterTitle = document.createElement("h2");
  afterTitle.textContent = "After installing";
  after.appendChild(afterTitle);
  appendParagraph(
    after,
    "Return to the chat. If the notice is still visible, click Switch agent and pick the backend you installed, " +
      "or reopen the chat. Kuusi checks PATH when the chat opens and when you switch agents.",
  );
  host.appendChild(after);

  if (focus) {
    // Layout may not be ready on first paint — scroll on the next frame.
    requestAnimationFrame(() => scrollToAgentCard(host, focus));
  }
};

/** Capsule jump buttons for the MainAreaWidget toolbar (not the page body). */
class AgentGuideNavToolbar extends Widget {
  constructor(onSelect: (agentId: string) => void) {
    super();
    this.addClass("jp-KuusiAi-agentGuide-toolbarNav");
    this.node.setAttribute("role", "navigation");
    this.node.setAttribute("aria-label", "Jump to agent");
    for (const section of SECTIONS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "jp-KuusiAi-agentGuide-pill";
      btn.dataset.agent = section.id;
      const icon = backendIcon(section.id);
      if (icon) {
        const mark = document.createElement("span");
        mark.className = "jp-KuusiAi-agentGuide-pillIcon";
        mark.innerHTML = icon;
        mark.setAttribute("aria-hidden", "true");
        btn.appendChild(mark);
      }
      const label = document.createElement("span");
      label.textContent = section.title;
      btn.appendChild(label);
      btn.title = `Jump to ${section.title}`;
      btn.addEventListener("click", () => {
        onSelect(section.id);
        this.setActive(section.id);
      });
      this.node.appendChild(btn);
    }
  }

  setActive(agentId: string): void {
    this.node.querySelectorAll(".jp-KuusiAi-agentGuide-pill").forEach((el) => {
      el.classList.toggle(
        "is-active",
        (el as HTMLElement).dataset.agent === agentId,
      );
    });
  }
}

class AgentGuideContent extends Widget {
  private _nav: AgentGuideNavToolbar | null = null;

  constructor(app: JupyterFrontEnd, focusAgent?: string) {
    super();
    this.addClass("jp-KuusiAi-agentGuide");
    this.node.tabIndex = -1;
    fillAgentGuide(this.node, app, focusAgent);
  }

  attachNav(nav: AgentGuideNavToolbar): void {
    this._nav = nav;
  }

  /** Expand + scroll to an agent card (toolbar pill or re-open). */
  focusAgent(agentId?: string): void {
    if (!agentId || !isKnownBackend(agentId)) {
      return;
    }
    this._nav?.setActive(agentId);
    scrollToAgentCard(this.node, agentId);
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
  widget.title.caption = "Install Claude, Cursor, Gemini, or Codex for Kuusi AI";
  widget.title.icon = aiChatIcon;
  widget.title.closable = true;

  const nav = new AgentGuideNavToolbar((id) => content.focusAgent(id));
  content.attachNav(nav);
  if (focusAgent && isKnownBackend(focusAgent)) {
    nav.setActive(focusAgent);
  }
  widget.toolbar.addItem("kuusiGuideNav", nav);

  app.shell.add(widget, "main");
  app.shell.activateById(GUIDE_ID);
};
