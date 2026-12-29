/** The agents Kuusi AI can run, and how to start one. */
import { spawn, type ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

/**
 * Command of each agent. The page sends only an id and the command is looked up
 * here, so that a message can never start a program of its choice.
 */
export const AGENTS: Readonly<Record<string, readonly [string, ...string[]]>> = {
  claude: ["claude-agent-acp"],
  cursor: ["cursor-agent", "acp"],
  antigravity: ["agy", "acp"],
  codex: ["codex-acp"],
  copilot: ["copilot", "--acp", "--stdio"],
  opencode: ["opencode", "acp"],
};

export const DEFAULT_AGENT = "claude";

export const agentCommand = (id: string): readonly [string, ...string[]] =>
  (Object.hasOwn(AGENTS, id) ? AGENTS[id] : undefined) ?? AGENTS[DEFAULT_AGENT]!;

const isWindows = process.platform === "win32";

type Environment = Record<string, string | undefined>;

/** The variable is `Path` on Windows; there, names have no case. */
const pathKey = (env: Environment): string =>
  Object.keys(env).find((key) => key.toUpperCase() === "PATH") ?? "PATH";

/** Where a program is, looked up as a shell would, or null. */
export const findProgram = (
  name: string,
  env: Environment = agentEnvironment(),
): string | null => {
  const extensions = isWindows
    ? (env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean)
    : [""];

  for (const dir of (env[pathKey(env)] ?? "").split(path.delimiter)) {
    if (!dir) {
      continue;
    }
    for (const extension of extensions) {
      const file = path.join(dir, name + extension);
      try {
        if (fs.statSync(file).isFile()) {
          fs.accessSync(file, isWindows ? fs.constants.F_OK : fs.constants.X_OK);
          return file;
        }
      } catch {
        // Not here.
      }
    }
  }

  return null;
};

/** Where installers put programs that a desktop app's PATH often lacks. */
const usualPlaces = (env: Environment): string[] => {
  const home = os.homedir();
  return isWindows
    ? [
        env.APPDATA && path.join(env.APPDATA, "npm"),
        path.join(home, ".local", "bin"),
        env.ProgramFiles && path.join(env.ProgramFiles, "nodejs"),
      ].filter((dir): dir is string => Boolean(dir))
    : [
        path.join(home, ".local", "bin"),
        path.join(home, ".npm-global", "bin"),
        "/opt/homebrew/bin",
        "/usr/local/bin",
      ];
};

/**
 * The environment an agent runs in: this one, with the usual install places
 * added to the end of PATH. Variables that only concern the host are left out,
 * above all ELECTRON_RUN_AS_NODE, which breaks agents that start a window.
 */
export const agentEnvironment = (base: Environment = process.env): Environment => {
  const env: Environment = {};
  for (const [key, value] of Object.entries(base)) {
    if (!/^(ELECTRON_|VSCODE_|CHROME_DESKTOP$)/.test(key)) {
      env[key] = value;
    }
  }

  const key = pathKey(env);
  const dirs = (env[key] ?? "").split(path.delimiter).filter(Boolean);
  for (const dir of usualPlaces(env)) {
    if (!dirs.includes(dir) && fs.existsSync(dir)) {
      dirs.push(dir);
    }
  }
  env[key] = dirs.join(path.delimiter);

  // The Claude adapter brings no Claude of its own along.
  if (!env.CLAUDE_CODE_EXECUTABLE) {
    const claude = findProgram("claude", env);
    if (claude) {
      env.CLAUDE_CODE_EXECUTABLE = claude;
    }
  }

  return env;
};

export type AgentInstallStatus = Record<
  string,
  { binary: string; installed: boolean }
>;

/** Which agents are installed. Says nothing about being signed in. */
export const agentInstallStatus = (): AgentInstallStatus => {
  const env = agentEnvironment();
  return Object.fromEntries(
    Object.entries(AGENTS).map(([id, [binary]]) => [
      id,
      { binary, installed: findProgram(binary, env) !== null },
    ]),
  );
};

/** The agent's program is not installed. */
export class AgentNotFoundError extends Error {
  constructor(readonly binary: string) {
    super(`${binary} was not found`);
    this.name = "AgentNotFoundError";
  }
}

/** Start an agent with its standard input and output as pipes. */
export const startAgent = (command: readonly string[], cwd: string): ChildProcess => {
  const env = agentEnvironment();
  const [name = "", ...args] = command;
  const file = findProgram(name, env);

  if (!file) {
    throw new AgentNotFoundError(name);
  }

  const options = {
    cwd,
    env: env as NodeJS.ProcessEnv,
    stdio: ["pipe", "pipe", "pipe"] as ["pipe", "pipe", "pipe"],
    windowsHide: true,
  };

  // npm installs `.cmd` files on Windows, which only cmd.exe can run. The
  // arguments come from AGENTS, so there is nothing in them to escape.
  return /\.(cmd|bat)$/i.test(file)
    ? spawn(
        env.ComSpec ?? "cmd.exe",
        ["/d", "/s", "/c", `"${[`"${file}"`, ...args].join(" ")}"`],
        { ...options, windowsVerbatimArguments: true },
      )
    : spawn(file, args, options);
};

const exited = (child: ChildProcess): boolean =>
  child.exitCode !== null || child.signalCode !== null;

const exitWithin = (child: ChildProcess, ms: number): Promise<boolean> =>
  new Promise((resolve) => {
    if (exited(child)) {
      resolve(true);
      return;
    }
    const done = (): void => {
      clearTimeout(timer);
      resolve(true);
    };
    const timer = setTimeout(() => {
      child.off("exit", done);
      resolve(false);
    }, ms);
    child.once("exit", done);
  });

/** Ask an agent to go, then make it. */
export const stopAgentProcess = async (
  child: ChildProcess,
  patience = 1500,
): Promise<void> => {
  if (child.pid === undefined || exited(child)) {
    return;
  }

  child.stdin?.end();
  if (await exitWithin(child, patience)) {
    return;
  }

  if (isWindows) {
    // cmd.exe would leave the agent it started behind.
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true })
      .on("error", () => child.kill());
    await exitWithin(child, patience);
    return;
  }

  child.kill("SIGTERM");
  if (!(await exitWithin(child, patience))) {
    child.kill("SIGKILL");
    await exitWithin(child, patience);
  }
};
