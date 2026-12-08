// Remote images inside a document are collaborator-controlled. Render them
// through the same-origin proxy so viewers' browsers never attach ambient
// cookies to an attacker-chosen origin (and can't probe internal hosts).
// Data URLs from local uploads stay as-is.
export function proxiedImageUrl(raw: string): string | undefined {
  if (raw.startsWith("data:image/")) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return undefined;
    return `/api/image-proxy?url=${encodeURIComponent(parsed.href)}`;
  } catch {
    return undefined;
  }
}
