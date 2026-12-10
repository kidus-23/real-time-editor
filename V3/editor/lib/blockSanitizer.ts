// Sanitizes URL-bearing props inside arbitrary BlockNote block trees before
// they are inserted into the live document.
//
// Used by every path that injects content the current user did not type
// character-by-character right now: JSON import, HTML import, markdown
// import and version restore. Block props are collaborator-mutable after
// insertion (multiplayer sync), so anything that enters the document must
// carry only http(s)/empty URLs — otherwise a `javascript:` URL planted in
// an imported file or an old version would execute in the app origin when
// a collaborator clicks it (findings F10/F11 in the security scan).
//
// Text content is NOT rewritten: captions, headings etc. render as text in
// React and cannot execute script.

import { isValidUrl } from "./linkPreview";

const URL_KEYS = new Set(["url", "href"]);

type AnyRecord = Record<string, unknown>;

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function sanitizeBlocks(blocks: unknown): void {
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!isRecord(value)) return;

    for (const [key, val] of Object.entries(value)) {
      if (URL_KEYS.has(key) && typeof val === "string" && val.length > 0) {
        if (!isValidUrl(val)) {
          // Neutralize: empty string renders the block's empty/disabled
          // state (e.g. an <a> without href is not clickable).
          value[key] = "";
        }
        continue;
      }
      visit(val);
    }
  };

  if (Array.isArray(blocks)) {
    blocks.forEach(visit);
  } else if (isRecord(blocks)) {
    visit(blocks);
  }
}
