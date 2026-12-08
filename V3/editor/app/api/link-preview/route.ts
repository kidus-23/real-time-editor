import { NextRequest, NextResponse } from 'next/server';
import { unfurl } from 'unfurl.js';
import { auth } from "@clerk/nextjs/server";

import { isBlockedHost } from "@/lib/ssrf";

const MAX_PREVIEW_BYTES = 2_000_000;

// unfurl can follow a second-stage URL taken from a page's oEmbed <link>.
// Give it a fetch that re-applies the SSRF checks to *every* hop, never follows
// redirects, and bounds the response body. Global fetch is used here because
// unfurl's custom-fetch hook takes only a URL string.
async function guardedFetch(target: string) {
    let parsed: URL;
    try {
        parsed = new URL(target);
    } catch {
        throw new Error('Invalid outbound fetch target');
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('Only http(s) outbound fetches are allowed');
    }
    if (isBlockedHost(parsed.hostname)) {
        throw new Error('Blocked outbound fetch target');
    }

    const response = await fetch(parsed.href, {
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
        headers: { 'User-Agent': 'KEN-LinkPreview/1.0' },
    });
    const declaredLength = Number(response.headers.get('content-length'));
    if (Number.isFinite(declaredLength) && declaredLength > MAX_PREVIEW_BYTES) {
        throw new Error('Outbound response exceeds the size limit');
    }
    const body = await response.arrayBuffer();
    if (body.byteLength > MAX_PREVIEW_BYTES) {
        throw new Error('Outbound response exceeds the size limit');
    }
    return new Response(body, {
        status: response.status,
        headers: { 'Content-Type': response.headers.get('content-type') || '' },
    });
}

export async function POST(request: NextRequest) {
    try {
        // Auth gate: this endpoint fetches arbitrary URLs server-side.
        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { url } = await request.json();

        if (!url || typeof url !== 'string') {
            return NextResponse.json(
                { error: 'URL is required' },
                { status: 400 }
            );
        }

        // Validate URL
        let parsed: URL;
        try {
            parsed = new URL(url);
        } catch {
            return NextResponse.json(
                { error: 'Invalid URL' },
                { status: 400 }
            );
        }

        // Only fetch web content over http(s)
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            return NextResponse.json(
                { error: 'Only http(s) URLs are supported' },
                { status: 400 }
            );
        }

        // Block internal / private / link-local targets
        if (isBlockedHost(parsed.hostname)) {
            return NextResponse.json(
                { error: 'Invalid URL' },
                { status: 400 }
            );
        }

        // Fetch metadata using unfurl.
        // follow: 0 — refuse redirects entirely, so a public URL can't bounce
        // the server-side fetch to an internal host (short links simply fail
        // and the client falls back to basic metadata).
        // size + timeout — bound the outbound response read.
        // oembed: false — the response never uses oEmbed data, so don't let the
        // library fetch an attacker-controlled second-stage URL at all.
        // guardedFetch — defence in depth: re-check every outbound URL.
        const metadata = await unfurl(url, {
            follow: 0,
            size: MAX_PREVIEW_BYTES,
            timeout: 10_000,
            oembed: false,
            fetch: guardedFetch,
        });

        // Extract relevant metadata
        const response = {
            url,
            title: metadata.title || metadata.open_graph?.title,
            description: metadata.description || metadata.open_graph?.description,
            image: metadata.open_graph?.images?.[0]?.url || metadata.twitter_card?.images?.[0]?.url,
            favicon: metadata.favicon,
            author: metadata.open_graph?.article?.author || metadata.twitter_card?.creator,
            siteName: metadata.open_graph?.site_name,
            type: 'website' as const,
        };

        return NextResponse.json(response);
    } catch (error) {
        console.error('Error fetching link preview:', error);
        return NextResponse.json(
            { error: 'Failed to fetch link preview' },
            { status: 500 }
        );
    }
}
