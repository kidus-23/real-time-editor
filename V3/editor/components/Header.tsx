'use client'

import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import Breadcrumbs from "./Breadcrumbs";
import { useTheme } from "next-themes";
import { Button } from "./ui/button";
import { MoonIcon, SunIcon } from "lucide-react";
import { useEffect, useState, Suspense, type ReactNode } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { NotificationInbox } from "./NotificationInbox";
import KenMark from "./KenMark";

function Header({ chat }: { chat?: ReactNode }) {
    const { resolvedTheme, setTheme } = useTheme();
    const dark = resolvedTheme === "dark";
    const [mounted, setMounted] = useState(false);
    const { t } = useTranslation();

    useEffect(() => {
        setMounted(true);
    }, []);

    return (
        <header className="sticky top-0 z-40 flex h-[69px] items-center gap-2 border-b bg-card pe-2 ps-14 md:gap-0 md:ps-0 md:pe-4">
            <div className="flex shrink-0 items-center max-[359px]:[&_a>span:last-child]:hidden md:w-64 md:self-stretch md:border-e md:px-5">
                <KenMark />
            </div>
            <div className="hidden min-w-0 flex-1 px-5 md:block"><Breadcrumbs /></div>

            <div className="ms-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
                {chat}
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
