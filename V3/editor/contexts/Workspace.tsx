"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { collectionGroup, doc, onSnapshot, query, where } from "firebase/firestore";
import { db } from "@/firebase";
import type { Draft } from "@/lib/workspace";

const initial = { drafts: [] as Draft[], loading: true, error: false };
const WorkspaceContext = createContext(initial);
export const useWorkspace = () => useContext(WorkspaceContext);

export function Workspace({ email, children }: { email?: string; children: React.ReactNode }) {
  const [state, setState] = useState(initial);
  useEffect(() => {
    if (!email) return;
    const rooms = new Map<string, {
      stop: () => void;
      shared: boolean;
      opened: number;
      draft?: Pick<Draft, "title" | "content" | "tags">;
      status: "pending" | "ready" | "error";
    }>();
    let frame = 0;
    function schedule() {
      if (!frame) frame = requestAnimationFrame(publish);
    }
    function publish() {
      cancelAnimationFrame(frame);
      frame = 0;
      const drafts: Draft[] = [];
      let loading = false, error = false;
      for (const [id, room] of rooms) {
        if (room.draft) drafts.push({ id, shared: room.shared, opened: room.opened, ...room.draft });
        loading ||= room.status === "pending";
        error ||= room.status === "error";
      }
      setState({ drafts, loading, error });
    }
    function clear() {
      cancelAnimationFrame(frame);
      rooms.forEach(room => room.stop());
      rooms.clear();
    }
    // Reuse the sidebar's live reads. Opening a room changes its metadata only.
    const memberships = query(collectionGroup(db, "rooms"), where("userId", "==", email));
    const stop = onSnapshot(memberships, snapshot => {
      for (const change of snapshot.docChanges()) {
        const id = change.doc.id;
        const room = rooms.get(id);
        if (change.type === "removed") {
          room?.stop();
          rooms.delete(id);
          continue;
        }
        const data = change.doc.data();
        const shared = data.role !== "owner";
        const opened = data.lastOpened?.toMillis?.() ?? 0;
        if (room) {
          Object.assign(room, { shared, opened });
          continue;
        }
        const unsubscribe = onSnapshot(doc(db, "documents", id), snapshot => {
          const current = rooms.get(id);
          if (!current) return;
          const fields = snapshot.data();
          current.draft = fields && {
            title: typeof fields.title === "string" ? fields.title : "",
            content: typeof fields.content === "string" ? fields.content : "",
            tags: Array.isArray(fields.tags)
              ? [...new Set(fields.tags.filter((tag): tag is string => typeof tag === "string" && !!tag.trim()))]
              : [],
          };
          current.status = "ready";
          schedule();
        }, () => {
          const current = rooms.get(id);
          if (!current) return;
          current.draft = undefined;
          current.status = "error";
          publish();
        });
        rooms.set(id, { shared, opened, stop: unsubscribe, status: "pending" });
      }
      publish();
    }, () => {
      clear();
      setState({ drafts: [], loading: false, error: true });
    });
    return () => { stop(); clear(); };
  }, [email]);
  return <WorkspaceContext.Provider value={state}>{children}</WorkspaceContext.Provider>;
}
