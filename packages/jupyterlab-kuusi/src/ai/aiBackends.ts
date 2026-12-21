// The ACP agent backends Kuusi AI can talk to. Each `id` must match a key in the
// server-side allowlist (`AI_AGENTS` in jupyterlab_kuusi/ai/handlers.py), which is
// the real security boundary — this list only drives the backend picker UI and the
// `aiAgent` setting. Labels are product names, not translated.
//
// `icon` is an inline SVG mark on the backend-switch button. Geometry and brand
// colors come from the vendors' public brand kits (see style/ai-brands/); used
// only to identify which agent is selected — not as affiliation or endorsement.

export interface AiBackend {
  id: string;
  label: string;
  /** Inline SVG markup for the backend-switch button (CSS sizes it to 22×22). */
  icon: string;
}

// Claude starburst — Anthropic brand symbol (same path as the public Claude mark).
// Source copy: style/ai-brands/claude-symbol.svg
const CLAUDE_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="22" height="22" aria-hidden="true" fill="hsl(14.8, 63.1%, 59.6%)">' +
  '<path d="m19.6 66.5 19.7-11 .3-1-.3-.5h-1l-3.3-.2-11.2-.3L14 53l-9.5-.5-2.4-.5L0 49l.2-1.5 2-1.3 2.9.2 6.3.5 9.5.6 6.9.4L38 49.1h1.6l.2-.7-.5-.4-.4-.4L29 41l-10.6-7-5.6-4.1-3-2-1.5-2-.6-4.2 2.7-3 3.7.3.9.2 3.7 2.9 8 6.1L37 36l1.5 1.2.6-.4.1-.3-.7-1.1L33 25l-6-10.4-2.7-4.3-.7-2.6c-.3-1-.4-2-.4-3l3-4.2L28 0l4.2.6L33.8 2l2.6 6 4.1 9.3L47 29.9l2 3.8 1 3.4.3 1h.7v-.5l.5-7.2 1-8.7 1-11.2.3-3.2 1.6-3.8 3-2L61 2.6l2 2.9-.3 1.8-1.1 7.7L59 27.1l-1.5 8.2h.9l1-1.1 4.1-5.4 6.9-8.6 3-3.5L77 13l2.3-1.8h4.3l3.1 4.7-1.4 4.9-4.4 5.6-3.7 4.7-5.3 7.1-3.2 5.7.3.4h.7l12-2.6 6.4-1.1 7.6-1.3 3.5 1.6.4 1.6-1.4 3.4-8.2 2-9.6 2-14.3 3.3-.2.1.2.3 6.4.6 2.8.2h6.8l12.6 1 3.3 2 1.9 2.7-.3 2-5.1 2.6-6.8-1.6-16-3.8-5.4-1.3h-.8v.4l4.6 4.5 8.3 7.5L89 80.1l.5 2.4-1.3 2-1.4-.2-9.2-7-3.6-3-8-6.8h-.5v.7l1.8 2.7 9.8 14.7.5 4.5-.7 1.4-2.6 1-2.7-.6-5.8-8-6-9-4.7-8.2-.5.4-2.9 30.2-1.3 1.5-3 1.2-2.5-2-1.4-3 1.4-6.2 1.6-8 1.3-6.4 1.2-7.9.7-2.6v-.2H49L43 72l-9 12.3-7.2 7.6-1.7.7-3-1.5.3-2.8L24 86l10-12.8 6-7.9 4-4.6-.1-.5h-.3L17.2 77.4l-4.7.6-2-2 .2-3 1-1 8-5.5Z"/>' +
  "</svg>";

