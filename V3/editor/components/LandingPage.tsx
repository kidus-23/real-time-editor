"use client";

import { SignInButton } from "@clerk/nextjs";
import { ArrowUpRight, Download, Feather, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";

const sample = `The first boat leaves before sunrise. From the dock, the mountains look like folds in a sheet of paper.

By the time we reach the island, the water has turned to gold.`;

function Landscape() {
  return (
    <svg viewBox="0 0 600 180" className="w-full" aria-hidden="true">
      <defs>
        <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(31)">
          <path d="M0 0V4" stroke="#29271f" strokeWidth="1.7" />
        </pattern>
      </defs>
      <path fill="#f6f0df" d="M0 0H600V180H0z" />
      <circle cx="373" cy="89" r="65" fill="#efac38" />
      <path fill="#ccc6b6" d="M0 57L75 83 161 41 198 56 232 48 320 98 405 83 459 59 520 69 600 20V131H0Z" />
      <path fill="#fcf8ea" d="M0 14L110 55 156 54 260 95 310 104 332 119 445 92 487 66 600 40V180H0Z" />
      <path fill="url(#hatch)" d="M0 14L110 55 156 54 260 95 310 104 332 119H0ZM379 119L445 92 487 66 600 40V119Z" />
      <path fill="#34362f" d="M0 48L48 68 95 72 164 113 243 128H0ZM600 61L532 85 502 107 425 126H600Z" />
      <path d="M318 126h91m-73 6h54m-30 7h42m-78 9h67m-27 7h38m-67 9h47m-12 8h26" stroke="#edb044" strokeWidth="3" />
      <path d="M0 134H186M65 139H249M0 147H151M20 157H82M450 130H600M477 143H573M421 151H600M266 157H310M495 167H600M122 167H231" stroke="#676457" />
      <path d="M252 144h42l-7 6h-28zm19-4v-28l-14 28zm3 0v-19l11 19z" fill="#29271f" />
      <path d="M211 28q6 0 10 5 4-7 12-7m4 17q5 0 8 4 3-5 9-5m7-20q6 0 9 4 3-5 9-5" stroke="#34362f" strokeWidth="2" fill="none" />
    </svg>
  );
}

function Manuscript() {
  const [text, setText] = useState(sample);
  const field = useRef<HTMLTextAreaElement>(null);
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
    <section id="demo" aria-label="Try the editor" className="min-w-0 border border-stone-300 bg-[#fffefa] text-[#26241e] shadow-[5px_6px_0_#ebe5d8,6px_7px_0_#cdc6b8,0_18px_44px_#39250812]">
      <div className="flex items-center gap-2 border-b border-stone-200 px-4 py-2 text-sm">
        <Feather size={17} /><span className="me-auto font-medium">Sample draft</span>
        <button aria-label="Reset sample" title="Reset sample" disabled={text === sample}
          onClick={() => { setText(sample); field.current?.focus(); }} className="p-3 hover:bg-amber-100 disabled:opacity-40"><RotateCcw size={17} /></button>
        <button onClick={download} disabled={!text} className="flex items-center gap-2 p-2 hover:bg-amber-100 disabled:opacity-40"><Download size={16} /> Save .txt</button>
      </div>
      <div className="px-5 pt-6 sm:px-10 sm:pt-8">
        <Landscape />
        <h2 className="mb-3 mt-6 font-serif text-3xl tracking-tight sm:text-4xl">Across Lake Tana</h2>
        <textarea aria-label="Edit the sample draft" ref={field} value={text} onChange={e => setText(e.target.value)}
          className="min-h-44 w-full resize-y bg-transparent font-serif text-lg leading-relaxed caret-amber-700 outline-offset-4 focus-visible:outline-amber-700" />
      </div>
      <div className="flex justify-between gap-3 border-t border-stone-200 px-5 py-4 text-xs text-stone-600">
        <span>Editable demo · Not saved online</span><span className="tabular-nums">{words} {words === 1 ? "word" : "words"}</span>
      </div>
    </section>
  );
}

export default function LandingPage() {
  return (
    <div lang="en" dir="ltr" className="min-h-screen bg-[#f7f4ec] px-5 text-[#25241f] selection:bg-amber-200 sm:px-10 dark:bg-[#191916] dark:text-[#f7f4ec] [&_button]:cursor-pointer [&_button:disabled]:cursor-default [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-amber-700">
      <header className="mx-auto flex max-w-[1240px] items-center gap-6 border-b border-stone-400/50 py-5">
        <span className="me-auto font-serif text-4xl font-bold tracking-tight">Ken<span className="text-amber-600">.</span></span>
        <a className="hidden text-sm hover:underline sm:block" href="#features">Features</a>
        <a className="text-sm hover:underline" href="/Documentation.pdf">Docs</a>
        <SignInButton mode="modal"><button className="rounded-md border border-current px-5 py-2 text-sm font-medium hover:underline">Sign in</button></SignInButton>
      </header>
      <main className="mx-auto max-w-[1240px]">
        <div className="grid items-center gap-12 py-12 lg:grid-cols-[1fr_1.07fr] lg:gap-[6vw] lg:py-20">
          <div>
            <h1 className="font-serif text-[clamp(3.5rem,7.4vw,6rem)] leading-[1.01] tracking-[-0.04em]">Write on the<br /><em className="decoration-amber-500 underline decoration-[.055em] underline-offset-[.1em]">same page.</em></h1>
            <p className="mt-8 max-w-md text-lg leading-relaxed text-stone-700 dark:text-stone-300">Write together in real time, leave comments in the margins and return to any saved draft.</p>
            <div className="mt-8 flex flex-wrap items-center gap-6">
              <SignInButton mode="modal"><button className="flex items-center gap-4 rounded-md bg-[#27251f] px-6 py-4 font-medium text-white hover:bg-stone-700 dark:bg-amber-200 dark:text-stone-950">Start writing <ArrowUpRight size={18} /></button></SignInButton>
              <button className="py-3 underline underline-offset-4" onClick={() => document.querySelector<HTMLTextAreaElement>("#demo textarea")?.focus()}>Try the demo</button>
            </div>
          </div>
          <Manuscript />
        </div>
        <section id="features" className="grid gap-8 border-y border-stone-400/50 py-14 lg:grid-cols-[2fr_3fr]">
          <h2 className="font-serif text-4xl tracking-tight">From draft to review</h2>
          <dl className="divide-y divide-stone-400/50">
            {[
              ["Write together", "Invite collaborators by email. See their cursors as they edit and reply to comments beside the text."],
              ["Review a revision", "Open version history to compare drafts or restore an earlier version."],
              ["Ask about the text", "Use the AI assistant to summarize a long document, translate passages or generate questions."],
              ["Trace an idea", "Tag related documents and explore connections in the knowledge graph."],
            ].map(([heading, detail]) => <div key={heading} className="grid gap-2 py-5 first:pt-0 sm:grid-cols-[1fr_2fr]">
              <dt className="font-semibold">{heading}</dt><dd className="leading-relaxed text-stone-700 dark:text-stone-300">{detail}</dd>
            </div>)}
          </dl>
        </section>
      </main>
      <footer className="mx-auto flex max-w-[1240px] justify-between py-8 text-sm"><span>Ken</span><a className="underline" href="https://github.com/kidus-23/real-time-editor">Source on GitHub</a></footer>
    </div>
  );
}
