"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "./Providers";
import { CivicShell, Feedback } from "./CivicUI";
import { useResource } from "@/lib/civic";

interface BadgeInfo {
  code: string;
  title_en: string;
  title_bn: string;
  description_en?: string;
  description_bn?: string;
  earned?: boolean;
  current?: number;
  target?: number;
  remaining?: number;
  progress_percent?: number;
}

interface Breakdown {
  verified_reports: number;
  report_confirmations: number;
  resolution_verifications: number;
  resolutions_completed: number;
  forfeitures: number;
  restorations: number;
  other: number;
}

interface MyRewards {
  user_id: string;
  balance: number;
  monthly_points: number;
  month_label: string;
  all_time_rank: number | null;
  monthly_rank: number | null;
  breakdown: Breakdown;
  monthly_breakdown: Breakdown;
  badges: BadgeInfo[];
  earned_badge_count: number;
  next_badge: BadgeInfo | null;
}

interface LeaderboardRow {
  rank: number;
  user_id: string;
  name: string;
  points: number;
  breakdown: Breakdown;
  badges: BadgeInfo[];
}

interface LeaderboardPayload {
  period: "monthly" | "all_time";
  month_label: string;
  total: number;
  limit: number;
  offset: number;
  rules: {
    blocked_accounts: string;
    blocked_accounts_bn: string;
    unverified_and_disputed: string;
    unverified_and_disputed_bn: string;
  };
  items: LeaderboardRow[];
  me: MyRewards | null;
}

