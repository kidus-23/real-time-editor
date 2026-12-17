import { test } from "node:test";
import assert from "node:assert/strict";
import { createSaveQueue } from "../lib/saveQueue.ts";

test("navigation flushes the newest edit even during a slow write", async () => {
  const queue = createSaveQueue(2000, 30000);
  const writes = [];
  const slow = Promise.withResolvers();
  queue.enqueue(async () => { writes.push("first"); await slow.promise; });
  const saving = queue.flush();
  queue.enqueue(async () => writes.push("superseded"));
  queue.enqueue(async () => writes.push(""));
  queue.dispose();
  assert.deepEqual(writes, ["first"]);
  slow.resolve();
  await saving;
  assert.deepEqual(writes, ["first", ""]);
});

test("a failed write cannot displace newer text", async t => {
  t.mock.method(console, "error", () => {});
  const queue = createSaveQueue(2000, 30000);
  const writes = [];
  queue.enqueue(async () => { throw Error("offline"); });
  const attempt = queue.flush();
  queue.enqueue(async () => writes.push("latest"));
  await attempt;
  await queue.flush();
  queue.dispose();
  assert.deepEqual(writes, ["latest"]);
});
