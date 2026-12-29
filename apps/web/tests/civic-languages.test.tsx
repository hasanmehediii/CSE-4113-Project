import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { act, StrictMode, type ComponentType } from "react";
import { JSDOM } from "jsdom";
import type { Root } from "react-dom/client";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";

let dom: JSDOM;
let root: Root | undefined;
let createRoot: typeof import("react-dom/client").createRoot;
let Providers: typeof import("../src/components/Providers").Providers;
let Navbar: typeof import("../src/components/Navbar").default;
let CityMap: typeof import("../src/components/CityMap").default;
let DhakaWeather: typeof import("../src/components/map/DhakaWeather").default;
let AdminDashboard: typeof import("../src/components/AdminDashboard").default;
let WorkerDashboard: typeof import("../src/components/WorkerDashboard").default;
let LandingHero: typeof import("../src/components/LandingHero").default;
let AuthForm: typeof import("../src/components/AuthForm").default;
let RecoveryPage: typeof import("../src/app/recover/page").default;
let AccountPage: typeof import("../src/app/account/page").default;
let changePreference: typeof import("../src/lib/preferences").changePreference;
let signedIn = true;
let mapFixtures = false;
let lineFixtures = false;
let authMutation: { path: string; body: Record<string, unknown> } | null = null;
let workspace: typeof import("../src/components/ComplaintWorkspace");
let userRole = "citizen";
let workerQueueRequests: URL[] = [];
let adminMutation: {
  path: string;
  method: string;
  body: Record<string, unknown>;
} | null = null;
let adminError = "";
let emptyAdmin = false;
let application: null | { status: string; review_note: string } = null;
let submittedReport: Record<string, unknown> | null = null;
let uploads: string[] = [];
let voiceUpload: Record<string, unknown> = {};
let predictionQuery = "";
let roadStatusWeather = "live";
// Issue #21 fixtures: how many seconds until the community report expires, and report counts per road.
let reportExpiresIn = 3 * 3600;
let roadFields: Record<string, unknown>[] = [{}, {}];
let forecastQueries: URLSearchParams[] = [];
let forecastDown = false;
let predictionFailures = 0;
// Scripted /map/predictions responses, used in order before the default success body.
let predictionScript: ((url: URL) => Response)[] = [];
let destination = "";
const originalFetch = globalThis.fetch;

const router = {
  back() {},
  forward() {},
  refresh() {},
  push(path: string) {
    destination = path;
  },
  replace(path: string) {
    destination = path;
  },
  prefetch() {},
  bfcacheId: "test",
};

