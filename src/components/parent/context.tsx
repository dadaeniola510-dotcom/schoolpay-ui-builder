import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { children as mockChildren, type Child } from "@/lib/parent-mock";

type ParentContextValue = {
  children: Child[];
  activeChild: Child;
  activeChildId: string;
  setActiveChildId: (id: string) => void;
  paidOverride: Record<string, number>;
  recordMockPayment: (childId: string, amount: number) => void;
  paidFor: (child: Child) => number;
};

const ParentContext = createContext<ParentContextValue | null>(null);

export function ParentProvider({ children }: { children: ReactNode }) {
  const [activeChildId, setActiveChildId] = useState(mockChildren[0]!.id);
  const [paidOverride, setPaidOverride] = useState<Record<string, number>>({});

  const value = useMemo<ParentContextValue>(() => {
    const activeChild = mockChildren.find((c) => c.id === activeChildId) ?? mockChildren[0]!;
    const paidFor = (child: Child) => paidOverride[child.id] ?? child.fees.paid;
    return {
      children: mockChildren,
      activeChild,
      activeChildId,
      setActiveChildId,
      paidOverride,
      paidFor,
      recordMockPayment: (childId, amount) =>
        setPaidOverride((prev) => {
          const child = mockChildren.find((c) => c.id === childId);
          const base = prev[childId] ?? child?.fees.paid ?? 0;
          const cap = child?.fees.termTotal ?? Number.MAX_SAFE_INTEGER;
          return { ...prev, [childId]: Math.min(cap, base + amount) };
        }),
    };
  }, [activeChildId, paidOverride]);

  return <ParentContext.Provider value={value}>{children}</ParentContext.Provider>;
}

export function useParent() {
  const ctx = useContext(ParentContext);
  if (!ctx) throw new Error("useParent must be used inside ParentProvider");
  return ctx;
}
