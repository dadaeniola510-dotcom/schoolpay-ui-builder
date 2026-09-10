/**
 * Campus switcher for the Owner dashboard.
 * Shows only when a school has 2+ campuses.
 * "All Campuses" gives a consolidated view; selecting a specific campus
 * filters the dashboard data to that campus only.
 */
import { Building2, ChevronDown, Check } from "lucide-react";

import type { CampusRow } from "@/lib/supabase-data";

export type CampusSelection = "all" | string; // "all" or a campus_id

export function CampusSwitcher({
  campuses,
  selected,
  onSelect,
}: {
  campuses: CampusRow[];
  selected: CampusSelection;
  onSelect: (sel: CampusSelection) => void;
}) {
  if (campuses.length < 2) return null;

  const current =
    selected === "all"
      ? "All Campuses"
      : campuses.find((c) => c.id === selected)?.name ?? "All Campuses";

  return (
    <div className="relative inline-block">
      <select
        value={selected}
        onChange={(e) => onSelect(e.target.value as CampusSelection)}
        className="appearance-none rounded-lg border border-navy-15 bg-parchment pl-10 pr-9 py-2 text-sm font-medium text-navy-foreground shadow-sm transition hover:border-navy-25 focus:outline-none focus:ring-2 focus:ring-brass-gold/40"
      >
        <option value="all">All Campuses</option>
        {campuses.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} ({c.campus_code})
          </option>
        ))}
      </select>
      <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-foreground/50" />
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-foreground/50" />
    </div>
  );
}

/**
 * Filters a list of items by campus_id based on the campus selection.
 * When selection is "all", returns everything. When a specific campus is
 * selected, returns only items matching that campus.
 */
export function filterByCampus<T extends { campus_id?: string | null }>(
  items: T[],
  selection: CampusSelection,
): T[] {
  if (selection === "all") return items;
  return items.filter((item) => item.campus_id === selection);
}
