"use client";
import { useCivicLocale } from "@/hooks/useCivicLocale";

interface Props {
  query: string;
  onClear?: () => void;
}

export default function RoadSearchEmpty({ query, onClear }: Props) {
  const { tr } = useCivicLocale();
  const hasQuery = Boolean(query.trim());
  return (
    <div className="city-map-empty road-search-empty" role="status">
      <h3>
        {tr(
          hasQuery ? "No roads match your search." : "Nothing in this view yet",
        )}
      </h3>
      <p>
        {tr(
          hasQuery
            ? "Try another road name or clear your search."
            : "Roads will appear here when the city road catalog is added.",
        )}
      </p>
      {hasQuery && onClear && (
        <button type="button" onClick={onClear}>
          {tr("Clear search")}
        </button>
      )}
    </div>
  );
}
