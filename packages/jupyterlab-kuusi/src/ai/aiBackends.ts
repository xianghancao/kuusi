// The ACP agent backends Kuusi AI can talk to. Each `id` must match a key in the
// server-side allowlist (`AI_AGENTS` in jupyterlab_kuusi/ai/handlers.py), which is
// the real security boundary — this list only drives the backend picker UI and the
// `aiAgent` setting. Labels are product names, not translated.

export interface AiBackend {
  id: string;
  label: string;
}

export const AI_BACKENDS: readonly AiBackend[] = [
  { id: "claude", label: "Claude" },
  { id: "cursor", label: "Cursor" },
];

export const DEFAULT_AI_BACKEND = "claude";

/** True if `id` is a known backend. Guards values coming from settings / the URL. */
export const isKnownBackend = (id: unknown): id is string =>
  typeof id === "string" && AI_BACKENDS.some((b) => b.id === id);

/** The display label for a backend id, or the id itself if unknown. */
export const backendLabel = (id: string): string =>
  AI_BACKENDS.find((b) => b.id === id)?.label ?? id;
