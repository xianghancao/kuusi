/**
 * Which agents can the user actually use? Two facts decide it:
 *  - the server says whether the agent's executable is on its PATH, and
 *  - this browser remembers which agents have connected successfully before
 *    (the only evidence we have that sign-in works — Kuusi stores no keys).
 */

export type AgentState =
  /** Connected successfully before, and still installed. */
  | "ready"
  /** Executable found, but never connected from this browser: sign-in unknown. */
  | "installed"
  /** Executable not on the server's PATH. */
  | "missing"
  /** The server could not say (older server, request failed). */
  | "unknown";

export interface AgentInstallInfo {
  binary: string;
  installed: boolean;
}

export const resolveAgentState = (
  info: AgentInstallInfo | undefined,
  verified: boolean,
): AgentState => {
  if (!info) {
    return "unknown";
  }
  if (!info.installed) {
    return "missing";
  }
  return verified ? "ready" : "installed";
};

const VERIFIED_KEY = "kuusi-ai-verified-agents";

export const readVerifiedAgents = (): Set<string> => {
  try {
    const raw = JSON.parse(window.localStorage.getItem(VERIFIED_KEY) ?? "[]");
    return new Set(
      Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string") : [],
    );
  } catch {
    return new Set();
  }
};

/** Remember that `id` connected. Returns true if this was news. */
export const markAgentVerified = (id: string): boolean => {
  const verified = readVerifiedAgents();
  if (verified.has(id)) {
    return false;
  }
  verified.add(id);
  try {
    window.localStorage.setItem(VERIFIED_KEY, JSON.stringify([...verified]));
  } catch {
    // private mode / blocked storage — the status just reads "installed"
  }
  return true;
};

export const AGENT_STATE_LABEL: Record<AgentState, string> = {
  ready: "Ready",
  installed: "Installed — not used yet",
  missing: "Not installed — click to set up",
  unknown: "",
};
