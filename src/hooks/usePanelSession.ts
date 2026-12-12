
import { useCallback, useEffect, useRef, useState } from "react";

export const SESSION_LENGTH = 60 * 60 * 1000;
export const SESSION_WARNING = 60 * 1000;
const ACTIVITY_INTERVAL = 15_000;
const REQUEST_TIMEOUT = 10_000;
const SETTINGS_EVENT = "novin:idle-settings";

let previewIdle: {minutes:number;deadline:number} | undefined;

function readPreviewIdle() {
  if (!previewIdle) {
    let minutes = 60;
    try {
      const value = Number(sessionStorage.getItem("novin.preview.idle.minutes"));
      if (Number.isInteger(value) && value >= 5 && value <= 180) minutes = value;
    } catch { /* The preview can run without browser storage. */ }
    previewIdle = {minutes,deadline:Date.now()+minutes*60_000};
  }
  return previewIdle;
}

function previewIdleStatus(): IdleState {
  const state = readPreviewIdle(), remainingMs = state.deadline - Date.now();
  return remainingMs <= 0 ? {expired:true} : {expired:false,minutes:state.minutes,remainingMs};
}

export function previewIdleWarning() {
  readPreviewIdle().deadline = Date.now()+30_000;
  window.dispatchEvent(new Event(SETTINGS_EVENT));
}

type IdleState =
  | { expired: true }
  | { expired: false; requiresEmail: true }
  | { expired: false; minutes: number; remainingMs: number };

export function sessionPhase(deadline: number, now: number) {
  if (now >= deadline) return "expired";
  return now >= deadline - SESSION_WARNING ? "prompt" : "active";
}

export async function getPanelIdleSettings(preview = false): Promise<IdleState> {
  if (preview) return previewIdleStatus();
  const { accountApi } = await import("@/lib/account-api");
  return accountApi("idle-status", {}, AbortSignal.timeout(REQUEST_TIMEOUT));
}

export async function savePanelIdleSettings(minutes: number, preview = false): Promise<IdleState> {
  if (preview) {
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 180) throw Error("Invalid idle timeout");
    previewIdle = {minutes,deadline:Date.now()+minutes*60_000};
    try { sessionStorage.setItem("novin.preview.idle.minutes",String(minutes)); } catch { /* Preview only. */ }
    window.dispatchEvent(new Event(SETTINGS_EVENT));
    return previewIdleStatus();
  }
  const { accountApi } = await import("@/lib/account-api");
  const state: IdleState = await accountApi("idle-update", { minutes }, AbortSignal.timeout(REQUEST_TIMEOUT));
  window.dispatchEvent(new Event(SETTINGS_EVENT));
  return state;
}

export function usePanelSession(
  onLogout: () => Promise<void>,
  preview = false,
  onReverify?: () => void,
) {
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState(false);
  const [requestFailed, setRequestFailed] = useState(false);
  const sequence = useRef(0);
  const deadlineRef = useRef<number | null>(null);
  const endingRef = useRef(false);
  const activityAt = useRef(0);
  const activeTouches = useRef(0);
  const logout = useCallback(() => {
    if (endingRef.current) return;
    endingRef.current = true;
    setEnding(true);
    void onLogout();
  }, [onLogout]);

  const sync = useCallback(async (touch: boolean) => {
    if (endingRef.current || (!touch && activeTouches.current)) return;
    const request = ++sequence.current;
    if (touch) activeTouches.current++;
    try {
      let state: IdleState;
      if (preview) {
        state = previewIdleStatus();
        if (touch && state.expired === false) {
          const local = readPreviewIdle();
          local.deadline = Date.now()+local.minutes*60_000;
          state = previewIdleStatus();
        }
      } else if (touch) {
        const { accountApi } = await import("@/lib/account-api");
        state = await accountApi("idle-touch", {}, AbortSignal.timeout(REQUEST_TIMEOUT));
      } else state = await getPanelIdleSettings();
      if (request !== sequence.current || endingRef.current) return;
      if (state.expired === true) {
        logout();
        return;
      }
      if ("requiresEmail" in state) {
        onReverify?.();
        return;
      }
      const received = Date.now();
      deadlineRef.current = received + state.remainingMs;
      setDeadline(deadlineRef.current);
      setNow(received);
      setRequestFailed(false);
    } catch {
      if (request !== sequence.current || endingRef.current) return;
      setRequestFailed(true);
      if (deadlineRef.current !== null && Date.now() >= deadlineRef.current) logout();
    } finally {
      if (touch) activeTouches.current--;
    }
  }, [logout, onReverify, preview]);

  useEffect(() => {
    const check = () => {
      setNow(Date.now());
      if (document.visibilityState === "visible") void sync(false);
    };
    const activity = (event: Event) => {
      if (!event.isTrusted || document.visibilityState !== "visible" || endingRef.current) return;
      const at = Date.now();
      if (deadlineRef.current === null || sessionPhase(deadlineRef.current, at) !== "active") return;
      if (at - activityAt.current < ACTIVITY_INTERVAL) return;
      activityAt.current = at;
      void sync(true);
    };
    const events = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"];
    for (const event of events) window.addEventListener(event, activity, { passive: true });
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const poll = window.setInterval(check, 30_000);
    window.addEventListener("focus", check);
    window.addEventListener(SETTINGS_EVENT, check);
    document.addEventListener("visibilitychange", check);
    void sync(false);
    return () => {
      sequence.current++;
      for (const event of events) window.removeEventListener(event, activity);
      clearInterval(timer);
      clearInterval(poll);
      window.removeEventListener("focus", check);
      window.removeEventListener(SETTINGS_EVENT, check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [preview, sync]);

  const phase = deadline === null ? null : sessionPhase(deadline, now);
  useEffect(() => {
    if (phase === "expired") void sync(false);
  }, [phase, sync]);

  const extend = async () => {
    if (busy || endingRef.current) return;
    setBusy(true);
    try {
      await sync(true);
    } finally {
      setBusy(false);
    }
  };

  const seconds = Math.max(0, Math.ceil(((deadline ?? now + SESSION_LENGTH) - now) / 1000));
  const time = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  return {
    time: preview || deadline !== null ? time : "—",
    prompt: !ending && (phase === "prompt" || phase === "expired"),
    grace: seconds,
    extend,
    busy,
    ending,
    requestFailed,
  };
}
