import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { act } from "react";
import { JSDOM } from "jsdom";
import type { Root } from "react-dom/client";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";

let dom: JSDOM;
let root: Root | undefined;
let createRoot: typeof import("react-dom/client").createRoot;
let Providers: typeof import("../src/components/Providers").Providers;
let ReportComposer: typeof import("../src/components/ReportComposer").default;
let changePreference: typeof import("../src/lib/preferences").changePreference;

const originalFetch = globalThis.fetch;
const originalFormData = globalThis.FormData;
const originalBlob = globalThis.Blob;
const originalMediaDevices = Object.getOwnPropertyDescriptor(
  navigator,
  "mediaDevices",
);
const originalGeolocation = Object.getOwnPropertyDescriptor(
  navigator,
  "geolocation",
);
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;
let originalPlay: typeof HTMLMediaElement.prototype.play;
let originalGetContext: typeof HTMLCanvasElement.prototype.getContext;
let originalToBlob: typeof HTMLCanvasElement.prototype.toBlob;

let uploadCalls: string[] = [];
let uploadPlan: ("ok" | "fail")[] = [];
let uploadCounter = 0;
let previewCounter = 0;
let complaintFailMessage = "";
let submittedComplaints: Record<string, unknown>[] = [];
let pushedPaths: string[] = [];

const router = {
  back() {},
  forward() {},
  refresh() {},
  push(href: string) {
    pushedPaths.push(href);
  },
  replace() {},
  prefetch() {},
  bfcacheId: "test",
};

before(async () => {
  dom = new JSDOM(
    "<!doctype html><html lang='en' data-theme='light'><body><div id='root'></div></body></html>",
    {
      url: "http://localhost:3000/complaints/new",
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
    HTMLInputElement: window.HTMLInputElement,
    HTMLSelectElement: window.HTMLSelectElement,
    HTMLTextAreaElement: window.HTMLTextAreaElement,
    HTMLMediaElement: window.HTMLMediaElement,
    HTMLCanvasElement: window.HTMLCanvasElement,
    Element: window.Element,
    Node: window.Node,
    Event: window.Event,
    FormData: window.FormData,
    Blob: window.Blob,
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

  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition(success: PositionCallback) {
        success({
          coords: { latitude: 23.7601, longitude: 90.3802 },
          timestamp: Date.now(),
        } as GeolocationPosition);
      },
    },
  });
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      async getUserMedia() {
        return { getTracks: () => [{ stop: () => undefined }] };
      },
    },
  });
  originalPlay = window.HTMLMediaElement.prototype.play;
  originalGetContext = window.HTMLCanvasElement.prototype.getContext;
  originalToBlob = window.HTMLCanvasElement.prototype.toBlob;
  window.HTMLMediaElement.prototype.play = async () => undefined;
  Object.defineProperty(window.HTMLVideoElement.prototype, "videoWidth", {
    configurable: true,
    value: 640,
  });
  Object.defineProperty(window.HTMLVideoElement.prototype, "videoHeight", {
    configurable: true,
    value: 480,
  });
  window.HTMLCanvasElement.prototype.getContext = (() => ({
    drawImage: () => undefined,
  })) as unknown as typeof window.HTMLCanvasElement.prototype.getContext;
  window.HTMLCanvasElement.prototype.toBlob = function toBlob(
    callback: BlobCallback,
  ) {
    callback(
      new window.Blob([`photo-bytes-${previewCounter + 1}`], {
        type: "image/jpeg",
      }),
    );
  };
  URL.createObjectURL = () => {
    previewCounter += 1;
    return `blob:preview-${previewCounter}`;
  };
  URL.revokeObjectURL = () => undefined;

  globalThis.fetch = async (input, options) => {
    const url = new URL(String(input));
    const path = url.pathname;
    if (path.endsWith("/auth/me")) {
      return new Response(
        JSON.stringify({
          id: "u-1",
          name: "Citizen",
          role: "citizen",
          email_verified: true,
        }),
        { status: 200 },
      );
    }
    if (path.endsWith("/auth/csrf")) {
      return new Response(JSON.stringify({ csrf_token: "test-csrf" }), {
        status: 200,
      });
    }
    if (path.endsWith("/categories")) {
      return new Response(
        JSON.stringify([
          { code: "blocked_drain", label: "Blocked Drain", base_priority: 75 },
        ]),
        { status: 200 },
      );
    }
    if (path.endsWith("/map/roads")) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (path.endsWith("/incidents/suggest")) {
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    }
    if (path.endsWith("/media") && options?.method === "POST") {
      const action = uploadPlan.shift() ?? "ok";
      const label = `attempt-${uploadCalls.length + 1}`;
      uploadCalls.push(label);
      if (action === "fail") {
        return new Response(
          JSON.stringify({ detail: "Temporary upload error" }),
          { status: 503 },
        );
      }
      uploadCounter += 1;
      return new Response(
        JSON.stringify({ url: `/media/photo-${uploadCounter}.jpg` }),
        {
          status: 201,
          headers: { "Content-Type": "application/json" },
        },
      );
    }
    if (path.endsWith("/complaints") && options?.method === "POST") {
      const body = JSON.parse(String(options.body || "{}"));
      submittedComplaints.push(body);
      if (complaintFailMessage) {
        const msg = complaintFailMessage;
        complaintFailMessage = "";
        return new Response(JSON.stringify({ detail: msg }), { status: 422 });
      }
      return new Response(JSON.stringify({ id: "report-99", ...body }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify([]), { status: 200 });
  };

  ({ createRoot } = await import("react-dom/client"));
  ({ Providers } = await import("../src/components/Providers"));
  ({ default: ReportComposer } = await import(
    "../src/components/ReportComposer"
  ));
  ({ changePreference } = await import("../src/lib/preferences"));
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  uploadCalls = [];
  uploadPlan = [];
  uploadCounter = 0;
  previewCounter = 0;
  complaintFailMessage = "";
  submittedComplaints = [];
  pushedPaths = [];
  changePreference("language", "en");
  localStorage.clear();
});

