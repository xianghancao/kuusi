// Kuusi AI core — AC-1: no `@jupyterlab/*` / `@lumino/*`.
//
// Formats an ACP usage update (window occupancy / tokens / cost) into a compact
// one-line meter, e.g. "context 12% · 23.5k tok · $0.03". Pure and testable.

export interface UsageCost {
  amount?: number;
  currency?: string;
}

const compact = (n: number): string =>
  n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`;

export function formatUsage(
  used?: number,
  size?: number,
  cost?: UsageCost | null,
): string {
  const parts: string[] = [];

  if (typeof used === "number" && typeof size === "number" && size > 0) {
    parts.push(`context ${Math.round((used / size) * 100)}%`);
  }
  if (typeof used === "number" && used > 0) {
    parts.push(`${compact(used)} tok`);
  }
  if (cost && typeof cost.amount === "number") {
    const symbol = !cost.currency || cost.currency === "USD" ? "$" : `${cost.currency} `;
    const digits = cost.amount < 1 ? 3 : 2;
    parts.push(`${symbol}${cost.amount.toFixed(digits)}`);
  }

  return parts.join(" · ");
}

/** How full the model's context window is, or null when the agent did not
 * report usable numbers. `detail` reads e.g. "Context 24.0k / 200.0k (12%)". */
export function contextUsage(
  used: unknown,
  size: unknown,
): { percent: number; detail: string } | null {
  if (typeof used !== "number" || typeof size !== "number" || used < 0 || !(size > 0)) {
    return null;
  }
  const percent = Math.round((used / size) * 100);
  return { percent, detail: `Context ${compact(used)} / ${compact(size)} (${percent}%)` };
}
