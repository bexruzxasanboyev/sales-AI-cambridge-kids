import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { DateRange } from "react-day-picker";

export type DateFilterPeriod = "today" | "week" | "month" | "year" | "custom";

interface DateFilterValue {
  filter: DateFilterPeriod;
  range: DateRange | undefined;
  setFilter: (next: DateFilterPeriod) => void;
  setRange: (next: DateRange | undefined) => void;
}

const STORAGE_KEY = "salesai_date_filter_v1";

const DateFilterContext = createContext<DateFilterValue | null>(null);

interface Persisted {
  filter: DateFilterPeriod;
  from: string | null;
  to: string | null;
}

function loadFromStorage(): { filter: DateFilterPeriod; range: DateRange | undefined } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { filter: "month", range: undefined };
    const parsed: Persisted = JSON.parse(raw);
    const range: DateRange | undefined = parsed.from
      ? { from: new Date(parsed.from), to: parsed.to ? new Date(parsed.to) : undefined }
      : undefined;
    return { filter: parsed.filter || "month", range };
  } catch {
    return { filter: "month", range: undefined };
  }
}

export const DateFilterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = loadFromStorage();
  const [filter, setFilterState] = useState<DateFilterPeriod>(initial.filter);
  const [range, setRangeState] = useState<DateRange | undefined>(initial.range);

  useEffect(() => {
    try {
      const payload: Persisted = {
        filter,
        from: range?.from ? range.from.toISOString() : null,
        to: range?.to ? range.to.toISOString() : null,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // localStorage unavailable — silently ignore
    }
  }, [filter, range]);

  const setFilter = useCallback((next: DateFilterPeriod) => setFilterState(next), []);
  const setRange = useCallback((next: DateRange | undefined) => setRangeState(next), []);

  return (
    <DateFilterContext.Provider value={{ filter, range, setFilter, setRange }}>
      {children}
    </DateFilterContext.Provider>
  );
};

export function useDateFilter(): DateFilterValue {
  const ctx = useContext(DateFilterContext);
  if (!ctx) throw new Error("useDateFilter must be used within DateFilterProvider");
  return ctx;
}
