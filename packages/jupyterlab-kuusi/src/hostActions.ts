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
   * host. Kuusi Settings then leaves out notebooks, file types, the AI agent
   * and pip upgrades, and nothing looks for a newer version online.
   */
  markdownOnly?: boolean;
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
