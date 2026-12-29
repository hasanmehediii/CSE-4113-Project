"use client";

import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useCivicLocale } from "@/hooks/useCivicLocale";
import { useResource, type Complaint, type Road } from "@/lib/civic";
import { Feedback } from "./CivicUI";
import LiveRoadMap from "./map/LiveRoadMap";
import RoadReportForm from "./map/RoadReportForm";
import RoadPredictionPanel from "./map/RoadPredictionPanel";
import RoadStatusPanel from "./map/RoadStatusPanel";
import ComplaintCountPanel from "./map/ComplaintCountPanel";
import NextHourPanel from "./map/NextHourPanel";
import { useNow } from "@/hooks/useNow";
import {
  complaintColor,
  complaintLevel,
  forecastColor,
  rangeText,
  NO_COUNT_COLOR,
  type ComplaintScale,
  type NextHourForecast,
} from "@/lib/road-layers";
import {
  statusColor,
  statusValue,
  type RoadStatusResponse,
  type StatusHazard,
  type StatusSource,
} from "@/lib/road-status";
import { api } from "@/lib/api-client";
import { civicText } from "@/lib/civic-i18n";
import {
  dhakaDateTime,
  isRoadForecast,
  mapProvider,
  PREDICTION_INVALID,
  predictionFailure,
  type PredictionFailure,
  type RoadForecast,
} from "@/lib/road-map";
import { matchesRoadSearch, normalizeRoadQuery } from "@/lib/road-search";

const mapLayers = [
  {
    value: "community",
    title: "Community reports",
    icon: "M4 4h16v12H9l-5 4V4Zm4 5h8m-8 3h5",
  },
  {
    value: "roads",
    title: "Road updates",
    icon: "m8 3-4 18m12-18 4 18M12 4v3m0 4v3m0 4v3",
  },
  {
    value: "predictions",
    title: "Predicted risk",
    icon: "M3 4v16h18M6 15l4-5 4 2 6-8m-5 0h5v5",
  },
  {
    value: "status",
    title: "Traffic & water",
    icon: "M12 2s-6 6.5-6 11a6 6 0 0 0 12 0c0-4.5-6-11-6-11Zm-3 11a3 3 0 0 0 3 3",
  },
  {
    value: "complaints",
    title: "Complaint counts",
    icon: "M5 20V10m5 10V4m5 16v-7m5 7V8",
  },
  {
    value: "forecast",
    title: "Next 60 minutes",
    icon: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  },
] as const;
type MapMode = (typeof mapLayers)[number]["value"];

const observedText = {
  heading: "Road watch",
  refresh: "Updates every 20s",
  list: "",
  tip: "Tap a highlighted road",
  tipDetail: "Choose a segment, then share what you see.",
  observed: true,
};
/** Wording per layer. Only `observed` layers may look live. */
const layerText: Record<
  MapMode,
  {
    heading: string;
    refresh: string;
    list: string;
    tip: string;
    tipDetail: string;
    observed?: boolean;
  }
> = {
  community: observedText,
  roads: observedText,
  complaints: {
    heading: "Complaint counts",
    refresh: "Updates every 20s",
    list: "Reports per road",
    tip: "Compare complaint counts",
    tipDetail: "Colours show how many valid reports are still unresolved.",
  },
  predictions: {
    heading: "Road forecast",
    refresh: "Scenario view",
    list: "Road risk estimates",
    tip: "Explore a time & rain scenario",
    tipDetail: "Dashed lines show predicted risk, not live conditions.",
  },
  forecast: {
    heading: "Road forecast",
    refresh: "60 minutes ahead",
    list: "60-minute forecast",
    tip: "Look 60 minutes ahead",
    tipDetail: "Dashed lines show predicted risk, not live conditions.",
  },
  status: {
    heading: "Traffic & water",
    refresh: "Updates every 20s",
    list: "Road status by source",
    tip: "Compare three sources",
    tipDetail: "Colours follow the source and hazard you choose.",
  },
};

function reportCondition(row: Complaint) {
  return row.status === "resolved"
    ? "good"
    : row.condition || (row.kind === "complaint" ? "bad" : "unknown");
}

