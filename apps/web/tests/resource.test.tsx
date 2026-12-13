import assert from "node:assert/strict";
import { before, after, afterEach, test, type TestContext } from "node:test";
import { act, useEffect, type ReactNode } from "react";
import { JSDOM } from "jsdom";
import type { Root } from "react-dom/client";

let dom: JSDOM;
let root: Root | undefined;
let createRoot: typeof import("react-dom/client").createRoot;
let useResource: typeof import("../src/lib/civic").useResource;
let reload: () => Promise<void>;
const originalFetch = globalThis.fetch;

before(async () => {
  dom = new JSDOM("<div id='root'></div>", { url: "http://localhost:3000", pretendToBeVisual: true });
  const matchMedia = (media: string) => ({
    media, matches: false, onchange: null, addListener() {}, removeListener() {},
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; },
  });
  dom.window.matchMedia = matchMedia;
  Object.assign(globalThis, {
    window: dom.window, self: dom.window, document: dom.window.document, localStorage: dom.window.localStorage,
    matchMedia, Element: dom.window.Element, Node: dom.window.Node,
    HTMLElement: dom.window.HTMLElement, HTMLInputElement: dom.window.HTMLInputElement,
    HTMLSelectElement: dom.window.HTMLSelectElement, HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    Event: dom.window.Event, FormData: dom.window.FormData, IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: dom.window.navigator });
  ({ createRoot } = await import("react-dom/client"));
  ({ useResource } = await import("../src/lib/civic"));
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined; localStorage.clear();
  document.documentElement.lang = "en";
  document.documentElement.dataset.theme = "light";
});
after(() => { globalThis.fetch = originalFetch; dom.window.close(); });

function Probe({ path }: { path: string | null }) {
  const resource = useResource<string>(path);
  useEffect(() => { reload = resource.reload; }, [resource.reload]);
  return <div>{resource.loading ? "Loading" : resource.data || "No data"}{resource.error && `: ${resource.error}`}</div>;
}
async function render(path: string | null) {
  await renderNode(<Probe path={path}/>);
}
async function renderNode(node: ReactNode) {
  try {
    await act(async () => {
      root ||= createRoot(document.getElementById("root")!);
      root.render(node);
    });
  } catch (error) {
    if (error instanceof AggregateError) throw new Error(error.errors.map(cause => String(cause.stack || cause)).join("\n"));
    throw error;
  }
}
function pendingRequests(t: TestContext) {
  const requests: { url: string; resolve: (value: Response) => void }[] = [];
  t.mock.method(globalThis, "fetch", (url: string) => new Promise<Response>(resolve => { requests.push({ url, resolve }); }));
  return requests;
}
async function finish(request: { resolve: (value: Response) => void }, data: unknown, status = 200) {
  await act(async () => { request.resolve(new Response(JSON.stringify(data), { status })); });
}
const content = () => document.getElementById("root")!.textContent;

test("disabled resources make no request and ignore a previous account's pending response", async t => {
  const requests = pendingRequests(t);
  await render(null);
  assert.equal(requests.length, 0);
  await render("/me/complaints/report/participation?viewer=old");
  assert.equal(requests.length, 1);
  await render(null);
  await finish(requests[0], "Previous account permissions");
  assert.equal(content(), "No data");
});

test("changing the report hides old data immediately and ignores an old manual refresh", async t => {
  const requests = pendingRequests(t);
  await render("/complaints/old");
  await finish(requests[0], "Old report");
  assert.equal(content(), "Old report");
  let oldRefresh: Promise<void>;
  await act(async () => { oldRefresh = reload(); });
  await render("/complaints/new");
  assert.equal(content(), "Loading");
  await finish(requests[2], "New report");
  await finish(requests[1], "Late old report");
  await oldRefresh!;
  assert.equal(content(), "New report");
});

test("a failed new route never presents the old report as its content", async t => {
  const requests = pendingRequests(t);
  await render("/complaints/old");
  await finish(requests[0], "Old report");
  await render("/complaints/missing");
  await finish(requests[1], { detail: "Report not found" }, 404);
  assert.equal(content(), "No data: Report not found");
});

