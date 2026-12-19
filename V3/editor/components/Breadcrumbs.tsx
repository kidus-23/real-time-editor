"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWorkspace } from "@/contexts/Workspace";
import { useTranslation } from "@/hooks/useTranslation";
import { Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbPage, BreadcrumbSeparator } from "./ui/breadcrumb";

export default function Breadcrumbs() {
  const { drafts } = useWorkspace();
  const { t } = useTranslation();
  const path = usePathname();
  const parts = ["", ...path.split("/").filter(Boolean)];
  const labels = new Map([["", "home"], ["graph", "graph"], ["settings", "settings"], ["doc", "document"]]);
  return (
    <Breadcrumb>
      <BreadcrumbList className="flex-nowrap gap-1 overflow-hidden text-xs sm:gap-2 sm:text-sm">
        {parts.map((part, i) => {
          const href = parts.slice(0, i + 1).join("/") || "/";
          const label = parts[i - 1] === "doc"
            ? drafts.find(d => d.id === part)?.title || t("document.placeholders.title")
            : labels.has(part) ? t(`breadcrumbs.${labels.get(part)}`) : part;
          const last = i === parts.length - 1;
          return (
            <Fragment key={href}>
              {i > 0 && <BreadcrumbSeparator className="shrink-0 rtl:rotate-180" />}
              <BreadcrumbItem className={`min-w-0 ${last ? "" : "shrink-0"}`}>
                {last ? <BreadcrumbPage className="truncate font-medium">{label}</BreadcrumbPage> :
                  <Link className="max-w-20 truncate hover:underline sm:max-w-48" href={href}>{label}</Link>}
              </BreadcrumbItem>
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