before(async () => {
  dom = new JSDOM(
    "<!doctype html><html lang='en' data-theme='light'><body><div id='root'></div></body></html>",
    { url: "http://localhost:3000", pretendToBeVisual: true },
  );
  const window = dom.window;
  Object.defineProperty(window.SVGSVGElement.prototype, "createSVGRect", {
    configurable: true,
    value: () => ({}),
  });
  window.scrollTo = () => {};
  Object.assign(globalThis, {
    window,
    self: window,
    document: window.document,
    localStorage: window.localStorage,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    HTMLSelectElement: window.HTMLSelectElement,
    HTMLTextAreaElement: window.HTMLTextAreaElement,
    Element: window.Element,
    Node: window.Node,
    SVGElement: window.SVGElement,
    Event: window.Event,
    File: window.File,
    Image: window.Image,
    FormData: window.FormData,
    getComputedStyle: window.getComputedStyle,
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, "navigator", {
    value: window.navigator,
    configurable: true,
  });
  const matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false;
    },
  });
  window.matchMedia = matchMedia;
  Object.assign(globalThis, { matchMedia });
  // Leaflet needs a measurable viewport; JSDOM has no CSS layout engine.
  for (const [property, size] of [
    ["clientWidth", 800],
    ["offsetWidth", 800],
    ["clientHeight", 345],
    ["offsetHeight", 345],
  ] as const) {
    Object.defineProperty(window.HTMLElement.prototype, property, {
      configurable: true,
      get() {
        return this.classList.contains("report-map-canvas") ||
          this.classList.contains("live-road-map")
          ? size
          : 0;
      },
    });
  }
  const originalRect = window.HTMLElement.prototype.getBoundingClientRect;
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    return this.classList.contains("report-map-canvas") ||
      this.classList.contains("live-road-map")
      ? {
          x: 0,
          y: 0,
          top: 0,
          left: 0,
          right: 800,
          bottom: 345,
          width: 800,
          height: 345,
          toJSON() {},
        }
      : originalRect.call(this);
  };
  globalThis.fetch = async (input, options) => {
    const url = new URL(String(input));
    const path = url.pathname;
    if (path.endsWith("/map/road-status")) {
      const expires = Math.floor(Date.now() / 1000) + reportExpiresIn;
      const community = (status: string, reports = 0) => ({
        status,
        reports,
        clear_reports: status === "clear" ? 1 : 0,
        last_report_at: expires - 3600,
        expires_at: status === "reported" ? expires : null,
      });
      const weather = roadStatusWeather === "live";
      return new Response(
        JSON.stringify({
          generated_at: new Date().toISOString(),
          sources: {
            community: { window_hours: 4 },
            historical: {
              at: "2026-07-13T18:00:00+06:00",
              season: "monsoon",
              day_type: "workday",
              hour: 18,
              notice: "Simulated",
              data_source: "synthetic",
            },
            weather: weather
              ? {
                  status: "live",
                  fetched_at: new Date().toISOString(),
                  city: {
                    temperature_c: 28.6,
                    weather_code: 63,
                    rain_mm_1h: 6,
                    rain_mm_3h: 18.5,
                    observed_at: "2026-07-13T18:00",
                  },
                }
              : {
                  status: "unavailable",
                  fetched_at: null,
                  message:
                    "Live rainfall from Open-Meteo is not available right now.",
                },
          },
          avoid_now: [
            {
              road_id: "bad-road",
              reasons: weather
                ? ["reported_traffic", "likely_waterlogging"]
                : ["reported_traffic"],
            },
          ],
          roads: [
            {
              road_id: "bad-road",
              community: {
                traffic: community("reported", 2),
                waterlogging: community("none"),
              },
              historical: {
                traffic: { probability: 0.88, level: "high" },
                waterlogging: { probability: 0.12, level: "moderate" },
              },
              weather: weather
                ? {
                    rain_mm_1h: 6,
                    rain_mm_3h: 18.5,
                    observed_at: "2026-07-13T18:00",
                    rain_band: "heavy",
                    traffic: { probability: 0.55, level: "moderate" },
                    waterlogging: { probability: 0.95, level: "high" },
                  }
                : null,
            },
            {
              road_id: "good-road",
              community: {
                traffic: community("clear"),
                waterlogging: community("none"),
              },
              historical: {
                traffic: { probability: 0.2, level: "low" },
                waterlogging: { probability: 0, level: "low" },
              },
              weather: weather
                ? {
                    rain_mm_1h: 0,
                    rain_mm_3h: 0,
                    observed_at: "2026-07-13T18:00",
                    rain_band: "none",
                    traffic: { probability: 0.1, level: "low" },
                    waterlogging: { probability: 0.02, level: "low" },
                  }
                : null,
            },
          ],
        }),
      );
    }
    if (path.endsWith("/map/complaint-scale")) {
      return Response.json({
        ranges: [
          { min: 0, max: 0 },
          { min: 1, max: 2 },
          { min: 3, max: 5 },
          { min: 6, max: null },
        ],
      });
    }
    if (
      path.endsWith("/map/predictions") &&
      url.searchParams.get("mode") === "forecast"
    ) {
      forecastQueries.push(url.searchParams);
      if (forecastDown)
        return Response.json(
          {
            detail:
              "Road prediction service is not reachable. Start the ML service, then try again.",
          },
          { status: 503 },
        );
      const issued = new Date(url.searchParams.get("at") || Date.now());
      const late = issued.getUTCHours() >= 10 && issued.getUTCHours() < 18; // 16:00 to midnight in Dhaka
      return Response.json({
        issued_at: issued.toISOString(),
        target_at: new Date(issued.getTime() + 3600_000).toISOString(),
        data_source: "synthetic",
        model_version: "road-forecast-test",
        evaluation: {
          train_period: [
            "2024-01-01T04:00:00+06:00",
            "2024-12-31T23:00:00+06:00",
          ],
          test_period: [
            "2025-01-01T00:00:00+06:00",
            "2025-12-31T23:00:00+06:00",
          ],
          training_samples: 43900,
          test_samples: 43800,
          hazards: {
            traffic: { brier: 0.1542, baseline_brier: 0.1648 },
            waterlogging: { brier: 0.0216, baseline_brier: 0.0418 },
          },
        },
        inputs: { roads_with_reports: 1, weather: "live" },
        roads: [
          {
            road_id: "bad-road",
            status: "ok",
            observations: {
              traffic: {
                status: "reported",
                last_report_at: Math.floor(Date.now() / 1000) - 600,
              },
            },
            traffic: late
              ? { probability: 0.72, level: "high" }
              : { probability: 0.05, level: "low" },
            waterlogging: { probability: 0.12, level: "moderate" },
          },
          {
            road_id: "good-road",
            status: "insufficient_history",
            observations: {},
            traffic: { probability: null, level: "unknown" },
            waterlogging: { probability: null, level: "unknown" },
          },
        ],
      });
    }
    if (path.endsWith("/map/predictions")) {
      predictionQuery = url.search;
      if (predictionFailures > 0) {
        predictionFailures -= 1;
        return new Response(
          JSON.stringify({
            detail:
              "Road prediction service is not reachable. Start the ML service, then try again.",
          }),
          { status: 503 },
        );
      }
      const scripted = predictionScript.shift();
      if (scripted) return scripted(url);
      return new Response(
        JSON.stringify({
          at: url.searchParams.get("at"),
          rainfall_mm: Number(url.searchParams.get("rainfall_mm")),
          forecast_horizon_min: Number(
            url.searchParams.get("forecast_horizon_min") || 60,
          ),
          timezone: "Asia/Dhaka",
          data_source: "synthetic",
          model_version: "test-road-risk-v1",
          roads: [
            {
              road_id: "bad-road",
              waterlogging_probability: 0.8,
              traffic_probability: 0.2,
              risk: "high",
            },
            {
              road_id: "good-road",
              waterlogging_probability: 0.1,
              traffic_probability: 0.7,
              risk: "high",
            },
          ],
        }),
      );
    }
    if (path.endsWith("/auth/me") && !signedIn)
      return new Response(
        JSON.stringify({ detail: "Authentication required" }),
        { status: 401 },
      );
    if (
      (path.endsWith("/auth/login") ||
        path.endsWith("/auth/register") ||
        path.endsWith("/auth/recover")) &&
      options?.method === "POST"
    ) {
      authMutation = { path, body: JSON.parse(String(options.body)) };
      return new Response(
        JSON.stringify(
          path.endsWith("/login")
            ? {
                id: "resident",
                name: "Resident Alpha",
                role: "citizen",
                email_verified: true,
              }
            : {
                message:
                  "If eligible, an email will be sent. Check your inbox.",
              },
        ),
        { status: path.endsWith("/login") ? 200 : 202 },
      );
    }
    if (
      path.includes("/admin/") &&
      options?.method &&
      options.method !== "GET"
    ) {
      adminMutation = {
        path,
        method: options.method,
        body: JSON.parse(String(options.body)),
      };
      return new Response(
        JSON.stringify(adminError ? { detail: adminError } : {}),
        { status: adminError ? 409 : 200 },
      );
    }
    if (path.endsWith("/media/voice") && options?.method === "POST") {
      uploads.push(`voice?${url.searchParams}`);
      return new Response(
        JSON.stringify({
          url: "/media/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webm",
          transcript: "Water is standing knee deep near the school gate",
          language: "en",
          transcription_error: null,
          ...voiceUpload,
        }),
        { status: 201 },
      );
    }
    if (path.endsWith("/media") && options?.method === "POST") {
      uploads.push("photo");
      return new Response(
        JSON.stringify({
          url: `/media/${String(uploads.length).padStart(32, "b")}.jpg`,
        }),
        { status: 201 },
      );
    }
    if (path.endsWith("/complaints") && options?.method === "POST") {
      submittedReport = JSON.parse(String(options.body));
      return new Response(JSON.stringify({ id: "created-report" }), {
        status: 201,
      });
    }
    if (
      userRole === "worker" &&
      (path.endsWith("/workers/assignments") || url.searchParams.has("ranked"))
    ) {
      workerQueueRequests.push(url);
      const standard = {
        id: "routine",
        title: "Routine drain inspection",
        description: "The drain is slow.",
        address: "Airport Road",
        author_name: "Resident Alpha",
        status: "assigned",
        kind: "complaint",
        category_code: "blocked_drain",
        created_at: 1792058400,
        likes: 0,
        dislikes: 0,
      };
      const emergency = {
        ...standard,
        id: "urgent",
        title: "Flooding near the bus stop",
        urgency: {
          band: "emergency",
          score: 125,
          source: "rules",
          reasons: [
            { code: "recent_road_reporters", count: 8, minutes: 30 },
            { code: "other_open_incidents", count: 2 },
          ],
        },
      };
      const rows = [emergency, { ...standard, under_review: true }];
      return Response.json(
        path.endsWith("/workers/assignments")
          ? rows.map((complaint) => ({
              id: complaint.id,
              status: "active",
              complaint,
            }))
          : rows,
      );
    }
    const body = path.endsWith("/auth/me")
      ? {
          id: "resident",
          name: "Resident Alpha",
          role: userRole,
          email_verified: true,
        }
      : path.endsWith("/auth/csrf")
        ? { csrf_token: "test-csrf" }
        : path.endsWith("/auth/sessions")
          ? [
              {
                id: "session-1",
                current: true,
                created_at: 1792058400,
                last_seen_at: 1792058400,
                expires_at: 1792058400,
              },
            ]
          : path.endsWith("/admin/worker-availability-alert")
            ? {
                alert_active: false,
                reason: "coverage_available",
                evaluated_at: 1797218100,
                timezone: "Asia/Dhaka",
                window_start_hour: 6,
                window_end_hour: 20,
                within_operating_hours: true,
                backlog_count: 1,
                demand_threshold: 3,
                demand_window_minutes: 120,
                min_unavailable_minutes: 60,
                high_demand: false,
                approved_worker_count: 2,
                explicitly_unavailable_count: 0,
                all_workers_unavailable: false,
                workers: [],
              }
            : path.endsWith("/admin/analytics")
              ? {
                  by_status: emptyAdmin ? {} : { assigned: 2, resolved: 1 },
                  by_category: emptyAdmin ? {} : { blocked_drain: 3 },
                  by_area: emptyAdmin
                    ? []
                    : [{ area: "Original area name", total: 3, resolved: 1 }],
                  leaders: emptyAdmin
                    ? []
                    : [
                        {
                          id: "leader",
                          name: "Original leader name",
                          points: 12,
                        },
                      ],
                  users: 10,
                  workers: 2,
                  unmapped_reports: 1,
                }
              : path.endsWith("/admin/users")
                ? emptyAdmin
                  ? []
                  : [
                      {
                        id: "account",
                        name: "Original account name",
                        email: "account@example.com",
                        phone: null,
                        role: url.searchParams.get("role") || "citizen",
                        is_active: true,
                        points: 12,
                      },
                    ]
                : path.endsWith("/admin/worker-applications")
                  ? [
                      {
                        user_id: "applicant",
                        name: "Original applicant name",
                        email: "applicant@example.com",
                        has_nid_number: true,
                        nid_image_url:
                          "https://example.com/private-identity.jpg",
                      },
                    ]
                  : path.endsWith("/admin/moderation")
                    ? [
                        {
                          id: "case",
                          complaint_id: "report",
                          subject_name: "Original subject name",
                          kind: "false_complaint",
                          evidence: [
                            {
                              image_url: "https://example.com/evidence.jpg",
                              comment: "Original evidence comment",
                            },
                          ],
                        },
                        {
                          id: "worker-case",
                          complaint_id: "report",
                          subject_name: "Original worker name",
                          kind: "worker_dispute",
                          evidence: [
                            {
                              image_url: "https://example.com/evidence.jpg",
                              comment: "",
                            },
                          ],
                        },
                        {
                          id: "disliked-case",
                          complaint_id: "report",
                          subject_name: "Disliked subject name",
                          kind: "disliked_report",
                          evidence: [],
                          votes: {
                            likes: 1,
                            dislikes: 5,
                            worker_confirmations: 0,
                          },
                        },
                      ]
                    : path.endsWith("/map/roads") && mapFixtures
                      ? [
                          {
                            id: "bad-road",
                            name: "Dhanmondi Road 12",
                            condition: "bad",
                            open_complaints: 2,
                            historical_reports_90d: 4,
                            sensitivity: "high",
                            latitude: 23.75,
                            longitude: 90.37,
                            ...(lineFixtures
                              ? {
                                  path: [
                                    [23.75, 90.37],
                                    [23.76, 90.38],
                                  ],
                                  paths: [
                                    [
                                      [23.75, 90.37],
                                      [23.755, 90.375],
                                    ],
                                    [
                                      [23.757, 90.377],
                                      [23.76, 90.38],
                                    ],
                                  ],
                                  segment_from: "South junction",
                                  segment_to: "North junction",
                                }
                              : {}),
                            ...roadFields[0],
                          },
                          {
                            id: "good-road",
                            name: "Mirpur 10",
                            condition: "good",
                            open_complaints: 0,
                            historical_reports_90d: 1,
                            sensitivity: "normal",
                            latitude: 23.81,
                            longitude: 90.36,
                            ...roadFields[1],
                          },
                        ]
                      : path.endsWith("/complaints") && mapFixtures
                        ? [
                            {
                              id: "bad-report",
                              title: "Drain overflowing",
                              description: "Drain overflowing this morning",
                              address: "Dhanmondi Road 12",
                              kind: "complaint",
                              condition: "bad",
                              status: "assigned",
                              category_code: "blocked_drain",
                              latitude: 23.75,
                              longitude: 90.37,
                            },
                            {
                              id: "good-report",
                              title: "Road is clear",
                              description: "No standing water here today",
                              address: "Mirpur 10",
                              kind: "road_update",
                              condition: "good",
                              status: "open",
                              category_code: "road_flooding",
                              latitude: 23.81,
                              longitude: 90.36,
                            },
                            {
                              id: "false-report",
                              title: "False report",
                              description: "This report has been disproven",
                              address: "Dhanmondi",
                              kind: "complaint",
                              condition: "bad",
                              status: "false",
                              category_code: "blocked_drain",
                              latitude: 23.75,
                              longitude: 90.37,
                            },
                          ]
                        : path.endsWith("/areas") && userRole === "admin"
                          ? [{ id: "area", name: "Original area name" }]
                          : path.endsWith("/map/roads") && userRole === "admin"
                            ? [
                                {
                                  id: "road",
                                  name: "Original road name",
                                  condition: "bad",
                                  open_complaints: 3,
                                  latitude: 23.77,
                                  longitude: 90.39,
                                },
                              ]
                            : path.endsWith("/categories")
                              ? [
                                  {
                                    code: "blocked_drain",
                                    label: "Blocked drain",
                                    base_priority: 75,
                                  },
                                ]
                              : path.endsWith("/me/points")
                                ? {
                                    balance: 2,
                                    total: 1,
                                    entries: [
                                      {
                                        id: "entry",
                                        delta: 1,
                                        reason: "complaint",
                                      },
                                    ],
                                  }
                                : path.endsWith("/workers/application")
                                  ? application
                                  : path.endsWith("/complaints") &&
                                      (url.searchParams.has("q") ||
                                        path.endsWith("/me/complaints"))
                                    ? [
                                        {
                                          id: "report",
                                          title: "My original report title",
                                          description:
                                            "My original report description",
                                          address: "My written street address",
                                          author_name: "Resident Alpha",
                                          category_code: "blocked_drain",
                                          kind: "complaint",
                                          status: "assigned",
                                          created_at: 1792058400,
                                          likes: 2,
                                          dislikes: 1,
                                        },
                                      ]
                                    : [];
    return new Response(
      JSON.stringify(
        path.endsWith("/me/complaints") && url.searchParams.has("include_total")
          ? { items: body, total: 1 }
          : body,
      ),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  ({ createRoot } = await import("react-dom/client"));
  ({ Providers } = await import("../src/components/Providers"));
  ({ default: Navbar } = await import("../src/components/Navbar"));
  ({ default: CityMap } = await import("../src/components/CityMap"));
  ({ default: DhakaWeather } = await import(
    "../src/components/map/DhakaWeather"
  ));
  ({ default: AdminDashboard } = await import(
    "../src/components/AdminDashboard"
  ));
  ({ default: WorkerDashboard } = await import(
    "../src/components/WorkerDashboard"
  ));
  ({ default: LandingHero } = await import("../src/components/LandingHero"));
  ({ default: AuthForm } = await import("../src/components/AuthForm"));
  ({ default: RecoveryPage } = await import("../src/app/recover/page"));
  ({ default: AccountPage } = await import("../src/app/account/page"));
  ({ changePreference } = await import("../src/lib/preferences"));
  workspace = await import("../src/components/ComplaintWorkspace");
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  root = undefined;
  application = null;
  submittedReport = null;
  uploads = [];
  voiceUpload = {};
  predictionQuery = "";
  predictionFailures = 0;
  roadStatusWeather = "live";
  reportExpiresIn = 3 * 3600;
  roadFields = [{}, {}];
  forecastQueries = [];
  forecastDown = false;
  predictionScript = [];
  destination = "";
  userRole = "citizen";
  workerQueueRequests = [];
  adminMutation = null;
  adminError = "";
  emptyAdmin = false;
  signedIn = true;
  mapFixtures = false;
  lineFixtures = false;
  authMutation = null;
  Reflect.deleteProperty(navigator, "geolocation");
  Reflect.deleteProperty(navigator, "mediaDevices");
  changePreference("language", "en");
  changePreference("theme", "light");
  localStorage.clear();
});
after(() => {
  globalThis.fetch = originalFetch;
  dom.window.close();
});

async function mount(Page: ComponentType) {
  try {
    await act(async () => {
      root = createRoot(document.getElementById("root")!);
      root.render(
        <AppRouterContext.Provider value={router}>
          <Providers>
            <Navbar />
            <Page />
          </Providers>
        </AppRouterContext.Provider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    if (Page === CityMap) {
      // Leaflet is loaded asynchronously; wait for the control instead of assuming a cold import finishes in 50ms.
      for (
        let attempt = 0;
        attempt < 100 && !document.querySelector(".leaflet-control-zoom-in");
        attempt++
      ) {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 30));
        });
      }
    }
  } catch (error) {
    if (error instanceof AggregateError)
      throw new Error(error.errors.map((cause) => String(cause)).join("\n"));
    throw error;
  }
}
async function toggle() {
  const button = document.querySelector<HTMLButtonElement>(".language-toggle");
  assert.ok(button);
  await act(async () => {
    button.click();
  });
}
function content() {
  return document.getElementById("main")!.textContent!;
}
function capturedAuthRequest() {
  return authMutation;
}

