import type { Road } from "./civic";
import { statusColor, type RiskLevel, type StatusHazard } from "./road-status";

/** GET /map/complaint-scale: the server owns the ranges, so the legend and details cannot differ. */
export interface ComplaintScale {
  ranges: { min: number; max: number | null }[];
}
export const COMPLAINT_COLORS = ["#6aa6cc", "#e0a526", "#d9641e", "#8f1d1b"];
export const NO_COUNT_COLOR = "#667884";

/** Index into the scale, or null when the count is missing (which is not the same as zero). */
export function complaintLevel(
  road: Road,
  scale: ComplaintScale | null,
): number | null {
  const count = road.open_reports;
  if (!scale || typeof count !== "number" || count < 0) return null;
  const level = scale.ranges.findIndex(
    (range) => count >= range.min && (range.max === null || count <= range.max),
  );
  return level < 0 ? null : level;
}
export const complaintColor = (level: number | null) =>
  level === null ? NO_COUNT_COLOR : COMPLAINT_COLORS[level];
export function rangeText(
  range: { min: number; max: number | null },
  number: (value: number) => string,
) {
  if (range.max === null) return `${number(range.min)}+`;
  return range.min === range.max
    ? number(range.min)
    : `${number(range.min)}–${number(range.max)}`;
}

/** GET /map/predictions?mode=forecast: synthetic history, 60 minutes after `issued_at`. */
export interface ForecastValue {
  probability: number | null;
  level: RiskLevel;
}
export interface NextHourForecast {
  issued_at: string;
  target_at: string;
  data_source: string;
  model_version: string;
  evaluation: {
    train_period: [string, string];
    test_period: [string, string];
    training_samples: number;
    test_samples: number;
    hazards: Record<StatusHazard, { brier: number; baseline_brier: number }>;
  };
  inputs: {
    roads_with_reports: number;
    /** Rain actually sent to the model; "not_used" also when every reading was newer than the issue time. */
    weather: "live" | "stale" | "unavailable" | "not_used";
    weather_provider?: "live" | "stale" | "unavailable" | "not_requested";
    roads_with_rain?: number;
    rain_observed_at?: string | null;
  };
  roads: ({
    road_id: string;
    status: "ok" | "insufficient_history";
    observations: Partial<
      Record<
        StatusHazard,
        { status: "reported" | "clear"; last_report_at: number }
      >
    >;
  } & Record<StatusHazard, ForecastValue>)[];
}
export const forecastColor = (level: RiskLevel) => statusColor(level);
