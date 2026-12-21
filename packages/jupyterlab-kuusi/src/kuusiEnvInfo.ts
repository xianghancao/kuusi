// The Python executable running this Jupyter server (kuusi/env-info, see
// server_extension.py's KuusiEnvInfoHandler) — lets the upgrade panel build
// an unambiguous `pip install` command instead of relying on whatever `pip`
// resolves to in the terminal it runs in, which may be a different
// environment. Fetched once and cached; a caller that needs it synchronously
// (building DOM) reads whatever is cached so far and falls back gracefully.

import { ServerConnection } from "@jupyterlab/services";
import { URLExt } from "@jupyterlab/coreutils";

let cachedExecutable: string | null = null;
let cachedHasPip = true;
let fetchPromise: Promise<string | null> | null = null;

/** Whatever has been resolved so far (or null before the first fetch
 * completes, or if it failed). Safe to call from synchronous DOM-building
 * code — pairs with `ensureKuusiPythonExecutable` to kick the fetch off
 * early so this is usually already populated by the time it is read. */
export const getKuusiPythonExecutable = (): string | null => cachedExecutable;

/** False when the server's Python has no pip (e.g. a uv venv); true until known. */
export const getKuusiPythonHasPip = (): boolean => cachedHasPip;

/** Start (once) the fetch of the server's Python executable; safe to call
 * repeatedly — later calls just return the same in-flight/finished promise. */
export const ensureKuusiPythonExecutable = (): Promise<string | null> => {
  if (!fetchPromise) {
    fetchPromise = (async (): Promise<string | null> => {
      try {
        const settings = ServerConnection.makeSettings();
        const url = URLExt.join(settings.baseUrl, "kuusi", "env-info");
        const response = await ServerConnection.makeRequest(url, {}, settings);
        if (!response.ok) {
          return null;
        }
        const data = (await response.json()) as {
          executable?: string;
          hasPip?: boolean;
        };
        cachedHasPip = data.hasPip !== false;
        cachedExecutable =
          typeof data.executable === "string" && data.executable ? data.executable : null;
        return cachedExecutable;
      } catch {
        return null;
      }
    })();
  }
  return fetchPromise;
};
