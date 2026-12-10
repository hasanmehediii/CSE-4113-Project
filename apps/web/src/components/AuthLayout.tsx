"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { useApp } from "./Providers";

export default function AuthLayout({ children, variant }: { children: ReactNode; variant: "login" | "register" | "recovery" }) {
  const { t } = useApp();
  return (
    <main id="main" className="account-access-page">
      <div className={`container account-access-layout${variant === "register" ? " is-registration" : ""}`}>
        <aside className="account-access-story">
          <div className="account-access-shade" />
          <div className="account-access-grid-overlay" aria-hidden="true" />
          <div className="account-access-story-content">
            <span className="account-access-wordmark">
              <span className="account-access-pill">
                <span className="status-dot" aria-hidden="true" />
                DubsiBhai
              </span>
              <span>{t("DHAKA · COMMUNITY SERVICES", "ঢাকা · নাগরিক সেবা")}</span>
            </span>

            <div className="account-access-visual" aria-hidden="true">
              <div className="account-access-ring ring-one" />
              <div className="account-access-ring ring-two" />
              <Image
                src="/dubsibhai-3d-hero.png"
                alt=""
                width={320}
                height={320}
                className="account-access-3d"
                loading="eager"
              />
            </div>

            <div>
              <span className="account-access-story-kicker">{t("A CITY WE CARE FOR", "যে শহরের যত্ন নিই আমরা")}</span>
              <h2>
                {t("Your neighbourhood.", "আপনার এলাকা।")}
                <br />
                {t("Our shared responsibility.", "দায়িত্ব আমাদের সবার।")}
              </h2>
              <p>
                {t(
                  "Connect with the people making our streets cleaner, safer, and easier to navigate.",
                  "আমাদের পথ পরিচ্ছন্ন, নিরাপদ ও চলাচলের উপযোগী করতে একসঙ্গে কাজ করা মানুষদের সঙ্গে যুক্ত হোন।",
                )}
              </p>
              <div className="account-access-highlights" aria-hidden="true">
                <span>{t("Live road watch", "লাইভ সড়ক নজরদারি")}</span>
                <span>{t("Verified cleanups", "যাচাইকৃত সমাধান")}</span>
                <span>{t("EN & বাংলা", "EN ও বাংলা")}</span>
              </div>
            </div>

            <div className="account-access-story-footer">
              <span>{t("For residents & field teams", "বাসিন্দা ও সেবাকর্মীদের জন্য")}</span>
              <strong>{t("A better Dhaka begins with us.", "আমাদের হাতেই সুন্দর ঢাকার শুরু।")}</strong>
            </div>
          </div>
        </aside>
        <div className="account-access-panel">
          <div className="account-access-top">
            <Link href="/">← {t("Back to home", "হোমে ফিরে যান")}</Link>
            <span>{t("YOUR ACCOUNT", "আপনার অ্যাকাউন্ট")}</span>
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}