test("worker queues keep the emergency first and translate its reason and numerals", async () => {
  userRole = "worker";
  await mount(WorkerDashboard);
  const cards = () => document.querySelectorAll(".civic-grid .civic-card");
  assert.equal(cards().length, 2);
  assert.ok(cards()[0].classList.contains("civic-card-emergency"));
  assert.equal(
    cards()[0].querySelector(".civic-badge-emergency")?.textContent,
    "Emergency",
  );
  assert.equal(
    cards()[0].querySelector("li")?.textContent,
    "8 people reported problems on this road in the last 30 minutes.",
  );
  assert.equal(
    cards()[0].querySelectorAll("li")[1]?.textContent,
    "Other open incidents counted toward urgency: 2.",
  );
  assert.equal(cards()[1].querySelector(".civic-badge-emergency"), null);
  assert.match(cards()[1].textContent ?? "", /Under review/);
  assert.equal(workerQueueRequests[0].searchParams.get("status"), "active");
  await toggle();
  await act(async () => {
    changePreference("theme", "dark");
  });
  assert.equal(document.documentElement.dataset.theme, "dark");
  assert.equal(
    cards()[0].querySelector(".civic-badge-emergency")?.textContent,
    "জরুরি",
  );
  assert.match(cards()[1].textContent ?? "", /পর্যালোচনাধীন/);
  assert.equal(
    cards()[0].querySelector("li")?.textContent,
    "গত ৩০ মিনিটে এই রাস্তায় ৮ জন সমস্যা জানিয়েছেন।",
  );
  assert.equal(
    cards()[0].querySelectorAll("li")[1]?.textContent,
    "জরুরিতা নির্ধারণে আরও ২টি অমীমাংসিত ঘটনা গণনা করা হয়েছে।",
  );
  const rankedTab = [
    ...document.querySelectorAll<HTMLButtonElement>(".civic-tabs button"),
  ].find((button) => button.textContent === "অগ্রাধিকার অনুযায়ী");
  assert.ok(rankedTab);
  await act(async () => {
    rankedTab.click();
  });
  await act(async () => {});
  assert.ok(
    workerQueueRequests.some(
      (url) => url.searchParams.get("ranked") === "true",
    ),
  );
  assert.ok(cards()[0].classList.contains("civic-card-emergency"));
});

test("map controls switch EN -> Bangla -> EN through the navbar", async () => {
  await mount(CityMap);
  assert.ok(content().includes("Know your road. Help your city."));
  await toggle();
  assert.equal(document.documentElement.lang, "bn");
  assert.ok(content().includes("আপনার পথের খবর রাখুন। শহরের পাশে থাকুন।"));
  assert.ok(content().includes("সব রাস্তা"));
  assert.ok(content().includes("রাস্তার অবস্থা"));
  assert.ok(!content().includes("Latest community reports"));
  assert.equal(
    document.querySelector(".leaflet-control-zoom-in")?.getAttribute("title"),
    "বড় করে দেখুন",
  );
  assert.ok(
    document
      .querySelector(".leaflet-control-attribution")
      ?.textContent?.includes("অবদানকারী"),
  );
  await toggle();
  assert.ok(content().includes("Latest community reports"));
});

test("complaint search categories and status options follow the toggle while keeping API values", async () => {
  await mount(workspace.ReportList);
  await toggle();
  assert.ok(content().includes("আপনার এলাকার কথা পৌঁছে যাক।"));
  assert.ok(
    document
      .querySelector('option[value="blocked_drain"]')
      ?.textContent?.includes("নর্দমায় বাধা"),
  );
  assert.ok(
    document
      .querySelector('option[value="awaiting_confirmation"]')
      ?.textContent?.includes("যাচাইয়ের অপেক্ষায়"),
  );
  assert.ok(document.querySelector('input[aria-label="অভিযোগ খুঁজুন"]'));
  assert.ok(content().includes("পৃষ্ঠা ১"));
  assert.ok(content().includes("দায়িত্ব দেওয়া হয়েছে"));
  assert.ok(content().includes("My original report title"));
  assert.ok(content().includes("My original report description"));
});

function field<T extends HTMLElement = HTMLInputElement>(selector: string) {
  return document.querySelector<T>(selector)!;
}
function coordinate(name: string) {
  return document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
}
/** Defines a browser API missing from JSDOM for one test. */
function provide(
  t: { after(fn: () => void): void },
  target: object,
  name: string,
  value: PropertyDescriptor,
) {
  const original = Object.getOwnPropertyDescriptor(target, name);
  Object.defineProperty(target, name, { configurable: true, ...value });
  t.after(() => {
    if (original) Object.defineProperty(target, name, original);
    else Reflect.deleteProperty(target, name);
  });
}
async function typeInto(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
) {
  const prototype =
    element instanceof dom.window.HTMLTextAreaElement
      ? dom.window.HTMLTextAreaElement.prototype
      : dom.window.HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(
      element,
      value,
    );
    element.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}
async function settle(ms = 30) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}
/** A device GPS that answers every request with the given fix. */
function fakeGps(latitude = 23.77, longitude = 90.39) {
  const requests: PositionCallback[] = [];
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition(success: PositionCallback) {
        requests.push(success);
        setTimeout(
          () =>
            success({ coords: { latitude, longitude } } as GeolocationPosition),
          0,
        );
      },
    },
  });
  return requests;
}
async function fillReport() {
  await typeInto(
    field('input[name="title"]'),
    "Water overflowing near the school",
  );
  await typeInto(field('input[name="address"]'), "Dhanmondi Road 12");
  await typeInto(
    field<HTMLTextAreaElement>('textarea[name="description"]'),
    "The drain has been overflowing since this morning.",
  );
  const category = field<HTMLSelectElement>('select[name="category_code"]');
  await act(async () => {
    category.value = "blocked_drain";
    category.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  });
}
async function publish() {
  await act(async () => {
    field<HTMLFormElement>(".report-composer").dispatchEvent(
      new dom.window.Event("submit", { bubbles: true, cancelable: true }),
    );
  });
  await settle();
}

test("new report fields and required-field feedback translate without losing a draft; there is no file picker or image link", async () => {
  await mount(workspace.NewReport);
  const input = field('input[name="title"]');
  await typeInto(input, "My own report text");
  await toggle();
  assert.equal(input.value, "My own report text");
  assert.ok(content().includes("ছোট একটি তথ্য। প্রয়োজনীয় পরিবর্তন।"));
  assert.ok(content().includes("লিখতে না চাইলে বলুন"));
  assert.ok(content().includes("ভয়েস নোট রেকর্ড করুন"));
  assert.ok(content().includes("এখনই ছবি তুলুন"));
  // Old photos cannot be chosen: no gallery/file input and no image links.
  assert.equal(
    document.querySelector('.report-composer input[type="file"]'),
    null,
  );
  assert.equal(document.querySelector('textarea[name="images"]'), null);
  const description = field<HTMLTextAreaElement>(
    'textarea[name="description"]',
  );
  await act(async () => {
    description.checkValidity();
  });
  assert.equal(description.validationMessage, "এই ঘরটি পূরণ করুন।");
  await toggle();
  assert.equal(input.value, "My own report text");
  await act(async () => {
    description.checkValidity();
  });
  assert.equal(description.validationMessage, "Please fill out this field.");
});

test("reports use only the device GPS: no map picking or manual coordinates, and the fix survives a language switch", async () => {
  fakeGps();
  await mount(workspace.NewReport);
  await settle();
  assert.ok(content().includes("Current location captured"));
  assert.equal(document.querySelector('input[name="latitude"]'), null);
  assert.equal(document.querySelector(".report-coordinates"), null);
  assert.equal(document.querySelector(".report-map-centre"), null);
  const marker = document.querySelector<HTMLElement>(".report-map-marker");
  assert.ok(marker);
  const canvas = field(".report-map-canvas");
  const before = marker.style.transform;
  await act(async () => {
    canvas.dispatchEvent(
      new dom.window.MouseEvent("click", {
        bubbles: true,
        clientX: 470,
        clientY: 200,
      }),
    );
  });
  await settle();
  assert.equal(
    document.querySelector<HTMLElement>(".report-map-marker")!.style.transform,
    before,
  );
  await toggle();
  assert.ok(content().includes("আপনার বর্তমান অবস্থান"));
  assert.ok(content().includes("বর্তমান অবস্থান নেওয়া হয়েছে"));
  assert.equal(
    field(".report-map-canvas").getAttribute("aria-label"),
    "মানচিত্রে আপনার বর্তমান অবস্থান",
  );
});

test("publishing requires the current GPS location and sends it with the report details", async () => {
  await mount(workspace.NewReport);
  await fillReport();
  await publish();
  assert.equal(submittedReport, null);
  assert.ok(
    content().includes(
      "Allow location access and tap “Use my current location”.",
    ),
  );
  assert.equal(
    document.activeElement,
    document.querySelector(".report-location"),
  );
  fakeGps(23.751234, 90.375678);
  await act(async () => {
    field<HTMLButtonElement>(".report-locate").click();
  });
  await settle();
  await publish();
  assert.deepEqual(submittedReport, {
    kind: "complaint",
    title: "Water overflowing near the school",
    description: "The drain has been overflowing since this morning.",
    address: "Dhanmondi Road 12",
    category_code: "blocked_drain",
    road_id: null,
    latitude: 23.751234,
    longitude: 90.375678,
    condition: "bad",
    images: [],
  });
  assert.equal(destination, "/complaints/created-report");
});

test("the full composer preserves a separate-incident choice and evidence through a language switch", async (t) => {
  const fallback = globalThis.fetch;
  t.mock.method(
    globalThis,
    "fetch",
    async (url: RequestInfo | URL, options?: RequestInit) => {
      if (String(url).includes("/complaints/similar"))
        return new Response(
          JSON.stringify([
            {
              id: "first-nearby",
              title: "First nearby blockage",
              incident_reporter_count: 2,
            },
            {
              id: "second-nearby",
              title: "Different nearby blockage",
              incident_reporter_count: 3,
            },
          ]),
        );
      return fallback(url, options);
    },
  );
  fakeGps();
  await mount(workspace.NewReport);
  await typeInto(field('input[name="title"]'), "A genuinely separate blockage");
  await typeInto(
    field('input[name="address"]'),
    "A different drain near the junction",
  );
  await typeInto(
    field<HTMLTextAreaElement>('textarea[name="description"]'),
    "This separate problem needs its own work assignment.",
  );
  const category = field<HTMLSelectElement>('select[name="category_code"]');
  await act(async () => {
    category.value = "blocked_drain";
    category.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  });
  await settle();
  const choices = field<HTMLSelectElement>('select[name="incident_id"]');
  assert.equal(choices.required, true);
  const separate = field('input[name="separate_incident"]');
  await act(async () => {
    separate.click();
  });
  await toggle();
  assert.equal(separate.checked, true);
  assert.equal(category.value, "blocked_drain");
  assert.equal(
    field('input[name="title"]').value,
    "A genuinely separate blockage",
  );
  assert.ok(content().includes("আলাদা ঘটনা হিসেবে রাখুন"));
  await publish();
  assert.equal(
    (submittedReport as Record<string, unknown> | null)?.separate_incident,
    true,
  );
  assert.equal(
    (submittedReport as Record<string, unknown> | null)?.incident_id,
    undefined,
  );
});

