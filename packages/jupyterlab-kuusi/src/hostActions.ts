import type { AgentInstallInfo } from "./ai/agentStatus";
import type { SocketLike } from "./ai/core/aiSessionClient";

/** Kuusi AI where the host runs the agents, not a Jupyter server. */
export type KuusiAiHost = {
  /** The program the agents run in, for the install guide. */
  hostName: string;
  /** Open a chat. It takes and gives what the server's websocket does. */
  connect: (agentId: string, agentPath?: string) => SocketLike;
  /** Which agents are installed, by id. */
  agents: () => Promise<Record<string, AgentInstallInfo>>;
  /** The agent and model a `.agent` file was used with last. */
  lastUsed: (agentPath: string) => Promise<{ agent_id?: string; model?: string }>;
  /** Put Markdown into the document edited last; false when there is none. */
  insert: (markdown: string) => Promise<boolean>;
  /** Start another chat, in this place or beside it. */
  newChat: (beside: boolean) => void;
  /** Type a command into a terminal and run it. */
  run: (command: string) => Promise<void>;
};

/**
 * What a page that embeds Kuusi may do in the browser's place. VS Code, for
 * one, blocks `print()` and downloads in its panels. Nothing is set in
 * JupyterLab, where the browser does both.
 */
export type KuusiHostActions = {
  /** Save a file the user asked to download. */
  save?: (filename: string, data: Blob) => void;
  /**
   * The page shows Markdown files and nothing else, and is updated by its
   * host. Kuusi Settings then leaves out notebooks, file types and pip
   * upgrades, and nothing looks for a newer version online. The AI page stays
   * where there is `ai`.
   */
  markdownOnly?: boolean;
  ai?: KuusiAiHost;
  /** Print a standalone HTML document. */
  print?: (title: string, html: string) => Promise<void>;
};

declare global {
  interface Window {
    kuusiHostActions?: KuusiHostActions;
  }
}

export const hostActions = (): KuusiHostActions =>
  window.kuusiHostActions ?? {};

/** For a script written into a frame of a page whose policy asks for a nonce. */
export const scriptNonceAttribute = (): string => {
  const nonce = document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce;
  return nonce ? ` nonce="${nonce}"` : "";
};