export default function LeaderboardPage() {
  const { language, t } = useApp();
  const [period, setPeriod] = useState<"monthly" | "all_time">("monthly");
  const [page, setPage] = useState(0);
  const pageSize = 20;
  const resource = useResource<LeaderboardPayload>(
    `/leaderboard?period=${period}&limit=${pageSize}&offset=${page * pageSize}`,
    30000,
  );
  const data = resource.data;
  const me = data?.me ?? null;

  return (
    <CivicShell
      title={t("Citizen leaderboard & rewards", "নাগরিক লিডারবোর্ড ও পুরস্কার")}
      intro={t(
        "Rankings, achievement badges, and point breakdowns calculated directly from the verified community points ledger.",
        "যাচাইকৃত কমিউনিটি পয়েন্ট লেজার থেকে সরাসরি হিসাব করা র‍্যাঙ্কিং, ব্যাজ এবং পয়েন্টের বিবরণ।",
      )}
    >
      <div className="civic-toolbar">
        <div className="civic-tabs" role="group" aria-label={t("Leaderboard period", "লিডারবোর্ডের সময়কাল")}>
          <button
            type="button"
            aria-pressed={period === "monthly"}
            onClick={() => { setPeriod("monthly"); setPage(0); }}
          >
            {t("This month", "এই মাস")}
          </button>
          <button
            type="button"
            aria-pressed={period === "all_time"}
            onClick={() => { setPeriod("all_time"); setPage(0); }}
          >
            {t("All time", "সর্বমোট")}
          </button>
        </div>
        <Link className="button secondary" href="/community">
          {t("My contributions", "আমার অবদান")}
        </Link>
      </div>

      {me && (
        <section className="reward-summary-grid" aria-label={t("Your rewards summary", "আপনার পুরস্কারের সারসংক্ষেপ")}>
          <div className="civic-card">
            <h2>{t("Your standing", "আপনার অবস্থান")}</h2>
            <div className="civic-stats">
              <div>
                <strong>{me.balance}</strong>
                <span>{t("All-time points", "মোট পয়েন্ট")}</span>
              </div>
              <div>
                <strong>{me.monthly_points}</strong>
                <span>{t(`Points (${me.month_label})`, `এই মাসের পয়েন্ট (${me.month_label})`)}</span>
              </div>
              <div>
                <strong>{me.all_time_rank ? `#${me.all_time_rank}` : "—"}</strong>
                <span>{t("All-time rank", "সর্বমোট র‍্যাঙ্ক")}</span>
              </div>
              <div>
                <strong>{me.monthly_rank ? `#${me.monthly_rank}` : "—"}</strong>
                <span>{t("Monthly rank", "মাসিক র‍্যাঙ্ক")}</span>
              </div>
            </div>
            <h3>{t("Points breakdown", "পয়েন্টের বিবরণ")}</h3>
            <div className="civic-ledger-row">
              <span>{t("Verified reports & witnesses", "যাচাইকৃত অভিযোগ ও সাক্ষ্য")}</span>
              <strong>+{me.breakdown.verified_reports}</strong>
            </div>
            <div className="civic-ledger-row">
              <span>{t("Report confirmations", "অভিযোগ যাচাই")}</span>
              <strong>+{me.breakdown.report_confirmations}</strong>
            </div>
            <div className="civic-ledger-row">
              <span>{t("Completion verifications", "কাজ যাচাই")}</span>
              <strong>+{me.breakdown.resolution_verifications}</strong>
            </div>
            {me.breakdown.forfeitures < 0 && (
              <div className="civic-ledger-row">
                <span>{t("Forfeitures", "কর্তনকৃত পয়েন্ট")}</span>
                <strong>{me.breakdown.forfeitures}</strong>
              </div>
            )}
          </div>

          <div className="civic-card">
            <h2>{t("Achievement badges", "অর্জিত ব্যাজ")}</h2>
            {me.next_badge ? (
              <div>
                <p>
                  <strong>
                    {t("Next badge:", "পরবর্তী ব্যাজ:")}{" "}
                    {language === "bn" ? me.next_badge.title_bn : me.next_badge.title_en}
                  </strong>
                </p>
                <div
                  className="reward-progress-bar"
                  role="progressbar"
                  aria-valuenow={me.next_badge.progress_percent ?? 0}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="reward-progress-fill"
                    style={{ width: `${me.next_badge.progress_percent ?? 0}%` }}
                  />
                </div>
                <small>
                  {me.next_badge.current}/{me.next_badge.target} ·{" "}
                  {t(
                    `${me.next_badge.remaining} more to unlock`,
                    `আর ${me.next_badge.remaining} পয়েন্ট বাকি`,
                  )}
                </small>
              </div>
            ) : (
              <p>{t("All achievement badges unlocked!", "সব ব্যাজ অর্জিত হয়েছে!")}</p>
            )}

            <div className="badge-grid">
              {me.badges.map(badge => (
                <div key={badge.code} className={badge.earned ? "badge-chip earned" : "badge-chip"}>
                  <strong>
                    {badge.earned ? "★ " : "○ "}
                    {language === "bn" ? badge.title_bn : badge.title_en}
                  </strong>
                  <small>{language === "bn" ? badge.description_bn : badge.description_en}</small>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <Feedback
        loading={resource.loading && !data}
        error={resource.error}
        empty={!resource.loading && !resource.error && !data?.items.length}
        emptyMessage={
          period === "monthly"
            ? "No verified citizen points recorded for this month yet."
            : "No verified citizen points recorded yet."
        }
        retry={() => void resource.reload()}
      />

      {!!data?.items.length && (
        <section aria-label={t("Leaderboard rankings", "লিডারবোর্ড তালিকা")} className="leaderboard-list">
          {data.items.map(row => (
            <article key={row.user_id} className="leaderboard-row">
              <span className="leaderboard-rank">#{row.rank}</span>
              <div>
                <strong>{row.name}</strong>
                <div className="leaderboard-meta">
                  <span>
                    {t("Verified reports:", "যাচাইকৃত অভিযোগ:")} {row.breakdown.verified_reports}
                  </span>
                  <span>·</span>
                  <span>
                    {t("Confirmations:", "যাচাই:")}{" "}
                    {row.breakdown.report_confirmations + row.breakdown.resolution_verifications}
                  </span>
                  {!!row.badges.length && (
                    <>
                      <span>·</span>
                      <span>
                        {row.badges.map(b => (language === "bn" ? b.title_bn : b.title_en)).join(", ")}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <span className="leaderboard-points">
                {row.points} {t("pts", "পয়েন্ট")}
              </span>
            </article>
          ))}
        </section>
      )}

      <div className="civic-toolbar">
        <button
          type="button"
          className="button secondary"
          disabled={!page || resource.loading}
          onClick={() => setPage(p => Math.max(0, p - 1))}
        >
          {t("Previous", "আগের পাতা")}
        </button>
        <span>
          {t("Page", "পাতা")} {page + 1} · {data?.total ?? 0} {t("citizens", "নাগরিক")}
        </span>
        <button
          type="button"
          className="button secondary"
          disabled={resource.loading || !data || (page + 1) * pageSize >= data.total}
          onClick={() => setPage(p => p + 1)}
        >
          {t("Next", "পরের পাতা")}
        </button>
      </div>

      {data && (
        <section className="civic-card leaderboard-rules">
          <h3>{t("Fairness & display rules", "স্বচ্ছতা ও প্রদর্শনের নিয়ম")}</h3>
          <p>{language === "bn" ? data.rules.blocked_accounts_bn : data.rules.blocked_accounts}</p>
          <p>{language === "bn" ? data.rules.unverified_and_disputed_bn : data.rules.unverified_and_disputed}</p>
        </section>
      )}
    </CivicShell>
  );
}
