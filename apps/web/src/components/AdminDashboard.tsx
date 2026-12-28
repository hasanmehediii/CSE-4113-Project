"use client";
import { useCivicLocale } from "@/hooks/useCivicLocale";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { mutate, mediaUrl } from "@/lib/api-client";
import { message, useResource, type Complaint, type Road } from "@/lib/civic";
import {
  CivicShell,
  ComplaintCard,
  Feedback,
  Gate,
  CivicForm,
} from "./CivicUI";
interface Account {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  is_active: boolean;
  points: number;
}
interface Application {
  user_id: string;
  name: string;
  email: string;
  has_nid_number: boolean;
  nid_image_url: string | null;
}
interface Case {
  id: string;
  subject_user_id: string;
  subject_name: string;
  complaint_id: string;
  kind: string;
  evidence: {
    image_url: string;
    comment: string;
  }[];
  votes?: { likes: number; dislikes: number; worker_confirmations: number };
}
interface Analytics {
  total_reports?: number;
  incident_count?: number;
  by_status: Record<string, number>;
  by_category: Record<string, number>;
  by_area: {
    area: string;
    total: number;
    resolved: number;
  }[];
  leaders: {
    id: string;
    name: string;
    points: number;
  }[];
  users: number;
  workers: number;
  unmapped_reports: number;
}
interface UnavailableWorkerRow {
  user_id: string;
  name: string;
  unavailable_since: number;
  counted_from: number;
  counted_minutes: number;
}
interface WorkerAvailabilityAlert {
  alert_active: boolean;
  reason: string;
  evaluated_at: number;
  timezone: string;
  window_start_hour: number;
  window_end_hour: number;
  within_operating_hours: boolean;
  backlog_count: number;
  demand_threshold: number;
  demand_window_minutes: number;
  min_unavailable_minutes: number;
  high_demand: boolean;
  approved_worker_count: number;
  explicitly_unavailable_count: number;
  all_workers_unavailable: boolean;
  workers: UnavailableWorkerRow[];
}
export default function AdminDashboard() {
  return (
    <Gate roles={["admin"]}>
      <Workspace />
    </Gate>
  );
}
function Workspace() {
  const { tr, label } = useCivicLocale();
  const [tab, setTab] = useState("overview");
  return (
    <CivicShell
      title={tr("A clearer picture. Better decisions.")}
      intro={tr(
        "Review evidence, support workers, and see where Dhaka needs attention.",
      )}
    >
      <div className="civic-tabs admin-tabs">
        {[
          "overview",
          "reports",
          "users",
          "workers",
          "applications",
          "moderation",
          "roads",
        ].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {label(t)}
          </button>
        ))}
      </div>
      {tab === "overview" ? (
        <Overview />
      ) : tab === "reports" ? (
        <Reports />
      ) : tab === "users" || tab === "workers" ? (
        <People key={tab} role={tab === "workers" ? "worker" : ""} />
      ) : tab === "applications" ? (
        <Applications />
      ) : tab === "moderation" ? (
        <Moderation />
      ) : (
        <Catalog />
      )}
    </CivicShell>
  );
}
function Bars({
  values,
  title,
}: {
  values: Record<string, number>;
  title: string;
}) {
  const { tr, label, number } = useCivicLocale();
  const max = Math.max(1, ...Object.values(values));
  return (
    <section className="civic-card">
      <h2>{title}</h2>
      {Object.entries(values).map(([name, count]) => (
        <div key={name} className="civic-chart-row">
          <span>{label(name)}</span>
          <meter
            min={0}
            max={max}
            value={count}
            aria-label={`${label(name)}: ${number(count)}`}
          />
          <strong>{number(count)}</strong>
        </div>
      ))}
      {!Object.keys(values).length && <p>{tr("No reports yet.")}</p>}
    </section>
  );
}
function formatDuration(
  minutes: number,
  number: (n: number) => string,
  tr: (s: string) => string,
) {
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (!hours) return `${number(rem)} ${tr("min")}`;
  if (!rem) return `${number(hours)} ${tr("h")}`;
  return `${number(hours)} ${tr("h")} ${number(rem)} ${tr("min")}`;
}
const ALERT_EMPTY_REASONS: Record<string, string> = {
  outside_hours: "Outside Dhaka monitoring hours (06:00–20:00).",
  no_approved_workers: "No active approved workers are registered yet.",
  coverage_available: "At least one approved worker is not marked unavailable.",
  below_demand_threshold:
    "Unassigned backlog is below the high-demand threshold.",
  below_duration_threshold:
    "All approved workers are unavailable, but none has reached one continuous hour today yet.",
};
function CoverageAlert() {
  const { tr, date, number } = useCivicLocale();
  const alert = useResource<WorkerAvailabilityAlert>(
    "/admin/worker-availability-alert",
    20000,
  );
  const data = alert.data;
  return (
    <section className="civic-card" aria-label={tr("Worker coverage watch")}>
      <h2>{tr("Worker coverage watch")}</h2>
      <Feedback
        loading={alert.loading && !data}
        error={alert.error}
        retry={() => void alert.reload()}
      />
      {data &&
        (data.alert_active ? (
          <div role="status">
            <p className="alert error">
              <strong>{tr("Zero worker coverage during high demand")}</strong> —{" "}
              {number(data.backlog_count)}{" "}
              {tr("unassigned incidents in the last")}{" "}
              {number(data.demand_window_minutes)} {tr("minutes · all")}{" "}
              {number(data.approved_worker_count)}{" "}
              {tr("approved workers marked unavailable (06:00–20:00 Dhaka).")}
            </p>
            {data.workers.map((w) => (
              <div className="civic-ledger-row" key={w.user_id}>
                <div>
                  <strong>{w.name}</strong>
                  <br />
                  <small>
                    {tr("Unavailable since")}: {date(w.unavailable_since)}
                  </small>
                </div>
                <strong>{formatDuration(w.counted_minutes, number, tr)}</strong>
              </div>
            ))}
            <p>
              <small>
                {tr(
                  "Informational only. No automatic penalties or assignment changes are applied.",
                )}
              </small>
            </p>
          </div>
        ) : (
          <div role="status">
            <p>
              <strong>{tr("No coverage alert right now")}</strong> —{" "}
              {tr(
                ALERT_EMPTY_REASONS[data.reason] ||
                  "At least one approved worker is not marked unavailable.",
              )}
            </p>
            <p>
              <small>
                {tr("Backlog:")} {number(data.backlog_count)} /{" "}
                {number(data.demand_threshold)} · {tr("Approved workers")}:{" "}
                {number(data.approved_worker_count)}
              </small>
            </p>
          </div>
        ))}
    </section>
  );
}
function Overview() {
  const { tr, number } = useCivicLocale();
  const stats = useResource<Analytics>("/admin/analytics", 20000);
  const data = stats.data;
  return (
    <>
      <CoverageAlert />
      <Feedback
        loading={stats.loading}
        error={stats.error}
        retry={() => void stats.reload()}
      />
      {data && (
        <>
          <div className="civic-stats">
            <div>
              <strong>
                {number(
                  data.total_reports ??
                    Object.values(data.by_status).reduce((a, b) => a + b, 0),
                )}
              </strong>
              <span>{tr("Total reports")}</span>
            </div>
            <div>
              <strong>{number(data.by_status.resolved || 0)}</strong>
              <span>{tr("Confirmed resolutions")}</span>
            </div>
            <div>
              <strong>{number(data.users)}</strong>
              <span>{tr("Accounts")}</span>
            </div>
            <div>
              <strong>{number(data.workers)}</strong>
              <span>{tr("Approved workers")}</span>
            </div>
          </div>
          <p>
            {tr(
              "Charts count each incident and road update once. Total reports include every submission.",
            )}
          </p>
          <div className="civic-detail-grid">
            <Bars title={tr("Reports by status")} values={data.by_status} />
            <Bars title={tr("Reports by category")} values={data.by_category} />
          </div>
          <div className="civic-detail-grid">
            <section className="civic-card">
              <h2>{tr("Where help is needed")}</h2>
              {data.by_area.map((a) => (
                <div className="civic-ledger-row" key={a.area}>
                  <strong>{a.area}</strong>
                  <span>
                    {number(a.total)}
                    {tr(" reports \u00B7 ")}
                    {number(a.resolved)}
                    {tr(" resolved")}
                  </span>
                </div>
              ))}
              <p>
                {number(data.unmapped_reports)}
                {tr(" reports are not yet linked to a catalogued road.")}
              </p>
            </section>
            <section className="civic-card">
              <h2>{tr("Community point leaders")}</h2>
              {data.leaders.map((p, i) => (
                <div className="civic-ledger-row" key={p.id}>
                  <span>
                    {number(i + 1)}. {p.name}
                  </span>
                  <strong>
                    {number(p.points)}
                    {tr(" pts")}
                  </strong>
                </div>
              ))}
              {!data.leaders.length && (
                <p>{tr("Contributions will appear here.")}</p>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
function Reports() {
  const { tr } = useCivicLocale();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const rows = useResource<Complaint[]>(
    `/complaints?q=${encodeURIComponent(search)}&offset=${page * 30}`,
  );
  return (
    <>
      <CivicForm
        className="civic-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q);
          setPage(0);
        }}
      >
        <input
          value={q}
          maxLength={150}
          onChange={(e) => setQ(e.target.value)}
          aria-label={tr("Search all reports")}
          placeholder={tr("Search by area, road or complaint")}
        />
        <button className="button">{tr("Search")}</button>
      </CivicForm>
      <p>
        {tr(
          "Open a report to assign a worker or request automatic assignment.",
        )}
      </p>
      <Feedback
        loading={rows.loading}
        error={rows.error}
        empty={!rows.data?.length}
      />
      <div className="civic-grid">
        {rows.data?.map((row) => <ComplaintCard key={row.id} row={row} />)}
      </div>
      <Pager page={page} setPage={setPage} more={rows.data?.length === 30} />
    </>
  );
}
function Pager({
  page,
  setPage,
  more,
}: {
  page: number;
  setPage: (n: number) => void;
  more: boolean;
}) {
  const { tr, number } = useCivicLocale();
  return (
    <div className="civic-toolbar">
      <button
        className="button secondary"
        disabled={!page}
        onClick={() => setPage(page - 1)}
      >
        {tr("Previous")}
      </button>
      <span>
        {tr("Page ")}
        {number(page + 1)}
      </span>
      <button
        className="button secondary"
        disabled={!more}
        onClick={() => setPage(page + 1)}
      >
        {tr("Next")}
      </button>
    </div>
  );
}
function People({ role }: { role: string }) {
  const { tr, label, number } = useCivicLocale();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const rows = useResource<Account[]>(
    `/admin/users?${new URLSearchParams({ q: search, ...(role && { role }), offset: String(page * 30) })}`,
  );
  function changePage(next: number) {
    setPage(next);
    setEditingAccountId(null);
    setError("");
  }
  async function block(e: FormEvent<HTMLFormElement>, account: Account) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const reason = new FormData(e.currentTarget).get("reason");
    try {
      await mutate(
        `/admin/users/${account.id}/block`,
        { blocked: account.is_active, reason },
        "PATCH",
      );
      setEditingAccountId(null);
      await rows.reload();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <CivicForm
        className="civic-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q);
          changePage(0);
        }}
      >
        <input
          aria-label={tr("Search accounts")}
          placeholder={tr("Name, email or phone")}
          value={q}
          maxLength={100}
          onChange={(e) => setQ(e.target.value)}
        />
        <button className="button">{tr("Search")}</button>
      </CivicForm>
      <Feedback
        loading={rows.loading}
        error={rows.error}
        empty={!rows.data?.length}
      />
      {!!rows.data?.length && (
        <ul className="admin-user-list" role="list">
          {rows.data.map((account) => {
            const editing = editingAccountId === account.id;
            const action = tr(account.is_active ? "Block" : "Unblock");
            const formId = `account-action-${account.id}`;
            return (
              <li className="admin-user-row" key={account.id}>
                <div className="admin-user-identity">
                  <strong>{account.name}</strong>
                  <div className="admin-user-contact">
                    <span>{account.email}</span>
                    <span>{account.phone || tr("No phone supplied")}</span>
                  </div>
                </div>
                <div className="admin-user-meta">
                  <span>{label(account.role)}</span>
                  <span
                    className={
                      account.is_active ? "civic-badge" : "civic-badge bad"
                    }
                  >
                    {tr(account.is_active ? "Active" : "Blocked")}
                  </span>
                  <span>
                    {number(account.points)}
                    {tr(" pts")}
                  </span>
                </div>
                {account.role !== "admin" && (
                  <button
                    className="button secondary admin-user-action"
                    type="button"
                    aria-label={`${action}, ${account.name}`}
                    aria-expanded={editing}
                    aria-controls={editing ? formId : undefined}
                    disabled={busy}
                    onClick={() => {
                      setEditingAccountId(editing ? null : account.id);
                      setError("");
                    }}
                  >
                    {action}
                  </button>
                )}
                {editing && (
                  <CivicForm
                    id={formId}
                    className="civic-form admin-user-form"
                    onSubmit={(e) => void block(e, account)}
                  >
                    <label>
                      {tr("Reason")}
                      <input
                        name="reason"
                        required
                        minLength={5}
                        maxLength={1000}
                      />
                    </label>
                    <button className="button secondary" disabled={busy}>
                      {tr(
                        account.is_active
                          ? "Block account & revoke sessions"
                          : "Unblock account",
                      )}
                    </button>
                    <Feedback error={error} />
                  </CivicForm>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={page} setPage={changePage} more={rows.data?.length === 30} />
    </>
  );
}
function Applications() {
  const { tr } = useCivicLocale();
  const [page, setPage] = useState(0);
  const rows = useResource<Application[]>(
    `/admin/worker-applications?offset=${page * 30}`,
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function review(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await mutate(`/admin/worker-applications/${id}/review`, {
        approve: data.get("decision") === "approve",
        note: data.get("note"),
      });
      await rows.reload();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Feedback
        loading={rows.loading}
        error={error || rows.error}
        empty={!rows.data?.length}
      />
      <div className="civic-grid">
        {rows.data?.map((a) => (
          <article className="civic-card" key={a.user_id}>
            <h3>{a.name}</h3>
            <p>{a.email}</p>
            <p>
              {a.has_nid_number
                ? tr("NID fingerprint supplied")
                : tr("Image-based application")}
            </p>
            {a.nid_image_url && (
              <a
                href={mediaUrl(a.nid_image_url)}
                className="text-link"
                target="_blank"
                rel="noopener noreferrer"
              >
                {tr("Inspect private identity document \u2197")}
              </a>
            )}
            <CivicForm
              className="civic-form"
              onSubmit={(e) => void review(e, a.user_id)}
            >
              <label>
                {tr("Review notes")}
                <textarea name="note" required minLength={3} maxLength={1000} />
              </label>
              <label>
                {tr("Decision")}
                <select name="decision">
                  <option value="approve">{tr("Approve worker")}</option>
                  <option value="reject">{tr("Reject application")}</option>
                </select>
              </label>
              <button className="button" disabled={busy}>
                {tr("Save decision")}
              </button>
            </CivicForm>
          </article>
        ))}
      </div>
      <Pager page={page} setPage={setPage} more={rows.data?.length === 30} />
    </>
  );
}
function Moderation() {
  const { tr, label, number } = useCivicLocale();
  const [page, setPage] = useState(0);
  const rows = useResource<Case[]>(`/admin/moderation?offset=${page * 30}`);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function review(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await mutate(`/admin/moderation/${id}/review`, {
        status: data.get("status"),
        note: data.get("note"),
        block_user: data.get("block_user") === "on",
      });
      await rows.reload();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p>
        {tr(
          "Review the original report, community votes and image evidence. Accepting a disliked report marks it false; you can also block the reported account here.",
        )}
      </p>
      <Feedback
        loading={rows.loading}
        error={error || rows.error}
        empty={!rows.data?.length}
      />
      <div className="civic-grid">
        {rows.data?.map((row) => (
          <article key={row.id} className="civic-card">
            <span className="civic-badge disputed">{label(row.kind)}</span>
            <h3>{row.subject_name}</h3>
            <Link
              className="text-link"
              href={`/complaints/${row.complaint_id}`}
            >
              {tr("Open original complaint \u2192")}
            </Link>
            {row.votes && (
              <p>
                {tr("Community votes:")} {number(row.votes.dislikes)}{" "}
                {tr("dislikes")} · {number(row.votes.likes)}{" "}
                {tr("citizen confirmations")} ·{" "}
                {number(row.votes.worker_confirmations)}{" "}
                {tr("worker confirmations")}
              </p>
            )}
            {row.evidence.map((e, i) => (
              <p key={i}>
                {e.comment || tr("Image evidence")} ·{" "}
                <a
                  className="text-link"
                  href={mediaUrl(e.image_url)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {tr("View image \u2197")}
                </a>
              </p>
            ))}
            <CivicForm
              className="civic-form"
              onSubmit={(e) => void review(e, row.id)}
            >
              <label>
                {tr("Review notes")}
                <textarea name="note" required minLength={5} maxLength={1000} />
              </label>
              <label>
                {tr("Outcome")}
                <select name="status">
                  <option value="actioned">
                    {tr("Evidence accepted / reviewed")}
                  </option>
                  <option value="dismissed">{tr("Dismiss case")}</option>
                </select>
              </label>
              <label>
                <input type="checkbox" name="block_user" />{" "}
                {tr("Also block this account and revoke its sessions")}
              </label>
              <button className="button" disabled={busy}>
                {tr("Save review")}
              </button>
            </CivicForm>
          </article>
        ))}
      </div>
      <Pager page={page} setPage={setPage} more={rows.data?.length === 30} />
    </>
  );
}
function Catalog() {
  const { tr, label, number } = useCivicLocale();
  const areas = useResource<
    {
      id: string;
      name: string;
    }[]
  >("/areas");
  const roads = useResource<Road[]>("/map/roads");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent<HTMLFormElement>, kind: "areas" | "roads") {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    try {
      await mutate(
        `/admin/${kind}`,
        kind === "areas"
          ? { name: data.get("name"), ward: data.get("ward") || null }
          : {
              name: data.get("name"),
              area_id: data.get("area_id"),
              latitude: Number(data.get("latitude")),
              longitude: Number(data.get("longitude")),
            },
      );
      form.reset();
      await areas.reload();
      await roads.reload();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Feedback error={error || areas.error || roads.error} />
      <div className="civic-detail-grid">
        <CivicForm
          className="civic-card civic-form"
          onSubmit={(e) => void save(e, "areas")}
        >
          <h2>{tr("Add an area")}</h2>
          <label>
            {tr("Name")}
            <input name="name" required minLength={3} maxLength={100} />
          </label>
          <label>
            {tr("Ward (optional)")}
            <input name="ward" maxLength={30} />
          </label>
          <button className="button" disabled={busy}>
            {tr("Add area")}
          </button>
        </CivicForm>
        <CivicForm
          className="civic-card civic-form"
          onSubmit={(e) => void save(e, "roads")}
        >
          <h2>{tr("Add a road")}</h2>
          <label>
            {tr("Road name")}
            <input name="name" required minLength={3} maxLength={150} />
          </label>
          <label>
            {tr("Area")}
            <select name="area_id" required defaultValue="">
              <option value="" disabled>
                {tr("Select an area")}
              </option>
              {areas.data?.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <div className="civic-field-row">
            <label>
              {tr("Latitude")}
              <input
                name="latitude"
                type="number"
                step="any"
                required
                min={23.6}
                max={24}
              />
            </label>
            <label>
              {tr("Longitude")}
              <input
                name="longitude"
                type="number"
                step="any"
                required
                min={90.2}
                max={90.6}
              />
            </label>
          </div>
          <button className="button" disabled={busy}>
            {tr("Add road")}
          </button>
        </CivicForm>
      </div>
      <section className="civic-card">
        <h2>{tr("Road catalog")}</h2>
        {roads.data?.map((r) => (
          <div className="civic-ledger-row" key={r.id}>
            <strong>{r.name}</strong>
            <span>
              {label(r.condition)} · {number(r.open_complaints)}
              {tr(" open")}
            </span>
          </div>
        ))}
      </section>
    </>
  );
}
