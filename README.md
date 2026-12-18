# KEN — Real-Time Editor

Documents that think in *sync*. KEN is a collaborative workspace where every
keystroke, comment, and version is shared the moment it happens — no "refresh
to see changes", no lost work, no version chaos.

**Live app:** https://real-time-editor-ashen.vercel.app/

---

## What it does

| | |
|---|---|
| ![Dashboard](.github/readme/01-dashboard.png) | ![Editor](.github/readme/02-editor.png) |
| *Your workspace at a glance — personal docs, shared docs, and quick actions.* | *A rich, block-based editor. Type `/` for anything: headings, images, videos, link previews, even Mermaid diagrams.* |
| ![Version history](.github/readme/03-history.png) | ![Knowledge graph](.github/readme/04-graph.png) |
| *Every snapshot is kept. Compare, preview, and restore any version with one click.* | *Your workspace as a living graph — documents and the people/links connecting them, rendered with force-directed physics.* |

### Highlights

- **Real-time multiplayer editing** — presence, live cursors, and instant
  sync powered by Liveblocks and Yjs, on top of a BlockNote editor.
- **Version history** — automatic snapshots, side-by-side previews, and
  one-click restore. Nothing you write is ever final.
- **Rich embeds** — images, video embeds, link previews with real metadata,
  and Mermaid diagrams that render live inside the document.
- **Collaboration built in** — comments with resolution threads, per-document
  sharing with invites, and a "shared with me" view.
- **AI where it helps** — document chat, AI-assisted composition, and
  auto-generated tags. Bring your own key, or fall back to the server's.
- **Translation & answer grading** — a Cloudflare Worker (Workers AI) that
  summarizes + translates documents and evaluates answers.
- **Knowledge graph** — see how your documents relate to each other at a
  glance.

## Under the hood

| Layer | Tech |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Editor | BlockNote 0.57 (ProseMirror) with custom blocks |
| Realtime | Liveblocks 3 + Yjs (CRDT), per-document rooms |
| Data | Firebase (Firestore + Admin SDK) with hardened security rules |
| Auth | Clerk |
| AI | Google Generative AI / OpenRouter (BYOK supported), Cloudflare Workers AI |
| Analytics | PostHog (optional) |

### Architecture in one breath

The browser talks to Liveblocks rooms for the *live* document, while Firestore
holds the *durable* copy — content autosaves server-side through Next.js server
actions. Search, breadcrumbs and the document list reuse the same live
subscriptions after Firebase sign-in. Snapshots of every document live in a
`versions` subcollection, the AI endpoints sit behind `/api/*` routes, and the
Cloudflare worker in `V3/cloudflare` handles the heavy AI lifting off the main
server.

## Getting started

```bash
git clone https://github.com/kidus-23/real-time-editor.git
cd real-time-editor/V3/editor
npm ci
cp .env.example .env.local   # fill in your keys
npm run dev
```

Open http://localhost:4000.

Use Node 24 to match CI. Run `npm test`, `npm run lint`, `npx tsc --noEmit`
and `npm run build` in `V3/editor`. The worker tests run separately with
`npm ci` and `npm test -- --run` in `V3/cloudflare/solitary-mouse-1682`.

### Environment variables

Everything the app needs is documented inline in
[`V3/editor/.env.example`](V3/editor/.env.example):

- **Clerk** — `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`
- **Liveblocks** — `LIVEBLOCKS_PRIVATE_KEY` (the browser uses `/auth-endpoint`)
- **Firebase Admin** — `FIREBASE_SERVICE_ACCOUNT_KEY` (stringified service account)
- **AI** — `GOOGLE_AI_API_KEY` / `OPENROUTER_API_KEY` (optional, BYOK supported)
- **PostHog** — `NEXT_PUBLIC_POSTHOG_KEY` (optional)

### Firebase rules

`firestore.rules` restricts document reads to room members. The browser can
update titles and tags and write authorized version snapshots. Server actions
verify membership separately. Deploy with `firebase deploy --only firestore:rules`.

## Repository layout

```
V3/editor       # the Next.js app (this is what Vercel deploys)
V3/cloudflare   # Cloudflare Worker: translation + answer evaluation
firestore.rules # security rules for Firestore
```

## Notes

- Clerk is currently running with development keys in the deployed
  environment — the console warning is expected until production keys are
  configured.
- Firestore search uses the last autosaved text. It can lag behind live edits.

---

License: [MIT](LICENSE).