after(() => {
  globalThis.fetch = originalFetch;
  globalThis.FormData = originalFormData;
  globalThis.Blob = originalBlob;
  if (originalMediaDevices)
    Object.defineProperty(navigator, "mediaDevices", originalMediaDevices);
  if (originalGeolocation)
    Object.defineProperty(navigator, "geolocation", originalGeolocation);
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  dom.window.HTMLMediaElement.prototype.play = originalPlay;
  dom.window.HTMLCanvasElement.prototype.getContext = originalGetContext;
  dom.window.HTMLCanvasElement.prototype.toBlob = originalToBlob;
  dom.window.close();
});

async function mountComposer() {
  await act(async () => {
    root = createRoot(document.getElementById("root")!);
    root.render(
      <AppRouterContext.Provider value={router}>
        <Providers>
          <ReportComposer />
        </Providers>
      </AppRouterContext.Provider>,
    );
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
}

async function setInput(selector: string, value: string) {
  const el = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    selector,
  )!;
  const proto =
    el.tagName === "TEXTAREA"
      ? dom.window.HTMLTextAreaElement.prototype
      : dom.window.HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    el.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  });
}

async function capturePhoto() {
  const openBtn = document.querySelector<HTMLButtonElement>(".camera-open")!;
  await act(async () => {
    openBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
  const snapBtn = document.querySelector<HTMLButtonElement>(".camera-shutter")!;
  await act(async () => {
    snapBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
}

async function submitForm() {
  const form = document.querySelector<HTMLFormElement>("form.report-composer")!;
  await act(async () => {
    form.dispatchEvent(
      new dom.window.Event("submit", { bubbles: true, cancelable: true }),
    );
    await new Promise((resolve) => setTimeout(resolve, 80));
  });
}

test("reuses successful photo uploads across failed upload retry, validation error, removal, and replacement in order", async () => {
  await mountComposer();

  await setInput('input[name="title"]', "Blocked drain at Dhanmondi 12");
  await setInput(
    'textarea[name="description"]',
    "Standing water blocking the entire road after morning rain.",
  );
  await setInput('input[name="address"]', "Dhanmondi Road 12");
  const category = document.querySelector<HTMLSelectElement>(
    'select[name="category_code"]',
  )!;
  await act(async () => {
    category.value = "blocked_drain";
    category.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  });

  // Capture 3 photos.
  await capturePhoto();
  await capturePhoto();
  await capturePhoto();
  assert.equal(document.querySelectorAll(".report-photo-list li").length, 3);

  // Attempt 1: photo 1 & 2 succeed, photo 3 fails.
  uploadPlan = ["ok", "ok", "fail"];
  await submitForm();

  assert.equal(uploadCalls.length, 3);
  assert.equal(submittedComplaints.length, 0);
  const statuses = () =>
    [...document.querySelectorAll(".report-photo-list li")].map((li) =>
      li.getAttribute("data-upload-status"),
    );
  assert.deepEqual(statuses(), ["uploaded", "uploaded", "failed"]);
  assert.ok(
    document
      .querySelector(".report-photo-status.failed")
      ?.textContent?.includes("Upload failed — will retry"),
  );

  // Check Bangla feedback for uploaded / failed photo statuses.
  await act(async () => {
    changePreference("language", "bn");
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  assert.ok(
    document
      .querySelector(".report-photo-status.uploaded")
      ?.textContent?.includes("আপলোড হয়েছে"),
  );
  assert.ok(
    document
      .querySelector(".report-photo-status.failed")
      ?.textContent?.includes("আপলোড হয়নি — আবার চেষ্টা করা হবে"),
  );
  await act(async () => {
    changePreference("language", "en");
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  // Attempt 2: only photo 3 uploads; then /complaints fails validation (422).
  uploadPlan = ["ok"];
  complaintFailMessage = "Title is invalid";
  await submitForm();

  assert.equal(uploadCalls.length, 4); // only 1 new upload (photo 3)
  assert.deepEqual(statuses(), ["uploaded", "uploaded", "uploaded"]);
  assert.equal(submittedComplaints.length, 1);
  assert.deepEqual(submittedComplaints[0].images, [
    "/media/photo-1.jpg",
    "/media/photo-2.jpg",
    "/media/photo-3.jpg",
  ]);

  // Remove photo 2, then capture a replacement photo (photo 4).
  const removeBtns = [
    ...document.querySelectorAll<HTMLButtonElement>(
      ".report-photo-list li button",
    ),
  ];
  await act(async () => {
    removeBtns[1].click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  assert.equal(document.querySelectorAll(".report-photo-list li").length, 2);
  await capturePhoto();
  assert.deepEqual(statuses(), ["uploaded", "uploaded", "pending"]);

  // Attempt 3: only the new replacement photo uploads; final payload preserves exact order [1, 3, 4].
  uploadPlan = ["ok"];
  await submitForm();

  assert.equal(uploadCalls.length, 5); // only 1 new upload (replacement photo 4)
  assert.equal(submittedComplaints.length, 2);
  assert.deepEqual(submittedComplaints[1].images, [
    "/media/photo-1.jpg",
    "/media/photo-3.jpg",
    "/media/photo-4.jpg",
  ]);
  assert.deepEqual(pushedPaths, ["/complaints/report-99"]);
});
