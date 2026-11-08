// Shared on/off flag for the (experimental) Kuusi AI Agent. Mirrors
// renderViewOrder's in-memory-state + Signal pattern: the DefaultOpenersManager
// pushes the `enableAiChat` setting in here, and aiPlugin reacts.
//
// Not AC-1 core (uses @lumino/signaling); lives in src/ai/, not src/ai/core/.

import { Signal } from "@lumino/signaling";

let enabled = false;
const changed = new Signal<unknown, boolean>({});

export const normalizeAiChatEnabled = (raw: unknown): boolean => raw === true;

export const getAiChatEnabled = (): boolean => enabled;

export const setAiChatEnabled = (raw: unknown): void => {
  const next = normalizeAiChatEnabled(raw);
  if (next === enabled) {
    return;
  }
  enabled = next;
  changed.emit(enabled);
};

export const onAiChatEnabledChanged = (
  listener: () => void,
): { disconnect: () => void } => {
  const handler = (): void => listener();
  changed.connect(handler);
  return { disconnect: () => changed.disconnect(handler) };
};
