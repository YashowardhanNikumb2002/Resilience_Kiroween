"use client";
import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { BackLink } from "@/components/shell/BackLink";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ROUTINE_LABELS as L } from "@/content/routine-labels";

/** True when what is on the screen differs from what was loaded or last saved. */
export function hasUnsavedChanges(initial: unknown, current: unknown): boolean {
  return JSON.stringify(initial) !== JSON.stringify(current);
}

type Ctx = { dirty: boolean; setDirty: (value: boolean) => void };
const UnsavedContext = createContext<Ctx>({ dirty: false, setDirty: () => {} });

/** Shares "there are unsaved edits" between the editor and the back link on the same page. */
export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const [dirty, setDirty] = useState(false);
  const value = useMemo(() => ({ dirty, setDirty }), [dirty]);
  return <UnsavedContext value={value}>{children}</UnsavedContext>;
}

export const useUnsavedChanges = () => useContext(UnsavedContext);

/** Asks the browser to confirm closing the tab or reloading while there are unsaved edits. */
export function useBeforeUnloadWarning(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [active]);
}

/** Back link that asks first when there are unsaved edits. Without edits it works as a plain link. */
export function GuardedBackLink({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  const { dirty } = useUnsavedChanges();
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <div
        className="flex"
        onClickCapture={(event) => {
          if (!dirty) return;
          event.preventDefault();
          event.stopPropagation();
          setAsking(true);
        }}
      >
        <BackLink href={href} label={label} />
      </div>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{L.leaveTitle}</DialogTitle>
            <DialogDescription>{L.leaveBody}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" onClick={() => setAsking(false)}>
              {L.leaveStay}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setAsking(false);
                router.push(href);
              }}
            >
              {L.leaveGo}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
