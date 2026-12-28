"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { useCivicLocale } from "@/hooks/useCivicLocale";
import { mutate, uploadImage } from "@/lib/api-client";
import {
  message,
  useResource,
  type Category,
  type Complaint,
  type Road,
} from "@/lib/civic";
import {
  isDhakaLocation,
  parseReportLocation,
  type ReportLocation,
} from "@/lib/report-location";
import { CivicShell, CivicForm, Feedback } from "./CivicUI";
import LocationPicker from "./map/LocationPicker";
import IncidentChoice from "./IncidentChoice";
import VoiceNoteRecorder from "./VoiceNoteRecorder";
import CameraCapture, { type CapturedPhoto } from "./CameraCapture";

const MAX_PHOTOS = 5;
const NEED_LOCATION =
  "Allow location access and tap \u201cUse my current location\u201d. Reports are filed from where you are standing.";

type PhotoUploadStatus = "pending" | "uploading" | "uploaded" | "failed";

interface DraftPhoto extends CapturedPhoto {
  id: string;
  status: PhotoUploadStatus;
  uploadedUrl?: string;
}

const PHOTO_STATUS_LABELS: Record<PhotoUploadStatus, string> = {
  pending: "Ready to upload",
  uploading: "Uploading…",
  uploaded: "Uploaded",
  failed: "Upload failed — will retry",
};

