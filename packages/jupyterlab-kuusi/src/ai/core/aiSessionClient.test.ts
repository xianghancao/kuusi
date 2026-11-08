// Run: npx tsx --test src/ai/core/aiSessionClient.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { AiSessionClient, type SocketLike } from "./aiSessionClient";

class FakeSocket implements SocketLike {
  sent: string[] = [];
  closed = false;
  onopen: ((ev?: unknown) => void) | null = null;
  onclose: ((ev?: unknown) => void) | null = null;
  onerror: ((ev?: unknown) => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  send(data: string): void {
    this.sent.push(data);
  }
  close(): void {
    this.closed = true;
  }
  emit(obj: unknown): void {
    this.onmessage?.({ data: JSON.stringify(obj) });
  }
}

const connected = (): { client: AiSessionClient; sock: FakeSocket; events: any[] } => {
  const sock = new FakeSocket();
  const events: any[] = [];
  const client = new AiSessionClient("ws://x/kuusi-ai/session", (e) => events.push(e), () => sock);
  client.connect();
  sock.onopen?.(); // simulate the WebSocket finishing its handshake
  // Drop the synthetic socket_open so assertions focus on server events.
  events.length = 0;
  return { client, sock, events };
};

test("parses incoming messages into events", () => {
  const { sock, events } = connected();
  sock.emit({ type: "text", text: "hi" });
  sock.emit({ type: "done", stop_reason: "end_turn" });
  assert.deepEqual(events.map((e) => e.type), ["text", "done"]);
  assert.equal(events[0].text, "hi");
});

test("ignores malformed / typeless messages", () => {
  const { sock, events } = connected();
  sock.onmessage?.({ data: "not json" });
  sock.emit({ noType: true });
  assert.equal(events.length, 0);
});

test("sends actions as JSON", () => {
  const { client, sock } = connected();
  client.prompt("write intro");
  client.resolvePermission("t1", "allow");
  client.cancel();
  client.startAgent();
  client.stopAgent();
  assert.deepEqual(JSON.parse(sock.sent[0]), {
    action: "prompt",
    text: "write intro",
    refs: [],
  });
  assert.deepEqual(JSON.parse(sock.sent[1]), { action: "permission", tool_call_id: "t1", option_id: "allow" });
  assert.deepEqual(JSON.parse(sock.sent[2]), { action: "cancel" });
  assert.deepEqual(JSON.parse(sock.sent[3]), { action: "start_agent" });
  assert.deepEqual(JSON.parse(sock.sent[4]), { action: "stop_agent" });
});

test("buffers sends made before the socket opens, then flushes on open", () => {
  const sock = new FakeSocket();
  const client = new AiSessionClient("ws://x", () => {}, () => sock);
  client.connect();
  client.prompt("early"); // socket still CONNECTING — must not throw, must queue
  assert.equal(sock.sent.length, 0);
  sock.onopen?.();
  assert.deepEqual(JSON.parse(sock.sent[0]), { action: "prompt", text: "early", refs: [] });
});

test("close closes the socket", () => {
  const { client, sock } = connected();
  client.close();
  assert.equal(sock.closed, true);
});
