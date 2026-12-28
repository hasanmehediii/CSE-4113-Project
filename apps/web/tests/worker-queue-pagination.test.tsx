import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { act } from "react";
import { JSDOM } from "jsdom";
import type { Root } from "react-dom/client";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import type { Complaint } from "../src/lib/civic";

let dom: JSDOM;
let root: Root | undefined;
let createRoot: typeof import("react-dom/client").createRoot;
let Providers: typeof import("../src/components/Providers").Providers;
let WorkerDashboard: typeof import("../src/components/WorkerDashboard").default;
let changePreference: typeof import("../src/lib/preferences").changePreference;

const originalFetch = globalThis.fetch;
const originalSetInterval = globalThis.setInterval;
const originalClearInterval = globalThis.clearInterval;

const router = {
  back() {},
  forward() {},
  refresh() {},
  push() {},
  replace() {},
  prefetch() {},
  bfcacheId: "test",
};

function makeComplaint(index: number, category = "blocked_drain"): Complaint {
  return {
    id: `c-${index}`,
    title: `Drain issue ${index}`,
    description: "Waterlogging on road",
    address: `Road ${index}`,
    category_code: category,
    kind: "complaint",
    condition: "bad",
    latitude: 23.75,
    longitude: 90.38,
    status: "open",
    priority: 50,
    priority_source: "rules",
    images: [],
    author_name: "Citizen",
    likes: 0,
    dislikes: 0,
    created_at: 1792058400,
  };
}

let assignmentsCount = 30;
let complaintsCount = 30;
let page2Error = "";
let pollCallback: (() => void) | null = null;
let capturedRequests: string[] = [];

