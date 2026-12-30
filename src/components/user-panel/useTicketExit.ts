import { createContext, useContext, useLayoutEffect, useRef, useState, type MutableRefObject } from "react";

type Exit = () => void;
export type TicketExitGuard = (next: Exit) => void;
export const TicketExitContext = createContext<MutableRefObject<TicketExitGuard | null> | null>(null);

export function useTicketExit(dirty: boolean) {
  const panel = useContext(TicketExitContext);
  const [pending, setPending] = useState<Exit | null>(null);
  const released = useRef(false);

  useLayoutEffect(() => {
    if (!dirty) return;
    released.current = false;
    const ask: TicketExitGuard = next => setPending(() => next);
    if (panel) panel.current = ask;
    const warn = (event: BeforeUnloadEvent) => {
      if (released.current) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      if (panel?.current === ask) panel.current = null;
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty, panel]);

  return {
    discard: !!pending,
    stay: () => setPending(null),
    confirm: () => {
      released.current = true;
      if (panel) panel.current = null;
      pending?.();
      setPending(null);
    },
    guard: (next: Exit) => dirty ? setPending(() => next) : next(),
  };
}