/** First words of a transcript, cut at a word boundary, as a suggested title. */
function titleFrom(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 80) return clean;
  const cut = clean.slice(0, 80);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 40))}…`;
}

function ReportIcon({ type }: { type: "report" | "road" | "pin" | "photo" }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {type === "report" && (
        <>
          <path d="M8 4H5a1 1 0 0 0-1 1v16h16V5a1 1 0 0 0-1-1h-3M8 2h8v5H8zM8 11h8M8 15h5" />
        </>
      )}
      {type === "road" && (
        <>
          <path d="m6 3-3 18M18 3l3 18M12 3v3m0 5v3m0 5v2" />
        </>
      )}
      {type === "pin" && (
        <>
          <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" />
          <circle cx="12" cy="10" r="2.5" />
        </>
      )}
      {type === "photo" && (
        <>
          <path d="M4 6h4l2-3h4l2 3h4a1 1 0 0 1 1 1v13H3V7a1 1 0 0 1 1-1Z" />
          <circle cx="12" cy="12" r="3.5" />
        </>
      )}
    </svg>
  );
}

export default function ReportComposer() {
  const { tr, label, number, language } = useCivicLocale();
  const categories = useResource<Category[]>("/categories");
  const roads = useResource<Road[]>("/map/roads");
  const [kind, setKind] = useState("complaint");
  const [categoryCode, setCategoryCode] = useState("");
  const [position, setPosition] = useState({ latitude: "", longitude: "" });
  const [roadId, setRoadId] = useState("");
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [locationError, setLocationError] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [photos, setPhotos] = useState<DraftPhoto[]>([]);
  const [uploadProgress, setUploadProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const locationPanel = useRef<HTMLElement>(null);
  const alive = useRef(true);
  const locationRevision = useRef(0);
  const photoSeq = useRef(0);
  const submittingRef = useRef(false);
  const router = useRouter();
  const point = parseReportLocation(position.latitude, position.longitude);
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(
    () => () =>
      photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.preview)),
    [],
  );

  function selectLocation(next: ReportLocation) {
    setPosition({
      latitude: next.latitude.toFixed(6),
      longitude: next.longitude.toFixed(6),
    });
    setLocationError("");
  }

  /** The device's current GPS fix, the only accepted report location. */
  const currentPosition = useCallback(
    () =>
      new Promise<ReportLocation>((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error("Your browser does not support location access."));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (result) => {
            const next = {
              latitude: result.coords.latitude,
              longitude: result.coords.longitude,
            };
            if (isDhakaLocation(next)) resolve(next);
            else
              reject(
                new Error(
                  "Report locations must be within the Dhaka service area.",
                ),
              );
          },
          () =>
            reject(
              new Error(
                "Location access failed. Allow location access in your browser settings, then try again.",
              ),
            ),
          { timeout: 15000, enableHighAccuracy: true, maximumAge: 0 },
        );
      }),
    [],
  );

  const locate = useCallback(async () => {
    const revision = ++locationRevision.current;
    setLocating(true);
    setLocationError("");
    try {
      const next = await currentPosition();
      // A slower, older request must not overwrite a newer fix (for example from a photo).
      if (alive.current && revision === locationRevision.current)
        selectLocation(next);
      return next;
    } catch (cause) {
      if (alive.current && revision === locationRevision.current)
        setLocationError(message(cause));
      throw cause;
    } finally {
      if (alive.current && revision === locationRevision.current)
        setLocating(false);
    }
  }, [currentPosition]);

  // Ask for the location as soon as the form opens.
  useEffect(() => {
    const request = setTimeout(() => void locate().catch(() => undefined), 0);
    return () => clearTimeout(request);
  }, [locate]);

  function nextPhotoId() {
    photoSeq.current += 1;
    return typeof crypto !== "undefined" &&
      typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `photo-${Date.now()}-${photoSeq.current}`;
  }
  function addPhoto(photo: CapturedPhoto) {
    if (photosRef.current.length >= MAX_PHOTOS) {
      URL.revokeObjectURL(photo.preview);
      return;
    }
    const id = nextPhotoId();
    setPhotos((previous) => {
      if (previous.length >= MAX_PHOTOS) return previous;
      return [...previous, { ...photo, id, status: "pending" }];
    });
  }
  function removePhoto(id: string) {
    setPhotos((previous) => {
      const target = previous.find((photo) => photo.id === id);
      if (target) URL.revokeObjectURL(target.preview);
      return previous.filter((photo) => photo.id !== id);
    });
  }
  function updatePhoto(
    id: string,
    patch: Partial<Pick<DraftPhoto, "status" | "uploadedUrl">>,
  ) {
    setPhotos((previous) =>
      previous.map((photo) =>
        photo.id === id ? { ...photo, ...patch } : photo,
      ),
    );
  }

  const applyTranscript = useCallback((text: string) => {
    setDescription((previous) =>
      previous.trim() ? `${previous.trim()}\n${text}` : text,
    );
    setTitle((previous) => (previous.trim() ? previous : titleFrom(text)));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || submittingRef.current) return;
    if (!point) {
      setLocationError(NEED_LOCATION);
      locationPanel.current?.focus();
      return;
    }
    if (voiceBusy) {
      setError("Wait for your voice note to finish converting to text.");
      return;
    }
    const data = new FormData(event.currentTarget);
    submittingRef.current = true;
    setBusy(true);
    setError("");
    try {
      const draftPhotos = photosRef.current;
      const images: string[] = [];
      for (let index = 0; index < draftPhotos.length; index += 1) {
        const photo = draftPhotos[index];
        if (photo.status === "uploaded" && photo.uploadedUrl) {
          images.push(photo.uploadedUrl);
          continue;
        }
        setUploadProgress({ current: index + 1, total: draftPhotos.length });
        updatePhoto(photo.id, { status: "uploading" });
        try {
          const uploadedUrl = await uploadImage(photo.blob, "camera.jpg");
          if (!alive.current) return;
          updatePhoto(photo.id, { status: "uploaded", uploadedUrl });
          images.push(uploadedUrl);
        } catch (cause) {
          if (alive.current) {
            updatePhoto(photo.id, { status: "failed" });
          }
          throw cause;
        }
      }
      setUploadProgress(null);
      const row = await mutate<Complaint>("/complaints", {
        kind,
        title: title.trim(),
        description: description.trim(),
        address: data.get("address"),
        category_code: data.get("category_code"),
        road_id: roadId || null,
        ...point,
        condition: kind === "complaint" ? "bad" : data.get("condition"),
        images,
        ...(voiceNote && { voice_note: voiceNote }),
        ...(data.get("incident_id") && {
          incident_id: data.get("incident_id"),
        }),
        ...(data.get("separate_incident") && { separate_incident: true }),
      });
      if (!alive.current) return;
      photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.preview));
      setPhotos([]);
      router.push(`/complaints/${row.id}`);
    } catch (cause) {
      if (alive.current) setError(message(cause));
    } finally {
      submittingRef.current = false;
      if (alive.current) {
        setUploadProgress(null);
        setBusy(false);
      }
    }
  }

  return (
    <CivicShell
      title={tr("A small report. A useful change.")}
      intro={tr(
        "Tell your community what is happening. Related complaints share one incident. You earn 1 point when 5 verified citizens or 3 approved workers confirm your report. False reports can forfeit your points and get your account blocked.",
      )}
    >
      <CivicForm className="civic-form report-composer" onSubmit={submit}>
        <fieldset className="report-layout" disabled={busy}>
          <section
            className="report-panel report-details"
            aria-labelledby="report-details-title"
          >
            <div className="report-section-heading">
              <span className="report-step">{number(1)}</span>
              <div>
                <h2 id="report-details-title">{tr("Tell us what happened")}</h2>
                <p>{tr("A few details help the right team take action.")}</p>
              </div>
            </div>
            <fieldset className="report-type-group">
              <legend>{tr("What would you like to share?")}</legend>
              <div className="report-type-options">
                {(["complaint", "road_update"] as const).map((type) => (
                  <label
                    key={type}
                    className={`report-type-option${kind === type ? " selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="kind"
                      value={type}
                      checked={kind === type}
                      onChange={() => setKind(type)}
                    />
                    <span className="report-type-icon">
                      <ReportIcon
                        type={type === "complaint" ? "report" : "road"}
                      />
                    </span>
                    <span>
                      <strong>
                        {tr(
                          type === "complaint"
                            ? "Civic complaint"
                            : "Road update",
                        )}
                      </strong>
                      <small>
                        {tr(
                          type === "complaint"
                            ? "Flag a problem to be fixed"
                            : "Share the latest road condition",
                        )}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="report-voice">
              <strong>{tr("Rather speak than type?")}</strong>
              <small>
                {tr(
                  "Record a voice note. It is converted to text with open-source speech recognition, and the recording is attached to your report.",
                )}
              </small>
              <VoiceNoteRecorder
                disabled={busy}
                onRecording={setVoiceNote}
                onTranscript={applyTranscript}
                onBusy={setVoiceBusy}
              />
            </div>
            <label>
              {tr("Short title")}
              <input
                name="title"
                required
                minLength={5}
                maxLength={180}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={tr("Water overflowing on Dhanmondi Road 12")}
              />
            </label>
            <div
              className={
                kind === "road_update" ? "report-field-pair" : undefined
              }
            >
              <label>
                {tr("Category")}
                <select
                  name="category_code"
                  required
                  defaultValue=""
                  onChange={(event) => setCategoryCode(event.target.value)}
                >
                  <option value="" disabled>
                    {tr("Select a category")}
                  </option>
                  {categories.data?.map((category) => (
                    <option key={category.code} value={category.code}>
                      {label(category.code, category.label)}
                    </option>
                  ))}
                </select>
              </label>
              {kind === "road_update" && (
                <label>
                  {tr("Observed condition")}
                  <select name="condition">
                    <option value="bad">{tr("Bad")}</option>
                    <option value="good">{tr("Good")}</option>
                    <option value="unknown">{tr("Unknown")}</option>
                  </select>
                </label>
              )}
            </div>
            <label>
              {tr("What did you observe?")}
              {voiceNote && (
                <span className="report-optional">
                  {tr("Optional with a voice note")}
                </span>
              )}
              <textarea
                name="description"
                required={!voiceNote}
                minLength={voiceNote ? undefined : 10}
                maxLength={5000}
                rows={4}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={tr(
                  "Describe the problem, when you noticed it, and who is affected.",
                )}
              />
            </label>
            <label>
              {tr("Street / landmark")}
              <input
                name="address"
                required
                minLength={3}
                maxLength={300}
                placeholder={tr("Road, area, or a nearby landmark")}
              />
            </label>
            <Feedback
              error={categories.error}
              retry={() => void categories.reload()}
            />
          </section>

          <section
            className="report-panel report-location"
            aria-labelledby="report-location-title"
            tabIndex={-1}
            ref={locationPanel}
          >
            <div className="report-section-heading">
              <span className="report-step">{number(2)}</span>
              <div>
                <h2 id="report-location-title">
                  {tr("Your current location")}
                </h2>
                <p id="report-map-help">
                  {tr(
                    "Reports use your phone's GPS, so they are filed from where the problem is.",
                  )}
                </p>
              </div>
              <span className="report-section-icon">
                <ReportIcon type="pin" />
              </span>
            </div>
            <LocationPicker
              value={point}
              onChange={selectLocation}
              onError={setLocationError}
              disabled={busy}
              readOnly
            />
            <div
              className={`report-location-status${point ? " is-selected" : ""}`}
              role="status"
            >
              <span aria-hidden="true">{point ? "✓" : "○"}</span>
              {tr(
                point
                  ? "Current location captured"
                  : locating
                    ? "Finding your location…"
                    : "Location not captured yet",
              )}
            </div>
            <button
              type="button"
              className="button secondary report-locate"
              onClick={() => void locate().catch(() => undefined)}
              disabled={locating || busy}
            >
              <ReportIcon type="pin" />
              {tr(
                locating
                  ? "Finding your location…"
                  : point
                    ? "Update my current location"
                    : "Use my current location",
              )}
            </button>
            {!!roads.data?.length && (
              <label className="report-road-shortcut">
                {tr("Which road is this on? (optional)")}
                <select
                  name="road_id"
                  value={roadId}
                  onChange={(event) => setRoadId(event.target.value)}
                >
                  <option value="">{tr("Not on a listed road")}</option>
                  {roads.data.map((road) => (
                    <option key={road.id} value={road.id}>
                      {road.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <small>
              {tr("Report locations must be within the Dhaka service area.")}
            </small>
            {kind === "complaint" && point && categoryCode && (
              <IncidentChoice
                key={`${categoryCode}:${roadId}:${point.latitude}:${point.longitude}`}
                {...point}
                category={categoryCode}
                roadId={roadId}
              />
            )}
            <Feedback error={locationError} />
          </section>

          <section
            className="report-panel report-evidence"
            aria-labelledby="report-evidence-title"
          >
            <div className="report-section-heading">
              <span className="report-step">{number(3)}</span>
              <div>
                <h2 id="report-evidence-title">
                  {tr("Add a photo from the spot")}{" "}
                  <span className="report-optional">{tr("Optional")}</span>
                </h2>
                <p>
                  {tr(
                    "Take it now with your camera. Gallery photos are not accepted, so every photo shows the problem as it is today.",
                  )}
                </p>
              </div>
              <span className="report-section-icon">
                <ReportIcon type="photo" />
              </span>
            </div>
            <CameraCapture
              disabled={busy}
              remaining={MAX_PHOTOS - photos.length}
              locate={locate}
              onCapture={addPhoto}
            />
            {!!photos.length && (
              <ul className="report-photo-list">
                {photos.map((photo) => (
                  <li key={photo.id} data-upload-status={photo.status}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- local preview of an unsent photo */}
                    <img src={photo.preview} alt={tr("Captured photo")} />
                    <small>
                      {new Date(photo.capturedAt).toLocaleTimeString(
                        language === "bn" ? "bn-BD" : "en-GB",
                        {
                          timeZone: "Asia/Dhaka",
                          hour: "2-digit",
                          minute: "2-digit",
                        },
                      )}{" "}
                      · {photo.location.latitude.toFixed(4)},{" "}
                      {photo.location.longitude.toFixed(4)}
                    </small>
                    <span
                      className={`report-photo-status ${photo.status}`}
                      role={photo.status === "failed" ? "alert" : "status"}
                    >
                      {photo.status === "uploaded" && (
                        <span aria-hidden="true">✓ </span>
                      )}
                      {tr(PHOTO_STATUS_LABELS[photo.status])}
                    </span>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => removePhoto(photo.id)}
                      disabled={busy}
                    >
                      {tr("Remove")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {uploadProgress && (
              <p className="report-upload-progress" role="status">
                {language === "bn"
                  ? `ছবি আপলোড হচ্ছে: ${number(uploadProgress.current)} / ${number(uploadProgress.total)}…`
                  : `Uploading photo ${number(uploadProgress.current)} of ${number(uploadProgress.total)}…`}
              </p>
            )}
            <small>
              {tr(
                "Up to 5 photos. Photos are public; avoid faces, IDs, and private information.",
              )}
            </small>
          </section>

          <div className="report-submit-bar">
            <div className="report-reward">
              <span aria-hidden="true">✦</span>
              <div>
                <strong>{tr("Your city. Your contribution.")}</strong>
                <small>
                  {tr(
                    "Points come when others verify your report: 5 citizens or 3 workers, once per incident.",
                  )}
                </small>
              </div>
            </div>
            <button
              className="button"
              disabled={busy || voiceBusy || !categories.data?.length}
            >
              {busy
                ? tr(uploadProgress ? "Uploading photos…" : "Submitting…")
                : voiceBusy
                  ? tr("Converting your voice to text…")
                  : tr("Publish report")}
              <span aria-hidden="true">↗</span>
            </button>
          </div>
        </fieldset>
        <Feedback error={error} />
      </CivicForm>
    </CivicShell>
  );
}
