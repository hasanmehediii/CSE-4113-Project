const LETTER_RE = /[\u0980-\u09FFA-Za-z]/g;
const NOISE_RE = /[^\u0980-\u09FFA-Za-z0-9\s.,!?।\-]/g;

export interface TranscriptCheck {
  ok: boolean;
  text: string;
  reason?: "empty" | "invalid";
}

export function validateVoiceTranscript(raw: string): TranscriptCheck {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text) return { ok: false, text: "", reason: "empty" };
  const letters = text.match(LETTER_RE) ?? [];
  const words = text.split(" ").filter(word => /[\u0980-\u09FFA-Za-z]/.test(word));
  const noise = text.match(NOISE_RE) ?? [];
  if (letters.length < 6 || words.length < 2 || noise.length > letters.length) {
    return { ok: false, text, reason: "invalid" };
  }
  return { ok: true, text };
}
