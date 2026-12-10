// Provider allowlist for iframe-based embeds (security scan F12 closure).
//
// VideoEmbed and LinkPreview may only frame the first-party supported video
// providers. Before this, any https URL a collaborator pasted passed
// verbatim into the <iframe src> sink — an attacker co-editor could frame
// arbitrary sites (phishing overlays, clickjacking against intranet admin
// UIs) inside the document for every viewer. Non-embeddable video URLs now
// render as a link card instead of an inline frame.

export const EMBEDDABLE_VIDEO_HOSTS = new Set([
  "www.youtube.com",
  "youtube.com",
  "www.youtube-nocookie.com",
  "player.vimeo.com",
]);

export function isEmbeddableVideoHost(url: string): boolean {
  try {
    return EMBEDDABLE_VIDEO_HOSTS.has(new URL(url).hostname.toLowerCase());
  } catch {
    return false;
  }
}