export default function CityMap() {
  const { tr, label, number } = useCivicLocale();
  const now = useNow();
  const roadFeed = useResource<Road[]>("/map/roads?main_only=true", 20000);
  // An observation expires on time even if the next refresh fails.
  const roadRows = useMemo(
    () =>
      roadFeed.data?.map((road) =>
        road.condition_source === "observation" &&
        (road.observation_expires_at ?? Infinity) <= now
          ? { ...road, condition: "unknown", condition_source: null }
          : road,
      ) ?? null,
    [roadFeed.data, now],
  );
  const roads = { ...roadFeed, data: roadRows };
  const reports = useResource<Complaint[]>("/complaints", 20000);
  const [condition, setCondition] = useState("all");
  const [query, setQuery] = useState("");
  const [panel, setPanel] = useState("reports");
  const [focus, setFocus] = useState<Road | null>(null);
  const [mode, setMode] = useState<MapMode>("community");
  const [at, setAt] = useState(dhakaDateTime);
  const [rain, setRain] = useState("0");
  const [horizon, setHorizon] = useState(60);
  const [hazard, setHazard] = useState<"waterlogging" | "traffic">(
    "waterlogging",
  );
  // The scenario a forecast answers is the one we submitted; responses need not echo every field.
  const [forecast, setForecast] = useState<{
    result: RoadForecast;
    at: string;
    rain: number;
    horizon: number;
  } | null>(null);
  const [forecastError, setForecastError] = useState<PredictionFailure | null>(
    null,
  );
  const [predicting, setPredicting] = useState(false);
  const predictionRequest = useRef(0);
  const selectRoad = useCallback(
    (road: Road) => {
      setFocus(road);
      setPanel("roads");
    },
    [setFocus, setPanel],
  );
  const selected = roads.data?.find((road) => road.id === focus?.id) || focus;
  const predictionMode = mode === "predictions";
  const statusMode = mode === "status";
  const [statusSource, setStatusSource] = useState<StatusSource>("community");
  const [statusHazard, setStatusHazard] = useState<StatusHazard>("traffic");
  // Fetched only while the view is open; community reports change, so refresh like the other live layers.
  const roadStatus = useResource<RoadStatusResponse>(
    statusMode ? "/map/road-status" : null,
    20000,
  );
  const complaintMode = mode === "complaints";
  const scale = useResource<ComplaintScale>(
    complaintMode ? "/map/complaint-scale" : null,
  );
  const forecastMode = mode === "forecast";
  const [issuedAt, setIssuedAt] = useState<string | null>(null);
  const nextHour = useResource<NextHourForecast>(
    forecastMode
      ? `/map/predictions?mode=forecast${issuedAt ? `&at=${encodeURIComponent(`${issuedAt}:00+06:00`)}` : ""}`
      : null,
    issuedAt ? 0 : 60000,
  );
  // During an outage, stop showing a "from now" forecast once its target time has passed.
  const nextHourData =
    nextHour.data &&
    (issuedAt || Date.parse(nextHour.data.target_at) > now * 1000)
      ? nextHour.data
      : null;
  // Layers with their own road list and no condition filter.
  const ownList = statusMode || complaintMode || forecastMode;
  const text = layerText[mode];
  const scenarioChanged = Boolean(
    forecast &&
      (forecast.at !== at ||
        forecast.rain !== Number(rain) ||
        forecast.horizon !== horizon),
  );
  const result = forecast?.result ?? null;
  async function predict(event: FormEvent) {
    event.preventDefault();
    const request = ++predictionRequest.current;
    const scenario = { at, rain: Number(rain), horizon };
    setPredicting(true);
    setForecastError(null);
    setForecast(null);
    try {
      const response = await api<unknown>(
        `/map/predictions?at=${encodeURIComponent(`${at}:00+06:00`)}&rainfall_mm=${encodeURIComponent(rain)}&forecast_horizon_min=${horizon}`,
      );
      if (!isRoadForecast(response)) throw new Error(PREDICTION_INVALID);
      if (request === predictionRequest.current)
        setForecast({ result: response, ...scenario });
    } catch (error) {
      if (request === predictionRequest.current)
        setForecastError(predictionFailure(error));
    } finally {
      if (request === predictionRequest.current) setPredicting(false);
    }
  }
  const search = normalizeRoadQuery(query);
  const selectedRoads = useMemo(() => {
    const translate = search
      ? (value: string) => civicText(value, "bn")
      : undefined;
    return (roadRows || []).filter(
      (row) =>
        (predictionMode ||
          ownList ||
          condition === "all" ||
          row.condition === condition) &&
        matchesRoadSearch(row, search, translate),
    );
  }, [roadRows, condition, search, predictionMode, ownList]);
  const layerColors = useMemo(() => {
    if (complaintMode)
      return Object.fromEntries(
        (roadRows || []).map((road) => [
          road.id,
          complaintColor(complaintLevel(road, scale.data)),
        ]),
      );
    // Before a forecast arrives every road is "no data", never its live condition.
    if (forecastMode)
      return Object.fromEntries(
        (roadRows || []).map((road) => [
          road.id,
          forecastColor(
            nextHourData?.roads.find((row) => row.road_id === road.id)?.[
              statusHazard
            ].level ?? "unknown",
          ),
        ]),
      );
    if (statusMode && roadStatus.data)
      return Object.fromEntries(
        roadStatus.data.roads.map((row) => [
          row.road_id,
          statusColor(statusValue(row, statusSource, statusHazard, now)),
        ]),
      );
    return undefined;
  }, [
    complaintMode,
    forecastMode,
    statusMode,
    roadRows,
    scale.data,
    nextHourData,
    roadStatus.data,
    statusSource,
    statusHazard,
    now,
  ]);
  const selectedReports = useMemo(
    () =>
      (reports.data || []).filter(
        (row) =>
          row.status !== "false" &&
          (condition === "all" || reportCondition(row) === condition) &&
          `${row.title} ${row.address} ${row.description}`
            .toLocaleLowerCase()
            .includes(search),
      ),
    [reports.data, condition, search],
  );
  const ready = roads.data !== null && reports.data !== null;
  const stats = [
    { text: "Roads in this view", value: selectedRoads.length, color: "blue" },
    {
      text: "Needs attention",
      value: selectedRoads.filter((row) => row.condition === "bad").length,
      color: "bad",
    },
    {
      text: "Good conditions",
      value: selectedRoads.filter((row) => row.condition === "good").length,
      color: "good",
    },
    { text: "Reports shown", value: selectedReports.length, color: "blue" },
  ];

  return (
    <main id="main" className="city-map-page">
      <div className="city-map-container">
        <header className="city-map-heading">
          <div>
            <span className="eyebrow">{tr("DHAKA · LIVE CITY MAP")}</span>
            <h1>{tr("Dhaka city map")}</h1>
            <p>{tr("Know your road. Help your city.")}</p>
            <div className="city-map-heading-actions">
              <Link className="button" href="/complaints/new">
                {tr("+ Add a report")}
              </Link>
              <Link className="city-map-all-reports" href="/complaints">
                {tr("Community reports")} →
              </Link>
            </div>
          </div>
          <dl className="city-map-stats">
            {stats.map((stat) => (
              <div key={stat.text}>
                <dt>
                  <span
                    className={`city-map-stat-dot ${stat.color}`}
                    aria-hidden="true"
                  />
                  {tr(stat.text)}
                </dt>
                <dd>
                  <strong>{ready ? number(stat.value) : "—"}</strong>
                </dd>
              </div>
            ))}
          </dl>
        </header>
        <section
          className="city-map-board"
          aria-label={tr("Dhaka map workspace")}
        >
          <div className="road-mode-bar">
            <div
              className="road-mode-tabs"
              role="group"
              aria-label={tr("Map layers")}
            >
              {mapLayers.map(({ value, title, icon }) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={mode === value}
                  onClick={() => {
                    setMode(value);
                    setPanel(value === "community" ? "reports" : "roads");
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d={icon} />
                  </svg>
                  {tr(title)}
                </button>
              ))}
            </div>
            <span className="road-scope">{tr("DHAKA · MAIN ROADS ONLY")}</span>
          </div>
          <div className="city-map-toolbar">
            {predictionMode || ownList ? (
              <span className="road-layer-label">
                {tr(
                  complaintMode
                    ? "Complaint reports · unresolved problems"
                    : forecastMode
                      ? statusHazard === "waterlogging"
                        ? "Waterlogging · 60-minute forecast"
                        : "Traffic · 60-minute forecast"
                      : statusMode
                        ? statusHazard === "waterlogging"
                          ? "Waterlogging · three sources"
                          : "Traffic · three sources"
                        : hazard === "waterlogging"
                          ? "Rainwater risk · scenario"
                          : "Traffic risk · scenario",
                )}
              </span>
            ) : (
              <div
                className="city-map-filters"
                role="group"
                aria-label={tr("Filter road conditions")}
              >
                {["all", "bad", "good", "unknown"].map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={condition === value}
                    onClick={() => setCondition(value)}
                  >
                    {label(value)}
                  </button>
                ))}
              </div>
            )}
            <div className="city-map-search">
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                aria-hidden="true"
              >
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="m16 16 5 5" />
              </svg>
              <input
                type="search"
                value={query}
                maxLength={150}
                aria-label={tr("Search the map")}
                placeholder={tr("Search a road, area or report")}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="city-map-search-clear"
                  aria-label={tr("Clear search")}
                  title={tr("Clear search")}
                  onClick={() => setQuery("")}
                >
                  ×
                </button>
              )}
            </div>
          </div>
          <div className="city-map-feedback">
            <Feedback
              error={roads.error || reports.error}
              retry={() => {
                void roads.reload();
                void reports.reload();
              }}
            />
          </div>
          <div className="city-map-workspace">
            <div className="city-map-surface">
              <LiveRoadMap
                roads={selectedRoads}
                complaints={mode === "community" ? selectedReports : []}
                focus={selected}
                onSelectRoad={selectRoad}
                risks={scenarioChanged ? undefined : result?.roads}
                hazard={hazard}
                predictionMode={predictionMode || forecastMode}
                roadColors={layerColors}
              />
              <div className="road-map-instruction">
                <span aria-hidden="true">↗</span>
                <div>
                  <strong>{tr(text.tip)}</strong>
                  <span>{tr(text.tipDetail)}</span>
                </div>
              </div>
              <span className="city-map-access-label">
                {tr("Public map · No account needed")}
              </span>
            </div>
            <aside
              className="city-map-activity"
              aria-label={tr("Map activity")}
            >
              <div className="city-map-panel-heading">
                {text.observed && (
                  <span className="city-map-live-dot" aria-hidden="true" />
                )}
                <h2>{tr(text.heading)}</h2>
                <span>{tr(text.refresh)}</span>
              </div>
              {text.observed && (
                <div
                  className="city-map-panel-tabs"
                  role="group"
                  aria-label={tr("Map activity")}
                >
                  <button
                    type="button"
                    aria-pressed={panel === "reports"}
                    onClick={() => setPanel("reports")}
                  >
                    {tr("Recent reports")}
                    <span>{number(selectedReports.length)}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={panel === "roads"}
                    onClick={() => setPanel("roads")}
                  >
                    {tr("Roads")}
                    <span>{number(selectedRoads.length)}</span>
                  </button>
                </div>
              )}
              <div className="city-map-activity-list">
                <h3 className="city-map-list-title">
                  {tr(
                    text.list ||
                      (panel === "reports"
                        ? "Latest community reports"
                        : "Road conditions"),
                  )}
                </h3>
                {(roads.loading || reports.loading) && (
                  <p className="city-map-loading" role="status">
                    {tr("Loading…")}
                  </p>
                )}
                {predictionMode && (
                  <RoadPredictionPanel
                    at={at}
                    rain={rain}
                    horizon={horizon}
                    hazard={hazard}
                    forecast={result}
                    error={forecastError}
                    predicting={predicting}
                    stale={scenarioChanged}
                    onAt={setAt}
                    onRain={setRain}
                    onHorizon={setHorizon}
                    onHazard={setHazard}
                    onPredict={predict}
                  />
                )}
                {statusMode && (
                  <RoadStatusPanel
                    data={roadStatus.data}
                    loading={roads.loading || roadStatus.loading}
                    error={roadStatus.error}
                    retry={() => void roadStatus.reload()}
                    source={statusSource}
                    onSource={setStatusSource}
                    hazard={statusHazard}
                    onHazard={setStatusHazard}
                    now={now}
                    roads={selectedRoads}
                    focusId={focus?.id}
                    onSelectRoad={selectRoad}
                    query={query}
                    onClearSearch={() => setQuery("")}
                  />
                )}
                {complaintMode && (
                  <ComplaintCountPanel
                    roads={selectedRoads}
                    scale={scale.data}
                    loading={roads.loading || scale.loading}
                    error={scale.error}
                    retry={() => void scale.reload()}
                    focusId={focus?.id}
                    onSelectRoad={selectRoad}
                    query={query}
                    onClearSearch={() => setQuery("")}
                  />
                )}
                {forecastMode && (
                  <NextHourPanel
                    forecast={nextHourData}
                    loading={roads.loading || nextHour.loading}
                    error={nextHour.error}
                    retry={() => void nextHour.reload()}
                    issuedAt={issuedAt}
                    onIssuedAt={setIssuedAt}
                    hazard={statusHazard}
                    onHazard={setStatusHazard}
                    roads={selectedRoads}
                    focusId={focus?.id}
                    onSelectRoad={selectRoad}
                    query={query}
                    onClearSearch={() => setQuery("")}
                  />
                )}
                {selected && !predictionMode && (
                  <RoadReportForm
                    key={selected.id}
                    road={selected}
                    onClose={() => setFocus(null)}
                    onSaved={() => {
                      void roads.reload();
                      void reports.reload();
                      void roadStatus.reload();
                    }}
                  />
                )}
                {!ownList &&
                  (panel === "reports" && !predictionMode
                    ? selectedReports.map((row) => (
                        <Link
                          className="city-map-report"
                          key={row.id}
                          href={`/complaints/${row.id}`}
                        >
                          <div>
                            <span className={`civic-badge ${row.status}`}>
                              {label(row.status)}
                            </span>
                            <span>{label(row.category_code)}</span>
                          </div>
                          <h3>{row.title}</h3>
                          <p>{row.address}</p>
                          <span className="city-map-report-link">
                            {tr("View report")} →
                          </span>
                        </Link>
                      ))
                    : selectedRoads.map((row) => {
                        const risk =
                          !scenarioChanged &&
                          result?.roads.find((r) => r.road_id === row.id);
                        const probability = risk
                          ? hazard === "waterlogging"
                            ? risk.waterlogging_probability
                            : risk.traffic_probability
                          : null;
                        return (
                          <button
                            type="button"
                            className="city-map-road"
                            key={row.id}
                            aria-pressed={focus?.id === row.id}
                            onClick={() => selectRoad(row)}
                          >
                            <span>
                              <strong>{row.name}</strong>
                              {predictionMode ? (
                                <span className="road-risk-value">
                                  {probability === null
                                    ? "—"
                                    : `${number(Math.round(probability * 100))}%`}
                                </span>
                              ) : (
                                <span
                                  className={`civic-badge ${row.condition}`}
                                >
                                  {label(row.condition)}
                                </span>
                              )}
                            </span>
                            <small>
                              {row.segment_from
                                ? `${row.segment_from} → ${row.segment_to}`
                                : `${number(row.open_complaints)}${tr(" open · ")}${number(row.historical_reports_90d)}${tr(" in 90 days")}`}
                            </small>
                            {predictionMode && probability !== null && (
                              <small>
                                {tr(
                                  result?.aggregation ===
                                    "maximum_segment_probability"
                                    ? "Highest segment probability · uncalibrated"
                                    : "Model probability · uncalibrated",
                                )}
                              </small>
                            )}
                            {!predictionMode && row.sensitivity === "high" && (
                              <small className="city-map-sensitivity">
                                {tr("Historically sensitive")}
                              </small>
                            )}
                          </button>
                        );
                      }))}
                {!ownList &&
                  !roads.loading &&
                  !reports.loading &&
                  !(panel === "reports"
                    ? selectedReports.length
                    : selectedRoads.length) && (
                    <div className="city-map-empty">
                      <svg
                        width="30"
                        height="30"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.3"
                        aria-hidden="true"
                      >
                        <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" />
                        <circle cx="12" cy="10" r="2.5" />
                      </svg>
                      <h3>{tr("Nothing in this view yet")}</h3>
                      <p>
                        {tr(
                          query || condition !== "all"
                            ? "Try another search or show all conditions."
                            : panel === "reports"
                              ? "Community reports will appear here as people share updates."
                              : "Roads will appear here when the city road catalog is added.",
                        )}
                      </p>
                      {query || condition !== "all" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setQuery("");
                            setCondition("all");
                          }}
                        >
                          {tr("Clear filters")}
                        </button>
                      ) : (
                        <Link href="/complaints/new">
                          {tr("Share a local update")} →
                        </Link>
                      )}
                    </div>
                  )}
              </div>
              <details className="city-map-help">
                <summary>{tr("How are conditions determined?")}</summary>
                <p>
                  {tr(
                    "Road updates expire after 4 hours. Open complaints keep a road marked bad until work is confirmed; a confirmed repair shows as good for 24 hours.",
                  )}
                </p>
                <p>
                  {tr(
                    "Predictions use a separate model trained on synthetic hourly scenarios. Rainfall is entered by you, not a live weather reading.",
                  )}
                </p>
                <p>
                  {tr(
                    "The 60-minute forecast learns from simulated history for Airport Road and Mirpur Road. Other roads show insufficient history.",
                  )}
                </p>
                <p>
                  {tr(
                    "Highlighted roads follow OpenStreetMap geometry. Conditions apply to the selected corridor.",
                  )}
                </p>
                <p>
                  {tr(
                    "Traffic & water compares three sources: citizens' reports from the last 4 hours, a synthetic history for the current hour, and a prediction for now from the open-source Open-Meteo weather API and that history.",
                  )}
                </p>
              </details>
            </aside>
          </div>
          <footer className="city-map-board-footer">
            <div className="map-legend">
              {complaintMode ? (
                <>
                  {scale.data?.ranges.map((range, level) => (
                    <span
                      key={range.min}
                      style={{ color: complaintColor(level) }}
                    >
                      ● <b>{rangeText(range, number)}</b>
                    </span>
                  ))}
                  <span style={{ color: NO_COUNT_COLOR }}>
                    ● <b>{tr("No data")}</b>
                  </span>
                  <span>{tr("reports per road")}</span>
                </>
              ) : forecastMode ? (
                <>
                  <span className="bad">{tr("● High")}</span>
                  <span className="road-moderate">{tr("● Moderate")}</span>
                  <span className="good">{tr("● Low")}</span>
                  <span>● {tr("Insufficient history")}</span>
                </>
              ) : statusMode ? (
                statusSource === "community" ? (
                  <>
                    <span className="bad">{tr("● Reported")}</span>
                    <span className="good">{tr("● Reported clear")}</span>
                    <span>{tr("● Stale or no recent report")}</span>
                  </>
                ) : (
                  <>
                    <span className="bad">{tr("● High")}</span>
                    <span className="road-moderate">{tr("● Moderate")}</span>
                    <span className="good">{tr("● Low")}</span>
                    <span>{tr("● No data")}</span>
                  </>
                )
              ) : predictionMode ? (
                <>
                  <span className="bad">{tr("● High ≥65%")}</span>
                  <span className="road-moderate">{tr("● Moderate ≥35%")}</span>
                  <span className="good">{tr("● Low <35%")}</span>
                  <span>{tr("● No prediction")}</span>
                </>
              ) : (
                <>
                  <span className="bad">{tr("● Bad")}</span>
                  <span className="good">{tr("● Good")}</span>
                  <span>{tr("● Unknown")}</span>
                </>
              )}
            </div>
            <span className="road-provider-credit">
              {mapProvider === "google"
                ? "Google Maps"
                : "Leaflet · OpenStreetMap"}{" "}
              ·{" "}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
              >
                {tr("Road shapes: © OpenStreetMap")}
              </a>
            </span>
          </footer>
        </section>
      </div>
    </main>
  );
}
