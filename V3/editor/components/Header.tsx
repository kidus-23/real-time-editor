'use client'

import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import Breadcrumbs from "./Breadcrumbs";
import { useTheme } from "next-themes";
import { Button } from "./ui/button";
import { MoonIcon, SunIcon } from "lucide-react";
import { useEffect, useState, Suspense } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { NotificationInbox } from "./NotificationInbox";
import Image from "next/image";

function Header({ className = '' }: { className?: string }) {
    const { theme, setTheme } = useTheme();
    const [mounted, setMounted] = useState(false);
    const { t } = useTranslation();

    useEffect(() => {
        setMounted(true);
    }, []);

    return (
        <header className={`sticky top-0 z-40 flex h-[69px] items-center justify-between gap-2 border-b bg-card px-3 sm:px-6 ${className}`}>
            <div className="hidden h-9 md:block">
                {mounted && theme === 'dark' ? (
                    <Image 
                        src="/kenlogodark.png" 
                        alt="Ken Logo" 
                        width={36} 
                        height={36} 
                        className="h-full w-auto" 
                        quality={100}
                        priority
                        unoptimized
                    />
                ) : (
                    <Image 
                        src="/kenlogo.png" 
                        alt="Ken Logo" 
                        width={36} 
                        height={36} 
                        className="h-full w-auto" 
                        quality={100}
                        priority
                        unoptimized
                    />
                )}
            </div>

            {/* Breadcrumbs */}
            <div className="min-w-0 max-md:ms-11"><Breadcrumbs /></div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-3">
                {mounted && (
                    <Button
                        variant="ghost"
                        className="size-11 rounded-md p-0 text-foreground hover:bg-secondary"
                        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                        title={theme === 'dark' ? t("header.theme.light") : t("header.theme.dark")}
                        aria-label={theme === 'dark' ? t("header.theme.light") : t("header.theme.dark")}
                    >
                        {theme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
                    </Button>
                )}

                <Show when="signed-in" fallback={<SignInButton />}>
                    <Suspense fallback={<div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-700 animate-pulse" />}>
                        <NotificationInbox />
                    </Suspense>
                    <div className="hover-scale transition-transform duration-200">
                        <UserButton />
                    </div>
                </Show>
            </div>
        </header>
    )
}

export default Header;
