// The agent guide is written for JupyterLab. Where another program runs the
// agents, its sentences name that one.

export const nameHost = (text: string, host: string): string =>
  text
    .replace(/`jupyter lab`/g, host)
    .replace(/the Jupyter server \(or JupyterLab\)/g, host)
    .replace(/(?:\bthe )?\bJupyter(?:Lab)?\b(?: (?:process|server)\b)?/g, host);
