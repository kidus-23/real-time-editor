"use client";

import { useUser } from "@clerk/nextjs";
import { useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import { FileText, Search, Users } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/contexts/Workspace";
import { findDrafts } from "@/lib/workspace";
import NewDocumentButton from "./NewDocumentButton";

export function DocumentList({ onOpen }: { onOpen?: () => void }) {
  const { t, locale } = useTranslation();
  const { drafts, loading, error } = useWorkspace();
  const [input, setInput] = useState("");
  const [all, setAll] = useState(false);
  const query = useDeferredValue(input.trim());
  const hits = useMemo(() => findDrafts(drafts, query), [drafts, query]);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const title = query ? "homePage.sections.searchResults" : all ? "searchDialog.all" : "homePage.sections.recentlyOpened";
  return (
    <section className="min-w-0">
      <label className="flex items-center gap-3 rounded-lg border border-stone-300 bg-white px-4 focus-within:ring-2 focus-within:ring-amber-600 dark:bg-stone-900 dark:border-stone-700">
        <Search size={18} className="shrink-0 text-stone-500" />
        <input type="search" value={input} maxLength={200} onChange={e => setInput(e.target.value)}
          aria-label={t("searchDialog.title")} placeholder={t("searchDialog.placeholder")}
          className="h-12 min-w-0 flex-1 bg-transparent outline-none placeholder:text-stone-600 dark:placeholder:text-stone-400" />
      </label>
      <div className="mt-8 flex items-center justify-between gap-2 border-b pb-3">
        <h2 className="text-sm font-semibold" aria-live="polite">{t(title)} {(!loading && (query || all)) && `(${hits.length})`}</h2>
        {!query && hits.length > 8 && <button className="text-sm underline underline-offset-4" onClick={() => setAll(!all)}>
          {t(all ? "homePage.sections.recentlyOpened" : "homePage.sections.viewAll")}
        </button>}
      </div>
      {error && <p role="alert" className="py-4">{t("searchDialog.failed")}</p>}
      {loading && <progress className="h-1 w-full accent-amber-600" aria-label={t("searchDialog.searching")} />}
      {!loading && !error && hits.length === 0 && <p className="py-12 text-center" role="status">
        {t(query ? "searchDialog.noResults" : "sidebar.noDocuments")}
      </p>}
      <ul className="divide-y">
        {(query || all ? hits : hits.slice(0, 8)).map(draft => (
          <li key={draft.id}>
            <Link prefetch={false} href={`/doc/${draft.id}`} onClick={onOpen}
              className="group flex items-center gap-3 px-1 py-4 hover:bg-stone-100 dark:hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-amber-600">
              {draft.shared ? <Users size={18} aria-label={t("sidebar.sharedWithMe")} /> : <FileText size={18} />}
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium group-hover:underline" dir="auto">{draft.title || t("document.placeholders.title")}</div>
                {draft.preview && <p dir="auto" className="mt-1 line-clamp-2 break-words text-sm text-stone-600 dark:text-stone-400">{draft.preview}</p>}
              </div>
              {!!draft.opened && <time dateTime={new Date(draft.opened).toISOString()} className="text-xs tabular-nums text-stone-600 dark:text-stone-400">{date.format(draft.opened)}</time>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function HomePage() {
  const { user } = useUser();
  const { t } = useTranslation();
  return (
    <main className="min-h-full bg-[#fcfbf7] px-5 py-9 text-stone-900 sm:px-10 sm:py-16 dark:bg-[#191916] dark:text-stone-100">
      <div className="mx-auto max-w-4xl pb-24">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-5">
          <h1 className="min-w-0 break-words font-serif text-4xl tracking-tight sm:text-5xl">
            {user?.firstName ? t("homePage.greeting", { name: user.firstName }) : t("homePage.greetingDefault")}
          </h1>
          <NewDocumentButton />
        </div>
        <DocumentList />
      </div>
    </main>
  );
}
