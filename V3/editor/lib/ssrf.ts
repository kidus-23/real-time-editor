// Shared SSRF host check for server-side outbound fetches.
//
// Handles the practical bypasses: trailing-dot FQDNs (localhost.), numeric
// IPv4 encodings (decimal 2130706433, octal 0177.0.0.1, hex 0x7f.0.0.1 —
// all of which can encode 127.0.0.1 or 169.254.169.254), and IPv6 zone ids.
// Callers must also refuse redirects; DNS rebinding between validation and
// the fetch is an accepted limitation at this layer.
export function isBlockedHost(hostname: string): boolean {
  let host = hostname.toLowerCase();

  if (host.includes("%")) {
    return true;
  }

  host = host.replace(/\.+$/, "").replace(/^\[|\]$/g, "");

  if (/^[0-9]+$/.test(host)) {
    const n = Number(host);
    if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) {
      return true;
    }
    host = [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff].join(".");
  } else if (/^0[0-9a-fx]+(\.[0-9a-fx]+)*$/i.test(host) && /(\.|^[0-9a-f]+$)/i.test(host)) {
    const parts = host.split(".").map((p) => {
      if (/^0[0-9]+$/.test(p)) return String(parseInt(p, 8));
      if (/^0x[0-9a-f]+$/i.test(p)) return String(parseInt(p, 16));
      return p;
    });
    if (parts.every((p) => /^\d+$/.test(p))) {
      host = parts.join(".");
    }
  }

  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal" ||
    host.endsWith(".local") ||
    /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
    /^(::1|::|fe80:|f[cd][0-9a-f]{2}:)/i.test(host) ||
    /^::ffff:/i.test(host)
  );
}