test("locations outside Dhaka are rejected and the report waits for a valid GPS fix", async () => {
  const pending: PositionCallback[] = [];
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition(success: PositionCallback) {
        pending.push(success);
      },
    },
  });
  await mount(workspace.NewReport); // Asks for the location on open.
  assert.equal(pending.length, 1);
  assert.equal(field<HTMLButtonElement>(".report-locate").disabled, true); // One request at a time.
  await act(async () => {
    pending[0]({
      coords: { latitude: 22.5, longitude: 91.8 },
    } as GeolocationPosition);
  });
  assert.ok(
    content().includes(
      "Report locations must be within the Dhaka service area.",
    ),
  );
  await fillReport();
  await publish();
  assert.equal(submittedReport, null);
  await act(async () => {
    field<HTMLButtonElement>(".report-locate").click();
  });
  await act(async () => {
    pending[1]({
      coords: { latitude: 23.8, longitude: 90.4 },
    } as GeolocationPosition);
  });
  await publish();
  assert.equal(
    (submittedReport as Record<string, unknown> | null)?.latitude,
    23.8,
  );
});

/** A browser microphone that records one WebM chunk. */
function fakeMicrophone() {
  const stopped: string[] = [];
  class FakeRecorder {
    static isTypeSupported(type: string) {
      return type === "audio/webm;codecs=opus";
    }
    state = "inactive";
    mimeType: string;
    stream: { getTracks(): { stop(): void }[] };
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    constructor(
      stream: FakeRecorder["stream"],
      options?: { mimeType?: string },
    ) {
      this.stream = stream;
      this.mimeType = options?.mimeType ?? "audio/webm";
    }
    start() {
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
      this.ondataavailable?.({
        data: new dom.window.Blob(["\x1a\x45\xdf\xa3voice"], {
          type: this.mimeType,
        }),
      });
      this.onstop?.();
    }
  }
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      async getUserMedia(constraints: MediaStreamConstraints) {
        return {
          getTracks: () => [
            {
              stop: () =>
                stopped.push(constraints.audio ? "microphone" : "camera"),
            },
          ],
        };
      },
    },
  });
  return { Recorder: FakeRecorder, stopped };
}

test("a voice note is transcribed into the title and description and attached to the report", async (t) => {
  const { Recorder, stopped } = fakeMicrophone();
  provide(t, globalThis, "MediaRecorder", { value: Recorder });
  provide(t, globalThis, "Blob", { value: dom.window.Blob });
  t.mock.method(URL, "createObjectURL", () => "blob:voice-preview");
  t.mock.method(URL, "revokeObjectURL", () => undefined);
  fakeGps();
  // Next.js runs effects twice in development (Strict Mode); the recording must survive that.
  await mount(function StrictNewReport() {
    return (
      <StrictMode>
        <workspace.NewReport />
      </StrictMode>
    );
  });
  await act(async () => {
    field<HTMLButtonElement>(".voice-note-start").click();
  });
  await settle();
  assert.ok(
    content().includes("Recording… speak clearly in Bangla or English."),
  );
  await act(async () => {
    field<HTMLButtonElement>(".voice-note-stop").click();
  });
  await settle(60);
  assert.deepEqual(uploads, ["voice?language=en"]);
  assert.deepEqual(stopped, ["microphone"]);
  assert.equal(
    field<HTMLTextAreaElement>('textarea[name="description"]').value,
    "Water is standing knee deep near the school gate",
  );
  assert.equal(
    field('input[name="title"]').value,
    "Water is standing knee deep near the school gate",
  );
  assert.equal(
    field<HTMLAudioElement>(".voice-note-preview").getAttribute("src"),
    "blob:voice-preview",
  );
  assert.ok(content().includes("Your words were added to the description."));
  await typeInto(field('input[name="address"]'), "Dhanmondi Road 12");
  const category = field<HTMLSelectElement>('select[name="category_code"]');
  await act(async () => {
    category.value = "blocked_drain";
    category.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  });
  await publish();
  assert.equal(
    submittedReport?.voice_note,
    "/media/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webm",
  );
  assert.equal(
    submittedReport?.description,
    "Water is standing knee deep near the school gate",
  );
});

test("without a transcript the recording still lets the report go through with no typed description", async (t) => {
  const { Recorder } = fakeMicrophone();
  provide(t, globalThis, "MediaRecorder", { value: Recorder });
  provide(t, globalThis, "Blob", { value: dom.window.Blob });
  t.mock.method(URL, "createObjectURL", () => "blob:voice-preview");
  t.mock.method(URL, "revokeObjectURL", () => undefined);
  voiceUpload = {
    transcript: null,
    transcription_error:
      "Voice-to-text is unavailable right now. Your recording is attached; type a short description instead.",
  };
  fakeGps();
  await mount(workspace.NewReport);
  await toggle();
  await act(async () => {
    field<HTMLButtonElement>(".voice-note-start").click();
  });
  await settle();
  await act(async () => {
    field<HTMLButtonElement>(".voice-note-stop").click();
  });
  await settle(60);
  assert.deepEqual(uploads, ["voice?language=bn"]);
  assert.ok(
    content().includes("এই মুহূর্তে কথা থেকে লেখা তৈরি করা যাচ্ছে না।"),
  );
  const description = field<HTMLTextAreaElement>(
    'textarea[name="description"]',
  );
  assert.equal(description.required, false);
  await typeInto(field('input[name="title"]'), "Blocked drain");
  await typeInto(field('input[name="address"]'), "Dhanmondi Road 12");
  const category = field<HTMLSelectElement>('select[name="category_code"]');
  await act(async () => {
    category.value = "blocked_drain";
    category.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  });
  await publish();
  assert.equal(submittedReport?.description, "");
  assert.equal(
    submittedReport?.voice_note,
    "/media/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webm",
  );
});

test("photos come only from the live camera, carry the GPS fix and are uploaded with the report", async (t) => {
  const { stopped } = fakeMicrophone();
  provide(t, globalThis, "Blob", { value: dom.window.Blob });
  t.mock.method(URL, "createObjectURL", () => "blob:photo-preview");
  t.mock.method(URL, "revokeObjectURL", () => undefined);
  const video = dom.window.HTMLVideoElement.prototype;
  provide(t, video, "videoWidth", { get: () => 1920 });
  provide(t, video, "videoHeight", { get: () => 1080 });
  provide(t, video, "play", { value: async () => undefined });
  const canvas = dom.window.HTMLCanvasElement.prototype;
  const drawn: number[][] = [];
  provide(t, canvas, "getContext", {
    value: () => ({
      drawImage: (
        _: unknown,
        x: number,
        y: number,
        width: number,
        height: number,
      ) => drawn.push([x, y, width, height]),
    }),
  });
  provide(t, canvas, "toBlob", {
    value: (callback: BlobCallback) =>
      callback(
        new dom.window.Blob(["\xff\xd8\xffjpeg"], { type: "image/jpeg" }),
      ),
  });
  fakeGps(23.7601, 90.3802);
  await mount(workspace.NewReport);
  await act(async () => {
    field<HTMLButtonElement>(".camera-open").click();
  });
  await settle();
  assert.ok(document.querySelector("video.camera-preview"));
  await act(async () => {
    field<HTMLButtonElement>(".camera-shutter").click();
  });
  await settle(60);
  assert.deepEqual(drawn, [[0, 0, 1600, 900]]); // Downscaled to at most 1600 px.
  assert.deepEqual(stopped, ["camera"]); // The camera is released after the shot.
  assert.equal(document.querySelectorAll(".report-photo-list img").length, 1);
  assert.ok(
    field(".report-photo-list small").textContent!.includes("23.7601, 90.3802"),
  );
  await fillReport();
  await publish();
  assert.deepEqual(uploads, ["photo"]);
  assert.deepEqual(submittedReport?.images, [
    "/media/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb1.jpg",
  ]);
  assert.equal(submittedReport?.latitude, 23.7601);
  assert.equal(submittedReport?.longitude, 90.3802);
});

test("worker application form translates its labels and approval guidance", async () => {
  await mount(workspace.WorkerApply);
  await toggle();
  assert.ok(content().includes("সুন্দর এলাকার জন্য কাজ করুন।"));
  assert.ok(content().includes("এনআইডি নম্বর"));
  assert.ok(content().includes("অনুমোদনের জন্য জমা দিন"));
  assert.ok(!content().includes("Submit for approval"));
});

test("pending application status translates while preserving the mayor's written note", async () => {
  application = {
    status: "pending",
    review_note: "An independently written review note",
  };
  await mount(workspace.WorkerApply);
  await toggle();
  assert.ok(content().includes("আবেদনের অবস্থা: অপেক্ষমাণ"));
  assert.ok(content().includes("An independently written review note"));
});

test("community headings, point counts and ledger reasons follow the toggle", async () => {
  await mount(workspace.CommunityPage);
  await toggle();
  assert.ok(content().includes("ঢাকার জন্য আপনার অবদান।"));
  assert.ok(content().includes("অবদানের পয়েন্ট"));
  assert.ok(content().includes("২"));
  assert.ok(content().includes("অভিযোগ"));
  await toggle();
  assert.ok(content().includes("Community points"));
});