test("overlapping reloads keep the newest response", async t => {
  const requests = pendingRequests(t);
  await render("/complaints");
  await finish(requests[0], "Initial");
  await act(async () => { void reload(); void reload(); });
  await finish(requests[2], "Newest");
  await finish(requests[1], "Stale");
  assert.equal(content(), "Newest");
});

test("a failed refresh preserves data only for the same resource", async t => {
  const requests = pendingRequests(t);
  await render("/complaints");
  await finish(requests[0], "Current list");
  await act(async () => { void reload(); });
  await finish(requests[1], { detail: "Service unavailable" }, 503);
  assert.equal(content(), "Current list: Service unavailable");
});

const report = {
  id: "assigned", title: "Assigned drainage complaint", description: "Drainage needs cleaning.",
  address: "Dhaka main road", category_code: "road_flooding", kind: "complaint", condition: "bad",
  latitude: 23.75, longitude: 90.37, status: "assigned", priority: 50, priority_source: "category_rules",
  images: [], author_name: "Resident", likes: 0, dislikes: 0, created_at: 1, resolutions: [],
  active_assignment: { worker_id: "previous-worker" },
};

test("the mayor can explicitly replace an assigned worker from complaint details", async t => {
  let submitted: Record<string, unknown> | null = null;
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, options?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    const body = path.endsWith("/auth/me") ? { id: "mayor", role: "admin", email_verified: true }
      : path.endsWith("/auth/csrf") ? { csrf_token: "token" }
      : path.endsWith("/admin/users") ? [
        { id: "previous-worker", name: "Previous", is_active: true },
        { id: "replacement-worker", name: "Replacement", is_active: true },
      ] : path.endsWith("/assign") ? (submitted = JSON.parse(String(options?.body)))
      : report;
    return new Response(JSON.stringify(body));
  });
  const { Providers } = await import("../src/components/Providers");
  const { default: ComplaintDetail } = await import("../src/components/ComplaintDetail");
  await renderNode(<Providers><ComplaintDetail id="assigned"/></Providers>);
  const form = document.querySelector<HTMLFormElement>("form")!;
  assert.ok(form);
  const select = form.querySelector<HTMLSelectElement>("select")!;
  assert.ok(!Array.from(select.options).some(option => option.value === "previous-worker"));
  select.value = "replacement-worker";
  const button = form.querySelector<HTMLButtonElement>("button")!;
  assert.equal(button.disabled, false);
  assert.equal(button.textContent, "Reassign complaint");
  await act(async () => { button.click(); });
  assert.deepEqual(submitted, { worker_id: "replacement-worker", reassign: true });
});

test("the worker workspace translates and paginates active work without requesting GPS to stop availability", async t => {
  const requests: URL[] = [];
  let stopped = false;
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, options?: RequestInit) => {
    const request = new URL(String(url)); requests.push(request);
    const body = request.pathname.endsWith("/auth/me") ? { id: "worker", role: "worker", email_verified: true }
      : request.pathname.endsWith("/auth/csrf") ? { csrf_token: "token" }
      : request.pathname.endsWith("/workers/availability") ? (stopped = JSON.parse(String(options?.body)).available === false, {})
      : request.pathname.endsWith("/categories") ? []
      : request.pathname.endsWith("/workers/assignments") ? request.searchParams.get("offset") === "30"
        ? [{ id: "older", status: "active", complaint: { ...report, id: "older", title: "Older active report" } }]
        : Array.from({ length: 30 }, (_, i) => ({ id: String(i), status: "active", complaint: { ...report, id: String(i), title: `Active report ${i}` } }))
      : [];
    return new Response(JSON.stringify(body));
  });
  const { Providers } = await import("../src/components/Providers");
  const { default: WorkerDashboard } = await import("../src/components/WorkerDashboard");
  const { changePreference } = await import("../src/lib/preferences");
  await renderNode(<Providers><WorkerDashboard/></Providers>);
  const next = Array.from(document.querySelectorAll("button")).find(button => button.textContent === "Next")!;
  assert.equal(next.disabled, false);
  await act(async () => { next.click(); });
  assert.ok(content()?.includes("Older active report"));
  assert.ok(!content()?.includes("Active report 0"));
  assert.ok(requests.some(url => url.pathname.endsWith("/workers/assignments") && url.searchParams.get("status") === "active" && url.searchParams.get("offset") === "30"));
  await act(async () => { changePreference("language", "bn"); });
  assert.ok(content()?.includes("আমার দায়িত্ব"));
  const unavailable = Array.from(document.querySelectorAll("button")).find(button => button.textContent === "এখন কাজ নিতে পারব না")!;
  await act(async () => { unavailable.click(); });
  assert.equal(stopped, true);
  assert.ok(content()?.includes("স্বয়ংক্রিয়ভাবে এখন আপনাকে নতুন কাজ দেওয়া হবে না।"));
});

