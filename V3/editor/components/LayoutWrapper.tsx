'use client'

import { useUser } from "@clerk/nextjs"
import Header from "@/components/Header"
import Sidebar from "@/components/Sidebar"
import dynamic from "next/dynamic"
import { Workspace } from "@/contexts/Workspace"
import { usePathname } from "next/navigation"
import { useZenMode } from "@/contexts/ZenModeContext"

const Chatbar = dynamic(() => import("@/components/Chatbar"), { ssr: false })

export default function LayoutWrapper({ children }: { children: React.ReactNode }) {
    const { isSignedIn, user } = useUser()
    const pathname = usePathname()
    const { zenMode } = useZenMode()

    // Don't show header/sidebar on landing page (root when not signed in)
    const isLandingPage = pathname === '/' && !isSignedIn

    if (isLandingPage) {
        return <>{children}</>
    }

    return (
        <Workspace email={user?.primaryEmailAddress?.emailAddress} key={user?.id}>
            {!zenMode && <Header />}
            <div className="flex min-h-[calc(100dvh-69px)]">
                {!zenMode && <Sidebar />}
                <div className="min-w-0 flex-1 bg-background">
                    {children}
                </div>
            </div>
            {!zenMode && isSignedIn && <Chatbar />}
        </Workspace>
    )
}