async function adminTab(text: string) {
  const button = [
    ...document.querySelectorAll<HTMLButtonElement>(".admin-tabs button"),
  ].find((button) => button.textContent === text);
  assert.ok(button, `Missing admin tab: ${text}`);
  await act(async () => {
    button.click();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}
async function submitForm(form: HTMLFormElement) {
  await act(async () => {
    form.dispatchEvent(
      new dom.window.Event("submit", { bubbles: true, cancelable: true }),
    );
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

test("admin overview translates all tabs, chart labels, counts and accessible meter labels", async () => {
  userRole = "admin";
  await mount(AdminDashboard);
  assert.ok(content().includes("A clearer picture. Better decisions."));
  await toggle();
  assert.ok(content().includes("পরিষ্কার চিত্র। সঠিক সিদ্ধান্ত।"));
  assert.deepEqual(
    [...document.querySelectorAll(".admin-tabs button")].map(
      (button) => button.textContent,
    ),
    [
      "সারসংক্ষেপ",
      "অভিযোগ ও তথ্য",
      "ব্যবহারকারী",
      "সেবাকর্মী",
      "আবেদন",
      "অভিযোগ পর্যালোচনা",
      "রাস্তা",
    ],
  );
  assert.deepEqual(
    [...document.querySelectorAll(".civic-stats strong")].map(
      (element) => element.textContent,
    ),
    ["৩", "১", "১০", "২"],
  );
  assert.ok(content().includes("অবস্থা অনুযায়ী অভিযোগ"));
  assert.ok(content().includes("ধরন অনুযায়ী অভিযোগ"));
  assert.ok(content().includes("১২ পয়েন্ট"));
  assert.ok(content().includes("Original area name"));
  assert.ok(content().includes("Original leader name"));
  const meter = document.querySelector<HTMLMeterElement>(
    'meter[aria-label="নর্দমায় বাধা: ৩"]',
  )!;
  assert.ok(meter);
  assert.equal(meter.value, 3);
  await toggle();
  assert.equal(document.querySelector(".civic-stats strong")?.textContent, "3");
  assert.ok(content().includes("Community point leaders"));
});

test("admin report, user and worker searches translate without changing written content or roles", async () => {
  userRole = "admin";
  await mount(AdminDashboard);
  await toggle();
  await adminTab("অভিযোগ ও তথ্য");
  assert.ok(
    document.querySelector('input[aria-label="সব অভিযোগ ও তথ্য খুঁজুন"]'),
  );
  assert.ok(content().includes("My original report title"));
  assert.ok(content().includes("পৃষ্ঠা ১"));
  await adminTab("ব্যবহারকারী");
  assert.ok(document.querySelector('input[aria-label="অ্যাকাউন্ট খুঁজুন"]'));
  assert.ok(content().includes("নাগরিক"));
  assert.ok(content().includes("সক্রিয়"));
  assert.ok(content().includes("১২ পয়েন্ট"));
  const action =
    document.querySelector<HTMLButtonElement>(".admin-user-action")!;
  assert.equal(action.textContent, "ব্লক করুন");
  assert.equal(action.getAttribute("aria-expanded"), "false");
  assert.equal(document.querySelector('input[name="reason"]'), null);
  await act(async () => {
    action.click();
  });
  assert.equal(action.getAttribute("aria-expanded"), "true");
  assert.ok(content().includes("অ্যাকাউন্ট ব্লক করুন ও সব সেশন বাতিল করুন"));
  const reason = coordinate("reason");
  reason.value = "My independently written reason";
  await toggle();
  assert.equal(reason.value, "My independently written reason");
  assert.ok(content().includes("Original account name"));
  assert.ok(content().includes("account@example.com"));
  await submitForm(reason.form!);
  assert.deepEqual(adminMutation, {
    path: "/api/v1/admin/users/account/block",
    method: "PATCH",
    body: { blocked: true, reason: "My independently written reason" },
  });
  assert.equal(action.getAttribute("aria-expanded"), "false");
  await adminTab("Workers");
  await toggle();
  assert.ok(
    document
      .querySelector(".admin-user-meta")
      ?.textContent?.includes("সেবাকর্মী"),
  );
});

test("worker approval forms translate, preserve drafts and send the original decision values", async () => {
  userRole = "admin";
  await mount(AdminDashboard);
  await adminTab("Applications");
  const note = document.querySelector<HTMLTextAreaElement>(
    'textarea[name="note"]',
  )!;
  const decision = document.querySelector<HTMLSelectElement>(
    'select[name="decision"]',
  )!;
  note.value = "My independently written review";
  decision.value = "reject";
  await toggle();
  assert.equal(note.value, "My independently written review");
  assert.equal(decision.value, "reject");
  assert.equal(
    decision.selectedOptions[0].textContent,
    "আবেদন প্রত্যাখ্যান করুন",
  );
  assert.ok(content().includes("ব্যক্তিগত পরিচয়পত্র দেখুন"));
  assert.ok(content().includes("সিদ্ধান্ত সংরক্ষণ করুন"));
  assert.ok(content().includes("Original applicant name"));
  await submitForm(note.form!);
  assert.deepEqual(adminMutation, {
    path: "/api/v1/admin/worker-applications/applicant/review",
    method: "POST",
    body: { approve: false, note: "My independently written review" },
  });
});

test("moderation translates case types, evidence actions and server errors while preserving evidence", async () => {
  userRole = "admin";
  adminError = "Case has already been reviewed";
  await mount(AdminDashboard);
  await toggle();
  await adminTab("অভিযোগ পর্যালোচনা");
  assert.ok(content().includes("মিথ্যা অভিযোগ"));
  assert.ok(content().includes("সেবাকর্মীর কাজে আপত্তি"));
  assert.ok(content().includes("মূল অভিযোগ খুলুন"));
  assert.ok(content().includes("ছবি দেখুন"));
  assert.ok(content().includes("ছবির প্রমাণ"));
  assert.ok(content().includes("Original evidence comment"));
  const form = document.querySelector<HTMLFormElement>(
    ".civic-card .civic-form",
  )!;
  form.querySelector<HTMLTextAreaElement>('textarea[name="note"]')!.value =
    "My written moderation note";
  form.querySelector<HTMLSelectElement>('select[name="status"]')!.value =
    "dismissed";
  await submitForm(form);
  assert.deepEqual(adminMutation?.body, {
    status: "dismissed",
    note: "My written moderation note",
    block_user: false,
  });
  assert.ok(
    document
      .querySelector('[role="alert"]')
      ?.textContent?.includes("অভিযোগটি আগেই পর্যালোচনা করা হয়েছে"),
  );
  await toggle();
  assert.ok(
    document
      .querySelector('[role="alert"]')
      ?.textContent?.includes("Case has already been reviewed"),
  );
  // A disliked report can be accepted and its reporter blocked from the same form.
  assert.ok(
    content().includes("Disliked report") &&
      content().includes("Community votes: 5 dislikes"),
    content(),
  );
  const disliked = document.querySelectorAll<HTMLFormElement>(
    ".civic-card .civic-form",
  )[2];
  disliked.querySelector<HTMLTextAreaElement>('textarea[name="note"]')!.value =
    "Five residents and a site check";
  disliked.querySelector<HTMLInputElement>(
    'input[name="block_user"]',
  )!.checked = true;
  await submitForm(disliked);
  assert.deepEqual(adminMutation?.body, {
    status: "actioned",
    note: "Five residents and a site check",
    block_user: true,
  });
});

test("road catalog translates forms and validation without changing names, IDs or coordinates", async () => {
  userRole = "admin";
  await mount(AdminDashboard);
  await toggle();
  await adminTab("রাস্তা");
  assert.ok(content().includes("নতুন এলাকা যোগ করুন"));
  assert.ok(content().includes("রাস্তার তালিকা"));
  assert.ok(content().includes("খারাপ · ৩ অমীমাংসিত"));
  assert.ok(content().includes("Original road name"));
  const form = [
    ...document.querySelectorAll<HTMLFormElement>(".civic-card.civic-form"),
  ][1];
  const name = form.querySelector<HTMLInputElement>('input[name="name"]')!;
  await act(async () => {
    name.checkValidity();
  });
  assert.equal(name.validationMessage, "এই ঘরটি পূরণ করুন।");
  await act(async () => {
    name.value = "Independently named road";
    name.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  form.querySelector<HTMLSelectElement>('select[name="area_id"]')!.value =
    "area";
  form.querySelector<HTMLInputElement>('input[name="latitude"]')!.value =
    "23.770123";
  form.querySelector<HTMLInputElement>('input[name="longitude"]')!.value =
    "90.390456";
  await toggle();
  assert.equal(name.value, "Independently named road");
  await submitForm(form);
  assert.deepEqual(adminMutation?.body, {
    name: "Independently named road",
    area_id: "area",
    latitude: 23.770123,
    longitude: 90.390456,
  });
});

test("empty admin analytics and search results follow the Bangla toggle", async () => {
  userRole = "admin";
  emptyAdmin = true;
  await mount(AdminDashboard);
  await toggle();
  assert.ok(content().includes("এখনো কোনো তথ্য জমা পড়েনি।"));
  assert.ok(content().includes("অবদান এখানে দেখা যাবে।"));
  await adminTab("ব্যবহারকারী");
  assert.ok(content().includes("এই অনুসন্ধানে এখনো কোনো তথ্য পাওয়া যায়নি।"));
});

test("landing hero renders 3D artwork, preserves action links across theme, and localizes its description", async () => {
  await mount(LandingHero);
  const illustration = document.querySelector<HTMLImageElement>(
    ".hero-illustration-image",
  );
  assert.ok(illustration);
  assert.ok(
    illustration.src.includes(encodeURIComponent("/dubsibhai-3d-hero.png")),
  );
  assert.match(illustration.alt, /3D translucent water shield pin/);
  await act(async () => {
    document.querySelector<HTMLButtonElement>(".theme-toggle")!.click();
  });
  assert.equal(document.documentElement.dataset.theme, "dark");
  assert.equal(
    document
      .querySelector<HTMLAnchorElement>(".hero-primary-action")
      ?.getAttribute("href"),
    "/complaints/new",
  );
  assert.equal(
    document
      .querySelector<HTMLAnchorElement>(".hero-map-action")
      ?.getAttribute("href"),
    "/#dhaka-map",
  );
  await toggle();
  assert.ok(
    document
      .querySelector(".landing-hero")
      ?.textContent?.includes("সুন্দর ঢাকা।"),
  );
  assert.equal(
    document.querySelector(".hero-illustration-image"),
    illustration,
  );
  assert.match(illustration.alt, /ত্রিমাত্রিক প্রতীকী দৃশ্য/);
});

test("navbar menu, language and theme controls remain functional with keyboard dismissal", async () => {
  await mount(workspace.CommunityPage);
  const navbar = document.querySelector(".site-header nav")!;
  assert.equal(document.querySelectorAll("nav").length, 1);
  assert.equal(navbar.querySelector('a[href="/#dhaka-map"]'), null);
  assert.equal(
    navbar.querySelector('.nav-links a[href="/map"]')?.textContent,
    "Live map",
  );
  assert.equal(
    navbar.querySelector('.nav-links a[href="/community"]')?.textContent,
    "My contributions",
  );
  assert.equal(
    navbar.querySelector('.nav-links a[href="/docs"]')?.textContent,
    "Docs",
  );
  const menu = document.querySelector<HTMLButtonElement>(".menu-toggle")!;
  const navigation = document.getElementById("mobile-nav")!;
  assert.ok(navbar.contains(navigation));
  assert.equal(
    navigation.querySelector('a[href="/workers/apply"]')?.textContent,
    "Become a worker",
  );
  assert.equal(navigation.hidden, true);
  await act(async () => {
    menu.click();
  });
  assert.equal(menu.getAttribute("aria-expanded"), "true");
  assert.equal(navigation.hidden, false);
  await toggle();
  assert.equal(
    navigation.querySelector('a[href="/map"]')?.textContent,
    "সরাসরি মানচিত্র",
  );
  assert.equal(
    navigation.querySelector('a[href="/docs"]')?.textContent,
    "প্রকল্প পরিচিতি",
  );
  await act(async () => {
    document.dispatchEvent(
      new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
  });
  assert.equal(menu.getAttribute("aria-expanded"), "false");
  assert.equal(navigation.hidden, true);
  assert.equal(document.activeElement, menu);
  await act(async () => {
    document.querySelector<HTMLButtonElement>(".theme-toggle")!.click();
  });
  assert.equal(document.documentElement.dataset.theme, "dark");
});

test("map filters and search cover roads and reports, preserving markers and selection across languages", async () => {
  mapFixtures = true;
  await mount(CityMap);
  assert.deepEqual(
    [...document.querySelectorAll(".city-map-stats strong")].map(
      (element) => element.textContent,
    ),
    ["2", "1", "1", "2"],
  );
  assert.equal(document.querySelectorAll(".city-map-report").length, 2);
  assert.ok(!content().includes("False report"));
  const markers = [...document.querySelectorAll("path.leaflet-interactive")];
  assert.equal(markers.length, 4);
  const mapContainer = document.querySelector(".live-road-map");
  await toggle();
  assert.equal(document.querySelector(".live-road-map"), mapContainer);
  assert.deepEqual(
    [...document.querySelectorAll("path.leaflet-interactive")],
    markers,
  );
  assert.ok(document.querySelector('input[aria-label="মানচিত্রে খুঁজুন"]'));
  assert.deepEqual(
    [...document.querySelectorAll(".city-map-stats strong")].map(
      (element) => element.textContent,
    ),
    ["২", "১", "১", "২"],
  );
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".city-map-filters button")[1]
      .click();
  });
  assert.equal(document.querySelectorAll(".city-map-report").length, 1);
  assert.ok(content().includes("Drain overflowing"));
  await toggle();
  assert.equal(
    document
      .querySelectorAll(".city-map-filters button")[1]
      .getAttribute("aria-pressed"),
    "true",
  );
  const search = document.querySelector<HTMLInputElement>(
    ".city-map-search input",
  )!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      dom.window.HTMLInputElement.prototype,
      "value",
    )!.set!.call(search, "Mirpur");
    search.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  assert.equal(document.querySelectorAll(".city-map-report").length, 0);
  await toggle();
  assert.equal(search.value, "Mirpur");
  assert.ok(content().includes("অন্য কিছু খুঁজুন অথবা সব অবস্থা দেখুন।"));
  await act(async () => {
    document
      .querySelector<HTMLButtonElement>(".city-map-empty button")!
      .click();
  });
  assert.equal(search.value, "");
  assert.equal(document.querySelectorAll(".city-map-report").length, 2);
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".city-map-panel-tabs button")[1]
      .click();
  });
  assert.equal(document.querySelectorAll(".city-map-road").length, 2);
  assert.ok(content().includes("Dhanmondi Road 12"));
  await act(async () => {
    document.querySelector<HTMLButtonElement>(".city-map-road")!.click();
  });
  assert.equal(
    document.querySelector(".city-map-road")?.getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    document
      .querySelectorAll(".city-map-panel-tabs button")[1]
      .getAttribute("aria-pressed"),
    "true",
  );
});

test("road search persists across live map layer panels with localized clear and empty states", async () => {
  mapFixtures = true;
  await mount(CityMap);
  const search = document.querySelector<HTMLInputElement>(
    ".city-map-search input",
  )!;
  assert.equal(document.querySelector(".city-map-search-clear"), null);

  await act(async () => {
    Object.getOwnPropertyDescriptor(
      dom.window.HTMLInputElement.prototype,
      "value",
    )!.set!.call(search, "dhanmondi");
    search.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  const clearBtn = document.querySelector<HTMLButtonElement>(
    ".city-map-search-clear",
  );
  assert.ok(clearBtn);
  assert.equal(clearBtn.getAttribute("aria-label"), "Clear search");

  const layerTabs = [
    ...document.querySelectorAll<HTMLButtonElement>(".road-mode-tabs button"),
  ];
  // Traffic & water (index 3)
  await openLayer(3, ".road-avoid");
  assert.equal(search.value, "dhanmondi");
  assert.equal(
    document.querySelectorAll(".road-status-list .city-map-road").length,
    1,
  );
  assert.ok(content().includes("Dhanmondi Road 12"));
  await act(async () => {
    document
      .querySelector<HTMLButtonElement>(".road-status-list .city-map-road")!
      .click();
  });
  assert.equal(
    document
      .querySelector(".road-status-list .city-map-road")
      ?.getAttribute("aria-pressed"),
    "true",
  );

  // Search with no matches across status, complaints, and forecast layers
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      dom.window.HTMLInputElement.prototype,
      "value",
    )!.set!.call(search, "no-such-road");
    search.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  assert.equal(
    document.querySelectorAll(".road-status-list .city-map-road").length,
    0,
  );
  assert.ok(content().includes("No roads match your search."));
  assert.ok(content().includes("No matching roads to avoid right now."));
  assert.ok(!content().includes("No main road needs avoiding right now."));

  // Complaint counts (index 4)
  await act(async () => {
    layerTabs[4].click();
  });
  assert.equal(search.value, "no-such-road");
  assert.ok(content().includes("No roads match your search."));

  // Next 60 minutes (index 5)
  await act(async () => {
    layerTabs[5].click();
  });
  assert.equal(search.value, "no-such-road");
  assert.ok(content().includes("No roads match your search."));

  // Switch to Bangla and verify localized clear + empty state
  await toggle();
  assert.equal(
    document
      .querySelector(".city-map-search-clear")
      ?.getAttribute("aria-label"),
    "খোঁজ মুছুন",
  );
  assert.ok(content().includes("আপনার খোঁজের সাথে কোনো রাস্তা মেলেনি।"));
  await act(async () => {
    document
      .querySelector<HTMLButtonElement>(".road-search-empty button")!
      .click();
  });
  assert.equal(search.value, "");
  assert.equal(document.querySelector(".city-map-search-clear"), null);
  assert.equal(
    document.querySelectorAll(".road-status-list .city-map-road").length,
    2,
  );
});

test("selecting a map road preserves the draft across languages and submits its road ID", async () => {
  mapFixtures = true;
  await mount(CityMap);
  await act(async () => {
    document
      .querySelector<SVGElement>("path.leaflet-interactive")!
      .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  });
  const editor = document.querySelector(".road-selection");
  assert.ok(editor);
  assert.ok(editor.textContent!.includes("Dhanmondi Road 12"));
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".road-condition-options button")[1]
      .click();
  });
  const description = editor.querySelector<HTMLTextAreaElement>("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      dom.window.HTMLTextAreaElement.prototype,
      "value",
    )!.set!.call(description, "This road is passable near the bus stop.");
    description.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  await toggle();
  assert.equal(description.value, "This road is passable near the bus stop.");
  assert.ok(editor.textContent!.includes("রাস্তার তথ্য দিন"));
  await act(async () => {
    editor
      .querySelector("form")!
      .dispatchEvent(
        new dom.window.Event("submit", { bubbles: true, cancelable: true }),
      );
  });
  assert.equal(submittedReport?.road_id, "bad-road");
  assert.equal(submittedReport?.kind, "road_update");
  assert.equal(submittedReport?.condition, "good");
  assert.ok(editor.querySelector('a[href="/complaints/created-report"]'));
});