test("the worker scan shares availability and refreshes open complaints within 7 km", async t => {
  const coordinates = { latitude: 23.75, longitude: 90.37 };
  const updates: unknown[] = [];
  const scans: URLSearchParams[] = [];
  let locate: PositionCallback;
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition: (callback: PositionCallback) => { locate = callback; } },
  });
  t.after(() => Reflect.deleteProperty(navigator, "geolocation"));
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, options?: RequestInit) => {
    const request = new URL(String(url));
    const path = request.pathname;
    if (path.endsWith("/workers/location")) {
      updates.push({ method: options?.method, body: JSON.parse(String(options?.body)) });
      if (options?.method !== "PUT") return Response.json({ detail: "Method Not Allowed" }, { status: 405 });
      return Response.json({ expires_in_seconds: 900 });
    }
    if (path.endsWith("/complaints")) {
      scans.push(request.searchParams);
      return Response.json(scans.length === 1 ? [{ ...report, id: "nearby", title: "Nearby road flooding" }] : []);
    }
    return Response.json(path.endsWith("/auth/me") ? { id: "worker", role: "worker", email_verified: true }
      : path.endsWith("/auth/csrf") ? { csrf_token: "token" } : []);
  });
  const { Providers } = await import("../src/components/Providers");
  const { default: WorkerDashboard } = await import("../src/components/WorkerDashboard");
  await renderNode(<Providers><WorkerDashboard/></Providers>);
  const buttons = Array.from(document.querySelectorAll("button"));
  const nearby = buttons.find(button => button.textContent === "Nearby")!;
  const scan = buttons.find(button => button.textContent === "Scan nearby & share availability")!;
  await act(async () => { nearby.click(); });
  assert.equal(scans.length, 0);
  assert.match(content()!, /Share your location to scan complaints within 7 km/);

  const scanAtCurrentLocation = async () => {
    await act(async () => { scan.click(); });
    await act(async () => { locate({ coords: coordinates } as GeolocationPosition); });
  };
  await scanAtCurrentLocation();
  assert.deepEqual(updates, [{ method: "PUT", body: { ...coordinates, available: true } }]);
  assert.equal(nearby.getAttribute("aria-pressed"), "true");
  assert.match(content()!, /Nearby road flooding/);
  assert.match(content()!, /Available for assignment for 15 minutes/);

  await scanAtCurrentLocation();
  const expected = { status: "unsolved", latitude: "23.75", longitude: "90.37", radius_km: "7", limit: "30", offset: "0" };
  assert.deepEqual(scans.map(params => Object.fromEntries(params)), [expected, expected]);
  assert.doesNotMatch(content()!, /Nearby road flooding/);
  assert.match(content()!, /No matching open complaints within 7 km/);
});

