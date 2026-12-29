import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { act, StrictMode } from "react";
import { JSDOM } from "jsdom";
import type { Root } from "react-dom/client";

let dom: JSDOM;
let root: Root | undefined;
let createRoot: typeof import("react-dom/client").createRoot;
let Providers: typeof import("../src/components/Providers").Providers;
let VoiceNoteRecorder: typeof import("../src/components/VoiceNoteRecorder").default;
let VOICE_NOTE_SECONDS: typeof import("../src/components/VoiceNoteRecorder").VOICE_NOTE_SECONDS;
let changePreference: typeof import("../src/lib/preferences").changePreference;

const originalFetch = globalThis.fetch;
const originalBlob = globalThis.Blob;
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

let uploadResult = {
  url: "/media/test-voice.webm",
  transcript: "Blocked drain near Mirpur 10",
  transcription_error: null as string | null,
};
let uploads: string[] = [];

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeStream(stopped: string[], label = "mic") {
  return {
    getTracks: () => [
      { stop: () => stopped.push(`${label}:1`) },
      { stop: () => stopped.push(`${label}:2`) },
    ],
  } as unknown as MediaStream;
}

class FakeRecorder {
  static instances: FakeRecorder[] = [];
  static throwOnConstruct = false;
  static throwOnStart = false;
  static isTypeSupported = () => true;
  state = "inactive";
  mimeType = "audio/webm";
  stream: MediaStream;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;

  constructor(stream: MediaStream) {
    if (FakeRecorder.throwOnConstruct) {
      throw new Error("Unsupported recorder");
    }
    this.stream = stream;
    FakeRecorder.instances.push(this);
  }

  start() {
    if (FakeRecorder.throwOnStart) {
      throw new Error("Start failed");
    }
    this.state = "recording";
  }

