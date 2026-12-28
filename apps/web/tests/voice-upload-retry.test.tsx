import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { act } from "react";
import { JSDOM } from "jsdom";
import type { Root } from "react-dom/client";

let dom: JSDOM;
let root: Root | undefined;
let createRoot: typeof import("react-dom/client").createRoot;
let Providers: typeof import("../src/components/Providers").Providers;
let VoiceNoteRecorder: typeof import("../src/components/VoiceNoteRecorder").default;
let changePreference: typeof import("../src/lib/preferences").changePreference;

const originalFetch = globalThis.fetch;
const originalMediaRecorder = Object.getOwnPropertyDescriptor(
  globalThis,
  "MediaRecorder",
);
const originalMediaDevices = Object.getOwnPropertyDescriptor(
  navigator,
  "mediaDevices",
);
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

let getUserMediaCalls = 0;
let uploadCalls = 0;
let revokedUrls: string[] = [];
let previewSeq = 0;
let uploadHandler: (() => Promise<Response>) | null = null;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

class FakeRecorder {
  static isTypeSupported = () => true;
  state = "inactive";
  mimeType = "audio/webm";
  stream: MediaStream;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;

  constructor(stream: MediaStream) {
    this.stream = stream;
  }

  start() {
    this.state = "recording";
  }

  stop() {
    if (this.state !== "recording") return;
    this.state = "inactive";
    this.ondataavailable?.({
      data: new Blob(["voice-bytes"], { type: this.mimeType }),
    });
    this.onstop?.();
  }
}

