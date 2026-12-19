"use client";

import { useUser } from "@clerk/nextjs";
import { useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import { FileText, Search, Users } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/contexts/Workspace";
import { findDrafts } from "@/lib/workspace";
import NewDocumentButton from "./NewDocumentButton";

export function DocumentList({ onOpen, library = false }: { onOpen?: () => void; library?: boolean }) {
  const { t, locale } = useTranslation();
  const { drafts, loading, error } = useWorkspace();
  const [input, setInput] = useState("");
  const [all, setAll] = useState(false);
  const [scope, setScope] = useState<"owned" | "shared">("owned");
  const query = useDeferredValue(input.trim());
  const hits = useMemo(() => findDrafts(
    library ? drafts.filter(draft => draft.shared === (scope === "shared")) : drafts,
    query,
  ), [drafts, library, query, scope]);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const title = query ? "homePage.sections.searchResults" : all ? "searchDialog.all" : "homePage.sections.recentlyOpened";
  return (
    <section className="min-w-0">
      {library && <div className="mb-5 flex flex-wrap gap-2">
        {(["owned", "shared"] as const).map(value =>
          <button key={value} type="button" aria-pressed={scope === value} onClick={() => setScope(value)}
            className="min-h-11 rounded-md border px-3 text-sm hover:bg-secondary aria-pressed:border-ring aria-pressed:bg-accent aria-pressed:text-accent-foreground">
            {t(value === "owned" ? "sidebar.myDocuments" : "sidebar.sharedWithMe")}
          </button>
        )}
      </div>}
      <label className="flex items-center gap-3 rounded-lg border border-input bg-card px-4 focus-within:ring-2 focus-within:ring-ring">
        <Search size={18} className="shrink-0 text-stone-500" />
        <input type="search" value={input} maxLength={200} onChange={e => setInput(e.target.value)}
          aria-label={t("searchDialog.title")} placeholder={t("searchDialog.placeholder")}
          className="h-12 min-w-0 flex-1 bg-transparent outline-none placeholder:text-stone-600 dark:placeholder:text-stone-400" />
      </label>
      <div className="mt-8 flex items-center justify-between gap-2 border-b pb-3">
        <h2 className="text-sm font-semibold" aria-live="polite">{t(library && !query ? scope === "owned" ? "sidebar.myDocuments" : "sidebar.sharedWithMe" : title)} {(!loading && (query || all || library)) && `(${hits.length})`}</h2>
        {!library && !query && hits.length > 8 && <button className="text-sm underline underline-offset-4" onClick={() => setAll(!all)}>
          {t(all ? "homePage.sections.recentlyOpened" : "homePage.sections.viewAll")}
        </button>}
      </div>
      {error && <p role="alert" className="py-4">{t("searchDialog.failed")}</p>}
      {loading && <progress className="h-1 w-full accent-amber-600" aria-label={t("searchDialog.searching")} />}
      {!loading && !error && hits.length === 0 && <p className="py-12 text-center" role="status">
        {t(query ? "searchDialog.noResults" : "sidebar.noDocuments")}
      </p>}
      <ul className="divide-y">
        {(query || all || library ? hits : hits.slice(0, 8)).map(draft => (
          <li key={draft.id}>
            <Link prefetch={false} href={`/doc/${draft.id}`} onClick={onOpen}
              className="group grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 rounded px-2 py-4 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring sm:grid-cols-[auto_minmax(0,1fr)_auto]">
              <span className="rounded-md border bg-card p-2">{draft.shared ? <Users size={17} aria-label={t("sidebar.sharedWithMe")} /> : <FileText size={17} aria-hidden="true" />}</span>
              <div className="min-w-0 flex-1">
                <div className="break-words font-medium group-hover:underline" dir="auto">{draft.title || t("document.placeholders.title")}</div>
                {draft.preview && <p dir="auto" className="mt-1 line-clamp-2 break-words text-sm text-stone-600 dark:text-stone-400">{draft.preview}</p>}
                {library && !!draft.tags?.length && (
                  <ul className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {draft.tags.slice(0, 3).map(tag => <li key={tag} dir="auto" className="max-w-full break-all rounded border px-1.5 py-0.5">{tag}</li>)}
                    {draft.tags.length > 3 && <li>+{draft.tags.length - 3}</li>}
                  </ul>
                )}
              </div>
              {!!draft.opened && <time dateTime={new Date(draft.opened).toISOString()} className="col-start-2 text-xs tabular-nums text-muted-foreground sm:col-start-3 sm:pt-1">{date.format(draft.opened)}</time>}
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
    <main className="desk-page pb-24">
      <div>
        <div className="mb-8 flex flex-wrap items-center justify-between gap-5">
          <h1 className="desk-title">
            {user?.firstName ? t("homePage.greeting", { name: user.firstName }) : t("homePage.greetingDefault")}
          </h1>
          <NewDocumentButton />
        </div>
        <DocumentList />
      </div>
    </main>
  );
}

export function DocumentsPage() {
  const { t } = useTranslation();
  return (
    <main className="desk-page pb-24">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-5">
        <h1 className="desk-title">{t("sidebar.myDocuments")}</h1>
        <NewDocumentButton />
      </div>
      <DocumentList library />
    </main>
  );
}
