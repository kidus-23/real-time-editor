type Write = () => Promise<void>;

// Keep only the latest unsent snapshot, never overlap writes to the same draft.
export function createSaveQueue(debounceMs: number, intervalMs: number) {
  let pending: Write | undefined;
  let running = false;
  let urgent = false;
  let disposed = false;
  let nextWrite = 0;
  let deadline = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function schedule() {
    clearTimeout(timer);
    if (!pending || running) return;
    const due = Math.max(nextWrite, Math.min(deadline, Date.now() + debounceMs));
    timer = setTimeout(flush, due - Date.now());
  }

  async function flush() {
    clearTimeout(timer);
    if (!pending) return;
    if (running) {
      urgent = true;
      return;
    }
    running = true;
    const write = pending;
    pending = undefined;
    nextWrite = Date.now() + intervalMs;
    try {
      await write();
    } catch (error) {
      console.error("Auto-save failed", error);
      if (!disposed) pending ??= write;
      nextWrite = Date.now() + intervalMs;
    } finally {
      running = false;
      if (urgent) {
        urgent = false;
        void flush();
      } else if (!disposed) schedule();
    }
  }

  return {
    enqueue(write: Write) {
      if (disposed) return;
      if (!pending) deadline = Date.now() + intervalMs;
      pending = write;
      schedule();
    },
    flush,
    dispose() {
      disposed = true;
      void flush();
    },
  };
}
