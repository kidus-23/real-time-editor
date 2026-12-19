"use client";

import { useEffect, useState } from "react";
import { FileText, Home, Menu, Network, PanelLeft, Search, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/contexts/Workspace";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "./ui/sheet";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { DocumentList } from "./HomePage";
import NewDocumentButton from "./NewDocumentButton";

const pages = [
  ["/", "sidebar.home", Home],
  ["/doc", "sidebar.myDocuments", FileText],
  ["/graph", "sidebar.graph", Network],
  ["/settings", "sidebar.settings", Settings],
] as const;
const row = "flex min-h-11 items-center gap-3 rounded-md px-3 text-start text-sm hover:bg-secondary aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground";

export default function Sidebar() {
  const { drafts, loading, error } = useWorkspace();
  const pathname = usePathname();
  const [collapsed, collapse] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState(false);
  const { t, locale } = useTranslation();
  function openSearch() {
    setMobile(false);
    setSearch(true);
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && !e.defaultPrevented &&
          !(e.target instanceof HTMLElement && e.target.closest("input, textarea, [contenteditable], [role=dialog]"))) {
        e.preventDefault();
        openSearch();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  function menu(compact: boolean) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
      <nav aria-label={t("sidebar.menu")} className="grid shrink-0 gap-0.5 px-2 sm:px-3">
        <div className={compact ? "mb-2 grid place-items-center" : "mb-2 [&>button]:w-full"}>
          <NewDocumentButton compact={compact} />
        </div>
        <button className={row} aria-label={t("sidebar.search")} title={t("sidebar.search")} onClick={openSearch}>
          <Search size={16} />{!compact && <>{t("sidebar.search")}<kbd className="ms-auto text-xs text-muted-foreground">Ctrl K</kbd></>}
        </button>
        {pages.map(([href, label, Icon]) => (
          <Link key={href} href={href} title={t(label)} className={row} onClick={() => setMobile(false)}
            aria-current={pathname === href ? "page" : undefined}>
            <Icon size={17} className="shrink-0" />{!compact && <span className="truncate">{t(label)}</span>}
          </Link>
        ))}
      </nav>
      {!compact && <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain border-t px-2 pt-2 sm:px-3">
        {error && <p role="alert" className="px-3 py-2 text-sm">{t("searchDialog.failed")}</p>}
        {!loading && !error && !drafts.length && <p className="px-3 py-2 text-sm text-muted-foreground">{t("sidebar.noDocuments")}</p>}
        {[false, true].map(shared => {
          const group = drafts.filter(d => d.shared === shared);
          return group.length > 0 && <section key={String(shared)} className="mb-4 min-w-0">
            <h2 className="sticky top-0 z-10 bg-card px-3 py-2 text-xs font-semibold text-muted-foreground">{t(shared ? "sidebar.sharedWithMe" : "sidebar.myDocuments")}</h2>
            {group.map(d => {
              const href = `/doc/${d.id}`;
              const title = d.title || t("document.placeholders.title");
              return <Link key={d.id} href={href} prefetch={false} onClick={() => setMobile(false)}
                title={title} className={`${row} md:min-h-9`} aria-current={pathname === href || pathname.startsWith(href + "/") ? "page" : undefined}>
                <FileText size={16} className="shrink-0" /><span dir="auto" className="truncate">{title}</span>
              </Link>;
            })}
          </section>;
        })}
      </div>}
      </div>
    );
  }
  return (
    <>
      <aside className={`sticky top-[69px] hidden h-[calc(100dvh-69px)] shrink-0 flex-col border-e bg-card pt-2 md:flex ${collapsed ? "w-16" : "w-64"}`}>
        <div className="flex justify-end px-2 pb-1">
          <button className={`${row} size-11 justify-center px-0`} title={t("searchDialog.toggle")} aria-label={t("searchDialog.toggle")} aria-expanded={!collapsed} onClick={() => collapse(!collapsed)}>
            <PanelLeft size={17} />
          </button>
        </div>
        {menu(collapsed)}
      </aside>
      <Sheet open={mobile} onOpenChange={setMobile}>
        <SheetTrigger className="fixed start-2 top-3 z-50 grid size-11 place-items-center rounded-md hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring md:hidden" aria-label={t("sidebar.menu")}><Menu size={20} /></SheetTrigger>
        <SheetContent side={locale === "ar" ? "right" : "left"} className="w-[min(100%,20rem)] gap-2 bg-card px-2 pt-4">
          <SheetTitle className="min-h-11 ps-3 pe-12 pt-2">{t("sidebar.menu")}</SheetTitle>{menu(false)}
        </SheetContent>
      </Sheet>
      <Dialog open={search} onOpenChange={setSearch}>
        <DialogContent aria-describedby={undefined} className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
          <DialogTitle className="px-5">{t("searchDialog.title")}</DialogTitle>
          <DocumentList onOpen={() => setSearch(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
