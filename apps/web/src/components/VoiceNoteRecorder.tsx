"use client";

import { useEffect, useRef, useState } from "react";
import { useCivicLocale } from "@/hooks/useCivicLocale";
import { ApiError, uploadVoiceNote } from "@/lib/api-client";
import { message } from "@/lib/civic";

export const VOICE_NOTE_SECONDS = 120;
// WebM/Opus (Chrome, Edge, Firefox, Android), Ogg (older Firefox), MP4 (Safari, iOS).
const RECORDING_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4",
];

type Props = {
  disabled?: boolean;
  /** Called with the uploaded recording URL, or null when it is removed. */
  onRecording: (url: string | null) => void;
  /** Called with the Whisper transcript so the form can fill in the description. */
  onTranscript: (text: string) => void;
  onBusy?: (busy: boolean) => void;
};

type Phase =
  | "idle"
  | "requesting"
  | "recording"
  | "transcribing"
  | "retry"
  | "ready";

function isUnreadableAudioError(cause: unknown): boolean {
  if (!(cause instanceof ApiError)) return false;
  return (
    cause.status === 413 ||
    cause.status === 422 ||
    /could not be read|at most 10 MB|record the voice note in the app/i.test(
      cause.detail,
    )
  );
}

export default function VoiceNoteRecorder({
  disabled = false,
  onRecording,
  onTranscript,
  onBusy,
}: Props) {
  const { tr, number, language } = useCivicLocale();
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const activeStream = useRef<MediaStream | null>(null);
  const recordedBlob = useRef<Blob | null>(null);
  const transcriptApplied = useRef(false);
  const uploading = useRef(false);
  const uploadId = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const starting = useRef(false);
  const requestId = useRef(0);
  const alive = useRef(true);
  const languageRef = useRef(language);
  const onBusyRef = useRef(onBusy);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);
  useEffect(() => {
    onBusyRef.current = onBusy;
  }, [onBusy]);

  function stopTimer() {
    if (timer.current !== null) {
      clearInterval(timer.current);
      timer.current = null;
    }
  }

  function releaseStream(stream?: MediaStream | null) {
    const target = stream ?? activeStream.current;
    target?.getTracks().forEach((track) => track.stop());
    if (!stream || stream === activeStream.current) {
      activeStream.current = null;
    }
  }

  useEffect(() => {
    alive.current = true; // React may run effects twice in development; re-arm after the dry run.
    return () => {
      alive.current = false;
      requestId.current += 1;
      uploadId.current += 1;
      starting.current = false;
      uploading.current = false;
      recordedBlob.current = null;
      stopTimer();
      const currentRecorder = recorder.current;
      recorder.current = null;
      try {
        if (currentRecorder?.state === "recording") currentRecorder.stop();
      } catch {
        // Ignore browser stop errors during unmount so track cleanup still runs.
      } finally {
        releaseStream(currentRecorder?.stream);
        releaseStream();
        onBusyRef.current?.(false);
      }
    };
  }, []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => {
    onBusy?.(
      phase === "requesting" ||
        phase === "recording" ||
        phase === "transcribing",
    );
  }, [phase, onBusy]);

  async function start() {
    if (
      disabled ||
      starting.current ||
      phase === "requesting" ||
      phase === "recording" ||
      phase === "transcribing"
    )
      return;
    const fallbackPhase: Phase =
      phase === "retry" ? "retry" : preview ? "ready" : "idle";
    setError("");
    setNotice("");
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError(
        "Voice recording is not supported in this browser. Type your description instead.",
      );
      return;
    }
    const currentRequest = ++requestId.current;
    starting.current = true;
    setPhase("requesting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      if (currentRequest === requestId.current) {
        starting.current = false;
        if (alive.current) {
          setPhase(fallbackPhase);
          setError(
            "Microphone access was blocked. Allow it in your browser settings, or type your description.",
          );
        }
      }
      return;
    }

    if (!alive.current || currentRequest !== requestId.current) {
      releaseStream(stream);
      if (currentRequest === requestId.current) starting.current = false;
      return;
    }

    activeStream.current = stream;
    try {
      const type = RECORDING_TYPES.find((candidate) =>
        MediaRecorder.isTypeSupported(candidate),
      );
      const next = new MediaRecorder(
        stream,
        type ? { mimeType: type } : undefined,
      );
      const chunks: Blob[] = [];
      next.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      next.onstop = () => {
        releaseStream(stream);
        stopTimer();
        if (recorder.current === next) recorder.current = null;
        if (alive.current)
          void finish(
            new Blob(chunks, { type: next.mimeType || type || "audio/webm" }),
          );
      };
      next.start(1000);
      uploadId.current += 1;
      uploading.current = false;
      recordedBlob.current = null;
      transcriptApplied.current = false;
      recorder.current = next;
      starting.current = false;
      onRecording(null);
      setPreview("");
      setSeconds(0);
      setPhase("recording");
      let elapsed = 0;
      stopTimer();
      timer.current = setInterval(() => {
        elapsed += 1;
        setSeconds(elapsed);
        if (elapsed >= VOICE_NOTE_SECONDS && next.state === "recording")
          next.stop();
      }, 1000);
    } catch {
      stopTimer();
      recorder.current = null;
      releaseStream(stream);
      if (currentRequest === requestId.current) starting.current = false;
      if (alive.current) {
        setPhase(fallbackPhase);
        setError(
          "Could not start voice recording. Try again, or type your description.",
        );
      }
    }
  }

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  async function upload(blob: Blob) {
    if (disabled || uploading.current) return;
    const currentUpload = ++uploadId.current;
    uploading.current = true;
    setError("");
    setNotice("");
    setPhase("transcribing");
    try {
      const result = await uploadVoiceNote(
        blob,
        languageRef.current === "bn" ? "bn" : "en",
      );
      if (
        !alive.current ||
        currentUpload !== uploadId.current ||
        recordedBlob.current !== blob
      )
        return;
      uploading.current = false;
      onRecording(result.url);
      if (result.transcript) {
        if (!transcriptApplied.current) {
          transcriptApplied.current = true;
          onTranscript(result.transcript);
        }
        setNotice(
          "Your words were added to the description. Check and correct them if needed.",
        );
      } else {
        setNotice(
          result.transcription_error ||
            "No speech was recognised. Your recording is attached; add a short description.",
        );
      }
      setPhase("ready");
    } catch (cause) {
      if (
        !alive.current ||
        currentUpload !== uploadId.current ||
        recordedBlob.current !== blob
      )
        return;
      uploading.current = false;
      if (isUnreadableAudioError(cause)) {
        recordedBlob.current = null;
        setPreview("");
        setPhase("idle");
      } else {
        setPhase("retry");
      }
      setError(message(cause));
    }
  }

  async function finish(recording: Blob) {
    if (!recording.size) {
      recordedBlob.current = null;
      setPreview("");
      setPhase("idle");
      setError("Nothing was recorded. Try again.");
      return;
    }
    recordedBlob.current = recording;
    transcriptApplied.current = false;
    setPreview(URL.createObjectURL(recording));
    await upload(recording);
  }

  function retryUpload() {
    if (!recordedBlob.current) return;
    void upload(recordedBlob.current);
  }

  function remove() {
    uploadId.current += 1;
    uploading.current = false;
    recordedBlob.current = null;
    transcriptApplied.current = false;
    onRecording(null);
    setPreview("");
    setNotice("");
    setError("");
    setPhase("idle");
  }

  const clock = `${number(Math.floor(seconds / 60))}:${number(seconds % 60).padStart(2, number(0))}`;
  return (
    <div className="voice-note" data-phase={phase}>
      <div className="voice-note-controls">
        {phase === "recording" ? (
          <button
            type="button"
            className="button voice-note-stop"
            onClick={stop}
          >
            <span className="voice-note-dot" aria-hidden="true" />
            {tr("Stop recording")} · {clock}
          </button>
        ) : (
          <>
            {phase === "retry" && (
              <button
                type="button"
                className="button voice-note-retry"
                onClick={retryUpload}
                disabled={disabled}
              >
                {tr("Retry upload")}
              </button>
            )}
            <button
              type="button"
              className="button secondary voice-note-start"
              onClick={() => void start()}
              disabled={
                disabled || phase === "requesting" || phase === "transcribing"
              }
              aria-busy={phase === "requesting" || phase === "transcribing"}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
              {tr(
                phase === "requesting"
                  ? "Requesting microphone…"
                  : phase === "ready" || phase === "retry"
                    ? "Record again"
                    : "Record a voice note",
              )}
            </button>
          </>
        )}
        {(phase === "ready" || phase === "retry") && (
          <button
            type="button"
            className="text-link voice-note-remove"
            onClick={remove}
            disabled={disabled}
          >
            {tr(phase === "retry" ? "Discard recording" : "Remove voice note")}
          </button>
        )}
      </div>
      {phase === "requesting" && (
        <p className="voice-note-status" role="status">
          {tr("Waiting for microphone permission…")}
        </p>
      )}
      {phase === "recording" && (
        <p className="voice-note-status" role="status">
          {tr("Recording… speak clearly in Bangla or English.")}{" "}
          {tr("Stops automatically after 2 minutes.")}
        </p>
      )}
      {phase === "transcribing" && (
        <p className="voice-note-status" role="status">
          {tr("Converting your voice to text…")}
        </p>
      )}
      {phase === "retry" && (
        <p className="voice-note-status" role="status">
          {tr(
            "Not attached to your report yet. Retry upload, discard, or record again.",
          )}
        </p>
      )}
      {phase === "ready" && (
        <p className="voice-note-status" role="status">
          ✓ {tr("Voice note attached.")}
        </p>
      )}
      {preview && (
        <audio
          className="voice-note-preview"
          controls
          src={preview}
          aria-label={tr("Your voice note")}
        />
      )}
      {notice && phase === "ready" && (
        <p className="voice-note-status" role="status">
          {tr(notice)}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {tr(error)}
        </p>
      )}
    </div>
  );
}
