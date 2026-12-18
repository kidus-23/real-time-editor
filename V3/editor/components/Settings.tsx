"use client";

import { useState } from "react";
import { useTheme } from "next-themes";
import { useUser } from "@clerk/nextjs";
import { useTranslation } from "@/hooks/useTranslation";
import APIKeySettings from "./APIKeySettings";
import LanguageSwitcher from "./LanguageSwitcher";
import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

export default function Settings() {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const { user } = useUser();
  const [keysOpen, setKeysOpen] = useState(false);
  const row = "flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-4";
  const heading = "font-serif text-2xl tracking-tight";

  return (
    <main className="desk-page pb-24">
      <h1 className="desk-title mb-8">{t("settings.title")}</h1>
      <div className="max-w-3xl divide-y border-y">
        <section className="grid gap-4 py-6 sm:grid-cols-[12rem_minmax(0,1fr)]">
          <h2 className={heading}>{t("settings.appearance.title")}</h2>
          <div className="divide-y">
            <div className={row}>
              <label htmlFor="settings-theme" className="text-sm font-medium">{t("settings.appearance.theme")}</label>
              <Select value={theme} onValueChange={setTheme}>
                <SelectTrigger id="settings-theme" className="min-h-11 w-40 bg-card">
                  <SelectValue placeholder={t("settings.appearance.themePlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {(["light", "dark", "system"] as const).map(value =>
                    <SelectItem key={value} value={value}>{t(`settings.appearance.themeOptions.${value}`)}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className={row}>
              <span className="text-sm font-medium">{t("settings.appearance.language")}</span>
              <LanguageSwitcher />
            </div>
          </div>
        </section>
        {user && <>
          <section className="grid gap-4 py-6 sm:grid-cols-[12rem_minmax(0,1fr)]">
            <h2 className={heading}>{t("apiKeys.title")}</h2>
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-muted-foreground">{t("apiKeys.description")}</p>
              <Button variant="outline" className="min-h-11" onClick={() => setKeysOpen(true)}>{t("apiKeys.title")}</Button>
            </div>
          </section>
          <section className="grid gap-4 py-6 sm:grid-cols-[12rem_minmax(0,1fr)]">
            <h2 className={heading}>{t("settings.account.title")}</h2>
            <dl className="divide-y text-sm">
              <div className={row}>
                <dt className="text-muted-foreground">{t("settings.account.email")}</dt>
                <dd dir="auto" className="break-all">{user.primaryEmailAddress?.emailAddress ?? t("settings.account.notProvided")}</dd>
              </div>
              <div className={row}>
                <dt className="text-muted-foreground">{t("settings.account.name")}</dt>
                <dd dir="auto" className="break-words">{user.fullName || t("settings.account.notProvided")}</dd>
              </div>
            </dl>
          </section>
          {keysOpen && <APIKeySettings open={keysOpen} onOpenChange={setKeysOpen} />}
        </>}
      </div>
    </main>
  );
}
