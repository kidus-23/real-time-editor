"use client";

// Bridges the Clerk session to Firebase Auth before any Firestore work
// happens (findings F19/F20/F21/F25/F27).
//
// Children are blocked until signInWithCustomToken has completed: pages
// mount Firestore subscriptions (useDocumentData, onSnapshot) on first
// render, and under the restrictive rules those subscriptions fail with
// "permission-denied" if they run before the client is authenticated.
//
// The custom token is minted per Clerk user (uid = email). Firebase persists
// the resulting session in IndexedDB and refreshes its ID token itself, so
// the mint happens once per browser session, plus on account switches.

import { useCallback, useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { auth } from "@/firebase";
import { onAuthStateChanged, signInWithCustomToken } from "firebase/auth";

type GateStatus = "loading" | "ready" | "error";

export default function FirebaseGate({
    children,
}: {
    children: React.ReactNode;
}) {
    const { user, isLoaded } = useUser();
    const clerkEmail = user?.emailAddresses[0]?.emailAddress ?? null;
    if (!isLoaded) return <div className="min-h-screen grid place-items-center bg-background" aria-busy="true">
        <span className="font-serif text-4xl motion-safe:animate-pulse">Ken<span className="text-amber-600">.</span></span>
    </div>;
    return !user ? <>{children}</> :
        <SessionGate key={user?.id + ":" + clerkEmail} email={clerkEmail}>{children}</SessionGate>;
}

function SessionGate({ children, email: clerkEmail }: { children: React.ReactNode; email: string | null }) {
    const [status, setStatus] = useState<GateStatus>("loading");

    const mintAndSignIn = useCallback(async () => {
        const res = await fetch("/api/firebase-auth", { method: "POST" });
        if (!res.ok) {
            throw new Error(`Token mint failed (${res.status})`);
        }
        const { token } = (await res.json()) as { token?: string };
        if (!token) {
            throw new Error("Token mint returned no token");
        }
        await signInWithCustomToken(auth, token);
    }, []);

    useEffect(() => {
        let cancelled = false;
        let handledInitial = false;

        const run = async () => {
            try {
                await mintAndSignIn();
                if (!cancelled) setStatus("ready");
            } catch (error) {
                console.error("Firebase auth bridge failed:", error);
                if (!cancelled) setStatus("error");
            }
        };

        const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
            if (cancelled) return;

            if (!handledInitial) {
                handledInitial = true;
                if (fbUser?.uid === clerkEmail) {
                    // Restored Firebase session for this same user — skip mint.
                    setStatus("ready");
                } else {
                    // First visit, stale session, or account switch.
                    void run();
                }
                return;
            }

            // Session changed while the app is open (e.g. sign-in modal):
            // re-establish the bridge when the Firebase identity is wrong.
            if (fbUser?.uid !== clerkEmail) {
                setStatus("loading");
                void run();
            }
        });

        return () => {
            cancelled = true;
            unsubscribe?.();
        };
    }, [clerkEmail, mintAndSignIn]);

    if (status === "ready") {
        return <>{children}</>;
    }

    // NOTE: SSR renders the splash too (status starts at "loading" on the
    // server) so server and client markup match — children must NOT appear
    // before the Firebase bridge is up on the client.

    if (status === "error") {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen gap-3 text-sm text-gray-500 dark:text-gray-400">
                <p>Could not connect to the document service.</p>
                <button
                    onClick={() => {
                        setStatus("loading");
                        // Simplest correct recovery: reload re-runs the bridge.
                        window.location.reload();
                    }}
                    className="px-4 py-2 rounded-md border border-gray-300 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                    Retry
                </button>
            </div>
        );
    }

    return (
        <div className="flex items-center justify-center min-h-screen">
            <div className="animate-pulse h-4 w-32 rounded-full bg-gray-200 dark:bg-gray-700" />
        </div>
    );
}
