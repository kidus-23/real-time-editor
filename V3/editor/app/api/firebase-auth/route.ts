// Clerk -> Firebase Auth token bridge (part of the Firestore rules fix,
// findings F19/F20/F21/F25/F27).
//
// The browser calls this once per session; the returned custom token is
// exchanged client-side via signInWithCustomToken (FirebaseGate). After the
// exchange, every client Firestore request carries request.auth.uid equal to
// the Clerk user's email, which is what firestore.rules keys on.
//
// The mint itself is cheap (signed locally by the service account) but the
// endpoint is still Clerk-gated: anonymous callers get nothing.

import { auth } from "@clerk/nextjs/server";
import { createFirebaseCustomToken } from "@/firebase-admin";
import { NextResponse } from "next/server";

export async function POST() {
    try {
        const { sessionClaims } = await auth();

        const email = sessionClaims?.email;
        if (!email || typeof email !== "string" || email.length > 128) {
            return NextResponse.json(
                { error: "Unauthorized" },
                { status: 401 }
            );
        }

        const token = await createFirebaseCustomToken(email);

        return NextResponse.json({ token });
    } catch (error) {
        console.error("Firebase token mint error:", error);
        // Log details server-side only; never reflect raw error messages.
        return NextResponse.json(
            { error: "Failed to mint token" },
            { status: 500 }
        );
    }
}
