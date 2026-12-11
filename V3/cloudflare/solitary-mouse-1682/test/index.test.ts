import { describe, it, expect } from "vitest";
// Regression tests for the internal-call gate: the worker's endpoints burn
// paid AI quota, so every non-OPTIONS request must carry the server-only
// proxy secret, and the gate must fail closed when the secret isn't set.
import app from "../src/index";

const FULL_ENV = {
  Open_AI_KEY: "test-key",
  AI: {},
  PROXY_SECRET: "test-secret",
};

const post = (path: string, env: unknown, secret?: string) =>
  app.request(
    path,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(secret ? { "x-ken-proxy-secret": secret } : {}),
      },
      body: JSON.stringify({ documentData: "x", targetLang: "es" }),
    },
    env as never
  );

describe("worker proxy-secret gate", () => {
  it("rejects POST without the secret", async () => {
    const res = await post("/translateDocument", FULL_ENV);
    expect(res.status).toBe(401);
  });

  it("rejects POST with a wrong secret", async () => {
    const res = await post("/translateDocument", FULL_ENV, "wrong-secret");
    expect(res.status).toBe(401);
  });

  it("fails closed when PROXY_SECRET is not configured", async () => {
    const res = await post("/translateDocument", { Open_AI_KEY: "k", AI: {} }, "test-secret");
    expect(res.status).toBe(401);
  });

  it("lets a request with the correct secret past the gate (fails validation, not auth)", async () => {
    // Empty evaluateAnswer body → missing-params 400 from the route itself,
    // proving the request reached the endpoint without invoking paid AI.
    const res = await app.request(
      "/evaluateAnswer",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-ken-proxy-secret": "test-secret",
        },
        body: JSON.stringify({}),
      },
      FULL_ENV as never
    );
    expect(res.status).toBe(400);
  });

  it("registers the summarize, question and composer routes", async () => {
    // Before these handlers existed, Hono returned a plain-text 404 and the
    // editor's res.json() threw. An empty body must reach validation (400).
    for (const path of ["/summarize", "/generateQuestions", "/composer"]) {
      const res = await app.request(
        path,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-ken-proxy-secret": "test-secret",
          },
          body: JSON.stringify({}),
        },
        FULL_ENV as never
      );
      expect(res.status).toBe(400);
      expect(res.headers.get("content-type")).toContain("application/json");
    }
  });

  it("still allows CORS preflight without the secret", async () => {
    const res = await app.request(
      "/translateDocument",
      {
        method: "OPTIONS",
        headers: {
          Origin: "https://example.com",
          "Access-Control-Request-Method": "POST",
        },
      },
      FULL_ENV as never
    );
    expect(res.status).toBe(204);
  });
});
