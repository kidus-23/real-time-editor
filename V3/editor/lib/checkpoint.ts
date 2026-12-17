import type { Block, BlockNoteEditor } from "@blocknote/core";
import { createSnapshot } from "@/actions/versionHistory";
import { sanitizeBlocks } from "./blockSanitizer";

export function saveCheckpoint(id: string, title: string, editor: BlockNoteEditor) {
  const blocks = editor.document;
  const doc = editor.prosemirrorState.doc;
  return createSnapshot(id, title || "Untitled", doc.textBetween(0, doc.content.size, "\n"), JSON.stringify(blocks));
}

export function readCheckpoint(editor: BlockNoteEditor, content: string, blocksJson?: string | null) {
  const blocks: Block[] = blocksJson ? JSON.parse(blocksJson) : editor.tryParseMarkdownToBlocks(content);
  if (!Array.isArray(blocks) || !blocks.length || (!blocksJson && !content.trim())) {
    throw new Error("Empty checkpoint");
  }
  sanitizeBlocks(blocks);
  return blocks;
}
