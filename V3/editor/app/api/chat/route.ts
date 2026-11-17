import { NextRequest, NextResponse } from "next/server";
import { AI_MODELS } from "@/lib/constants";
import { GoogleGenerativeAI } from '@google/generative-ai'
import { auth } from "@clerk/nextjs/server";

export async function POST(req: NextRequest) {
    try {
        // Auth gate: AI endpoints burn paid API quotas, so only signed-in users
        // may call them (middleware makes auth available but does not enforce it).
        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { messages, model, documentContext, userApiKeys } = await req.json();

        // Basic validation
        if (!Array.isArray(messages) || messages.length === 0) {
            return NextResponse.json({ error: 'Missing messages array in request' }, { status: 400 });
        }

        // Size caps (CWE-400): bound the request that gets forwarded to the
        // paid upstream calls.
        if (messages.length > 50) {
            return NextResponse.json({ error: 'Too many messages in request' }, { status: 413 });
        }
        for (const m of messages) {
            if (!m || typeof m.content !== 'string' || m.content.length > 100_000) {
                return NextResponse.json({ error: 'Message content too large' }, { status: 413 });
            }
        }

        // If document context is provided, add it to the messages.
        // Document content is untrusted user input (other collaborators can edit
        // it), so it goes in a *user*-role message — never a system message — and
        // client-supplied 'system' roles are normalized away to prevent prompt
        // injection into the privileged channel.
        const chatMessages = [...messages];

        if (typeof documentContext === "string" && documentContext.trim()) {
            chatMessages.unshift({
                role: "user",
                content: `The following is a document that the user is asking about. Use this document to answer the user's questions:\n\n${documentContext.slice(0, 50000)}\n\nAnswer questions based on the document content above.`
            });
        }

        // Validate model is supported by our UI list
        const supportedModels = new Set([
            ...Object.keys(AI_MODELS.GEMINI),
            ...Object.keys(AI_MODELS.OPENAI)
        ])

        if (!model || !supportedModels.has(model)) {
            return NextResponse.json({
                error: `Unsupported model '${model}'. Supported models: ${Array.from(supportedModels).join(', ')}`
            }, { status: 400 })
        }

        // Use user's API keys object if provided
        const userKeys = userApiKeys || null

        // BYOK only (CWE-770): the server's own keys are never used as an
        // automatic fallback — that let any authenticated user burn the
        // operator's paid quota. Users must supply their own key in Settings.
        // If model belongs to Gemini group, use GoogleGenerativeAI and gemini key
        if (Object.keys(AI_MODELS.GEMINI).includes(model)) {
            const geminiKey = userKeys?.gemini;
            if (!geminiKey) {
                return NextResponse.json({
                    error: 'No Gemini API key found. Add your own key in Settings → API Keys to use chat.'
                }, { status: 401 });
            }

            try {
                const genAI = new GoogleGenerativeAI(geminiKey);
                const genModel = genAI.getGenerativeModel({ model: model });
                // Same role normalization as the OpenRouter path below: client
                // 'system' roles must never pass through into the prompt text.
                const prompt = chatMessages.map(m => `${m.role === 'assistant' ? 'assistant' : 'user'}: ${m.content}`).join('\n');
                const result = await genModel.generateContent(prompt);
                const responseText = await (await result.response).text();

                return NextResponse.json({ 
                    response: responseText, 
                    model,
                    usage: { total_tokens: 0 } // Gemini doesn't provide token counts yet
                });
            } catch (error: unknown) {
                console.error('Gemini API Error:', error);
                // Log details server-side only; never reflect raw error messages.
                throw new Error('Failed to get response from Gemini API');
            }
        }

        // Otherwise assume OpenRouter-compatible (OpenAI-like) usage
        // BYOK only (CWE-770): no automatic server-key fallback.
        const openrouterKey = userKeys?.openrouter;

        if (!openrouterKey) {
            return NextResponse.json(
                { error: 'No OpenRouter API key found. Add your own key in Settings → API Keys to use chat.' },
                { status: 401 }
            );
        }

        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${openrouterKey}`,
                'HTTP-Referer': 'https://real-time-editor.com', // Update with your site URL
                'X-Title': 'Real-time Editor',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: model,
                messages: chatMessages.map(({ role, content }: { role: string, content: string }) => ({
                    // Only 'assistant' is preserved from client messages; anything
                    // else (including a client-supplied 'system') becomes 'user'.
                    role: role === 'assistant' ? 'assistant' : 'user',
                    content,
                })),
                temperature: 0.7,
                max_tokens: 2048,
            }),
        });

        if (!response.ok) {
            // Try to parse the response body safely and extract a useful message
            let bodyText: string | null = null
            let parsed: { message?: string; error?: { message?: string }; detail?: string } | null = null
            try {
                bodyText = await response.text()
                parsed = bodyText ? JSON.parse(bodyText) : null
            } catch {
                // Not JSON
                parsed = null
            }

            // Look for common error shapes. Bound the reflected message —
            // it's the upstream provider's own message (useful for bad-key
            // UX), never our own infrastructure details. Returned directly so
            // the final catch stays fully generic.
            const message = (parsed?.message || parsed?.error?.message || parsed?.detail || `Upstream API error (HTTP ${response.status})`).slice(0, 300)

            console.error('Upstream API error', { status: response.status, body: parsed ?? bodyText })
            return NextResponse.json({ error: message }, { status: response.status })
        }

        // Parse success body (may still be non-JSON; handle gracefully).
        // Read the body exactly once, then parse — calling response.json()
        // and response.text() both would throw on the consumed body.
        const rawBody = await response.text()
        let data: { choices?: Array<{ message?: { content?: string }; text?: string }>; model?: string; usage?: unknown }
        try {
            data = JSON.parse(rawBody)
        } catch {
            console.error('Failed to parse JSON from upstream API:', rawBody)
            throw new Error('Invalid response from upstream API')
        }

        // Defensive checks for expected shape
        const choice = data?.choices?.[0]
        const assistantMessage = choice?.message?.content ?? choice?.text ?? null

        if (!assistantMessage) {
            console.error('Unexpected upstream response shape', data)
            throw new Error('Upstream API returned unexpected response')
        }

        return NextResponse.json({
            response: assistantMessage,
            model: data.model,
            usage: data.usage
        });
    } catch (error) {
        console.error('Chat Error:', error);
        // Log details server-side only; never reflect raw error messages.
        return NextResponse.json(
            { error: 'An error occurred while processing your request' },
            { status: 500 }
        );
    }
}