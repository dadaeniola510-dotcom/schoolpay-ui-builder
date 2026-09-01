import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "@/lib/auth-context";
import { useParentChildren } from "@/lib/parent-data";
import type { Child } from "@/lib/parent-mock";

type ParentContextValue = {
  children: Child[];
  activeChild: Child;
  activeChildId: string;
  setActiveChildId: (id: string) => void;
  paidOverride: Record<string, number>;
  recordMockPayment: (childId: string, amount: number) => void;
  paidFor: (child: Child) => number;
  loading: boolean;
  reloadChildren: () => void;
};

const ParentContext = createContext<ParentContextValue | null>(null);

/** A placeholder child shown while real data loads or when no children are linked. */
const EMPTY_CHILD: Child = {
  id: "empty",
  name: "No child linked",
  initials: "—",
  studentId: "—",
  className: "—",
  school: "—",
  houseSystemEnabled: false,
  fees: {
    termTotal: 0,
    paid: 0,
    minimumPaymentPercent: 30,
    dueDate: "—",
    breakdown: [],
  },
  payments: [],
  attendance: [],
  assignments: [],
  events: [],
  reportCards: [],
};

export function ParentProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const { children: realChildren, loading, reload: reloadChildren } = useParentChildren(session?.userId);

  const [activeChildId, setActiveChildId] = useState<string>("");
  const [paidOverride, setPaidOverride] = useState<Record<string, number>>({});

  // Keep activeChildId valid as children load/change
  const effectiveChildId =
    activeChildId && realChildren.some((c) => c.id === activeChildId)
      ? activeChildId
      : realChildren[0]?.id ?? "";

  const value = useMemo<ParentContextValue>(() => {
    const activeChild =
      realChildren.find((c) => c.id === effectiveChildId) ??
      realChildren[0] ??
      EMPTY_CHILD;

    const paidFor = (child: Child) =>
      paidOverride[child.id] ?? child.fees.paid;

    return {
      children: realChildren,
      activeChild,
      activeChildId: effectiveChildId,
      setActiveChildId,
      paidOverride,
      paidFor,
      recordMockPayment: (childId, amount) =>
        setPaidOverride((prev) => {
          const child = realChildren.find((c) => c.id === childId);
          const base = prev[childId] ?? child?.fees.paid ?? 0;
          const cap = child?.fees.termTotal ?? Number.MAX_SAFE_INTEGER;
          return { ...prev, [childId]: Math.min(cap, base + amount) };
        }),
      loading,
      reloadChildren,
    };
  }, [realChildren, effectiveChildId, paidOverride, loading, reloadChildren]);

  return (
    <ParentContext.Provider value={value}>{children}</ParentContext.Provider>
  );
}

export function useParent() {
  const ctx = useContext(ParentContext);
  if (!ctx) throw new Error("useParent must be used inside ParentProvider");
  return ctx;
}