// Cursor cube — from cursor.com/brand (General Logos / Cube / CUBE_2D_*.svg).
// Fill switches with JupyterLab light/dark via .jp-KuusiAi-cursorMark in ai.css
// (official #26251e on light, #edecec on dark). Source copies: style/ai-brands/.
const CURSOR_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 466.73 532.09" width="20" height="22" aria-hidden="true">' +
  '<path class="jp-KuusiAi-cursorMark" d="M457.43,125.94L244.42,2.96c-6.84-3.95-15.28-3.95-22.12,0L9.3,125.94c-5.75,3.32-9.3,9.46-9.3,16.11v247.99c0,6.65,3.55,12.79,9.3,16.11l213.01,122.98c6.84,3.95,15.28,3.95,22.12,0l213.01-122.98c5.75-3.32,9.3-9.46,9.3-16.11v-247.99c0-6.65-3.55-12.79-9.3-16.11h-.01ZM444.05,151.99l-205.63,356.16c-1.39,2.4-5.06,1.42-5.06-1.36v-233.21c0-4.66-2.49-8.97-6.53-11.31L24.87,145.67c-2.4-1.39-1.42-5.06,1.36-5.06h411.26c5.84,0,9.49,6.33,6.57,11.39h-.01Z"/>' +
  "</svg>";

// Gemini spark — Google’s Gemini sparkle mark, used for Antigravity (its models are Gemini).
// Source copy: style/ai-brands/gemini-sparkle.svg
// https://www.gstatic.com/lamda/images/gemini_sparkle_v002_d4735304ff6292a690345.svg
const GEMINI_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="20" height="20" aria-hidden="true" fill="none">' +
  '<path d="M14 28C14 26.0633 13.6267 24.2433 12.88 22.54C12.1567 20.8367 11.165 19.355 9.905 18.095C8.645 16.835 7.16333 15.8433 5.46 15.12C3.75667 14.3733 1.93667 14 0 14C1.93667 14 3.75667 13.6383 5.46 12.915C7.16333 12.1683 8.645 11.165 9.905 9.905C11.165 8.645 12.1567 7.16333 12.88 5.46C13.6267 3.75667 14 1.93667 14 0C14 1.93667 14.3617 3.75667 15.085 5.46C15.8317 7.16333 16.835 8.645 18.095 9.905C19.355 11.165 20.8367 12.1683 22.54 12.915C24.2433 13.6383 26.0633 14 28 14C26.0633 14 24.2433 14.3733 22.54 15.12C20.8367 15.8433 19.355 16.835 18.095 18.095C16.835 19.355 15.8317 20.8367 15.085 22.54C14.3617 24.2433 14 26.0633 14 28Z" fill="url(#kuusiGeminiGrad)"/>' +
  "<defs>" +
  '<radialGradient id="kuusiGeminiGrad" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(2.77876 11.3795) rotate(18.6832) scale(29.8025 238.737)">' +
  '<stop offset="0.0671246" stop-color="#9168C0"/>' +
  '<stop offset="0.342551" stop-color="#5684D1"/>' +
  '<stop offset="0.672076" stop-color="#1BA1E3"/>' +
  "</radialGradient>" +
  "</defs>" +
  "</svg>";

// Codex mark — cloud with terminal prompt “>_” (OpenAI Codex product mark).
// Source copy: style/ai-brands/codex-mark.svg
// Fill flips with JupyterLab light/dark via .jp-KuusiAi-codexMark in ai.css.
const CODEX_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill-rule="evenodd">' +
  '<path class="jp-KuusiAi-codexMark" clip-rule="evenodd" d="M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z"/>' +
  "</svg>";