test("separate road sections have no connecting line and both select the same report corridor", async () => {
  mapFixtures = true;
  lineFixtures = true;
  await mount(CityMap);
  const target = [
    ...document.querySelectorAll<SVGElement>("path.leaflet-interactive"),
  ].find((path) => path.getAttribute("stroke-width") === "22");
  assert.ok(target);
  assert.equal(
    target.getAttribute("d")?.match(/M/g)?.length,
    2,
    "each disconnected section starts its own SVG subpath",
  );
  await act(async () => {
    target.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  });
  const editor = document.querySelector(".road-selection")!;
  assert.ok(editor.textContent!.includes("South junction → North junction"));
  await act(async () => {
    editor
      .querySelectorAll<HTMLButtonElement>(".road-form-tabs button")[1]
      .click();
  });
  assert.ok(
    editor
      .querySelector('button[type="submit"]')!
      .textContent!.includes("Submit complaint"),
  );
  assert.equal(editor.querySelector(".road-condition-options"), null);
});

test("predictions use Dhaka time, switch hazard probabilities, and hide stale scenario colors", async () => {
  mapFixtures = true;
  await mount(CityMap);
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".road-mode-tabs button")[2]
      .click();
  });
  assert.ok(content().includes("SYNTHETIC MODEL · DEMO"));
  assert.ok(
    [...document.querySelectorAll(".road-risk-value")].every(
      (element) => element.textContent === "—",
    ),
  );
  await act(async () => {
    document
      .querySelector(".road-prediction-panel form")!
      .dispatchEvent(
        new dom.window.Event("submit", { bubbles: true, cancelable: true }),
      );
  });
  const parameters = new URLSearchParams(predictionQuery);
  assert.ok(parameters.get("at")?.endsWith("+06:00"));
  assert.equal(parameters.get("forecast_horizon_min"), "60");
  assert.deepEqual(
    [...document.querySelectorAll(".road-risk-value")].map(
      (element) => element.textContent,
    ),
    ["80%", "10%"],
  );
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(
        ".road-prediction-panel .road-form-tabs button",
      )[1]
      .click();
  });
  assert.deepEqual(
    [...document.querySelectorAll(".road-risk-value")].map(
      (element) => element.textContent,
    ),
    ["20%", "70%"],
  );
  const rain = document.querySelector<HTMLInputElement>(
    '.road-prediction-panel input[type="number"]',
  )!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      dom.window.HTMLInputElement.prototype,
      "value",
    )!.set!.call(rain, "35");
    rain.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  assert.ok(content().includes("Inputs changed. Run the prediction again"));
  assert.ok(
    [...document.querySelectorAll(".road-risk-value")].every(
      (element) => element.textContent === "—",
    ),
  );
  const horizon = document.querySelector<HTMLSelectElement>(
    ".road-prediction-panel select",
  )!;
  await act(async () => {
    horizon.value = "120";
    horizon.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  });
  await act(async () => {
    document
      .querySelector(".road-prediction-panel form")!
      .dispatchEvent(
        new dom.window.Event("submit", { bubbles: true, cancelable: true }),
      );
  });
  assert.equal(
    new URLSearchParams(predictionQuery).get("forecast_horizon_min"),
    "120",
  );
});

function predictionBody(url: URL, changes: Record<string, unknown> = {}) {
  return new Response(
    JSON.stringify({
      at: url.searchParams.get("at"),
      rainfall_mm: Number(url.searchParams.get("rainfall_mm")),
      timezone: "Asia/Dhaka",
      data_source: "synthetic",
      model_version: "legacy-road-risk",
      roads: [
        {
          road_id: "bad-road",
          waterlogging_probability: 0.8,
          traffic_probability: 0.2,
          risk: "high",
        },
        {
          road_id: "good-road",
          waterlogging_probability: 0.1,
          traffic_probability: 0.7,
          risk: "high",
        },
      ],
      ...changes,
    }),
  );
}
async function openPredictions() {
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".road-mode-tabs button")[2]
      .click();
  });
}
async function submitPrediction() {
  await act(async () => {
    document
      .querySelector(".road-prediction-panel form")!
      .dispatchEvent(
        new dom.window.Event("submit", { bubbles: true, cancelable: true }),
      );
  });
}
async function retryPrediction() {
  await act(async () => {
    document
      .querySelector<HTMLButtonElement>(
        ".road-prediction-panel .road-form-error button.road-retry",
      )!
      .click();
  });
}
const riskValues = () =>
  [...document.querySelectorAll(".road-risk-value")].map(
    (element) => element.textContent,
  );

test("an incomplete prediction response shows Retry instead of crashing the map (issue #6)", async () => {
  mapFixtures = true;
  predictionScript = [
    () => new Response(JSON.stringify({ data_source: "synthetic", roads: [] })),
  ];
  await mount(CityMap);
  await openPredictions();
  await submitPrediction();
  const alert = document.querySelector(
    ".road-prediction-panel .road-form-error",
  )!;
  assert.ok(
    alert.textContent!.includes(
      "The ML service returned an invalid prediction response.",
    ),
  );
  assert.ok(riskValues().every((value) => value === "—"));
  await retryPrediction();
  assert.equal(
    document.querySelector(".road-prediction-panel .road-form-error"),
    null,
  );
  assert.deepEqual(riskValues(), ["80%", "10%"]);
});

test("prediction failures explain the problem and next step in Bangla (issue #5)", async () => {
  mapFixtures = true;
  predictionFailures = 1;
  predictionScript = [
    () =>
      new Response(
        JSON.stringify({
          detail:
            "Road prediction unavailable. Road-risk model unavailable: road-risk.joblib is incompatible: Artifact mapping does not match the current map catalog.",
        }),
        { status: 503 },
      ),
  ];
  await mount(CityMap);
  await toggle();
  await openPredictions();
  await submitPrediction();
  let alert = document.querySelector(
    ".road-prediction-panel .road-form-error",
  )!;
  assert.ok(alert.textContent!.includes("এমএল সেবা চালু করে আবার চেষ্টা করুন"));
  assert.ok(
    !/[A-Za-z]/.test(alert.querySelector("p")!.textContent!),
    "the visible message is fully Bangla",
  );
  assert.equal(
    alert.querySelector("button.road-retry")!.textContent,
    "আবার চেষ্টা করুন",
  );
  await retryPrediction();
  alert = document.querySelector(".road-prediction-panel .road-form-error")!;
  assert.ok(
    alert
      .querySelector("p")!
      .textContent!.includes("রাস্তার ঝুঁকির মডেল লোড না থাকায়"),
  );
  assert.equal(
    alert.querySelector("summary")!.textContent,
    "কারিগরি বিস্তারিত",
  );
  assert.ok(
    alert
      .querySelector("code")!
      .textContent!.includes("road-risk.joblib is incompatible"),
  );
  await retryPrediction();
  assert.equal(
    document.querySelector(".road-prediction-panel .road-form-error"),
    null,
  );
  assert.deepEqual(riskValues(), ["৮০%", "১০%"]);
});

