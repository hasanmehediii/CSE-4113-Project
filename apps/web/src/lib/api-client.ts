const origin = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
const base = origin.endsWith("/api/v1") ? origin : `${origin}/api/v1`;
export class ApiError extends Error {
  constructor(public status: number, public detail: string) { super(detail); }
}
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    ...options, credentials: "include", cache: "no-store",
    headers: { "Content-Type": "application/json", ...options.headers },
    signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(error => {
    if (response.status === 204) return {};
    if (error instanceof SyntaxError) {
      if (!response.ok) return {};
      throw new ApiError(502, "Invalid server response. Please try again.");
    }
    // An aborted or disconnected response body must not look like a successful save.
    throw error;
  });
  if (!response.ok) {
    const detail = typeof body.detail === "string" ? body.detail : Array.isArray(body.detail)
      ? body.detail.map((issue: { loc?: (string | number)[]; msg?: string }) => `${(issue.loc || []).filter(part => part !== "body").join(" · ")}: ${issue.msg || "Invalid value"}`).join(". ")
      : "Invalid request";
    throw new ApiError(response.status, detail);
  }
  return body as T;
}
// Mutations are serialized because the server rotates session-bound CSRF cookies.
let mutations: Promise<unknown> = Promise.resolve();
let csrfToken: string | null = null;
async function csrf() {
  if (!csrfToken) csrfToken = (await api<{ csrf_token: string }>("/auth/csrf")).csrf_token;
  return csrfToken;
}
export function mediaUrl(url: string) {
  return url.startsWith("/media/") ? `${origin.replace(/\/api\/v1$/, "")}${url}` : url;
}
function uploadFile<T extends { url: string }>(path: string, file: Blob, name: string, failure: string, timeout: number): Promise<T> {
  const request = mutations.then(async () => {
    const body = new FormData(); body.set("file", file, name);
    const send = async () => fetch(`${base}${path}`, { method: "POST", credentials: "include", headers: { "X-CSRF-Token": await csrf() }, body, signal: AbortSignal.timeout(timeout) });
    let response = await send();
    let result = await response.json().catch(() => ({}));
    if (response.status === 403 && result.detail === "Invalid CSRF token") {
      csrfToken = null; response = await send();
      result = await response.json().catch(() => ({}));
    }
    if (!response.ok) throw new ApiError(response.status, typeof result.detail === "string" ? result.detail : failure);
    if (typeof result.url !== "string" || !result.url.startsWith("/media/")) throw new Error(failure);
    return result as T;
  });
  mutations = request.catch(() => undefined);
  return request;
}
export async function uploadImage(file: Blob, name = file instanceof File ? file.name : "camera.jpg"): Promise<string> {
  return (await uploadFile<{ url: string }>("/media", file, name, "Image upload failed", 15000)).url;
}
export interface VoiceNoteUpload { url: string; transcript: string | null; language: string | null; transcription_error: string | null }
/** Stores the recording and transcribes it with the open-source Whisper model (CPU; up to a few minutes). */
export function uploadVoiceNote(recording: Blob, language: "bn" | "en"): Promise<VoiceNoteUpload> {
  const extension = recording.type.includes("mp4") ? "m4a" : recording.type.includes("ogg") ? "ogg" : "webm";
  return uploadFile<VoiceNoteUpload>(`/media/voice?language=${language}`, recording, `voice-note.${extension}`, "Voice note upload failed", 240000);
}
export function mutate<T>(path: string, data?: unknown, method = "POST"): Promise<T> {
  const request = mutations.then(async () => {
    const send = async () => api<T>(path, { method, headers: { "X-CSRF-Token": await csrf() }, body: data === undefined ? undefined : JSON.stringify(data) });
    let result: T;
    try { result = await send(); }
    catch (error) {
      if (!(error instanceof ApiError) || error.status !== 403 || error.detail !== "Invalid CSRF token") throw error;
      // This rejection occurs before the handler, so retrying cannot duplicate a mutation.
      csrfToken = null;
      result = await send();
    }
    if (["/auth/login", "/auth/google", "/auth/logout", "/auth/logout-all", "/auth/reset-password"].includes(path)) csrfToken = null;
    return result;
  });
  mutations = request.catch(() => undefined);
  return request;
}
