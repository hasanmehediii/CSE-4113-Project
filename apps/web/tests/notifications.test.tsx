import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { act, type ComponentType } from "react";
import { JSDOM } from "jsdom";
import type { Root } from "react-dom/client";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import type { NotificationItem } from "../src/lib/notifications";

let dom: JSDOM;
let root: Root | undefined;
let createRoot: typeof import("react-dom/client").createRoot;
let Providers: typeof import("../src/components/Providers").Providers;
let Navbar: typeof import("../src/components/Navbar").default;
let NotificationsInbox: typeof import("../src/components/NotificationsInbox").default;
let changePreference: typeof import("../src/lib/preferences").changePreference;

let currentUserId = "worker-1";
let signedIn = true;
let inboxFailure = false;
let readFailures = 0;
let notificationStore: Record<string, NotificationItem[]> = {};
const originalFetch = globalThis.fetch;

const router = {
  back() {},
  forward() {},
  refresh() {},
  push() {},
  replace() {},
  prefetch() {},
  bfcacheId: "test",
};

function resetStore() {
  const base = 1792058400;
  const pageItems: NotificationItem[] = [
    { id: "n-1", event_kind: "assigned", complaint_id: "c-101", created_at: base, read_at: null },
    { id: "n-2", event_kind: "reassigned_to", complaint_id: "c-102", created_at: base - 60, read_at: null },
    { id: "n-3", event_kind: "reassigned_away", complaint_id: "c-103", created_at: base - 120, read_at: base - 30 },
    { id: "n-4", event_kind: "completion_submitted", complaint_id: "c-104", created_at: base - 180, read_at: null },
  ];
  for (let i = 5; i <= 24; i += 1) {
    pageItems.push({
      id: `n-${i}`,
      event_kind: "assigned",
      complaint_id: `c-${100 + i}`,
      created_at: base - i * 60,
      read_at: i === 21 ? null : base - 10,
    });
  }
  notificationStore = {
    "worker-1": pageItems,
    "citizen-2": [
      { id: "c-n-1", event_kind: "completion_submitted", complaint_id: "c-999", created_at: base, read_at: null },
    ],
  };
}

