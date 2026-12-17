import { test } from "node:test";
import assert from "node:assert/strict";
import { findDrafts } from "../lib/workspace.ts";

const drafts = [
  { id: "a", title: "Notes", content: "x".repeat(400) + " [draft] አዲስ", tags: ["Field notes"], opened: 3, shared: true },
  { id: "b", title: "[Draft]", content: "", opened: 1, shared: false },
  { id: "c", title: "A [draft]", content: "مرحبا", opened: 2, shared: false },
];

test("literal matches rank exact titles first and preview the matched passage", () => {
  const hits = findDrafts(drafts, " [DRAFT] ");
  assert.deepEqual(hits.map(d => d.id), ["b", "c", "a"]);
  assert.ok(hits[2].preview.includes("[draft]"));
  assert.deepEqual(findDrafts(drafts, ".*"), []);
});

test("clearing search restores recency; shared and multilingual drafts are searchable", () => {
  assert.deepEqual(findDrafts(drafts, " ").map(d => d.id), ["a", "c", "b"]);
  assert.deepEqual(findDrafts(drafts, "አዲስ مرحبا").map(d => d.id), ["a", "c"]);
  assert.equal(findDrafts(drafts, "ح")[0].id, "c");
});

test("a draft can be found by its tags, including drafts with no matching title or body", () => {
  assert.deepEqual(findDrafts(drafts, "FIELD").map(draft => draft.id), ["a"]);
});
