"use client";

import { SignInButton } from "@clerk/nextjs";
import { ArrowUpRight, Download, FileText, MessageSquare, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

const opening = "The first boat leaves before sunrise.";
const sample = `${opening} From the dock, the mountains look like folds in a sheet of paper.

By the time we reach the island, the water has turned to gold.`;

const action = "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium motion-safe:transition-transform motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0";

function Manuscript() {
  const [text, setText] = useState(sample);
  const field = useRef<HTMLTextAreaElement>(null);
  const openingAt = text.indexOf(opening);
  const words = text.match(/\S+/g)?.length ?? 0;

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "field-notes.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section id="demo" aria-label="Try the editor" className="min-w-0 rounded-xl border bg-card shadow-[0_20px_48px_-32px_#49351855]">
      <div className="flex items-center gap-1 border-b px-3 py-1 text-sm sm:px-4">
        <FileText className="ms-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="me-auto ps-2 font-medium">Sample draft</span>
        <button aria-label="Reset sample" title="Reset sample" disabled={text === sample}
          onClick={() => { setText(sample); field.current?.focus(); }}
          className={`${action} px-3 hover:bg-secondary disabled:opacity-40`}><RotateCcw size={16} /></button>
        <button onClick={download} disabled={!text} className={`${action} px-3 hover:bg-secondary disabled:opacity-40`}><Download size={16} /> Save .txt</button>
      </div>
      <div className="px-5 pt-7 sm:px-8 sm:pt-9">
        <h2 className="mb-4 font-serif text-3xl tracking-tight sm:text-4xl">Across Lake Tana</h2>
        <textarea id="sample-draft" aria-label="Edit the sample draft" ref={field} value={text}
          onChange={e => setText(e.target.value)}
          className="min-h-36 w-full resize-y rounded-sm bg-transparent font-serif text-lg leading-relaxed caret-ring focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" />
      </div>
      <div className="mx-5 mb-6 mt-2 rounded-md border bg-secondary p-3 sm:mx-8">
        <div className="flex items-center gap-2 text-xs font-semibold"><MessageSquare className="size-4" aria-hidden="true" /> Sample comment</div>
        <p className="mt-2 text-sm">Can we make this opening more specific?</p>
        {openingAt >= 0 && (
          <button type="button" onClick={() => {
            field.current?.focus();
            field.current?.setSelectionRange(openingAt, openingAt + opening.length);
          }} className="mt-2 min-h-11 rounded bg-accent px-2 text-start text-sm text-accent-foreground hover:underline">
            {opening} <span className="sr-only">(Select in draft)</span>
          </button>
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-2 border-t px-5 py-3 text-xs text-muted-foreground">
        <span>Edits stay on this page</span>
        <span className="tabular-nums">{words} {words === 1 ? "word" : "words"}</span>
      </div>
    </section>
  );
}

export default function LandingPage() {
  return (
    <div lang="en" dir="ltr" className="bg-background px-5 text-foreground sm:px-10 [&_button]:cursor-pointer [&_button:disabled]:cursor-default">
      <header className="mx-auto flex max-w-[1240px] items-center gap-4 border-b py-4 sm:gap-6">
        <Link href="/" className="me-auto font-serif text-4xl font-bold tracking-tight">Ken<span className="text-ring">.</span></Link>
        <div className="hidden sm:block"><a className={`${action} px-2 hover:underline`} href="#review">Features</a></div>
        <a className={`${action} px-2 hover:underline`} href="/Documentation.pdf">Docs</a>
        <SignInButton mode="modal"><button className={`${action} border hover:bg-secondary`}>Sign in</button></SignInButton>
      </header>
      <main className="mx-auto max-w-[1240px]">
        <section data-enter className="grid items-center gap-9 py-12 lg:min-h-[calc(100svh-77px)] lg:grid-cols-[.9fr_1.1fr] lg:gap-[6vw] lg:py-14">
          <div>
            <h1 className="max-w-[11ch] font-serif text-[clamp(2.9rem,6.7vw,6rem)] leading-[1.02] tracking-[-0.04em]">
              Write on the <em className="decoration-ring underline decoration-[.055em] underline-offset-[.12em]">same page.</em>
            </h1>
            <p className="mt-6 max-w-[38ch] text-lg leading-relaxed text-muted-foreground">A shared editor for teams. Write together in real time, leave comments beside the draft, and return to any saved version.</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <SignInButton mode="modal"><button className={`${action} bg-primary text-primary-foreground`}>Start writing <ArrowUpRight size={16} /></button></SignInButton>
              <a href="#sample-draft" className={`${action} underline underline-offset-4`} onClick={event => {
                event.preventDefault();
                document.getElementById("sample-draft")?.focus();
              }}>Try the demo</a>
            </div>
          </div>
          <Manuscript />
        </section>
        <section id="review" className="grid items-center gap-7 border-t py-14 lg:min-h-svh lg:grid-cols-2 lg:gap-[8vw]">
          <div>
            <h2 className="desk-title">A revision you can read</h2>
            <p className="mt-4 max-w-[42ch] leading-relaxed text-muted-foreground">Open version history to see what changed. Preview a checkpoint before restoring it; Ken takes a snapshot of the current draft first.</p>
          </div>
          <div className="rounded-xl border bg-card px-5 py-6 sm:p-9">
            <p className="border-b pb-4 text-sm font-medium">Across Lake Tana · Changes</p>
            <div className="mt-6 grid gap-3 font-serif text-lg sm:text-2xl">
              <del className="rounded-sm bg-red-500/10 px-3 py-2">The first boat leaves before sunrise.</del>
              <ins className="rounded-sm bg-accent px-3 py-2 no-underline">The first boat leaves at six, while the dock is still dark.</ins>
            </div>
          </div>
        </section>
        <section className="grid items-center gap-7 border-t py-14 lg:min-h-svh lg:grid-cols-2 lg:gap-[8vw]">
          <div>
            <h2 className="desk-title">Follow an idea across drafts</h2>
            <p className="mt-4 max-w-[42ch] leading-relaxed text-muted-foreground">Tag related notes and find their connections in the knowledge graph. When a draft gets long, use the AI tools to summarize it, translate a passage, or generate questions.</p>
          </div>
          <svg viewBox="0 0 480 270" role="img" aria-label="Across Lake Tana and Interview notes are connected by the Field notes tag." className="w-full rounded-xl border bg-secondary text-foreground">
            <path d="M114 91L240 139L367 87" fill="none" stroke="var(--ring)" strokeWidth="2" />
            <circle cx="114" cy="91" r="8" fill="currentColor" />
            <circle cx="367" cy="87" r="8" fill="currentColor" />
            <circle cx="240" cy="139" r="11" fill="var(--ring)" />
            <g fill="currentColor" fontSize="19" textAnchor="middle">
              <text x="114" y="64">Across Lake Tana</text><text x="367" y="60">Interview notes</text><text x="240" y="181">Field notes</text>
            </g>
          </svg>
        </section>
      </main>
      <footer className="mx-auto flex max-w-[1240px] justify-between gap-4 border-t py-8 text-sm">
        <span className="font-serif text-xl">Ken.</span><a className="min-h-11 underline underline-offset-4" href="https://github.com/kidus-23/real-time-editor">Source on GitHub</a>
      </footer>
    </div>
  );
}