test("30 and 120 minute results stay visible even when the response omits the horizon (issue #12)", async () => {
  mapFixtures = true;
  predictionScript = [
    (url) => predictionBody(url),
    (url) => predictionBody(url),
  ];
  await mount(CityMap);
  await openPredictions();
  const horizon = document.querySelector<HTMLSelectElement>(
    ".road-prediction-panel select",
  )!;
  for (const minutes of ["30", "120"]) {
    await act(async () => {
      horizon.value = minutes;
      horizon.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    });
    await submitPrediction();
    assert.equal(
      new URLSearchParams(predictionQuery).get("forecast_horizon_min"),
      minutes,
    );
    assert.ok(
      !content().includes("Inputs changed. Run the prediction again"),
      `${minutes}-minute result is not hidden`,
    );
    assert.deepEqual(riskValues(), ["80%", "10%"]);
  }
  predictionScript = [
    () =>
      new Response(
        JSON.stringify({
          detail:
            "The loaded road-risk model supports only the 60-minute horizon. Choose 60 minutes, or retrain the model with the supplied dataset.",
        }),
        { status: 422 },
      ),
  ];
  await act(async () => {
    horizon.value = "30";
    horizon.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  });
  await submitPrediction();
  assert.ok(
    document
      .querySelector(".road-prediction-panel .road-form-error")!
      .textContent!.includes("supports only the 60-minute horizon"),
  );
});

test("a failed prediction explains the cause and Retry reruns the same scenario", async () => {
  mapFixtures = true;
  predictionFailures = 1;
  await mount(CityMap);
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".road-mode-tabs button")[2]
      .click();
  });
  await act(async () => {
    document
      .querySelector(".road-prediction-panel form")!
      .dispatchEvent(
        new dom.window.Event("submit", { bubbles: true, cancelable: true }),
      );
  });
  const alert = document.querySelector(
    ".road-prediction-panel .road-form-error",
  )!;
  assert.ok(alert.textContent!.includes("not reachable. Start the ML service"));
  assert.ok(
    [...document.querySelectorAll(".road-risk-value")].every(
      (element) => element.textContent === "—",
    ),
  );
  const failedQuery = predictionQuery;
  predictionQuery = "";
  await act(async () => {
    alert.querySelector<HTMLButtonElement>("button.road-retry")!.click();
  });
  assert.equal(predictionQuery, failedQuery);
  assert.equal(
    document.querySelector(".road-prediction-panel .road-form-error"),
    null,
  );
  assert.deepEqual(
    [...document.querySelectorAll(".road-risk-value")].map(
      (element) => element.textContent,
    ),
    ["80%", "10%"],
  );
});

test("scenario rainfall is explained as user input, not weather-widget data, in both languages", async () => {
  mapFixtures = true;
  await mount(CityMap);
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".road-mode-tabs button")[2]
      .click();
  });
  const rain = document.querySelector<HTMLInputElement>(
    '.road-prediction-panel input[type="number"]',
  )!;
  const help = document.getElementById(rain.getAttribute("aria-describedby")!)!;
  assert.ok(
    help.textContent!.includes("not taken from the Dhaka weather widget"),
  );
  await toggle();
  assert.ok(help.textContent!.includes("ঢাকার আবহাওয়া উইজেট"));
});

test("the weather widget says road-risk predictions do not use its reading", async () => {
  await mount(DhakaWeather);
  const text = () => document.getElementById("root")!.textContent!;
  assert.ok(
    text().includes(
      "Road-risk predictions on the map use the rainfall amount you enter, not this reading.",
    ),
  );
  await toggle();
  assert.ok(text().includes("আপনার দেওয়া বৃষ্টির পরিমাণ ব্যবহার হয়"));
});

test("the base map switcher restyles the street tiles and remembers the choice", async () => {
  mapFixtures = true;
  await mount(CityMap);
  const switcher = document.querySelector(
    ".live-road-map-frame .base-map-switcher",
  )!;
  const buttons = [...switcher.querySelectorAll("button")];
  assert.deepEqual(
    buttons.map((button) => button.textContent),
    ["Auto", "Streets", "Light", "Dark"],
  );
  assert.equal(
    switcher.querySelector('[aria-pressed="true"]')!.textContent,
    "Auto",
  );
  const tileLayer = async (name: string) => {
    for (
      let attempt = 0;
      attempt < 100 &&
      !document.querySelector(`.live-road-map .base-map-${name}`);
      attempt++
    ) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
    }
    return document.querySelector(`.live-road-map .base-map-${name}`);
  };
  assert.ok(
    await tileLayer("streets"),
    "auto uses the street map in light mode",
  );
  await act(async () => {
    buttons[3].click();
  });
  const layer = await tileLayer("dark");
  assert.ok(layer);
  assert.ok(
    !layer!.classList.contains("base-map-streets"),
    "one style at a time",
  );
  assert.equal(
    document.querySelectorAll(
      ".live-road-map .leaflet-tile-pane > .leaflet-layer",
    ).length,
    1,
    "one base layer, restyled in place",
  );
  assert.equal(localStorage.getItem("dubsi-map-base"), "dark");
  assert.ok(
    document
      .querySelector(".leaflet-control-attribution")!
      .textContent!.includes("OpenStreetMap contributors"),
  );
  await toggle();
  assert.equal(
    switcher.querySelector('[aria-pressed="true"]')!.textContent,
    "গাঢ়",
  );
  assert.ok(
    document
      .querySelector(".leaflet-control-attribution")!
      .textContent!.includes("অবদানকারী"),
  );
});

test("traffic & water compares community, historical and Open-Meteo sources", async () => {
  mapFixtures = true;
  await mount(CityMap);
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".road-mode-tabs button")[3]
      .click();
  });
  for (
    let attempt = 0;
    attempt < 50 && !document.querySelector(".road-status-badge");
    attempt++
  ) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  }
  const badges = () =>
    [...document.querySelectorAll(".road-status-list .road-status-badge")].map(
      (element) => element.textContent,
    );
  const sources = () => [
    ...document.querySelectorAll<HTMLButtonElement>(
      ".road-status-sources button",
    ),
  ];
  const hazards = () => [
    ...document.querySelectorAll<HTMLButtonElement>(
      ".road-status-panel > .road-form-tabs:not(.road-status-sources) button",
    ),
  ];
  assert.deepEqual(
    sources().map((button) => button.textContent),
    ["Reported · last 4 h", "Usual at this time", "Now · weather + history"],
  );
  assert.deepEqual(badges(), ["Reported", "Reported clear"]);
  const first = document.querySelector(
    ".road-status-list .road-status-row",
  )!.textContent!;
  assert.ok(
    first.includes("Usual: 88%") &&
      first.includes("Now: 55% · heavy rain (18.5 mm)"),
    first,
  );
  await act(async () => {
    sources()[1].click();
  });
  assert.deepEqual(badges(), ["High", "Low"]);
  assert.ok(content().includes("SYNTHETIC HISTORY"));
  await act(async () => {
    hazards()[1].click();
  });
  assert.deepEqual(badges(), ["Moderate", "Low"]);
  await act(async () => {
    sources()[2].click();
  });
  assert.deepEqual(badges(), ["High", "Low"]);
  assert.ok(content().includes("A prediction, not a measurement"));
  const avoid = () =>
    [...document.querySelectorAll(".road-avoid-list li")].map(
      (item) => item.textContent,
    );
  assert.ok(
    avoid()[0]!.includes("Jam reported") &&
      avoid()[0]!.includes("Waterlogging likely now"),
    avoid()[0]!,
  );
  assert.ok(
    content().includes("Dhaka now") && content().includes("Rain · 29°C"),
  );
  await toggle();
  assert.deepEqual(badges(), ["বেশি", "কম"]);
  assert.ok(
    content().includes("এখন · আবহাওয়া + ইতিহাস") &&
      content().includes("এখন জলাবদ্ধতার সম্ভাবনা"),
  );
});

async function openLayer(index: number, ready: string) {
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".road-mode-tabs button")
      [index].click();
  });
  // Leaflet draws the road paths asynchronously after the panel becomes visible.
  for (let attempt = 0; attempt < 50; attempt++) {
    if (document.querySelector(ready) && lineColors().length) return;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  }
  assert.fail(`Timed out waiting for ${ready} and the map paths`);
}
const lineColors = () =>
  [...document.querySelectorAll<SVGElement>("path.leaflet-interactive")].map(
    (path) => path.getAttribute("stroke"),
  );
const legend = () =>
  document.querySelector(".city-map-board-footer .map-legend")!.textContent!;

test("complaint counts colour each boundary and separate zero from missing data in both languages (issue #21)", async () => {
  const { complaintLevel } = await import("../src/lib/road-layers");
  const scale = {
    ranges: [
      { min: 0, max: 0 },
      { min: 1, max: 2 },
      { min: 3, max: 5 },
      { min: 6, max: null },
    ],
  };
  const level = (open_reports?: number | null) =>
    complaintLevel(
      { open_reports } as Parameters<typeof complaintLevel>[0],
      scale,
    );
  assert.deepEqual([0, 1, 2, 3, 5, 6, 40].map(level), [0, 1, 1, 2, 2, 3, 3]);
  assert.deepEqual([level(undefined), level(null)], [null, null]);

  mapFixtures = true;
  roadFields = [{ open_reports: 8, open_complaints: 1 }, {}];
  await mount(CityMap);
  await openLayer(4, ".city-map-board-footer .map-legend b");
  const rows = () =>
    [...document.querySelectorAll(".road-status-list .road-status-row")].map(
      (row) => row.textContent!,
    );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  assert.ok(
    rows()[0].includes("Reports: 8 · Repair jobs: 1 · Range 6+"),
    rows()[0],
  );
  assert.ok(
    rows()[1].includes("—") && rows()[1].includes("Complaint data is missing"),
    rows()[1],
  );
  assert.deepEqual(lineColors(), ["#8f1d1b", "#667884"]);
  assert.equal(legend(), "● 0● 1–2● 3–5● 6+● No datareports per road");
  assert.equal(document.querySelector(".city-map-live-dot"), null);
  await act(async () => {
    document.querySelector<HTMLButtonElement>(".road-status-row")!.click();
  });
  assert.ok(
    document
      .querySelector(".road-selection .road-facts")!
      .textContent!.includes("Reports: 8 · Repair jobs: 1"),
  );
  await toggle();
  assert.ok(
    rows()[0].includes("অভিযোগ: ৮ · মেরামতের কাজ: ১ · সীমা ৬+"),
    rows()[0],
  );
  assert.ok(legend().startsWith("● ০● ১–২● ৩–৫● ৬+"), legend());
});

test("expired observations turn stale with their last time, without a reload (issue #21)", async () => {
  mapFixtures = true;
  reportExpiresIn = -60; // the server answered before the report expired; nothing newer has arrived
  roadFields = [
    {},
    {
      condition_source: "observation",
      last_observed_at: Math.floor(Date.now() / 1000) - 4 * 3600 - 60,
      observation_expires_at: Math.floor(Date.now() / 1000) - 60,
    },
  ];
  await mount(CityMap);
  assert.deepEqual(
    [...document.querySelectorAll(".city-map-stats strong")].map(
      (element) => element.textContent,
    ),
    ["2", "1", "0", "2"],
  );
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".road-mode-tabs button")[1]
      .click();
  });
  await act(async () => {
    document.querySelectorAll<HTMLButtonElement>(".city-map-road")[1].click();
  });
  const facts = document.querySelector(
    ".road-selection .road-facts",
  )!.textContent!;
  assert.ok(
    facts.includes("Last observed") &&
      facts.includes("Stale (older than 4 hours)"),
    facts,
  );
  await openLayer(3, ".road-status-badge");
  const first = () =>
    document.querySelector(".road-status-list .road-status-row")!.textContent!;
  assert.ok(
    first().includes("Stale") && first().includes("Last observed: "),
    first(),
  );
  assert.equal(lineColors()[0], "#667884");
  await toggle();
  assert.ok(
    first().includes("পুরোনো তথ্য") && first().includes("সর্বশেষ দেখা: "),
    first(),
  );
});

