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
      <nav aria-label={t("sidebar.menu")} className="grid gap-1">
        <button className={row} aria-label={t("sidebar.search")} title={t("sidebar.search")} onClick={openSearch}>
          <Search size={16} />{!compact && <>{t("sidebar.search")}<kbd className="ms-auto text-xs text-muted-foreground">Ctrl K</kbd></>}
        </button>
        {pages.map(([href, label, Icon]) => (
          <Link key={href} href={href} title={t(label)} className={row} onClick={() => setMobile(false)}
            aria-current={pathname === href ? "page" : undefined}>
            <Icon size={16} />{!compact && t(label)}
          </Link>
        ))}
        <div className="mx-auto my-4"><NewDocumentButton compact={compact} /></div>
        {!compact && error && <p role="alert" className="text-sm">{t("searchDialog.failed")}</p>}
        {!compact && !loading && !error && !drafts.length && <p className="text-sm">{t("sidebar.noDocuments")}</p>}
        {!compact && [false, true].map(shared => {
          const group = drafts.filter(d => d.shared === shared);
          return group.length > 0 && <section key={String(shared)} className="mb-4 min-w-0">
            <h2 className="px-3 py-2 text-xs font-semibold text-stone-600 dark:text-stone-400">{t(shared ? "sidebar.sharedWithMe" : "sidebar.myDocuments")}</h2>
            {group.map(d => {
              const href = `/doc/${d.id}`;
              const title = d.title || t("document.placeholders.title");
              return <Link key={d.id} href={href} prefetch={false} onClick={() => setMobile(false)}
                title={title} className={row} aria-current={pathname === href || pathname.startsWith(href + "/") ? "page" : undefined}>
                <FileText size={16} className="shrink-0" /><span dir="auto" className="truncate">{title}</span>
              </Link>;
            })}
          </section>;
        })}
      </nav>
    );
  }
  return (
    <>
      <aside className={`sticky top-[69px] hidden h-[calc(100dvh-69px)] shrink-0 overflow-auto border-e bg-card p-3 md:block ${collapsed ? "w-16" : "w-60"}`}>
        <button className={row} aria-label={t("searchDialog.toggle")} aria-expanded={!collapsed} onClick={() => collapse(!collapsed)}>
          <PanelLeft size={16} />{!collapsed && <span className="font-serif text-xl">Ken</span>}
        </button>
        {menu(collapsed)}
      </aside>
      <Sheet open={mobile} onOpenChange={setMobile}>
        <SheetTrigger className="fixed start-2 top-3 z-50 p-3 md:hidden" aria-label={t("sidebar.menu")}><Menu size={20} /></SheetTrigger>
        <SheetContent side={locale === "ar" ? "right" : "left"} className="overflow-auto p-5">
          <SheetTitle>{t("sidebar.menu")}</SheetTitle>{menu(false)}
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