  stop() {
    if (this.state !== "recording") return;
    this.state = "inactive";
    this.ondataavailable?.({
      data: new globalThis.Blob(["audio-bytes"], { type: this.mimeType }),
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

  URL.createObjectURL = () => "blob:voice-preview";
  URL.revokeObjectURL = () => undefined;

  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/auth/me")) {
      return new Response(
        JSON.stringify({
          id: "u-1",
          name: "User",
          role: "citizen",
          email_verified: true,
        }),
        { status: 200 },
      );
    }
    if (url.pathname.endsWith("/auth/csrf")) {
      return new Response(JSON.stringify({ csrf_token: "csrf-1" }), {
        status: 200,
      });
    }
    if (url.pathname.endsWith("/media/voice")) {
      uploads.push(`voice${url.search}`);
      return new Response(JSON.stringify(uploadResult), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify([]), { status: 200 });
  };

  ({ createRoot } = await import("react-dom/client"));
  ({ Providers } = await import("../src/components/Providers"));
  ({ default: VoiceNoteRecorder, VOICE_NOTE_SECONDS } = await import(
    "../src/components/VoiceNoteRecorder"
  ));
  ({ changePreference } = await import("../src/lib/preferences"));
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  FakeRecorder.instances = [];
  FakeRecorder.throwOnConstruct = false;
  FakeRecorder.throwOnStart = false;
  uploads = [];
  uploadResult = {
    url: "/media/test-voice.webm",
    transcript: "Blocked drain near Mirpur 10",
    transcription_error: null,
  };
  if (originalMediaRecorder)
    Object.defineProperty(globalThis, "MediaRecorder", originalMediaRecorder);
  else delete (globalThis as Record<string, unknown>).MediaRecorder;
  if (originalMediaDevices)
    Object.defineProperty(navigator, "mediaDevices", originalMediaDevices);
  else delete (navigator as unknown as Record<string, unknown>).mediaDevices;
  changePreference("language", "en");
  localStorage.clear();
});

after(() => {
  globalThis.fetch = originalFetch;
  globalThis.Blob = originalBlob;
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  dom.window.close();
});

async function mountRecorder(options?: {
  onRecording?: (url: string | null) => void;
  onTranscript?: (text: string) => void;
  onBusy?: (busy: boolean) => void;
  strict?: boolean;
}) {
  await act(async () => {
    root = createRoot(document.getElementById("root")!);
    const node = (
      <Providers>
        <VoiceNoteRecorder
          onRecording={options?.onRecording ?? (() => undefined)}
          onTranscript={options?.onTranscript ?? (() => undefined)}
          onBusy={options?.onBusy}
        />
      </Providers>
    );
    root.render(options?.strict ? <StrictMode>{node}</StrictMode> : node);
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

test("rapid double clicks while microphone permission is pending trigger only one request with EN/BN feedback", async () => {
  const pending = deferred<MediaStream>();
  const stopped: string[] = [];
  let calls = 0;
  const busyStates: boolean[] = [];

  Object.defineProperty(globalThis, "MediaRecorder", {
    configurable: true,
    value: FakeRecorder,
  });
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia() {
        calls += 1;
        return pending.promise;
      },
    },
  });

  await mountRecorder({
    onBusy: (busy) => busyStates.push(busy),
    strict: true,
  });
  const startBtn =
    document.querySelector<HTMLButtonElement>(".voice-note-start")!;

  await act(async () => {
    startBtn.click();
    startBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

  assert.equal(calls, 1);
  assert.equal(
    document.querySelector(".voice-note")?.getAttribute("data-phase"),
    "requesting",
  );
  assert.equal(startBtn.disabled, true);
  assert.equal(startBtn.getAttribute("aria-busy"), "true");
  assert.ok(startBtn.textContent?.includes("Requesting microphone…"));
  assert.ok(
    document
      .querySelector('[role="status"]')
      ?.textContent?.includes("Waiting for microphone permission…"),
  );
  assert.equal(busyStates.at(-1), true);

  await act(async () => {
    changePreference("language", "bn");
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  assert.ok(
    startBtn.textContent?.includes("মাইক্রোফোনের অনুমতি চাওয়া হচ্ছে…"),
  );
  assert.ok(
    document
      .querySelector('[role="status"]')
      ?.textContent?.includes("মাইক্রোফোন অনুমতির জন্য অপেক্ষা করা হচ্ছে…"),
  );

  await act(async () => {
    pending.resolve(makeStream(stopped, "mic"));
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  assert.equal(
    document.querySelector(".voice-note")?.getAttribute("data-phase"),
    "recording",
  );
  assert.equal(FakeRecorder.instances.length, 1);
  assert.deepEqual(stopped, []);
});

test("unmounting while microphone permission is pending stops late stream tracks and does not start recording", async () => {
  const pending = deferred<MediaStream>();
  const stopped: string[] = [];

  Object.defineProperty(globalThis, "MediaRecorder", {
    configurable: true,
    value: FakeRecorder,
  });
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: () => pending.promise },
  });

  await mountRecorder();
  await act(async () => {
    document.querySelector<HTMLButtonElement>(".voice-note-start")!.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

  assert.equal(
    document.querySelector(".voice-note")?.getAttribute("data-phase"),
    "requesting",
  );

  await act(async () => {
    root!.unmount();
    root = undefined;
  });

  await act(async () => {
    pending.resolve(makeStream(stopped, "late"));
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  assert.deepEqual(stopped, ["late:1", "late:2"]);
  assert.equal(FakeRecorder.instances.length, 0);
});

test("recorder initialization failure releases stream, clears pending state, shows localized error, and allows retry", async () => {
  const stopped: string[] = [];
  let attempt = 0;

  Object.defineProperty(globalThis, "MediaRecorder", {
    configurable: true,
    value: FakeRecorder,
  });
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      async getUserMedia() {
        attempt += 1;
        return makeStream(stopped, `attempt${attempt}`);
      },
    },
  });

  FakeRecorder.throwOnConstruct = true;
  await mountRecorder();

  await act(async () => {
    document.querySelector<HTMLButtonElement>(".voice-note-start")!.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  assert.equal(
    document.querySelector(".voice-note")?.getAttribute("data-phase"),
    "idle",
  );
  assert.deepEqual(stopped, ["attempt1:1", "attempt1:2"]);
  assert.ok(
    document
      .querySelector('[role="alert"]')
      ?.textContent?.includes("Could not start voice recording."),
  );
  assert.equal(
    document.querySelector<HTMLButtonElement>(".voice-note-start")!.disabled,
    false,
  );

  await act(async () => {
    changePreference("language", "bn");
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  assert.ok(
    document
      .querySelector('[role="alert"]')
      ?.textContent?.includes("ভয়েস রেকর্ডিং শুরু করা যায়নি।"),
  );

  FakeRecorder.throwOnConstruct = false;
  await act(async () => {
    document.querySelector<HTMLButtonElement>(".voice-note-start")!.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  assert.equal(document.querySelector('[role="alert"]'), null);
  assert.equal(
    document.querySelector(".voice-note")?.getAttribute("data-phase"),
    "recording",
  );
  assert.equal(FakeRecorder.instances.length, 1);
});

test("recorder start failure cleans up stream and a subsequent successful recording stops at the time limit and attaches transcript", async () => {
  const stopped: string[] = [];
  const recordings: (string | null)[] = [];
  const transcripts: string[] = [];
  let intervalCallback: (() => void) | null = null;
  let clearedIntervals = 0;

  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  globalThis.setInterval = ((fn: () => void) => {
    intervalCallback = fn;
    return 42 as unknown as ReturnType<typeof setInterval>;
  }) as typeof setInterval;
  globalThis.clearInterval = ((id: ReturnType<typeof setInterval>) => {
    if (Number(id) === 42) {
      clearedIntervals += 1;
      intervalCallback = null;
    }
  }) as typeof clearInterval;

  try {
    Object.defineProperty(globalThis, "MediaRecorder", {
      configurable: true,
      value: FakeRecorder,
    });
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        async getUserMedia() {
          return makeStream(stopped, "rec");
        },
      },
    });

    FakeRecorder.throwOnStart = true;
    await mountRecorder({
      onRecording: (url) => recordings.push(url),
      onTranscript: (text) => transcripts.push(text),
    });

    await act(async () => {
      document.querySelector<HTMLButtonElement>(".voice-note-start")!.click();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    assert.equal(
      document.querySelector(".voice-note")?.getAttribute("data-phase"),
      "idle",
    );
    assert.equal(stopped.length, 2);

    FakeRecorder.throwOnStart = false;
    await act(async () => {
      document.querySelector<HTMLButtonElement>(".voice-note-start")!.click();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    assert.equal(
      document.querySelector(".voice-note")?.getAttribute("data-phase"),
      "recording",
    );
    assert.ok(intervalCallback);

    await act(async () => {
      for (let tick = 0; tick < VOICE_NOTE_SECONDS; tick += 1) {
        intervalCallback?.();
      }
      await new Promise((resolve) => setTimeout(resolve, 40));
    });

    assert.ok(clearedIntervals >= 1);
    assert.equal(stopped.length, 4);
    assert.deepEqual(
      uploads,
      ["voice?language=en"],
      `phase=${document.querySelector(".voice-note")?.getAttribute("data-phase")} alert=${document.querySelector('[role="alert"]')?.textContent}`,
    );
    assert.equal(recordings.at(-1), "/media/test-voice.webm");
    assert.deepEqual(transcripts, ["Blocked drain near Mirpur 10"]);
    assert.equal(
      document.querySelector(".voice-note")?.getAttribute("data-phase"),
      "ready",
    );
  } finally {
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
  }
});
