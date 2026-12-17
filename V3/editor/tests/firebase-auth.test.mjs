import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

test("Firebase Admin loads in a CommonJS function and signs the workspace identity", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const app = initializeApp({
    credential: cert({
      projectId: "local-test",
      clientEmail: "test@local-test.iam.gserviceaccount.com",
      privateKey: privateKey.export({ type: "pkcs8", format: "pem" }),
    }),
  });
  const email = "writer@example.test";
  const token = await getAuth(app).createCustomToken(email, { email });
  const [header, payload, signature] = token.split(".");
  assert.ok(verify("sha256", Buffer.from(`${header}.${payload}`), publicKey, Buffer.from(signature, "base64url")));
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
  assert.equal(claims.uid, email);
  assert.equal(claims.claims.email, email);
});