test("incident choices require a match when ambiguous and preserve the separate option across languages", async t => {
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL) => new Response(JSON.stringify(
    String(url).includes("/auth/me") ? { id: "citizen", role: "citizen", email_verified: true }
      : [{ ...report, id: "first-incident", title: "First blockage", incident_reporter_count: 3 },
         { ...report, id: "second-incident", title: "Another nearby blockage", incident_reporter_count: 2 }]
  )));
  const { Providers } = await import("../src/components/Providers");
  const { default: IncidentChoice } = await import("../src/components/IncidentChoice");
  const { changePreference } = await import("../src/lib/preferences");
  await renderNode(<Providers><form><IncidentChoice latitude={23.75} longitude={90.37} category="road_flooding" roadId=""/></form></Providers>);
  const select = document.querySelector<HTMLSelectElement>('select[name="incident_id"]')!;
  assert.equal(select.required, true);
  assert.equal(select.checkValidity(), false);
  select.value = "second-incident";
  assert.equal(select.checkValidity(), true);
  const checkbox = document.querySelector<HTMLInputElement>('input[name="separate_incident"]')!;
  await act(async () => { checkbox.click(); });
  assert.equal(select.disabled, true);
  await act(async () => { changePreference("language", "bn"); });
  assert.equal(checkbox.checked, true);
  assert.ok(content()?.includes("আলাদা ঘটনা হিসেবে রাখুন"));
  const data = new dom.window.FormData(document.querySelector("form")!);
  assert.equal(data.get("separate_incident"), "on");
  assert.equal(data.get("incident_id"), null);
});

test("the quick-road complaint sends the chosen shared incident with its evidence", async t => {
  let submitted: Record<string, unknown> | null = null;
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, options?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    const body = path.endsWith("/auth/me") ? { id: "citizen", role: "citizen", email_verified: true }
      : path.endsWith("/csrf") ? { csrf_token: "token" }
      : path.endsWith("/similar") ? [{ ...report, id: "shared-incident" }]
      : options?.method === "POST" ? (submitted = JSON.parse(String(options.body)), { id: "new-evidence" }) : [];
    return new Response(JSON.stringify(body));
  });
  const { Providers } = await import("../src/components/Providers");
  const { default: RoadReportForm } = await import("../src/components/map/RoadReportForm");
  const road = { id: "road", name: "Selected corridor", area_id: "area", latitude: 23.75, longitude: 90.37,
    condition: "bad", open_complaints: 1, sensitivity: "insufficient_data", historical_reports_90d: 1, last_report_at: 1 };
  await renderNode(<Providers><RoadReportForm road={road} onSaved={() => {}} onClose={() => {}}/></Providers>);
  const complaint = Array.from(document.querySelectorAll("button")).find(button => button.textContent === "File a complaint")!;
  await act(async () => { complaint.click(); });
  const select = document.querySelector<HTMLSelectElement>('select[name="incident_id"]')!;
  select.value = "shared-incident";
  const textarea = document.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value")!.set!.call(textarea, "Another witness confirms the blockage.");
    textarea.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  await act(async () => { document.querySelector("form")!.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })); });
  assert.equal((submitted as Record<string, unknown> | null)?.incident_id, "shared-incident");
  assert.equal((submitted as Record<string, unknown> | null)?.description, "Another witness confirms the blockage.");
});

test("incident evidence remains individually visible and paginated", async t => {
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL) => {
    const request = new URL(String(url));
    const offset = Number(request.searchParams.get("offset") || 0);
    const body = request.pathname.endsWith("/auth/me") ? { id: "citizen", role: "citizen", email_verified: true }
      : Array.from({ length: offset ? 2 : 10 }, (_, index) => ({
        id: `evidence-${offset + index}`, title: `Witness report ${offset + index}`, description: `Original evidence ${offset + index}`,
        address: "Original location", author_name: `Witness ${offset + index}`, created_at: 1,
        images: offset ? ["https://example.com/preserved.jpg"] : [],
      }));
    return new Response(JSON.stringify(body));
  });
  const { Providers } = await import("../src/components/Providers");
  const { default: IncidentReports } = await import("../src/components/IncidentReports");
  await renderNode(<Providers><IncidentReports incidentId="shared-incident" total={12} reporters={10}/></Providers>);
  assert.ok(content()?.includes("12 reports from 10 people"));
  const next = Array.from(document.querySelectorAll("button")).find(button => button.textContent === "Next")!;
  await act(async () => { next.click(); });
  assert.ok(content()?.includes("Original evidence 10"));
  assert.ok(!content()?.includes("Original evidence 0"));
  assert.equal(document.querySelector("img")?.getAttribute("src"), "https://example.com/preserved.jpg");
});