before(async () => {
  dom = new JSDOM(
    "<!doctype html><html lang='en' data-theme='light'><body><div id='root'></div></body></html>",
    {
      url: "http://localhost:3000/worker",
      pretendToBeVisual: true,
    },
  );
  const window = dom.window;
  Object.assign(globalThis, {
    window,
    self: window,
    document: window.document,
    localStorage: window.localStorage,
    HTMLElement: window.HTMLElement,
    HTMLSelectElement: window.HTMLSelectElement,
    Element: window.Element,
    Node: window.Node,
    Event: window.Event,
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

  globalThis.setInterval = ((fn: () => void, ms?: number) => {
    if (ms === 20000) {
      pollCallback = fn;
      return 999 as unknown as ReturnType<typeof setInterval>;
    }
    return originalSetInterval(fn, ms);
  }) as typeof setInterval;
  globalThis.clearInterval = ((id: ReturnType<typeof setInterval>) => {
    if (Number(id) === 999) {
      pollCallback = null;
      return;
    }
    originalClearInterval(id);
  }) as typeof clearInterval;

  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    capturedRequests.push(`${url.pathname}${url.search}`);
    if (url.pathname.endsWith("/auth/me")) {
      return new Response(
        JSON.stringify({
          id: "w-1",
          name: "Worker",
          role: "worker",
          email_verified: true,
        }),
        { status: 200 },
      );
    }
    if (url.pathname.endsWith("/categories")) {
      return new Response(
        JSON.stringify([
          { code: "blocked_drain", label: "Blocked Drain", base_priority: 75 },
        ]),
        { status: 200 },
      );
    }
    if (url.pathname.endsWith("/workers/assignments")) {
      const offset = Number(url.searchParams.get("offset") || 0);
      const limit = Number(url.searchParams.get("limit") || 30);
      if (offset >= 30 && page2Error) {
        return new Response(JSON.stringify({ detail: page2Error }), {
          status: 503,
        });
      }
      const items = Array.from(
        { length: Math.max(0, Math.min(limit, assignmentsCount - offset)) },
        (_, idx) => {
          const number = offset + idx + 1;
          return {
            id: `a-${number}`,
            status: "active",
            complaint: makeComplaint(number),
          };
        },
      );
      return new Response(JSON.stringify(items), { status: 200 });
    }
    if (url.pathname.endsWith("/complaints")) {
      const offset = Number(url.searchParams.get("offset") || 0);
      const limit = Number(url.searchParams.get("limit") || 30);
      const items = Array.from(
        { length: Math.max(0, Math.min(limit, complaintsCount - offset)) },
        (_, idx) => {
          const number = offset + idx + 1;
          return makeComplaint(
            number,
            url.searchParams.get("category") || "blocked_drain",
          );
        },
      );
      return new Response(JSON.stringify(items), { status: 200 });
    }
    return new Response(JSON.stringify([]), { status: 200 });
  };

  ({ createRoot } = await import("react-dom/client"));
  ({ Providers } = await import("../src/components/Providers"));
  ({ default: WorkerDashboard } = await import(
    "../src/components/WorkerDashboard"
  ));
  ({ changePreference } = await import("../src/lib/preferences"));
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  assignmentsCount = 30;
  complaintsCount = 30;
  page2Error = "";
  pollCallback = null;
  capturedRequests = [];
  changePreference("language", "en");
  localStorage.clear();
});

after(() => {
  globalThis.fetch = originalFetch;
  globalThis.setInterval = originalSetInterval;
  globalThis.clearInterval = originalClearInterval;
  dom.window.close();
});

async function mountDashboard() {
  await act(async () => {
    root = createRoot(document.getElementById("root")!);
    root.render(
      <AppRouterContext.Provider value={router}>
        <Providers>
          <WorkerDashboard />
        </Providers>
      </AppRouterContext.Provider>,
    );
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
}

const findButton = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (btn) => btn.textContent?.trim() === text,
  )!;
const mainText = () => document.getElementById("main")!.textContent || "";

test("exact 30-item boundary returns to page 1, blocks Next until Refresh, and translates notice in Bangla", async () => {
  assignmentsCount = 30;
  await mountDashboard();

  assert.ok(mainText().includes("Page 1"));
  assert.equal(findButton("Next").disabled, false);

  await act(async () => {
    findButton("Next").click();
    await new Promise((resolve) => setTimeout(resolve, 80));
  });

  // Returned automatically to Page 1 with localized notice and blocked Next.
  assert.ok(mainText().includes("Page 1"));
  assert.equal(findButton("Next").disabled, true);
  assert.ok(
    mainText().includes("That page is empty. Returned to the previous page."),
  );

  // Switch to Bangla and verify translated notice and Refresh button.
  await act(async () => {
    changePreference("language", "bn");
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  assert.ok(
    mainText().includes(
      "এই পৃষ্ঠায় কোনো তথ্য নেই। আগের পৃষ্ঠায় ফিরিয়ে নেওয়া হয়েছে।",
    ),
  );
  const refreshBtn = findButton("রিফ্রেশ");
  assert.ok(refreshBtn);

  // New assignment arrives (#31); clicking Refresh clears the empty-page block so Next can reach it.
  assignmentsCount = 31;
  await act(async () => {
    refreshBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
  assert.equal(findButton("পরবর্তী").disabled, false);

  await act(async () => {
    findButton("পরবর্তী").click();
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
  assert.ok(mainText().includes("পৃষ্ঠা ২"));
  assert.equal(document.querySelectorAll(".civic-card").length, 1);
});

test("polling that empties page 2 returns to page 1 and keeps normal empty state on page 1", async () => {
  assignmentsCount = 31;
  await mountDashboard();

  await act(async () => {
    findButton("Next").click();
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
  assert.ok(mainText().includes("Page 2"));
  assert.equal(document.querySelectorAll(".civic-card").length, 1);

  // Last assignment on page 2 disappears before the next poll.
  assignmentsCount = 30;
  assert.ok(pollCallback);
  await act(async () => {
    pollCallback?.();
    await new Promise((resolve) => setTimeout(resolve, 80));
  });
  assert.ok(mainText().includes("Page 1"));
  assert.equal(findButton("Next").disabled, true);
  assert.ok(
    mainText().includes("That page is empty. Returned to the previous page."),
  );

  // If page 1 itself is empty, stay on page 1 with the normal empty state and no conflicting bounce notice.
  assignmentsCount = 0;
  await act(async () => {
    findButton("Refresh").click();
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
  assert.ok(mainText().includes("Page 1"));
  assert.ok(mainText().includes("No reports match this view yet."));
  assert.ok(
    !mainText().includes("That page is empty. Returned to the previous page."),
  );
});

test("a request failure on page 2 stays on page 2 and shows Retry without bouncing back", async () => {
  assignmentsCount = 30;
  page2Error = "Could not load assignments.";
  await mountDashboard();

  await act(async () => {
    findButton("Next").click();
    await new Promise((resolve) => setTimeout(resolve, 60));
  });

  assert.ok(mainText().includes("Page 2"));
  const alert = document.querySelector('[role="alert"]');
  assert.ok(
    alert && alert.textContent?.includes("Could not load assignments."),
  );
  assert.ok(alert.querySelector("button"));
  assert.ok(
    !mainText().includes("That page is empty. Returned to the previous page."),
  );
});

test("switching tab or category clears the empty-page notice and block", async () => {
  assignmentsCount = 30;
  complaintsCount = 31;
  await mountDashboard();

  await act(async () => {
    findButton("Next").click();
    await new Promise((resolve) => setTimeout(resolve, 80));
  });
  assert.equal(findButton("Next").disabled, true);
  assert.ok(
    mainText().includes("That page is empty. Returned to the previous page."),
  );

  // Switch to Unsolved tab -> notice cleared, Next enabled again.
  await act(async () => {
    findButton("Unsolved").click();
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
  assert.ok(
    !mainText().includes("That page is empty. Returned to the previous page."),
  );
  assert.equal(findButton("Next").disabled, false);

  // Switch category while preserving tab.
  const select = document.querySelector<HTMLSelectElement>("select")!;
  await act(async () => {
    select.value = "blocked_drain";
    select.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
  assert.ok(
    capturedRequests.some(
      (req) =>
        req.includes("/complaints?") && req.includes("category=blocked_drain"),
    ),
  );
  assert.equal(findButton("Next").disabled, false);
});
