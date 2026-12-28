"use client";
import { useCivicLocale } from "@/hooks/useCivicLocale";
import type { Road } from "@/lib/civic";
import {
  complaintColor,
  complaintLevel,
  rangeText,
  type ComplaintScale,
} from "@/lib/road-layers";
import { Feedback } from "../CivicUI";
import RoadSearchEmpty from "./RoadSearchEmpty";

interface Props {
  roads: Road[];
  scale: ComplaintScale | null;
  loading: boolean;
  error: string;
  retry: () => void;
  focusId?: string;
  onSelectRoad: (road: Road) => void;
  query?: string;
  onClearSearch?: () => void;
}

export default function ComplaintCountPanel({
  roads,
  scale,
  loading,
  error,
  retry,
  focusId,
  onSelectRoad,
  query = "",
  onClearSearch,
}: Props) {
  const { tr, number } = useCivicLocale();
  return (
    <section className="road-status-panel" aria-label={tr("Complaint counts")}>
      <div className="road-status-explainer">
        <p>
          {tr(
            "Valid complaint reports on unresolved problems, including several people reporting the same one. Repair jobs count each problem once. False, resolved and hidden reports and road updates are not counted.",
          )}
        </p>
      </div>
      <Feedback loading={loading && !scale} error={error} retry={retry} />
      <div className="road-status-list">
        {roads.length === 0 && !loading && !error && (
          <RoadSearchEmpty query={query} onClear={onClearSearch} />
        )}
        {roads.map((road) => {
          const level = complaintLevel(road, scale);
          const count =
            typeof road.open_reports === "number" ? road.open_reports : null;
          return (
            <button
              type="button"
              className="city-map-road road-status-row"
              key={road.id}
              aria-pressed={focusId === road.id}
              onClick={() => onSelectRoad(road)}
            >
              <span>
                <strong>{road.name}</strong>
                <span className="road-count">
                  <i
                    style={{ background: complaintColor(level) }}
                    aria-hidden="true"
                  />
                  {count === null ? "—" : number(count)}
                </span>
              </span>
              <small>
                {count === null ? (
                  tr("Complaint data is missing for this road.")
                ) : (
                  <>
                    {tr("Reports")}: {number(count)} · {tr("Repair jobs")}:{" "}
                    {number(road.open_complaints)}
                    {scale && level !== null
                      ? ` · ${tr("Range")} ${rangeText(scale.ranges[level], number)}`
                      : ""}
                  </>
                )}
              </small>
            </button>
          );
        })}
      </div>
    </section>
  );
}