test("retrying incident suggestions never submits the report form", async t => {
  let reads = 0;
  let submissions = 0;
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL) => {
    if (String(url).includes("/auth/me")) return new Response(JSON.stringify({ id: "citizen", role: "citizen", email_verified: true }));
    reads++;
    return reads === 1 ? new Response(JSON.stringify({ detail: "Temporarily unavailable" }), { status: 503 }) : new Response("[]");
  });
  const { Providers } = await import("../src/components/Providers");
  const { default: IncidentChoice } = await import("../src/components/IncidentChoice");
  await renderNode(<Providers><form onSubmit={event => { event.preventDefault(); submissions++; }}><IncidentChoice latitude={23.75} longitude={90.37} category="road_flooding" roadId=""/></form></Providers>);
  const retry = Array.from(document.querySelectorAll("button")).find(button => button.textContent === "Retry")!;
  await act(async () => { retry.click(); });
  assert.equal(reads, 2);
  assert.equal(submissions, 0);
});

test("personal reports and points paginate independently and survive a Bangla switch", async t => {
  const requests: URL[] = [];
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL) => {
    const request = new URL(String(url)); requests.push(request);
    const offset = Number(request.searchParams.get("offset") || 0);
    const body = request.pathname.endsWith("/auth/me") ? { id: "citizen", role: "citizen", email_verified: true }
      : request.pathname.endsWith("/me/complaints") ? { total: 31, items: [{ ...report, id: `personal-${offset}`, title: offset ? "Older personal report" : "Newest personal report" }] }
      : { balance: 105, total: 105, entries: [{ id: `points-${offset}`, reason: "complaint", delta: offset ? 2 : 1 }] };
    return new Response(JSON.stringify(body));
  });
  const { Providers } = await import("../src/components/Providers");
  const { CommunityPage } = await import("../src/components/ComplaintWorkspace");
  const { changePreference } = await import("../src/lib/preferences");
  await renderNode(<Providers><CommunityPage/></Providers>);
  const sections = document.querySelectorAll("section[aria-label]");
  const nextReport = sections[0].querySelectorAll("button")[1];
  await act(async () => { nextReport.click(); });
  assert.ok(content()?.includes("Older personal report"));
  assert.ok(!content()?.includes("Newest personal report"));
  const nextPoints = sections[1].querySelectorAll("button")[1];
  await act(async () => { nextPoints.click(); });
  assert.ok(sections[1].textContent?.includes("+2"));
  assert.ok(content()?.includes("Older personal report"));
  assert.ok(requests.some(url => url.pathname.endsWith("/me/complaints") && url.searchParams.get("offset") === "30"));
  assert.ok(requests.some(url => url.pathname.endsWith("/me/points") && url.searchParams.get("offset") === "20"));
  await act(async () => { changePreference("language", "bn"); });
  assert.ok(content()?.includes("মোট অভিযোগ ও তথ্য"));
  assert.ok(content()?.includes("Older personal report"));
  assert.ok(sections[1].textContent?.includes("+২"));
});

test("incident votes wait for membership, hide for every reporter, and leave work verification available", async t => {
  let isReporter = true;
  let permissionFailure = false;
  let requests = 0;
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL) => {
    const path = new URL(String(url)).pathname;
    if (path.endsWith("/participation")) {
      requests++;
      return permissionFailure ? new Response('{"detail":"Temporary membership failure"}', { status: 503 })
        : new Response(JSON.stringify({ is_reporter: isReporter }));
    }
    const body = path.endsWith("/auth/me") ? { id: "witness", role: "citizen", email_verified: true }
      : { ...report, id: "root", incident_id: "root", active_assignment: null, resolutions: [{
        id: "resolution", worker_id: "other-worker", worker_name: "Independent worker", comment: "Cleared the blockage",
        status: "pending", likes: 0, dislikes: 0, created_at: 1,
      }] };
    return new Response(JSON.stringify(body));
  });
  const { Providers } = await import("../src/components/Providers");
  const { default: ComplaintDetail } = await import("../src/components/ComplaintDetail");
  await renderNode(<Providers><ComplaintDetail id="root"/></Providers>);
  const votes = () => Array.from(document.querySelectorAll("button")).filter(button => ["Support", "Disagree"].includes(button.textContent || ""));
  assert.equal(votes().length, 0);
  assert.ok(content()?.includes("You reported this incident"));
  assert.ok(content()?.includes("I confirm this work"));
  isReporter = false;
  await renderNode(<Providers><ComplaintDetail id="child"/></Providers>);
  assert.equal(votes().length, 2);
  permissionFailure = true;
  await renderNode(<Providers><ComplaintDetail id="another"/></Providers>);
  assert.equal(votes().length, 0);
  permissionFailure = false;
  const retry = Array.from(document.querySelectorAll("button")).find(button => button.textContent === "Retry")!;
  await act(async () => { retry.click(); });
  assert.equal(votes().length, 2);
  assert.equal(requests, 4);
});

