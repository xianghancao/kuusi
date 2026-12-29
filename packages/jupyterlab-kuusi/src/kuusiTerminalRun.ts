// Shared "Run" button backend: open (or reuse) a JupyterLab terminal and type
// a command into it, Enter included — same trust model as the user pasting it
// themselves (their own shell, their own user), just without the
// copy/switch-window/paste steps. Used by the AI agent-install guide
// (aiAgentGuide.ts) and the pip-upgrade panel (kuusiInfoPanels.ts).

import { hostActions } from "./hostActions";
import type { JupyterFrontEnd } from "@jupyterlab/application";
import type { Terminal } from "@jupyterlab/services";
import type { Widget } from "@lumino/widgets";

/** One terminal, reused across every "Run" click in the session — so working
 * through several commands opens one tab the user can watch, not a new one
 * per command. Recreated if the user closed it (or it shut down). */
let sharedRunTerminal: Widget | null = null;

/** Duck-types the `.content.session` (or `.session`) a terminal widget
 * exposes — avoids depending on `@jupyterlab/terminal` just for this shape. */
const terminalSession = (widget: Widget): Terminal.ITerminalConnection | null => {
  const content = (widget as unknown as { content?: unknown }).content ?? widget;
  const session = (content as { session?: unknown }).session;
  return (session as Terminal.ITerminalConnection | undefined) ?? null;
};

/** Open (or reuse) a terminal and type `command` into it followed by Enter. */
export const runCommandInTerminal = async (
  app: JupyterFrontEnd,
  command: string,
): Promise<void> => {
  const { ai } = hostActions();
  if (ai) {
    return ai.run(command);
  }
  if (!sharedRunTerminal || sharedRunTerminal.isDisposed) {
    sharedRunTerminal = (await app.commands.execute(
      "terminal:create-new",
    )) as Widget;
  } else {
    app.shell.activateById(sharedRunTerminal.id);
  }
  const session = terminalSession(sharedRunTerminal);
  if (!session) {
    throw new Error("Terminal session unavailable");
  }
  session.send({ type: "stdin", content: [`${command}\r`] });
};
