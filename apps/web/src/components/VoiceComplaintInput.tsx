"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useApp } from "./Providers";
import { api, apiBase } from "@/lib/api-client";
import { validateVoiceTranscript } from "@/lib/voice-transcript";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const subscribeNoop = () => () => {};
const getSpeechSupport = () => Boolean(getSpeechCtor());
const getRecorderSupport = () =>
  typeof navigator !== "undefined"
  && Boolean(navigator.mediaDevices?.getUserMedia)
  && typeof MediaRecorder !== "undefined";
const getServerSupport = () => false;

export default function VoiceComplaintInput({
  disabled,
  onTranscript,
}: {
  disabled?: boolean;
  onTranscript: (text: string) => void;
}) {
  const { t } = useApp();
  const [phase, setPhase] = useState<"idle" | "requesting" | "listening" | "recording" | "processing">("idle");
  const [interim, setInterim] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const hasSpeech = useSyncExternalStore(subscribeNoop, getSpeechSupport, getServerSupport);
  const hasRecorder = useSyncExternalStore(subscribeNoop, getRecorderSupport, getServerSupport);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const finalBufferRef = useRef("");

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach(track => track.stop());
    };
  }, []);

  function commitTranscript(raw: string) {
    const check = validateVoiceTranscript(raw);
    if (!check.ok) {
      setError(
        t(
          "Could not capture a clear Bengali description. Please speak a full sentence and retry, or type below.",
          "স্পষ্ট বাংলা বিবরণ পাওয়া যায়নি। দয়া করে পূর্ণ বাক্যে আবার বলুন অথবা নিচে টাইপ করুন।",
        ),
      );
      setStatus("");
      return;
    }
    onTranscript(check.text);
    setError("");
    setStatus(
      t(
        "Voice text added below. Review and edit it before publishing your report.",
        "ভয়েস থেকে পাওয়া লেখা নিচে যোগ হয়েছে। জমা দেওয়ার আগে দেখে ও প্রয়োজনমতো সম্পাদনা করে নিন।",
      ),
    );
  }

  function startSpeechRecognition() {
    const Ctor = getSpeechCtor();
    if (!Ctor) return;
    setError("");
    setStatus("");
    setInterim("");
    finalBufferRef.current = "";
    const recognition = new Ctor();
    recognition.lang = "bn-BD";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setPhase("listening");
      setStatus(t("Listening in Bengali (bn-BD)… Speak clearly and press Stop when done.", "বাংলায় (bn-BD) শোনা হচ্ছে… স্পষ্টভাবে বলুন এবং শেষ হলে থামুন চাপুন।"));
    };
    recognition.onresult = event => {
      let interimText = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const piece = res[0]?.transcript ?? "";
        if (res.isFinal) {
          finalBufferRef.current = `${finalBufferRef.current} ${piece}`.trim();
        } else {
          interimText = `${interimText} ${piece}`.trim();
        }
      }
      setInterim(`${finalBufferRef.current} ${interimText}`.trim());
    };
    recognition.onerror = event => {
      const code = event.error;
      if (code === "not-allowed" || code === "service-not-allowed") {
        setError(t("Microphone permission was denied. Allow microphone access in your browser or type your complaint below.", "মাইক্রোফোনের অনুমতি দেওয়া হয়নি। ব্রাউজার থেকে অনুমতি দিন অথবা নিচে টাইপ করুন।"));
      } else if (code === "no-speech") {
        setError(t("No speech was detected. Try again closer to the microphone or type below.", "কোনো কথা শনাক্ত হয়নি। মাইক্রোফোনের কাছে গিয়ে আবার চেষ্টা করুন অথবা টাইপ করুন।"));
      } else if (code === "audio-capture") {
        setError(t("No microphone was found on this device. You can type your complaint below.", "এই ডিভাইসে কোনো মাইক্রোফোন পাওয়া যায়নি। নিচে টাইপ করে অভিযোগ লিখুন।"));
      } else {
        setError(t("Voice recognition failed. Please retry or type your complaint below.", "ভয়েস শনাক্তকরণ ব্যর্থ হয়েছে। আবার চেষ্টা করুন অথবা নিচে টাইপ করুন।"));
      }
      setPhase("idle");
      setInterim("");
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      const captured = finalBufferRef.current.trim();
      setInterim("");
      setPhase("idle");
      if (captured) {
        commitTranscript(captured);
      }
    };

    try {
      setPhase("requesting");
      recognition.start();
    } catch {
      setPhase("idle");
      setError(t("Could not start voice recognition. Please retry or type below.", "ভয়েস রেকর্ডিং শুরু করা যায়নি। আবার চেষ্টা করুন অথবা নিচে টাইপ করুন।"));
    }
  }

  async function startAudioFallback() {
    setError("");
    setStatus("");
    setPhase("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const chunks: BlobPart[] = [];
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        setPhase("processing");
        setStatus(t("Processing Bengali audio…", "বাংলা অডিও প্রক্রিয়াকরণ হচ্ছে…"));
        try {
          const token = (await api<{ csrf_token: string }>("/auth/csrf")).csrf_token;
          const form = new FormData();
          form.append("audio", blob, "voice.webm");
          form.append("language", "bn-BD");
          const response = await fetch(`${apiBase}/complaints/transcribe`, {
            method: "POST",
            credentials: "include",
            headers: { "X-CSRF-Token": token },
            body: form,
            signal: AbortSignal.timeout(20000),
          });
          const body = await response.json().catch(() => ({}));
          if (!response.ok) {
            throw new Error(typeof body.detail === "string" ? body.detail : "Transcription failed.");
          }
          commitTranscript(String(body.text || ""));
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : t("Audio transcription failed. Type your complaint below.", "অডিও থেকে লেখা তৈরি করা যায়নি। নিচে টাইপ করুন।"));
          setStatus("");
        } finally {
          setPhase("idle");
        }
      };

      recorder.start();
      setPhase("recording");
      setStatus(t("Recording audio fallback (not saved)… Press Stop to transcribe.", "অডিও রেকর্ড হচ্ছে (সংরক্ষণ করা হয় না)… শেষ করতে থামুন চাপুন।"));
    } catch {
      setPhase("idle");
      setError(t("Microphone permission was denied or unavailable. Please type your complaint below.", "মাইক্রোফোনের অনুমতি পাওয়া যায়নি। অনুগ্রহ করে নিচে টাইপ করুন।"));
    }
  }

  function start() {
    if (disabled || phase !== "idle") return;
    if (hasSpeech) {
      startSpeechRecognition();
    } else if (hasRecorder) {
      void startAudioFallback();
    }
  }

  function stop() {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    } else if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  }

  const active = phase === "listening" || phase === "recording";

  return (
    <div className="voice-box" role="region" aria-label={t("Bengali voice input", "বাংলা ভয়েস ইনপুট")}>
      <div className="voice-box-head">
        <strong>{t("Speak in Bengali (optional)", "বাংলায় বলে অভিযোগ লিখুন (ঐচ্ছিক)")}</strong>
        <div className="voice-controls">
          {!active ? (
            <button
              type="button"
              className="button secondary small"
              disabled={disabled || phase === "requesting" || phase === "processing" || (!hasSpeech && !hasRecorder)}
              onClick={start}
            >
              {phase === "processing"
                ? t("Processing…", "প্রক্রিয়াকরণ হচ্ছে…")
                : phase === "requesting"
                  ? t("Allow microphone…", "মাইক্রোফোন অনুমতি দিন…")
                  : t("Start voice input", "ভয়েস শুরু করুন")}
            </button>
          ) : (
            <button type="button" className="button small" onClick={stop}>
              <span className="voice-live-dot" aria-hidden="true" />
              {t("Stop", "থামুন")}
            </button>
          )}
          {error && phase === "idle" && (hasSpeech || hasRecorder) && (
            <button type="button" className="text-link" onClick={start}>
              {t("Retry", "আবার চেষ্টা")}
            </button>
          )}
        </div>
      </div>

      {interim && <p className="voice-interim" aria-live="polite">{interim}</p>}
      {status && <p className="voice-status" role="status">{status}</p>}
      {error && <p className="voice-error" role="alert">{error}</p>}
      {!hasSpeech && !hasRecorder && (
        <p className="voice-status">
          {t(
            "Voice input is unavailable in this browser. Type your Bengali or English description directly below.",
            "এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়। নিচে সরাসরি বাংলা বা ইংরেজিতে বিবরণ লিখুন।",
          )}
        </p>
      )}
    </div>
  );
}
