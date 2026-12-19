// Refresh only the authenticated inbox when no operation needs a full snapshot.
// Ignore late results after a new snapshot, a hidden tab or a session change.
export function watchInbox<T>(
  visibility: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">,
  load: () => Promise<T>,
  receive: (result: T) => void,
  interval = 15000,
) {
  let stopped = false;
  let busy = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout>;
  function schedule() {
    clearTimeout(timer);
    if (!stopped && !visibility.hidden)
      timer = setTimeout(tick, interval * 2 ** failures);
  }
  async function tick() {
    if (busy || stopped || visibility.hidden) return;
    busy = true;
    try {
      const result = await load();
      if (!stopped && !visibility.hidden) receive(result);
      failures = 0;
    } catch {
      // Preserve current rows on a transient error. Never synthesize a receipt.
      failures = Math.min(failures + 1, 3);
    } finally {
      busy = false;
      schedule();
    }
  }
  function change() {
    clearTimeout(timer);
    if (!visibility.hidden) void tick();
  }
  visibility.addEventListener("visibilitychange", change);
  schedule();
  return () => {
    stopped = true;
    clearTimeout(timer);
    visibility.removeEventListener("visibilitychange", change);
  };
}
