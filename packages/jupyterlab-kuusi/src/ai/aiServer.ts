// Where Kuusi AI finds its backend: the host of the page when it has one of its
// own (VS Code), otherwise the Jupyter server's `kuusi-ai` routes.

import { URLExt } from "@jupyterlab/coreutils";
import { ServerConnection } from "@jupyterlab/services";

import { hostActions } from "../hostActions";
import type { AgentInstallInfo } from "./agentStatus";
import { AiSessionClient, type AiEvent } from "./core/aiSessionClient";

const getJson = async (route: string, query = ""): Promise<unknown> => {
  const settings = ServerConnection.makeSettings();
  const response = await ServerConnection.makeRequest(
    URLExt.join(settings.baseUrl, "kuusi-ai", route) + query,
    {},
    settings,
  );
  if (!response.ok) {
    throw new Error(`kuusi-ai/${route}: ${response.status}`);
  }
  return response.json();
};

/** Which agents are installed on the machine that would run them. */
export const fetchAgentInstall = async (): Promise<
  Record<string, AgentInstallInfo> | undefined
> => {
  const { ai } = hostActions();
  if (ai) {
    return ai.agents();
  }
  return ((await getJson("agents")) as { agents?: Record<string, AgentInstallInfo> })
    .agents;
};

/** The agent and model a `.agent` file was used with last. */
export const fetchLastUsed = async (
  agentPath: string,
): Promise<{ agent_id?: string; model?: string }> => {
  const { ai } = hostActions();
  return ai
    ? ai.lastUsed(agentPath)
    : ((await getJson(
        "manifest",
        `?agent=${encodeURIComponent(agentPath)}`,
      )) as { agent_id?: string; model?: string });
};

/** A session client, not yet connected. */
export const createSessionClient = (
  agentId: string,
  agentPath: string | undefined,
  onEvent: (event: AiEvent) => void,
): AiSessionClient => {
  const { ai } = hostActions();
  if (ai) {
    return new AiSessionClient("", onEvent, () => ai.connect(agentId, agentPath));
  }

  const settings = ServerConnection.makeSettings();
  const params: string[] = [];
  if (settings.token) {
    params.push(`token=${encodeURIComponent(settings.token)}`);
  }
  if (agentPath) {
    params.push(`agent=${encodeURIComponent(agentPath)}`);
  }
  params.push(`agent_id=${encodeURIComponent(agentId)}`);
  return new AiSessionClient(
    `${URLExt.join(settings.wsUrl, "kuusi-ai", "session")}?${params.join("&")}`,
    onEvent,
  );
};
