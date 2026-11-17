import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

// Server-side proxy for the Cloudflare AI worker (V3/cloudflare). The worker
// used to be publicly callable from any origin and burned paid AI quota, so
// it now rejects every request that doesn't carry the server-only
// PROXY_SECRET. Only this route (and the server) holds that secret — the
// browser talks to /api/worker/<endpoint> here, which adds the secret after
// authenticating the user with Clerk.

// Endpoints the deployed worker exposes. Allowlisted so this route can't be
// used as an open forwarder to arbitrary paths on the worker host.
const ALLOWED_ENDPOINTS = new Set([
  "translateDocument",
  "evaluateAnswer",
  "composer",
  "generateQuestions",
  "summarize",
]);

// Generous cap on the forwarded JSON body (documents are sliced much
// smaller by the client components; this only bounds outright abuse).
const MAX_BODY_LENGTH = 200_000;

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> }
) {
  try {
    // Auth gate: the worker burns paid AI quota, so only signed-in users
    // may call it through this proxy (same pattern as /api/chat etc.).
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { path } = await ctx.params;
    const endpoint = path?.[0];
    if (!endpoint || !ALLOWED_ENDPOINTS.has(endpoint)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const workerUrl = process.env.NEXT_PUBLIC_BASE_URL;
    const secret = process.env.WORKER_PROXY_SECRET;
    if (!workerUrl || !secret) {
      return NextResponse.json(
        { error: "Worker integration is not configured" },
        { status: 500 }
      );
    }

    const body = await req.text();
    if (body.length > MAX_BODY_LENGTH) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }

    const res = await fetch(`${workerUrl.replace(/\/+$/, "")}/${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-ken-proxy-secret": secret,
      },
      body,
    });

    // Pass the worker's JSON through unchanged so the client components'
    // response handling keeps working without modification.
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Worker proxy error:", error);
    return NextResponse.json(
      { error: "Failed to process request" },
      { status: 500 }
    );
  }
}
