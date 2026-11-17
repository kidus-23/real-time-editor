import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

export async function POST(req: NextRequest) {
    try {
        // Auth gate: this endpoint can burn the server's paid AI quota.
        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { prompt, userApiKey } = await req.json();

        // Size cap (CWE-400): bound the string forwarded to the paid AI call.
        if (typeof prompt !== "string" || prompt.length === 0 || prompt.length > 100_000) {
            return NextResponse.json(
                { error: "Invalid prompt" },
                { status: 400 }
            );
        }

        // BYOK only (CWE-770): the server's key is never used as an
        // automatic fallback.
        const apiKey = userApiKey;

        if (!apiKey) {
            return NextResponse.json(
                { error: 'No API key provided. Please configure your Google Gemini API key in settings.' },
                { status: 401 }
            );
        }

        const genAI = new GoogleGenerativeAI(apiKey);

        const model = genAI.getGenerativeModel({
            model: "gemini-2.5-flash",
            generationConfig: {
                temperature: 0.3, // Lower temperature for more focused responses
                topK: 40,
                topP: 0.95,
                maxOutputTokens: 2048,
            },
        });

        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text();

        return NextResponse.json({
            success: true,
            response: text
        });
    } catch (error) {
        console.error('Compose Error:', error);
        return NextResponse.json(
            { error: 'Failed to process composition request' },
            { status: 500 }
        );
    }
}