test("every points-ledger reason has a readable label in English and Bangla", async () => {
  const { civicLabel } = await import("../src/lib/civic-i18n");
  for (const reason of ["report_verified", "resolution_confirmed", "resolution_disputed", "false_report_forfeiture", "moderation_restoration", "complaint", "road_update"]) {
    for (const language of ["en", "bn"] as const) assert.notEqual(civicLabel(reason, language), reason.replaceAll("_", " "), `${reason} (${language})`);
  }
  assert.equal(civicLabel("report_verified", "en"), "Verified report");
});

test("a report under dislike review says so in both languages", async t => {
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL) => {
    const path = new URL(String(url)).pathname;
    if (path.endsWith("/participation")) return new Response(JSON.stringify({ is_reporter: false }));
    const body = path.endsWith("/auth/me") ? { id: "citizen", role: "citizen", email_verified: true }
      : { ...report, id: "root", incident_id: "root", dislikes: 5, under_review: true, active_assignment: null, resolutions: [] };
    return new Response(JSON.stringify(body));
  });
  const { Providers } = await import("../src/components/Providers");
  const { default: ComplaintDetail } = await import("../src/components/ComplaintDetail");
  const { changePreference } = await import("../src/lib/preferences");
  await renderNode(<Providers><ComplaintDetail id="root"/></Providers>);
  assert.ok(content()?.includes("Under review: 5 citizens disagreed with this report."));
  await act(async () => { changePreference("language", "bn"); });
  assert.ok(content()?.includes("পর্যালোচনাধীন"));
  await act(async () => { changePreference("language", "en"); });
});

test("switching a complaint to Bangla translates its text and lets readers restore the original", async t => {
  const translations = new Map([
    [report.title, "বরাদ্দ করা ড্রেনেজ অভিযোগ"],
    [report.description, "ড্রেন পরিষ্কার করতে হবে।"],
    [report.address, "ঢাকার প্রধান সড়ক"],
  ]);
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL) => {
    const path = new URL(String(url)).pathname;
    if (path.endsWith("/auth/me")) return new Response("{}", { status: 401 });
    return new Response(JSON.stringify(report));
  });
  Object.defineProperty(window, "Translator", {
    configurable: true,
    value: {
      availability: async () => "available",
      create: async ({ sourceLanguage, targetLanguage }: { sourceLanguage: string; targetLanguage: string }) => {
        assert.equal(sourceLanguage, "en");
        assert.equal(targetLanguage, "bn");
        return { translate: async (text: string) => translations.get(text)!, destroy() {} };
      },
    },
  });
  t.after(() => { Reflect.deleteProperty(window, "Translator"); });
  const { Providers } = await import("../src/components/Providers");
  const { default: ComplaintDetail } = await import("../src/components/ComplaintDetail");
  const { changePreference } = await import("../src/lib/preferences");
  await renderNode(<Providers><ComplaintDetail id="assigned"/></Providers>);
  const heading = document.querySelector("main h1 span")!;
  assert.equal(heading.textContent, report.title);
  assert.equal(heading.getAttribute("lang"), "en");

  await act(async () => { changePreference("language", "bn"); });
  assert.equal(heading.textContent, translations.get(report.title));
  assert.equal(heading.getAttribute("lang"), "bn");
  assert.ok(content()?.includes(translations.get(report.description)!));
  assert.ok(content()?.includes(translations.get(report.address)!));
  assert.ok(content()?.includes("এরপর কী হবে?"));

  const original = [...document.querySelectorAll("button")].find(button => button.textContent === "মূল লেখা দেখুন")!;
  await act(async () => { original.click(); });
  assert.equal(heading.textContent, report.title);
  assert.ok(content()?.includes("এরপর কী হবে?"));
  await act(async () => { original.click(); });
  assert.equal(heading.textContent, translations.get(report.title));

  await act(async () => { changePreference("language", "en"); });
  assert.equal(heading.textContent, report.title);
  assert.ok(content()?.includes("What happens next?"));
});