before(async () => {
  dom = new JSDOM(
    "<!doctype html><html lang='en' data-theme='light'><body><div id='root'></div></body></html>",
    {
      url: "http://localhost:3000",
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

  URL.createObjectURL = () => {
    previewSeq += 1;
    return `blob:voice-${previewSeq}`;
  };
  URL.revokeObjectURL = (url) => {
    revokedUrls.push(String(url));
  };

  Object.defineProperty(globalThis, "MediaRecorder", {
    configurable: true,
    value: FakeRecorder,
  });
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      async getUserMedia() {
        getUserMediaCalls += 1;
        return { getTracks: () => [{ stop: () => undefined }] };
      },
    },
  });

  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/auth/me")) {
      return new Response(
        JSON.stringify({
          id: "u-1",
          name: "Citizen",
          role: "citizen",
          email_verified: true,
        }),
        {
          status: 200,
        },
      );
    }
    if (url.pathname.endsWith("/auth/csrf")) {
      return new Response(JSON.stringify({ csrf_token: "csrf-1" }), {
        status: 200,
      });
    }
    if (url.pathname.endsWith("/media/voice")) {
      uploadCalls += 1;
      if (uploadHandler) return uploadHandler();
      return new Response(
        JSON.stringify({
          url: "/media/voice-1.webm",
          transcript: "Waterlogging near Mirpur 10",
          language: "en",
          transcription_error: null,
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(JSON.stringify([]), { status: 200 });
  };

  ({ createRoot } = await import("react-dom/client"));
  ({ Providers } = await import("../src/components/Providers"));
  ({ default: VoiceNoteRecorder } = await import(
    "../src/components/VoiceNoteRecorder"
  ));
  ({ changePreference } = await import("../src/lib/preferences"));
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  getUserMediaCalls = 0;
  uploadCalls = 0;
  revokedUrls = [];
  previewSeq = 0;
  uploadHandler = null;
  changePreference("language", "en");
  localStorage.clear();
});

after(() => {
  globalThis.fetch = originalFetch;
  if (originalMediaRecorder)
    Object.defineProperty(globalThis, "MediaRecorder", originalMediaRecorder);
  if (originalMediaDevices)
    Object.defineProperty(navigator, "mediaDevices", originalMediaDevices);
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  dom.window.close();
});

async function mountRecorder(options?: {
  onRecording?: (url: string | null) => void;
  onTranscript?: (text: string) => void;
}) {
  await act(async () => {
    root = createRoot(document.getElementById("root")!);
    root.render(
      <Providers>
        <VoiceNoteRecorder
          onRecording={options?.onRecording ?? (() => undefined)}
          onTranscript={options?.onTranscript ?? (() => undefined)}
        />
      </Providers>,
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

async function recordShortNote() {
  await act(async () => {
    document.querySelector<HTMLButtonElement>(".voice-note-start")!.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  await act(async () => {
    document.querySelector<HTMLButtonElement>(".voice-note-stop")!.click();
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
}

test("failed voice upload preserves playback, allows retry without microphone access in EN/BN, and applies transcript once", async () => {
  const recordings: (string | null)[] = [];
  const transcripts: string[] = [];
  uploadHandler = async () =>
    new Response(JSON.stringify({ detail: "Voice note upload failed" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });

  await mountRecorder({
    onRecording: (url) => recordings.push(url),
    onTranscript: (text) => transcripts.push(text),
  });

  await recordShortNote();

  assert.equal(getUserMediaCalls, 1);
  assert.equal(uploadCalls, 1);
  assert.equal(
    document.querySelector(".voice-note")?.getAttribute("data-phase"),
    "retry",
  );
  assert.equal(
    document
      .querySelector<HTMLAudioElement>(".voice-note-preview")
      ?.getAttribute("src"),
    "blob:voice-1",
  );
  assert.deepEqual(revokedUrls, []);
  assert.ok(
    document.body.textContent?.includes("Not attached to your report yet."),
  );
  assert.ok(document.querySelector(".voice-note-retry"));
  assert.ok(document.querySelector(".voice-note-remove"));

  // Check Bangla labels for retry, discard, and attachment status.
  await act(async () => {
    changePreference("language", "bn");
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  assert.equal(
    document.querySelector(".voice-note-retry")?.textContent,
    "আবার আপলোড করুন",
  );
  assert.equal(
    document.querySelector(".voice-note-remove")?.textContent,
    "রেকর্ডিং মুছে ফেলুন",
  );
  assert.ok(
    document.body.textContent?.includes(
      "ভয়েস নোটটি এখনো প্রতিবেদনে যুক্ত হয়নি।",
    ),
  );

  // Retry succeeds without calling getUserMedia again; double-click only triggers one upload.
  const pendingRetry = deferred<Response>();
  uploadHandler = () => pendingRetry.promise;
  await act(async () => {
    const retryBtn =
      document.querySelector<HTMLButtonElement>(".voice-note-retry")!;
    retryBtn.click();
    retryBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  assert.equal(uploadCalls, 2);
  assert.equal(getUserMediaCalls, 1);

  await act(async () => {
    pendingRetry.resolve(
      new Response(
        JSON.stringify({
          url: "/media/voice-1.webm",
          transcript: "Waterlogging near Mirpur 10",
          language: "bn",
          transcription_error: null,
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      ),
    );
    await new Promise((resolve) => setTimeout(resolve, 40));
  });

  assert.equal(
    document.querySelector(".voice-note")?.getAttribute("data-phase"),
    "ready",
  );
  assert.equal(recordings.at(-1), "/media/voice-1.webm");
  assert.deepEqual(transcripts, ["Waterlogging near Mirpur 10"]);
  assert.ok(document.body.textContent?.includes("ভয়েস নোট যুক্ত আছে।"));
});

test("discarding a retryable recording releases preview and clears attachment", async () => {
  const recordings: (string | null)[] = [];
  uploadHandler = async () =>
    new Response(JSON.stringify({ detail: "Temporary outage" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });

  await mountRecorder({ onRecording: (url) => recordings.push(url) });
  await recordShortNote();

  assert.equal(
    document.querySelector(".voice-note")?.getAttribute("data-phase"),
    "retry",
  );
  await act(async () => {
    document.querySelector<HTMLButtonElement>(".voice-note-remove")!.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  assert.equal(
    document.querySelector(".voice-note")?.getAttribute("data-phase"),
    "idle",
  );
  assert.equal(document.querySelector(".voice-note-preview"), null);
  assert.deepEqual(revokedUrls, ["blob:voice-1"]);
  assert.equal(recordings.at(-1), null);
});

test("unmounting while a retry upload is in flight ignores stale response and revokes preview", async () => {
  const recordings: (string | null)[] = [];
  const transcripts: string[] = [];
  const pendingUpload = deferred<Response>();
  uploadHandler = () => pendingUpload.promise;

  await mountRecorder({
    onRecording: (url) => recordings.push(url),
    onTranscript: (text) => transcripts.push(text),
  });
  await recordShortNote();
  assert.equal(uploadCalls, 1);

  await act(async () => {
    root!.unmount();
    root = undefined;
  });
  assert.deepEqual(revokedUrls, ["blob:voice-1"]);

  await act(async () => {
    pendingUpload.resolve(
      new Response(
        JSON.stringify({
          url: "/media/late.webm",
          transcript: "Should be ignored",
          language: "en",
          transcription_error: null,
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      ),
    );
    await new Promise((resolve) => setTimeout(resolve, 30));
  });

  assert.equal(recordings.includes("/media/late.webm"), false);
  assert.deepEqual(transcripts, []);
});

test("unreadable audio (HTTP 422) does not enter retry state and releases preview", async () => {
  uploadHandler = async () =>
    new Response(
      JSON.stringify({
        detail: "The recording could not be read. Record it again.",
      }),
      {
        status: 422,
        headers: { "Content-Type": "application/json" },
      },
    );

  await mountRecorder();
  await recordShortNote();

  assert.equal(
    document.querySelector(".voice-note")?.getAttribute("data-phase"),
    "idle",
  );
  assert.equal(document.querySelector(".voice-note-retry"), null);
  assert.equal(document.querySelector(".voice-note-preview"), null);
  assert.deepEqual(revokedUrls, ["blob:voice-1"]);
  assert.ok(
    document
      .querySelector('[role="alert"]')
      ?.textContent?.includes("The recording could not be read."),
  );
});

test("successful upload with unavailable transcription still attaches recording", async () => {
  const recordings: (string | null)[] = [];
  const transcripts: string[] = [];
  uploadHandler = async () =>
    new Response(
      JSON.stringify({
        url: "/media/voice-no-transcript.webm",
        transcript: null,
        language: "en",
        transcription_error:
          "Voice-to-text is unavailable right now. Your recording is attached; type a short description instead.",
      }),
      { status: 201, headers: { "Content-Type": "application/json" } },
    );

  await mountRecorder({
    onRecording: (url) => recordings.push(url),
    onTranscript: (text) => transcripts.push(text),
  });
  await recordShortNote();

  assert.equal(
    document.querySelector(".voice-note")?.getAttribute("data-phase"),
    "ready",
  );
  assert.equal(recordings.at(-1), "/media/voice-no-transcript.webm");
  assert.deepEqual(transcripts, []);
  assert.ok(document.body.textContent?.includes("Voice note attached."));
  assert.ok(
    document.body.textContent?.includes(
      "Voice-to-text is unavailable right now.",
    ),
  );
});
