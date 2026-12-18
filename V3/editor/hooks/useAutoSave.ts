import { useCallback, useEffect, useRef } from "react";
import { createSaveQueue } from "@/lib/saveQueue";

export function useAutoSave(roomId: string) {
  const queue = useRef<ReturnType<typeof createSaveQueue> | null>(null);
  useEffect(() => {
    const current = createSaveQueue(2000, 30000);
    queue.current = current;
    const onHidden = () => {
      if (document.hidden) void current.flush();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", current.flush);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", current.flush);
      queue.current = null;
      current.dispose();
    };
  }, [roomId]);
  return useCallback((write: () => Promise<void>) => queue.current?.enqueue(write), []);
}