test("approved workers can confirm but not dislike a report, and verified reports show it", async t => {
  const sent: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    if (path.endsWith("/participation")) return new Response(JSON.stringify({ is_reporter: false }));
    if (path.endsWith("/auth/csrf")) return new Response(JSON.stringify({ csrf_token: "token" }));
    if (path.endsWith("/vote")) { sent.push(JSON.parse(String(init?.body))); return new Response(JSON.stringify({ likes: 0, dislikes: 0, worker_confirmations: 3, verified: true })); }
    const body = path.endsWith("/auth/me") ? { id: "worker", role: "worker", email_verified: true }
      : { ...report, id: "root", incident_id: "root", likes: 2, worker_confirmations: 3, verified: true, active_assignment: null, resolutions: [] };
    return new Response(JSON.stringify(body));
  });
  const { Providers } = await import("../src/components/Providers");
  const { default: ComplaintDetail } = await import("../src/components/ComplaintDetail");
  await renderNode(<Providers><ComplaintDetail id="root"/></Providers>);
  const buttons = () => Array.from(document.querySelectorAll("button")).map(button => button.textContent);
  assert.ok(buttons().includes("Confirm report") && !buttons().includes("Disagree") && !buttons().includes("Support"));
  assert.ok(content()?.includes("Verified") && content()?.includes("2/5 citizens · 3/3 workers confirmed"), content() ?? "");
  const confirm = Array.from(document.querySelectorAll("button")).find(button => button.textContent === "Confirm report")!;
  await act(async () => { confirm.click(); });
  assert.deepEqual(sent, [{ value: 1 }]);
});

test("historical completions retain evidence and counts but only current work can be verified", async t => {
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL) => {
    const path = new URL(String(url)).pathname;
    const completion = { worker_id: "worker", worker_name: "Worker", status: "pending", created_at: 1, dislikes: 0 };
    const body = path.endsWith("/auth/me") ? { id: "citizen", role: "citizen", email_verified: true }
      : path.endsWith("/participation") ? { is_reporter: false }
      : { ...report, status: "awaiting_confirmation", resolutions: [
        { ...completion, id: "old", comment: "Original historical work evidence", likes: 4, superseded: true, image_url: "https://example.com/old-work.png" },
        { ...completion, id: "current", comment: "Current replacement work", likes: 0, superseded: false },
      ] };
    return new Response(JSON.stringify(body));
  });
  const { Providers } = await import("../src/components/Providers");
  const { default: ComplaintDetail } = await import("../src/components/ComplaintDetail");
  const { changePreference } = await import("../src/lib/preferences");
  await renderNode(<Providers><ComplaintDetail id="incident"/></Providers>);
  const articles = Array.from(document.querySelectorAll("article"));
  const old = articles.find(article => article.textContent?.includes("Original historical work evidence"))!;
  const current = articles.find(article => article.textContent?.includes("Current replacement work"))!;
  assert.equal(old.querySelectorAll("button, form").length, 0);
  assert.ok(old.textContent?.includes("4/5 community approvals"));
  assert.equal(old.querySelector("a")?.href, "https://example.com/old-work.png");
  assert.ok(current.textContent?.includes("I confirm this work"));
  await act(async () => { changePreference("language", "bn"); });
  assert.ok(old.textContent?.includes("আগের ভোটগুলো শুধু দেখা যাবে"));
});