test("the 60-minute forecast shows target time, source, evaluation and insufficient history (issue #21)", async () => {
  mapFixtures = true;
  await mount(CityMap);
  await openLayer(5, ".road-forecast-facts");
  const badges = () =>
    [...document.querySelectorAll(".road-next-hour .road-status-badge")].map(
      (badge) => badge.textContent,
    );
  assert.equal(forecastQueries[0].get("at"), null);
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(
        ".road-next-hour .road-form-tabs button",
      )[1]
      .click();
  });
  async function from(value: string) {
    const input = document.querySelector<HTMLInputElement>(
      '.road-next-hour input[type="datetime-local"]',
    )!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        dom.window.HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, value);
      input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    });
    await act(async () => {
      document
        .querySelector(".road-next-hour form")!
        .dispatchEvent(
          new dom.window.Event("submit", { bubbles: true, cancelable: true }),
        );
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
  }
  await from("2026-07-13T03:30");
  assert.equal(forecastQueries.at(-1)!.get("at"), "2026-07-13T03:30:00+06:00");
  assert.deepEqual(badges(), ["5% · Low", "Insufficient history"]);
  await from("2026-07-13T17:30");
  assert.deepEqual(badges(), ["72% · High", "Insufficient history"]);
  const facts = document.querySelector(".road-forecast-facts")!.textContent!;
  for (const text of [
    "13 Jul",
    "18:30",
    "Synthetic road history",
    "road-forecast-test",
    "Brier score 0.154",
    "road-by-hour average 0.165",
    "trained on 2024, tested on 2025",
  ])
    assert.ok(facts.includes(text), `${text} in ${facts}`);
  assert.deepEqual(lineColors(), ["#c03938", "#667884"]);
  assert.ok(
    content().includes("not a live observation") &&
      !document.querySelector(".city-map-live-dot"),
  );
  await toggle();
  assert.deepEqual(badges(), ["৭২% · বেশি", "পর্যাপ্ত ইতিহাস নেই"]);
  assert.ok(
    document
      .querySelector(".road-forecast-facts")!
      .textContent!.includes("০.১৫৪"),
  );
});

test("a forecast outage leaves the live and complaint layers working (issue #21)", async () => {
  mapFixtures = true;
  forecastDown = true;
  roadFields = [{ open_reports: 3, open_complaints: 2 }, { open_reports: 0 }];
  await mount(CityMap);
  await openLayer(5, ".road-next-hour .alert.error");
  assert.ok(content().includes("Road prediction service is not reachable"));
  assert.ok(content().includes("Live updates and complaint counts still work"));
  // No forecast is drawn as "no data", never as the live condition.
  assert.deepEqual(lineColors(), ["#667884", "#667884"]);
  await openLayer(4, ".city-map-board-footer .map-legend b");
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  assert.deepEqual(lineColors(), ["#d9641e", "#6aa6cc"]);
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".road-mode-tabs button")[0]
      .click();
  });
  assert.equal(document.querySelectorAll(".city-map-report").length, 2);
});

test("an Open-Meteo outage leaves the other sources working", async () => {
  mapFixtures = true;
  roadStatusWeather = "unavailable";
  await mount(CityMap);
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".road-mode-tabs button")[3]
      .click();
  });
  for (
    let attempt = 0;
    attempt < 50 && !document.querySelector(".road-status-badge");
    attempt++
  ) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  }
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".road-status-sources button")[2]
      .click();
  });
  assert.ok(
    content().includes(
      "Live rainfall from Open-Meteo is not available right now.",
    ),
  );
  assert.ok(
    content().includes(
      "Weather is unavailable, so this list uses reports only.",
    ),
  );
  assert.ok(!content().includes("Dhaka now"));
  assert.deepEqual(
    [...document.querySelectorAll(".road-status-list .road-status-badge")].map(
      (element) => element.textContent,
    ),
    ["No data", "No data"],
  );
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".road-status-sources button")[0]
      .click();
  });
  assert.deepEqual(
    [...document.querySelectorAll(".road-status-list .road-status-badge")].map(
      (element) => element.textContent,
    ),
    ["Reported", "Reported clear"],
  );
});

test("redesigned login translates labels and validation, preserves input and signs in successfully", async () => {
  signedIn = false;
  await mount(() => <AuthForm mode="login" />);
  const email = coordinate("email");
  const password = coordinate("password");
  email.value = "resident@example.com";
  password.value = "pass1234";
  await toggle();
  assert.ok(content().includes("ইমেইল অথবা ফোন"));
  assert.equal(email.value, "resident@example.com");
  assert.equal(password.value, "pass1234");
  await act(async () => {
    document
      .querySelector<HTMLButtonElement>(".password-field button")!
      .click();
  });
  assert.equal(password.type, "text");
  await submitForm(password.form!);
  assert.deepEqual(authMutation, {
    path: "/api/v1/auth/login",
    body: { identifier: "resident@example.com", password: "pass1234" },
  });
  assert.equal(destination, "/community");
});

test("citizen signup keeps its profile fields, eight-character minimum and translated feedback", async () => {
  signedIn = false;
  await mount(() => <AuthForm mode="register" />);
  assert.ok(content().includes("Create your account."));
  const email = coordinate("email");
  await toggle();
  await act(async () => {
    email.checkValidity();
  });
  assert.equal(email.validationMessage, "এই ঘরটি পূরণ করুন।");
  coordinate("name").value = "Test Resident";
  email.value = "resident@example.com";
  coordinate("password").value = "pass1234";
  coordinate("confirm").value = "pass1235";
  assert.equal(coordinate("password").minLength, 8);
  await submitForm(email.form!);
  assert.equal(authMutation, null);
  assert.ok(content().includes("পাসওয়ার্ড দুটি মিলছে না।"));
  await toggle();
  assert.ok(content().includes("Passwords do not match."));
  assert.equal(email.value, "resident@example.com");
  coordinate("confirm").value = "pass1234";
  await submitForm(email.form!);
  assert.deepEqual(capturedAuthRequest()?.body, {
    account_type: "citizen",
    name: "Test Resident",
    email: "resident@example.com",
    password: "pass1234",
    phone: null,
    date_of_birth: null,
    blood_group: null,
  });
  assert.ok(content().includes("Check your inbox."));
});

test("worker signup preserves the selected role and identity across language changes", async () => {
  signedIn = false;
  await mount(() => <AuthForm mode="register" />);
  await act(async () => {
    document
      .querySelector<HTMLInputElement>(
        'input[name="account_type"][value="worker"]',
      )!
      .click();
  });
  coordinate("name").value = "Test Applicant";
  coordinate("email").value = "worker@example.com";
  coordinate("password").value = "pass1234";
  coordinate("confirm").value = "pass1234";
  const form = coordinate("email").form!;
  await submitForm(form);
  assert.equal(authMutation, null);
  await toggle();
  assert.ok(
    content().includes(
      "আপনার এনআইডি নম্বর অথবা এনআইডি ছবির ব্যক্তিগত HTTPS লিংক দিন।",
    ),
  );
  coordinate("nid_number").value = "1234567890";
  await toggle();
  assert.equal(
    document.querySelector<HTMLInputElement>('input[value="worker"]')!.checked,
    true,
  );
  assert.equal(coordinate("nid_number").value, "1234567890");
  await submitForm(form);
  assert.deepEqual(capturedAuthRequest()?.body.worker_identity, {
    nid_number: "1234567890",
    nid_image_url: null,
  });
  assert.equal(capturedAuthRequest()?.body.account_type, "worker");
  assert.ok(
    content().includes(
      "Worker signup includes an application for the mayor to review.",
    ),
  );
});

test("recovery page translates, preserves draft inputs across language switch and submits successfully", async () => {
  signedIn = false;
  await mount(() => <RecoveryPage />);
  assert.ok(content().includes("Recover with a password you remember."));
  coordinate("email").value = "recovery@example.com";
  coordinate("date_of_birth").value = "1995-05-15";
  coordinate("remembered_password").value = "old-secret-pass";
  await toggle();
  assert.ok(
    content().includes("মনে থাকা পাসওয়ার্ড দিয়ে অ্যাকাউন্ট উদ্ধার করুন।"),
  );
  assert.equal(coordinate("email").value, "recovery@example.com");
  assert.equal(coordinate("date_of_birth").value, "1995-05-15");
  assert.equal(coordinate("remembered_password").value, "old-secret-pass");
  await submitForm(coordinate("email").form!);
  assert.deepEqual(capturedAuthRequest()?.body, {
    email: "recovery@example.com",
    date_of_birth: "1995-05-15",
    remembered_password: "old-secret-pass",
  });
  assert.ok(content().includes("ইনবক্স দেখুন"));
});

test("account service links live in the top navbar and translate in both languages", async () => {
  signedIn = true;
  userRole = "citizen";
  await mount(() => <AccountPage />);
  assert.equal(document.querySelector("main nav"), null);
  const navbar = () => document.querySelector(".site-header nav")!.textContent!;
  assert.ok(navbar().includes("My contributions"));
  assert.ok(navbar().includes("Community reports"));
  assert.ok(navbar().includes("Report an issue"));
  assert.ok(navbar().includes("Become a worker"));
  await toggle();
  assert.ok(navbar().includes("আমার অবদান"));
  assert.ok(navbar().includes("এলাকাবাসীর তথ্য"));
  assert.ok(navbar().includes("সমস্যা জানান"));
  assert.ok(navbar().includes("সেবাকর্মী হওয়ার আবেদন"));
});

test("civicValidationMessage formats invalid email address message in English and Bangla (Issue #4)", async () => {
  const { civicValidationMessage } = await import("../src/lib/civic-i18n");
  assert.equal(
    civicValidationMessage({ typeMismatch: true }, { type: "email" }, "en"),
    "Enter a valid email address.",
  );
  assert.equal(
    civicValidationMessage({ typeMismatch: true }, { type: "email" }, "bn"),
    "একটি সঠিক ইমেইল ঠিকানা দিন।",
  );
});

test("road prediction failure displays translated error message in Bangla mode and keeps retry (Issue #5)", async () => {
  mapFixtures = true;
  predictionFailures = 1;
  await mount(CityMap);
  await toggle();
  await act(async () => {
    document
      .querySelectorAll<HTMLButtonElement>(".road-mode-tabs button")[2]
      .click();
  });
  await act(async () => {
    document
      .querySelector(".road-prediction-panel form")!
      .dispatchEvent(
        new dom.window.Event("submit", { bubbles: true, cancelable: true }),
      );
  });
  const alert = document.querySelector(
    ".road-prediction-panel .road-form-error",
  )!;
  assert.ok(
    alert.textContent!.includes(
      "রাস্তার পূর্বাভাস সেবা পাওয়া যাচ্ছে না। এমএল সেবা চালু করে আবার চেষ্টা করুন।",
    ),
  );
  assert.ok(
    alert
      .querySelector<HTMLButtonElement>("button.road-retry")
      ?.textContent?.includes("আবার চেষ্টা"),
  );
  await act(async () => {
    alert.querySelector<HTMLButtonElement>("button.road-retry")!.click();
  });
  assert.equal(
    document.querySelector(".road-prediction-panel .road-form-error"),
    null,
  );
});
