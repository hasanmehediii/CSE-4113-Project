"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/Providers";
import { api, ApiError, mutate } from "@/lib/api-client";
import { accountHome, type Session } from "@/lib/auth";
import { errorMessage } from "@/components/AuthForm";

function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "DB";
  return parts.slice(0, 2).map(part => part[0]?.toUpperCase() ?? "").join("");
}

export default function AccountPage() {
  const { t, language, user, loading, authUnavailable, refresh, logout, setUser } = useApp();
  const router = useRouter();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [failure, setFailure] = useState<unknown>(null);
  const [retryAction, setRetryAction] = useState<(() => Promise<void>) | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      setSessions(await api<Session[]>("/auth/sessions"));
      setFailure(null);
      setRetryAction(null);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setUser(null);
        router.replace("/login");
      } else {
        setFailure(error);
        setRetryAction(() => loadSessions);
      }
    }
  }, [router, setUser]);

  useEffect(() => {
    if (user) {
      let active = true;
      api<Session[]>("/auth/sessions").then(rows => {
        if (active) setSessions(rows);
      }).catch(error => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          setUser(null);
          router.replace("/login");
        } else {
          setFailure(error);
          setRetryAction(() => loadSessions);
        }
      });
      return () => { active = false; };
    }
    if (!loading && !authUnavailable) router.replace("/login");
  }, [user, loading, authUnavailable, router, setUser, loadSessions]);

  async function action(kind: "logout" | "all" | "verify" | "revoke", id?: string) {
    setBusy(true);
    setFailure(null);
    setRetryAction(null);
    try {
      if (kind === "logout" || kind === "all") {
        await logout(kind === "all");
        router.replace("/login");
      } else if (kind === "verify") {
        await mutate("/auth/resend-verification", { email: user?.email });
        setSent(true);
      } else {
        await mutate(`/auth/sessions/${encodeURIComponent(id!)}`, undefined, "DELETE");
        await loadSessions();
      }
    } catch (error) {
      setFailure(error);
      setRetryAction(() => () => action(kind, id));
    } finally {
      setBusy(false);
    }
  }

  if (loading || !user) {
    return (
      <main id="main" className="account container">
        <div className="account-card account-loading-card">
          <h1>{t(authUnavailable ? "Connection unavailable" : "Opening your account…", authUnavailable ? "সংযোগ পাওয়া যাচ্ছে না" : "অ্যাকাউন্ট খোলা হচ্ছে…")}</h1>
          {authUnavailable && <button className="button" onClick={() => void refresh()}>{t("Try again", "আবার চেষ্টা করুন")}</button>}
        </div>
      </main>
    );
  }

  const roleLabel = user.role === "admin"
    ? t("Administrator", "প্রশাসক")
    : user.role === "worker"
      ? t("Service worker", "সেবাকর্মী")
      : t("Resident", "বাসিন্দা");

  const workspaceLabel = user.role === "admin"
    ? t("Open mayor dashboard", "মেয়র ড্যাশবোর্ড খুলুন")
    : user.role === "worker"
      ? t("Open worker dashboard", "কর্মী ড্যাশবোর্ড খুলুন")
      : t("My contributions", "আমার অবদান");

  return (
    <main id="main" className="account container">
      <header className="account-hero">
        <div className="account-hero-identity">
          <div className="account-avatar" aria-hidden="true">{initialsFor(user.name)}</div>
          <div>
            <span className="account-hero-kicker">{t("YOUR DUBSIBHAI ACCOUNT", "আপনার ডুবসিভাই অ্যাকাউন্ট")}</span>
            <h1>{t("Hello,", "স্বাগতম,")} {user.name}</h1>
            <p>{t("Manage your profile, workspace access, and active sign-in sessions.", "আপনার প্রোফাইল, কাজের জায়গা ও সক্রিয় সেশন পরিচালনা করুন।")}</p>
            <div className="account-hero-badges">
              <span className="account-pill-badge">{roleLabel}</span>
              <span className={`account-pill-badge ${user.email_verified ? "is-verified" : "is-pending"}`}>
                {user.email_verified ? t("✓ Email verified", "✓ ইমেইল যাচাই হয়েছে") : t("Email not verified", "ইমেইল যাচাই হয়নি")}
              </span>
            </div>
          </div>
        </div>
        <div className="account-hero-actions">
          <Link className="button account-hero-primary" href={accountHome(user)}>{workspaceLabel} <span aria-hidden="true">↗</span></Link>
          <Link className="account-hero-secondary" href="/complaints/new">{t("Report an issue", "সমস্যা জানান")}</Link>
        </div>
      </header>

      {authUnavailable && <p role="status" className="alert">{t("We couldn’t refresh your account. Check your connection.", "অ্যাকাউন্ট হালনাগাদ করা যায়নি। সংযোগ পরীক্ষা করুন।")}</p>}
      {failure !== null && (
        <p className="alert error" role="alert">
          {errorMessage(failure, t)}{" "}
          <button onClick={() => { if (retryAction) void retryAction(); else void loadSessions(); }}>{t("Retry", "আবার চেষ্টা")}</button>
        </p>
      )}

      <div className="account-grid">
        <section className="account-card">
          <div className="account-card-head">
            <span className="account-card-icon" aria-hidden="true">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 20a8 8 0 0 1 16 0" /></svg>
            </span>
            <div>
              <h2>{t("Your profile", "আপনার প্রোফাইল")}</h2>
              <p>{t("Personal details linked to this account.", "এই অ্যাকাউন্টের সাথে যুক্ত ব্যক্তিগত তথ্য।")}</p>
            </div>
          </div>
          <dl>
            <dt>{t("Name", "নাম")}</dt>
            <dd>{user.name}</dd>
            <dt>{t("Email", "ইমেইল")}</dt>
            <dd>{user.email}</dd>
            <dt>{t("Account type", "অ্যাকাউন্টের ধরন")}</dt>
            <dd>{roleLabel}</dd>
          </dl>
          <span className={`verification-badge ${user.email_verified ? "verified" : ""}`}>
            {user.email_verified ? t("✓ Email verified", "✓ ইমেইল যাচাই হয়েছে") : t("Email not verified", "ইমেইল যাচাই হয়নি")}
          </span>
          {!user.email_verified && (
            <div className="verification-actions">
              <button className="button secondary" disabled={busy || sent} onClick={() => void action("verify")}>
                {t(sent ? "Email requested" : "Resend verification", sent ? "ইমেইল পাঠানোর অনুরোধ হয়েছে" : "আবার যাচাইকরণ ইমেইল পাঠান")}
              </button>
              <Link className="text-link" href="/verify-email">{t("Enter verification token", "যাচাইকরণ টোকেন দিন")}</Link>
              {sent && <p role="status">{t("Check your inbox and spam folder.", "ইনবক্স ও স্প্যাম ফোল্ডার দেখুন।")}</p>}
            </div>
          )}
        </section>

        <section className="account-card">
          <div className="account-card-head">
            <span className="account-card-icon" aria-hidden="true">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="10" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
            </span>
            <div>
              <h2>{t("Workspace & security", "কর্মক্ষেত্র ও নিরাপত্তা")}</h2>
              <p>{t("Quick access to city tools and account controls.", "নগর সেবা ও অ্যাকাউন্ট নিরাপত্তার দ্রুত মাধ্যম।")}</p>
            </div>
          </div>
          <div className="account-quick-links">
            <Link className="account-action-tile" href="/map">
              <div>
                <strong>{t("Live Dhaka map", "ঢাকার লাইভ মানচিত্র")}</strong>
                <small>{t("Check road conditions and active reports", "রাস্তার অবস্থা ও সক্রিয় অভিযোগ দেখুন")}</small>
              </div>
              <span aria-hidden="true">→</span>
            </Link>
            {user.role === "citizen" && (
              <Link className="account-action-tile" href="/workers/apply">
                <div>
                  <strong>{t("Become a service worker", "সেবাকর্মী হিসেবে আবেদন করুন")}</strong>
                  <small>{t("Help resolve verified drainage issues", "যাচাইকৃত ড্রেনেজ সমস্যা সমাধানে যুক্ত হোন")}</small>
                </div>
                <span aria-hidden="true">→</span>
              </Link>
            )}
            <Link className="account-action-tile" href="/notifications">
              <div>
                <strong>{t("Notifications", "বিজ্ঞপ্তি")}</strong>
                <small>{t("Review status updates and assignments", "কাজের অগ্রগতি ও দায়িত্বের খবর দেখুন")}</small>
              </div>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="account-security">
            <Link className="text-link" href="/forgot-password">{t("Reset my password", "পাসওয়ার্ড রিসেট করুন")}</Link>
            <button className="button secondary" disabled={busy} onClick={() => void action("logout")}>{t("Sign out", "লগআউট")}</button>
          </div>
        </section>
      </div>

      <section className="account-card sessions">
        <div className="section-heading">
          <div>
            <h2>{t("Active sessions", "সক্রিয় সেশন")}</h2>
            <p>{t("Recognise every session? Sign out of any you don’t use.", "সব সেশন কি পরিচিত? অব্যবহৃত সেশন থেকে লগআউট করুন।")}</p>
          </div>
          <button className="button secondary" disabled={busy} onClick={() => void action("all")}>{t("Sign out everywhere", "সব সেশন থেকে লগআউট")}</button>
        </div>
        {sessions.map(session => (
          <div key={session.id} className="session-row">
            <div className="session-meta">
              <span className={`session-dot ${session.current ? "is-current" : ""}`} aria-hidden="true" />
              <div>
                <strong>{session.current ? t("This session", "বর্তমান সেশন") : t("Other session", "অন্য সেশন")}</strong>
                <small>{t("Last active: ", "সর্বশেষ সক্রিয়: ")}{new Date(session.last_seen_at * 1000).toLocaleString(language === "bn" ? "bn-BD" : "en-GB")}</small>
              </div>
            </div>
            {session.current
              ? <span className="verification-badge verified">{t("Current", "বর্তমান")}</span>
              : <button className="text-link" disabled={busy} onClick={() => void action("revoke", session.id)}>{t("Revoke", "বাতিল করুন")}</button>}
          </div>
        ))}
      </section>
    </main>
  );
}
