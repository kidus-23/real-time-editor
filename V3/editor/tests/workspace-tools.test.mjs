import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const require = createRequire(import.meta.url);
const host = process.env.FIRESTORE_EMULATOR_HOST;

test("invite, comment, merge tags, save a version and revoke access", {
  skip: !host && "Requires FIRESTORE_EMULATOR_HOST",
}, async t => {
  assert.match(host, /^127\.0\.0\.1:\d+$/);
  await fetch(`http://${host}/`, { signal: AbortSignal.timeout(3000) });
  const db = getFirestore(initializeApp({ projectId: "demo-notes" }, "workspace-test"));
  t.after(() => db.terminate());
  const owner = "owner@example.test";
  const guest = "guest@example.test";
  let email = owner;
  let invite;
  // Only Firestore runs locally. Keep identity, inbox and AI calls offline.
  const dependencies = {
    "@/firebase-admin": { adminDB: db },
    "@clerk/nextjs/server": { auth: async () => ({ userId: "test", sessionClaims: { email } }) },
    "@/lib/tagGeneration": { generateTagsFromContent: async () => ["auto", "manual"] },
    "@/lib/liveblocks": { default: {
      triggerInboxNotification: async value => { invite = value; },
      getInboxNotification: async () => invite,
      deleteInboxNotification: async () => { invite = null; },
    } },
    "firebase-admin/firestore": require("firebase-admin/firestore"),
  };
  function load(name) {
    const source = readFileSync(new URL(`../actions/${name}.ts`, import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: false },
    });
    const exports = {};
    new Function("exports", "require", outputText)(exports, key => dependencies[key]);
    return exports;
  }
  dependencies["./roomAuth"] = load("roomAuth");
  const actions = load("actions");
  const versions = load("versionHistory");
  const note = db.collection("documents").doc();
  const id = note.id;
  await note.set({ tags: ["manual"] });
  await db.doc(`users/${owner}/rooms/${id}`).set({ role: "owner" });
  assert.equal((await actions.sendRoomInviteNotification(id, owner)).success, false);
  assert.ok((await actions.sendRoomInviteNotification(id, guest)).success);
  assert.equal(invite.userId, guest);
  email = guest;
  assert.ok((await actions.acceptRoomInvite(id, guest, "test")).success);
  const comment = await actions.createComment(id, { content: "Review", highlightedText: "first" });
  assert.ok(comment.success);
  const ref = note.collection("comments").doc(comment.commentId);
  for (const resolved of [true, false]) {
    assert.ok((await actions.resolveComment(ref.id, id, resolved)).success);
    assert.equal((await ref.get()).get("resolved"), resolved);
  }
  assert.ok((await actions.generateTags(id, "sample", "stub")).success);
  assert.deepEqual((await note.get()).get("tags"), ["manual", "auto"]);
  const blocks = JSON.stringify([{ type: "heading", content: "first" }]);
  assert.ok((await versions.createSnapshot(id, "Title", "first", blocks)).success);
  const version = (await note.collection("versions").get()).docs[0];
  assert.equal((await versions.restoreVersion(id, version.id)).blocksJson, blocks);
  email = owner;
  assert.ok((await actions.deleteComment(ref.id, id)).success);
  assert.equal((await ref.get()).exists, false);
  assert.ok((await actions.removeUserFromDocument(id, guest)).success);
  email = guest;
  await assert.rejects(actions.createComment(id, { content: "no" }), /Forbidden/);
});
