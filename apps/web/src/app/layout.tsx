import type { Metadata } from "next";
import type { ReactNode } from "react";
import Script from "next/script";
import "./globals.css";
import "./landing-enhancements.css";
import "./landing-hero.css";
import "leaflet/dist/leaflet.css";
import "./civic.css";
import "./registration.css";
import "./report-composer.css";
import "./workspace-design.css";
import "./live-map.css";
import "./features.css";
import { Providers } from "@/components/Providers";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: { default: "DubsiBhai — A better Dhaka, together", template: "%s | DubsiBhai" },
  description: "Urban waterlogging and drainage management for Dhaka.",
  icons: { icon: "/logo.png" },
  // OSM tiles require a real browser Referer. Cross-origin requests receive
  // only our origin, so account paths and URL parameters remain private.
  referrer: "strict-origin-when-cross-origin",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head><Script id="theme-init" strategy="beforeInteractive">{`try{var d=document.documentElement;var t=localStorage.getItem('dubsi-theme');d.dataset.theme=t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';d.lang=localStorage.getItem('dubsi-language')==='bn'?'bn':'en'}catch(e){}`}</Script></head>
      <body><Providers><Navbar />{children}<Footer /></Providers></body>
    </html>
  );
}
