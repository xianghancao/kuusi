// Kuusi AI core — AC-1: no `@jupyterlab/*` / `@lumino/*`.
//
// Accumulates an assistant turn's streamed text deltas and exposes the current
// block list (re-parsed on demand). The view re-renders blocks as text streams.

import { parseAIBlocks, type Block } from "./parseAIBlocks";

export class StreamingBlocks {
  private _text = "";

  /** Append one streamed text delta. */
  append(delta: string): void {
    this._text += delta;
  }

  /** Clear for a new turn. */
  reset(): void {
    this._text = "";
  }

  /** Raw accumulated markdown so far. */
  get text(): string {
    return this._text;
  }

  /** Current blocks for what has arrived so far. */
  get blocks(): Block[] {
    return parseAIBlocks(this._text);
  }
}
