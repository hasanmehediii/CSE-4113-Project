"use client";
import { useState } from "react";
import { mutate } from "@/lib/api-client";
import {
  message,
  useResource,
  type Category,
  type Complaint,
} from "@/lib/civic";
import { useCivicLocale } from "@/hooks/useCivicLocale";
import { CivicShell, ComplaintCard, Feedback, Gate } from "./CivicUI";

const NEARBY_RADIUS_KM = 7;
const PAGE_SIZE = 30;

export default function WorkerDashboard() {
  return (
    <Gate roles={["worker"]}>
      <Workspace />
    </Gate>
  );
}

function Workspace() {
  const { tr, label, number } = useCivicLocale();
  const [view, setView] = useState("mine");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(0);
  const [position, setPosition] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [actionError, setActionError] = useState<{
    message: string;
    retry: () => void;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const [emptyPageNotice, setEmptyPageNotice] = useState("");
  const [blockedEmpty, setBlockedEmpty] = useState<{
    key: string;
    page: number;
  } | null>(null);
  const [pendingAction, setPendingAction] = useState<
    "scan" | "unavailable" | null
  >(null);
  const categories = useResource<Category[]>("/categories");
  const queryKey = JSON.stringify([
    view,
    category,
    view === "nearby" && position ? position.latitude : null,
    view === "nearby" && position ? position.longitude : null,
  ]);
  const paging = {
    limit: String(PAGE_SIZE),
    offset: String(page * PAGE_SIZE),
    ...(category && { category }),
  };
  const assigned = useResource<
    { id: string; status: string; complaint: Complaint }[]
  >(
    view === "mine"
      ? "/workers/assignments?" +
          new URLSearchParams({ ...paging, status: "active" })
      : null,
    20000,
  );
  const params = new URLSearchParams({
    ...paging,
    ...(view === "unsolved" || view === "nearby" || view === "ranked"
      ? { status: "unsolved" }
      : view === "done"
        ? { status: "resolved" }
        : {}),
    ...(view === "ranked" && { ranked: "true" }),
    ...(view === "nearby" &&
      position && {
        latitude: String(position.latitude),
        longitude: String(position.longitude),
        radius_km: String(NEARBY_RADIUS_KM),
      }),
  });
  const awaitingLocation = view === "nearby" && !position;
  const reports = useResource<Complaint[]>(
    view === "mine" || awaitingLocation ? null : "/complaints?" + params,
    20000,
  );
  function clearEmptyPageState() {
    setEmptyPageNotice("");
    setBlockedEmpty(null);
  }
  function selectView(next: string) {
    setView(next);
    setPage(0);
    clearEmptyPageState();
  }

  function locate() {
    setActionError(null);
    setNotice("");
    if (!navigator.geolocation) {
      setActionError({
        message: "Location is unavailable in your browser.",
        retry: locate,
      });
      return;
    }
    setPendingAction("scan");
    setPosition(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const value = {
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
        };
        setPosition(value);
        setCategory("");
        selectView("nearby");
        mutate("/workers/location", { ...value, available: true }, "PUT")
          .then(() => {
            setNotice(
              "Available for assignment for 15 minutes. Refresh your location to stay available.",
            );
          })
          .catch((e) => setActionError({ message: message(e), retry: locate }))
          .finally(() => setPendingAction(null));
      },
      () => {
        setActionError({
          message: "Location access failed. Allow location access and retry.",
          retry: locate,
        });
        setPendingAction(null);
      },
      { timeout: 10000 },
    );
  }
  async function unavailable() {
    setPendingAction("unavailable");
    setActionError(null);
    setNotice("");
    try {
      await mutate("/workers/availability", { available: false }, "PATCH");
      setNotice("You are unavailable for automatic assignments.");
    } catch (e) {
      setActionError({ message: message(e), retry: unavailable });
    } finally {
      setPendingAction(null);
    }
  }
  const resource = view === "mine" ? assigned : reports;
  const rows =
    view === "mine" ? assigned.data?.map((a) => a.complaint) : reports.data;
  const isConfirmedEmptyBeyondFirst =
    !awaitingLocation &&
    page > 0 &&
    !resource.loading &&
    !resource.error &&
    Array.isArray(rows) &&
    rows.length === 0;
  const isFirstPageEmpty =
    !awaitingLocation &&
    page === 0 &&
    !resource.loading &&
    !resource.error &&
    Array.isArray(rows) &&
    rows.length === 0;
  const showEmptyPageNotice = Boolean(emptyPageNotice) && !isFirstPageEmpty;
  const nextPageBlocked =
    blockedEmpty?.key === queryKey && page + 1 >= blockedEmpty.page;

  if (isConfirmedEmptyBeyondFirst) {
    const nextBlockedPage =
      blockedEmpty?.key === queryKey ? Math.min(blockedEmpty.page, page) : page;
    if (
      blockedEmpty?.key !== queryKey ||
      blockedEmpty.page !== nextBlockedPage
    ) {
      setBlockedEmpty({ key: queryKey, page: nextBlockedPage });
    }
    if (!emptyPageNotice)
      setEmptyPageNotice("That page is empty. Returned to the previous page.");
    setPage(Math.max(0, page - 1));
  }

  function refreshQueue() {
    clearEmptyPageState();
    void resource.reload();
  }

  return (
    <CivicShell
      title={tr("Ready to make a difference.")}
      intro={tr(
        "Browse your active assignments and community reports. Open a report to submit work or evidence.",
      )}
    >
      <div className="civic-toolbar">
        <button className="button" disabled={!!pendingAction} onClick={locate}>
          {tr("Scan nearby & share availability")}
        </button>
        <button
          className="button secondary"
          disabled={!!pendingAction}
          onClick={() => void unavailable()}
        >
          {tr("Set unavailable")}
        </button>
      </div>
      {actionError && (
        <Feedback error={actionError.message} retry={actionError.retry} />
      )}
      {pendingAction === "scan" && !position && (
        <p role="status">{tr("Getting your location…")}</p>
      )}
      {notice && (
        <p className="notice" role="status">
          {tr(notice)}
        </p>
      )}
      {showEmptyPageNotice && (
        <p className="notice" role="status">
          {tr(emptyPageNotice)}{" "}
          <button
            type="button"
            className="text-link"
            disabled={resource.loading}
            onClick={refreshQueue}
          >
            {tr("Refresh")}
          </button>
        </p>
      )}
      <div className="civic-toolbar">
        <div className="civic-tabs">
          {["mine", "unsolved", "nearby", "done", "ranked"].map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={view === tab}
              onClick={() => selectView(tab)}
            >
              {tr(
                {
                  mine: "My assignments",
                  unsolved: "Unsolved",
                  nearby: "Nearby",
                  done: "Completed",
                  ranked: "By priority",
                }[tab]!,
              )}
            </button>
          ))}
        </div>
        <select
          aria-label={tr("Category")}
          value={category}
          onChange={(event) => {
            setCategory(event.target.value);
            setPage(0);
            clearEmptyPageState();
          }}
        >
          <option value="">{tr("Every category")}</option>
          {categories.data?.map((c) => (
            <option key={c.code} value={c.code}>
              {label(c.code, c.label)}
            </option>
          ))}
        </select>
      </div>
      {awaitingLocation && pendingAction !== "scan" && (
        <p>{tr("Share your location to scan complaints within 7 km.")}</p>
      )}
      <Feedback
        loading={resource.loading}
        error={resource.error || categories.error}
        empty={!awaitingLocation && page === 0 && !rows?.length}
        emptyMessage={
          view === "nearby"
            ? "No matching open complaints within 7 km."
            : undefined
        }
        retry={() => {
          void resource.reload();
          void categories.reload();
        }}
      />
      <div className="civic-grid">
        {rows?.map((row) => <ComplaintCard key={row.id} row={row} />)}
      </div>
      <div className="civic-toolbar">
        <button
          className="button secondary"
          disabled={!page || resource.loading}
          onClick={() => {
            setEmptyPageNotice("");
            setPage(page - 1);
          }}
        >
          {tr("Previous")}
        </button>
        <span>
          {tr("Page ")}
          {number(page + 1)}
        </span>
        <button
          className="button secondary"
          disabled={
            resource.loading ||
            (rows?.length || 0) < PAGE_SIZE ||
            nextPageBlocked
          }
          onClick={() => {
            setEmptyPageNotice("");
            setPage(page + 1);
          }}
        >
          {tr("Next")}
        </button>
      </div>
    </CivicShell>
  );
}
