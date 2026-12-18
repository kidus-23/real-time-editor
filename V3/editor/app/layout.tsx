import type { Metadata } from "next";
import "./globals.css";
import "@blocknote/core/fonts/inter.css";
import "@blocknote/shadcn/style.css";
import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "sonner";
import LiveBlocksProvider from "@/components/LiveBlocksProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import LocaleProvider from "@/components/LocaleProvider";
import LayoutWrapper from "@/components/LayoutWrapper";
import FirebaseGate from "@/components/FirebaseGate";
import { ZenModeProvider } from "@/contexts/ZenModeContext";
import { PHProvider } from "@/components/PHProvider";
import { PostHogUserIdentify } from "@/components/PostHogUserIdentify";
import { cookies } from "next/headers";
import {
  defaultLocale,
  getDictionary,
  isLocale,
  type Locale,
} from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Ken | Collaborative writing",
  description: "Write together in real time, discuss drafts and revisit past versions with Ken.",
  other: { "site-kind": "software", "page-type": "software" },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get("locale")?.value;
  const locale: Locale = isLocale(localeCookie) ? localeCookie : defaultLocale;
  const dictionary = await getDictionary(locale);

  // pass publishable key explicitly to surface misconfiguration quickly
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

  return (
    <ClerkProvider publishableKey={publishableKey}>
      <PHProvider>
        <PostHogUserIdentify />
        <LiveBlocksProvider>
          <html data-type="software" lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} suppressHydrationWarning>
            <body suppressHydrationWarning>
              <ThemeProvider
                attribute="class"
                defaultTheme="system"
                enableSystem={true}
                storageKey="editor-theme"
              >
                <LocaleProvider locale={locale} dictionary={dictionary}>
                  <ZenModeProvider>
                    <FirebaseGate>
                      <LayoutWrapper>
                        {children}
                      </LayoutWrapper>
                    </FirebaseGate>
                    <Toaster position="top-center" />
                  </ZenModeProvider>
                </LocaleProvider>
              </ThemeProvider>
            </body>
          </html>
        </LiveBlocksProvider>
      </PHProvider>
    </ClerkProvider>
  );
}
