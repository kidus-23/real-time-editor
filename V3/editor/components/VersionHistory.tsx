"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, orderBy, query, type Timestamp } from "firebase/firestore";
import type { BlockNoteEditor } from "@blocknote/core";
import { useCreateBlockNote } from "@blocknote/react";
import { useTheme } from "next-themes";
import { BlockNoteView } from "@blocknote/shadcn";
import { diffLines } from "diff";
import { toast } from "sonner";
import { db } from "@/firebase";
import { restoreVersion } from "@/actions/versionHistory";
import { readCheckpoint, saveCheckpoint } from "@/lib/checkpoint";
import { Button } from "./ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";

interface Version {
  id: string;
  title: string;
  content: string;
  blocksJson?: string;
  timestamp: Timestamp;
  userName: string;
}

interface VersionHistoryProps {
  documentId: string;
  editor?: BlockNoteEditor | null;
  isOpen?: boolean;
  onClose?: () => void;
}

function Preview({ version, editor }: { version: Version; editor?: BlockNoteEditor | null }) {
  const preview = useCreateBlockNote({ schema: editor?.schema });
  const { resolvedTheme } = useTheme();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const blocks = readCheckpoint(preview, version.content, version.blocksJson);
      preview.replaceBlocks(preview.document, blocks);
      setReady(true);
    } catch {
      setReady(false);
    }
  }, [preview, version]);
  return ready ? <BlockNoteView editable={false} editor={preview} theme={resolvedTheme === "dark" ? "dark" : "light"} /> :
    <p className="whitespace-pre-wrap">{version.content || "No text preview available."}</p>;
}

function Changes({ current, previous }: { current: string; previous: string }) {
  const parts = useMemo(() => diffLines(previous, current, { timeout: 100 }), [previous, current]);
  return <div className="whitespace-pre-wrap font-mono text-sm">
    {parts?.map((part, i) => part.added ? <ins key={i} className="bg-green-500/20">{part.value}</ins> :
      part.removed ? <del key={i} className="bg-red-500/20">{part.value}</del> : part.value)
      ?? "Too many changes to compare. Use Preview to review this version."}
  </div>;
}

export default function VersionHistory({ documentId, editor, isOpen = true, onClose }: VersionHistoryProps) {
  const [versions, setVersions] = useState<Version[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [title, setTitle] = useState("");
  const [current, setCurrent] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<"save" | "restore" | null>(null);
  const selected = versions.find(v => v.id === selectedId) ?? versions[0];

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setVersions([]);
    setSelectedId("");
    const ref = doc(db, "documents", documentId);
    const failed = () => {
      setLoading(false);
      toast.error("Could not load version history.");
    };
    const stopDocument = onSnapshot(ref, snapshot => {
      setTitle(snapshot.data()?.title || "Untitled");
      setCurrent(snapshot.data()?.content || "");
    }, failed);
    const stopVersions = onSnapshot(query(collection(ref, "versions"), orderBy("timestamp", "desc")), snapshot => {
      setVersions(snapshot.docs.map(item => ({ ...item.data(), id: item.id } as Version)));
      setLoading(false);
    }, failed);
    return () => { stopDocument(); stopVersions(); };
  }, [documentId, isOpen]);

  async function save() {
    if (!editor || pending) return;
    setPending("save");
    try {
      const result = await saveCheckpoint(documentId, title, editor);
      if (!result.success) return toast.error(result.error || "Could not save snapshot.");
      setSelectedId("");
      toast.success("Snapshot created.");
    } catch {
      toast.error("Could not save snapshot.");
    } finally {
      setPending(null);
    }
  }

  async function restore() {
    if (!editor || !selected || pending || !window.confirm("Replace the shared note with this version? A snapshot of the current note will be saved first.")) return;
    setPending("restore");
    try {
      const before = editor.prosemirrorState.doc;
      const result = await restoreVersion(documentId, selected.id);
      if (!result.success) return toast.error(result.error || "Version unavailable.");
      const blocks = readCheckpoint(editor, result.markdownContent, result.blocksJson);
      if (editor.prosemirrorState.doc !== before) return toast.error("The note changed. Review it and try again.");
      const backup = await saveCheckpoint(documentId, title, editor);
      if (!backup.success) return toast.error("Could not back up the current note. Restore cancelled.");
      if (!editor.domElement?.isConnected || editor.prosemirrorState.doc !== before) {
        return toast.error("The note changed. Review it and try again.");
      }
      editor.replaceBlocks(editor.document, blocks);
      toast.success("Version restored.");
      onClose?.();
    } catch {
      toast.error("Could not restore this version.");
    } finally {
      setPending(null);
    }
  }

  const live = editor?.prosemirrorState.doc;
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row overflow-hidden">
      <aside className="max-h-[32dvh] shrink-0 overflow-y-auto border-b bg-secondary/45 p-3 md:max-h-none md:w-56 md:border-e md:border-b-0">
        {editor ? <Button className="w-full mb-2" onClick={save} disabled={loading || !!pending}>
          {pending === "save" ? "Saving..." : "Create New Snapshot"}
        </Button> : <p className="text-sm mb-3">Open Version History in the editor to save or restore a snapshot.</p>}
        {loading ? "Loading versions..." : !versions.length ? "No versions found." : versions.map(v =>
          <button key={v.id} aria-pressed={selected.id === v.id} disabled={!!pending}
            className="w-full rounded-md border border-transparent p-3 text-start hover:bg-muted aria-pressed:border-ring aria-pressed:bg-accent aria-pressed:text-accent-foreground"
            onClick={() => setSelectedId(v.id)}>
            <span className="block truncate font-medium">{v.title}</span>
            <span className="block text-xs text-muted-foreground break-all">{v.timestamp?.toDate().toLocaleString()} by {v.userName}</span>
          </button>)}
      </aside>
      {selected && <Tabs defaultValue="preview" className="flex-1 min-w-0 min-h-0 flex flex-col">
        <div className="flex flex-wrap items-center gap-2 justify-between border-b p-3">
          <TabsList>
            <TabsTrigger value="preview">Preview</TabsTrigger>
            <TabsTrigger value="changes">Changes</TabsTrigger>
          </TabsList>
          {editor && <Button size="sm" onClick={restore} disabled={!!pending}>
            {pending === "restore" ? "Restoring..." : "Restore this version"}
          </Button>}
        </div>
        <TabsContent value="preview" className="overflow-auto flex-1 p-3">
          <Preview key={selected.id} editor={editor} version={selected} />
        </TabsContent>
        <TabsContent value="changes" className="overflow-auto flex-1 p-3 break-words">
          <Changes previous={selected.content} current={live ? live.textBetween(0, live.content.size, "\n") : current} />
        </TabsContent>
      </Tabs>}
    </div>
  );
}