// GitHub Copilot — the Copilot icon from GitHub's Primer Octicons (copilot-24.svg,
// MIT licensed; https://github.com/primer/octicons). GitHub's brand guide says
// Copilot no longer has a standalone logo, so this is the official UI icon.
// Fill flips with JupyterLab light/dark via .jp-KuusiAi-copilotMark in ai.css.
// Source copy: style/ai-brands/copilot-octicon-24.svg
const COPILOT_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' +
  '<path class="jp-KuusiAi-copilotMark" d="M23.922 16.992c-.861 1.495-5.859 5.023-11.922 5.023-6.063 0-11.061-3.528-11.922-5.023A.641.641 0 0 1 0 16.736v-2.869a.841.841 0 0 1 .053-.22c.372-.935 1.347-2.292 2.605-2.656.167-.429.414-1.055.644-1.517a10.195 10.195 0 0 1-.052-1.086c0-1.331.282-2.499 1.132-3.368.397-.406.89-.717 1.474-.952 1.399-1.136 3.392-2.093 6.122-2.093 2.731 0 4.767.957 6.166 2.093.584.235 1.077.546 1.474.952.85.869 1.132 2.037 1.132 3.368 0 .368-.014.733-.052 1.086.23.462.477 1.088.644 1.517 1.258.364 2.233 1.721 2.605 2.656a.832.832 0 0 1 .053.22v2.869a.641.641 0 0 1-.078.256ZM12.172 11h-.344a4.323 4.323 0 0 1-.355.508C10.703 12.455 9.555 13 7.965 13c-1.725 0-2.989-.359-3.782-1.259a2.005 2.005 0 0 1-.085-.104L4 11.741v6.585c1.435.779 4.514 2.179 8 2.179 3.486 0 6.565-1.4 8-2.179v-6.585l-.098-.104s-.033.045-.085.104c-.793.9-2.057 1.259-3.782 1.259-1.59 0-2.738-.545-3.508-1.492a4.323 4.323 0 0 1-.355-.508h-.016.016Zm.641-2.935c.136 1.057.403 1.913.878 2.497.442.544 1.134.938 2.344.938 1.573 0 2.292-.337 2.657-.751.384-.435.558-1.15.558-2.361 0-1.14-.243-1.847-.705-2.319-.477-.488-1.319-.862-2.824-1.025-1.487-.161-2.192.138-2.533.529-.269.307-.437.808-.438 1.578v.021c0 .265.021.562.063.893Zm-1.626 0c.042-.331.063-.628.063-.894v-.02c-.001-.77-.169-1.271-.438-1.578-.341-.391-1.046-.69-2.533-.529-1.505.163-2.347.537-2.824 1.025-.462.472-.705 1.179-.705 2.319 0 1.211.175 1.926.558 2.361.365.414 1.084.751 2.657.751 1.21 0 1.902-.394 2.344-.938.475-.584.742-1.44.878-2.497Z"/>' +
  '<path class="jp-KuusiAi-copilotMark" d="M14.5 14.25a1 1 0 0 1 1 1v2a1 1 0 0 1-2 0v-2a1 1 0 0 1 1-1Zm-5 0a1 1 0 0 1 1 1v2a1 1 0 0 1-2 0v-2a1 1 0 0 1 1-1Z"/>' +
  "</svg>";

// OpenCode symbol — the pixel-block logo from opencode.ai/brand
// (opencode-logo-light.svg / -dark.svg). The two paths and colors are theirs;
// the light/dark pair is switched with JupyterLab's theme in ai.css
// (.jp-KuusiAi-opencodeFrame / -Shade). Source copy: style/ai-brands/opencode-symbol.svg
const OPENCODE_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300" width="18" height="22" aria-hidden="true" fill="none">' +
  '<path class="jp-KuusiAi-opencodeShade" d="M180 240H60V120H180V240Z"/>' +
  '<path class="jp-KuusiAi-opencodeFrame" fill-rule="evenodd" d="M180 60H60V240H180V60ZM240 300H0V0H240V300Z"/>' +
  "</svg>";

export const AI_BACKENDS: readonly AiBackend[] = [
  { id: "claude", label: "Claude", icon: CLAUDE_ICON },
  { id: "cursor", label: "Cursor", icon: CURSOR_ICON },
  { id: "antigravity", label: "Antigravity", icon: GEMINI_ICON },
  { id: "codex", label: "Codex", icon: CODEX_ICON },
  { id: "copilot", label: "GitHub Copilot", icon: COPILOT_ICON },
  { id: "opencode", label: "OpenCode", icon: OPENCODE_ICON },
];

export const DEFAULT_AI_BACKEND = "claude";

/** True if `id` is a known backend. Guards values coming from settings / the URL. */
export const isKnownBackend = (id: unknown): id is string =>
  typeof id === "string" && AI_BACKENDS.some((b) => b.id === id);

/** The display label for a backend id, or the id itself if unknown. */
export const backendLabel = (id: string): string =>
  AI_BACKENDS.find((b) => b.id === id)?.label ?? id;

/** The inline-SVG mark for a backend id, or an empty string if unknown. */
export const backendIcon = (id: string): string =>
  AI_BACKENDS.find((b) => b.id === id)?.icon ?? "";
