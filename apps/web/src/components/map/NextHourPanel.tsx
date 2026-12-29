"use client";
import { useState, type FormEvent } from "react";
import { useCivicLocale } from "@/hooks/useCivicLocale";
import type { Road } from "@/lib/civic";
import { dhakaDateTime, dhakaMoment } from "@/lib/road-map";
import type { NextHourForecast } from "@/lib/road-layers";
import { STATUS_LABELS, type StatusHazard } from "@/lib/road-status";
import { Feedback } from "../CivicUI";
import RoadSearchEmpty from "./RoadSearchEmpty";

const WEATHER: Record<NextHourForecast["inputs"]["weather"], string> = {
  live: "Open-Meteo rainfall",
  stale: "last known Open-Meteo rainfall",
  unavailable: "rainfall unavailable",
  not_used: "rainfall not used for this time",
};

interface Props {
  forecast: NextHourForecast | null;
  loading: boolean;
  error: string;
  retry: () => void;
  /** Dhaka date and time the forecast starts from; null means now. */
  issuedAt: string | null;
  onIssuedAt: (value: string | null) => void;
  hazard: StatusHazard;
  onHazard: (hazard: StatusHazard) => void;
  roads: Road[];
  focusId?: string;
  onSelectRoad: (road: Road) => void;
  query?: string;
  onClearSearch?: () => void;
}

export default function NextHourPanel(props: Props) {
  const { tr, number, language } = useCivicLocale();
  const [draft, setDraft] = useState(() => props.issuedAt ?? dhakaDateTime());
  const { forecast, hazard } = props;
  const score = forecast?.evaluation.hazards[hazard];
  const locale = language === "bn" ? "bn-BD" : "en-GB";
  const decimal = (value: number) =>
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    }).format(value);
  const year = (value: string) =>
    new Intl.NumberFormat(locale, { useGrouping: false }).format(
      Number(value.slice(0, 4)),
    );
  function submit(event: FormEvent) {
    event.preventDefault();
    props.onIssuedAt(draft);
  }
  return (
    <section
      className="road-prediction-panel road-next-hour"
      aria-label={tr("60-minute forecast")}
    >
      <span className="road-demo-badge">{tr("SYNTHETIC FORECAST · DEMO")}</span>
      <h3>{tr("What might it be like in an hour?")}</h3>
      <p>
        {tr(
          "Trained on simulated road history. This is an estimate, not a live observation.",
        )}
      </p>
      <div
        className="road-form-tabs"
        role="group"
        aria-label={tr("Forecast start")}
      >
        <button
          type="button"
          aria-pressed={props.issuedAt === null}
          onClick={() => props.onIssuedAt(null)}
        >
          {tr("From now")}
        </button>
        <button
          type="button"
          aria-pressed={props.issuedAt !== null}
          onClick={() => props.onIssuedAt(draft)}
        >
          {tr("Another time")}
        </button>
      </div>
      {props.issuedAt !== null && (
        <form onSubmit={submit}>
          <label>
            {tr("Forecast from · Asia/Dhaka (UTC+6)")}
            <input
              type="datetime-local"
              required
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
          </label>
          <button type="submit" className="button">
            {tr("Show forecast")}
          </button>
        </form>
      )}
      <div
        className="road-form-tabs road-hazard-tabs"
        role="group"
        aria-label={tr("Risk type")}
      >
        <button
          type="button"
          aria-pressed={hazard === "traffic"}
          onClick={() => props.onHazard("traffic")}
        >
          {tr("Traffic jam")}
        </button>
        <button
          type="button"
          aria-pressed={hazard === "waterlogging"}
          onClick={() => props.onHazard("waterlogging")}
        >
          {tr("Waterlogging")}
        </button>
      </div>
      <Feedback
        loading={props.loading && !forecast}
        error={props.error}
        retry={props.retry}
      />
      {props.error && (
        <p role="status">
          {tr(
            "Live updates and complaint counts still work on the other map layers.",
          )}
        </p>
      )}
      {forecast && score && (
        <dl className="road-forecast-facts">
          <div>
            <dt>{tr("Forecast for")}</dt>
            <dd>
              <strong>{dhakaMoment(forecast.target_at, language)}</strong>
            </dd>
          </div>
          <div>
            <dt>{tr("Issued")}</dt>
            <dd>{dhakaMoment(forecast.issued_at, language)}</dd>
          </div>
          <div>
            <dt>{tr("Data source")}</dt>
            <dd>
              {tr(
                forecast.data_source === "synthetic"
                  ? "Synthetic road history"
                  : forecast.data_source,
              )}
            </dd>
          </div>
          <div>
            <dt>{tr("Recent inputs")}</dt>
            <dd>
              {tr("Roads with recent reports")}:{" "}
              {number(forecast.inputs.roads_with_reports)} ·{" "}
              {tr(WEATHER[forecast.inputs.weather])}
            </dd>
          </div>
          <div>
            <dt>{tr("Held-out test")}</dt>
            <dd>
              {tr("Brier score")} {decimal(score.brier)} ·{" "}
              {tr("road-by-hour average")} {decimal(score.baseline_brier)}{" "}
              <small>
                ({tr("lower is better")}; {tr("trained on")}{" "}
                {year(forecast.evaluation.train_period[0])}, {tr("tested on")}{" "}
                {year(forecast.evaluation.test_period[0])};{" "}
                {number(forecast.evaluation.test_samples)} {tr("road-hours")})
              </small>
            </dd>
          </div>
          <div>
            <dt>{tr("Model")}</dt>
            <dd className="road-model-version">{forecast.model_version}</dd>
          </div>
        </dl>
      )}
      <div className="road-status-list">
        {props.roads.length === 0 && !props.loading && !props.error && (
          <RoadSearchEmpty
            query={props.query ?? ""}
            onClear={props.onClearSearch}
          />
        )}
        {props.roads.map((road) => {
          const row = forecast?.roads.find((item) => item.road_id === road.id);
          const value = row?.status === "ok" ? row[hazard] : null;
          const observation = row?.observations[hazard];
          return (
            <button
              type="button"
              className="city-map-road road-status-row"
              key={road.id}
              aria-pressed={props.focusId === road.id}
              onClick={() => props.onSelectRoad(road)}
            >
              <span>
                <strong>{road.name}</strong>
                {value && value.probability !== null ? (
                  <span className={`road-status-badge ${value.level}`}>
                    {number(Math.round(value.probability * 100))}% ·{" "}
                    {tr(STATUS_LABELS[value.level])}
                  </span>
                ) : (
                  <span className="road-status-badge unknown">
                    {tr(row ? "Insufficient history" : "No forecast")}
                  </span>
                )}
              </span>
              {value && observation && (
                <small>
                  {tr("Uses a citizen report from")}{" "}
                  {dhakaMoment(
                    new Date(observation.last_report_at * 1000).toISOString(),
                    language,
                  )}{" "}
                  ({tr(observation.status === "clear" ? "clear" : "problem")})
                </small>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