before(async () => {
  dom = new JSDOM("<!doctype html><html lang='en' data-theme='light'><body><div id='root'></div></body></html>", {
    url: "http://localhost:3000",
    pretendToBeVisual: true,
  });
  const window = dom.window;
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
    Event: window.Event,
    getComputedStyle: window.getComputedStyle,
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, "navigator", { value: window.navigator, configurable: true });
  const matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return false; },
  });
  window.matchMedia = matchMedia;
  Object.assign(globalThis, { matchMedia });

  globalThis.fetch = async (input, options) => {
    const url = new URL(String(input));
    const path = url.pathname;
    if (path.endsWith("/auth/me")) {
      if (!signedIn) return new Response(JSON.stringify({ detail: "Authentication required" }), { status: 401 });
      return new Response(
        JSON.stringify({ id: currentUserId, name: currentUserId, role: "worker", email_verified: true }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (path.endsWith("/auth/csrf")) {
      return new Response(JSON.stringify({ csrf_token: "test-csrf" }), { status: 200 });
    }
    if (path.endsWith("/auth/logout")) {
      signedIn = false;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    if (path.endsWith("/notifications")) {
      if (inboxFailure) {
        return new Response(JSON.stringify({ detail: "Could not load notifications." }), { status: 503 });
      }
      const list = notificationStore[currentUserId] ?? [];
      const limit = Number(url.searchParams.get("limit") || 20);
      const offset = Number(url.searchParams.get("offset") || 0);
      const unread_count = list.filter(item => item.read_at === null).length;
      return new Response(
        JSON.stringify({
          items: list.slice(offset, offset + limit),
          unread_count,
          total: list.length,
          limit,
          offset,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    const readMatch = path.match(/\/notifications\/([^/]+)\/read$/);
    if (readMatch && options?.method === "PATCH") {
      if (readFailures > 0) {
        readFailures -= 1;
        return new Response(JSON.stringify({ detail: "Could not mark notification as read." }), { status: 503 });
      }
      const id = decodeURIComponent(readMatch[1]);
      const list = notificationStore[currentUserId] ?? [];
      const item = list.find(entry => entry.id === id);
      if (!item) return new Response(JSON.stringify({ detail: "Not found" }), { status: 404 });
      if (item.read_at === null) item.read_at = 1792059000;
      return new Response(JSON.stringify(item), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify([]), { status: 200 });
  };

  ({ createRoot } = await import("react-dom/client"));
  ({ Providers } = await import("../src/components/Providers"));
  ({ default: Navbar } = await import("../src/components/Navbar"));
  ({ default: NotificationsInbox } = await import("../src/components/NotificationsInbox"));
  ({ changePreference } = await import("../src/lib/preferences"));
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  signedIn = true;
  currentUserId = "worker-1";
  inboxFailure = false;
  readFailures = 0;
  resetStore();
  changePreference("language", "en");
  changePreference("theme", "light");
  localStorage.clear();
});

after(() => {
  globalThis.fetch = originalFetch;
  dom.window.close();
});

async function mount(Page: ComponentType) {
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
    await new Promise(resolve => setTimeout(resolve, 60));
  });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 40)); });
}

async function toggleLanguage() {
  const button = document.querySelector<HTMLButtonElement>(".language-toggle")!;
  await act(async () => {
    button.click();
    await new Promise(resolve => setTimeout(resolve, 30));
  });
}

test("unread counts stay consistent across pages and navbar", async () => {
  resetStore();
  await mount(NotificationsInbox);

  // worker-1 has 4 unread items across 24 total notifications (3 on page 1, 1 on page 2)
  const navLink = document.querySelector<HTMLAnchorElement>(".nav-notifications")!;
  assert.equal(navLink.getAttribute("aria-label"), "Notifications, 4 unread");
  assert.equal(document.querySelector(".nav-badge")?.textContent, "4");
  assert.equal(document.querySelectorAll(".notification-card").length, 20);
  assert.equal(document.querySelector('.notification-card a[href="/complaints/c-101"]')?.textContent, "View report");

  // Navigate to older page (page 2)
  const nextBtn = Array.from(document.querySelectorAll("button")).find(btn => btn.textContent === "Next")!;
  await act(async () => {
    nextBtn.click();
    await new Promise(resolve => setTimeout(resolve, 40));
  });
  assert.equal(document.querySelectorAll(".notification-card").length, 4);
  assert.equal(navLink.getAttribute("aria-label"), "Notifications, 4 unread");
  assert.ok(document.getElementById("main")!.textContent!.includes("Page 2"));
});

test("marking read persists across refetch and failed read recovers on retry", async () => {
  resetStore();
  await mount(NotificationsInbox);

  readFailures = 1;
  const firstReadBtn = document.querySelector<HTMLButtonElement>(".notification-card.unread button")!;
  await act(async () => {
    firstReadBtn.click();
    await new Promise(resolve => setTimeout(resolve, 40));
  });

  const alert = document.querySelector('[role="alert"]')!;
  assert.ok(alert.textContent!.includes("Could not mark notification as read."));

  const retryBtn = alert.querySelector("button")!;
  await act(async () => {
    retryBtn.click();
    await new Promise(resolve => setTimeout(resolve, 50));
  });

  assert.equal(document.querySelector('[role="alert"]'), null);
  assert.equal(document.querySelector(".nav-badge")?.textContent, "3");

  // Unmount and remount to confirm read persistence after refetch
  await act(async () => { root!.unmount(); });
  root = undefined;
  await mount(NotificationsInbox);
  assert.equal(document.querySelector(".nav-badge")?.textContent, "3");
  const firstCardBadge = document.querySelector(".notification-card .civic-badge")!;
  assert.equal(firstCardBadge.textContent, "Read");
});

test("notification messages, navbar badge, and retry states translate between English and Bangla", async () => {
  resetStore();
  await mount(NotificationsInbox);

  const mainText = () => document.getElementById("main")!.textContent!;
  assert.ok(mainText().includes("A complaint has been assigned to you."));
  assert.ok(mainText().includes("A complaint has been reassigned to you."));
  assert.ok(mainText().includes("A complaint assigned to you has been reassigned to another worker."));
  assert.ok(mainText().includes("Work has been completed on your reported issue and is awaiting community review."));

  await toggleLanguage();

  assert.equal(document.querySelector<HTMLAnchorElement>(".nav-notifications")?.getAttribute("aria-label"), "বিজ্ঞপ্তি, ৪টি অপঠিত");
  assert.equal(document.querySelector(".nav-badge")?.textContent, "৪");
  assert.ok(mainText().includes("আপনাকে একটি অভিযোগের দায়িত্ব দেওয়া হয়েছে।"));
  assert.ok(mainText().includes("একটি অভিযোগের দায়িত্ব পরিবর্তন করে আপনাকে দেওয়া হয়েছে।"));
  assert.ok(mainText().includes("আপনার দায়িত্বে থাকা একটি অভিযোগ অন্য সেবাকর্মীকে দেওয়া হয়েছে।"));
  assert.ok(mainText().includes("আপনার জানানো সমস্যার কাজ সম্পন্ন হয়েছে এবং কমিউনিটি যাচাইয়ের অপেক্ষায় আছে।"));
  assert.ok(mainText().includes("বিস্তারিত দেখুন"));
});

test("switching accounts clears previous user notifications and updates unread count", async () => {
  resetStore();
  await mount(NotificationsInbox);
  assert.equal(document.querySelector(".nav-badge")?.textContent, "4");
  assert.equal(document.querySelectorAll(".notification-card").length, 20);

  // Switch to citizen-2 and trigger focus refresh
  currentUserId = "citizen-2";
  await act(async () => {
    window.dispatchEvent(new dom.window.Event("focus"));
    await new Promise(resolve => setTimeout(resolve, 60));
  });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 40)); });

  assert.equal(document.querySelector(".nav-badge")?.textContent, "1");
  assert.equal(document.querySelectorAll(".notification-card").length, 1);
  assert.ok(document.querySelector('.notification-card a[href="/complaints/c-999"]'));

  // Sign out clears notification entry & count
  signedIn = false;
  await act(async () => {
    window.dispatchEvent(new dom.window.Event("focus"));
    await new Promise(resolve => setTimeout(resolve, 50));
  });
  assert.equal(document.querySelector(".nav-notifications"), null);
});

test("failed inbox load shows empty fallback and retry recovers", async () => {
  resetStore();
  inboxFailure = true;
  await mount(NotificationsInbox);

  const alert = document.querySelector('[role="alert"]')!;
  assert.ok(alert.textContent!.includes("Could not load notifications."));

  inboxFailure = false;
  await act(async () => {
    alert.querySelector("button")!.click();
    await new Promise(resolve => setTimeout(resolve, 50));
  });
  assert.equal(document.querySelector('[role="alert"]'), null);
  assert.equal(document.querySelectorAll(".notification-card").length, 20);
});

