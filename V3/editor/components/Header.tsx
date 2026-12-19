'use client'

import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import Breadcrumbs from "./Breadcrumbs";
import { useTheme } from "next-themes";
import { Button } from "./ui/button";
import { MoonIcon, SunIcon } from "lucide-react";
import { useEffect, useState, Suspense } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { NotificationInbox } from "./NotificationInbox";
import KenMark from "./KenMark";

function Header() {
    const { resolvedTheme, setTheme } = useTheme();
    const dark = resolvedTheme === "dark";
    const [mounted, setMounted] = useState(false);
    const { t } = useTranslation();

    useEffect(() => {
        setMounted(true);
    }, []);

    return (
        <header className="sticky top-0 z-40 flex h-[69px] items-start gap-2 border-b bg-card pe-2 ps-14 md:items-center md:gap-0 md:ps-0 md:pe-4">
            <div className="flex shrink-0 items-center md:w-64 md:self-stretch md:border-e md:px-5">
                <KenMark />
            </div>
            <div className="absolute inset-x-3 bottom-1 flex min-w-0 justify-center [&>nav]:min-w-0 md:inset-x-1/4 md:bottom-auto"><Breadcrumbs /></div>

            <div className="ms-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
                {mounted && (
                    <Button
                        variant="ghost"
                        className="size-11 rounded-md p-0 text-foreground hover:bg-secondary"
                         onClick={() => setTheme(dark ? "light" : "dark")}
                         title={t(dark ? "header.theme.light" : "header.theme.dark")}
                         aria-label={t(dark ? "header.theme.light" : "header.theme.dark")}
                    >
                        {dark ? <SunIcon size={17} /> : <MoonIcon size={17} />}
                    </Button>
                )}

                <Show when="signed-in" fallback={<SignInButton />}>
                    <Suspense fallback={<div className="size-11" />}>
                        <NotificationInbox />
                    </Suspense>
                    <div className="grid size-11 place-items-center">
                        <UserButton />
                    </div>
                </Show>
            </div>
        </header>
    )
}

export default Header;
