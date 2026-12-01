"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin, CheckCircle2, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { apiRequest } from "@/lib/api-client";

export function LocationAutocomplete({
  id,
  value,
  onChange,
  onSelectLocation,
  placeholder = "Search city or destination...",
  verified = false,
}) {
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    const q = (value || "").trim();
    setSearchFailed(false);
    setLoading(false);
    setResults([]);
    if (q.length < 2) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const { data } = await apiRequest(`/api/places/autocomplete?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setResults(data?.results || []);
      } catch {
        if (!controller.signal.aborted) setSearchFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value]);

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          className="pl-9 pr-9"
          autoComplete="off"
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2">
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          ) : verified ? (
            <CheckCircle2 className="h-4 w-4 text-success" title="Coordinates verified" />
          ) : null}
        </div>
      </div>

      {open && searchFailed && (
        <p role="status" className="mt-1 text-xs text-muted-foreground">
          City suggestions are unavailable. You can still enter a city manually.
        </p>
      )}

      {open && results.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-xl border border-border bg-popover p-1 shadow-lg"
        >
          {results.map((item, idx) => (
            <li key={`${item.formatted}-${idx}`}>
              <button
                type="button"
                onClick={() => {
                  onSelectLocation(item);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-start justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                )}
              >
                <span className="truncate font-medium text-foreground">{item.formatted}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {item.verified ? "Geoapify" : "Curated"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
