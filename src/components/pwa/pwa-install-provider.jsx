"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Download, Smartphone, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const PwaInstallContext = createContext({
  canInstall: false,
  isInstalled: false,
  isIOS: false,
  isAndroid: false,
  promptInstall: async () => false,
});

const DISMISS_STORAGE_KEY = "tripcraft_pwa_banner_dismissed_at";
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function usePwaInstall() {
  return useContext(PwaInstallContext);
}

export function PwaInstallProvider({ children }) {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const ua = navigator.userAgent || "";
    const iosDevice = /iphone|ipad|ipod/i.test(ua);
    const androidDevice = /android/i.test(ua);
    const standalone =
      window.matchMedia?.("(display-mode: standalone)")?.matches ||
      window.navigator?.standalone === true;

    setIsIOS(iosDevice);
    setIsAndroid(androidDevice);
    setIsInstalled(Boolean(standalone));

    try {
      const dismissedAt = Number(localStorage.getItem(DISMISS_STORAGE_KEY) || "0");
      setBannerDismissed(Date.now() - dismissedAt < DISMISS_TTL_MS);
    } catch {
      setBannerDismissed(false);
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {
          // Gracefully ignore when browser blocks SW (e.g. strict incognito settings)
        });
    }

    function onBeforeInstallPrompt(event) {
      event.preventDefault();
      setDeferredPrompt(event);
    }

    function onAppInstalled() {
      setDeferredPrompt(null);
      setIsInstalled(true);
      toast.success("TripCraft AI app installed on your device.");
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === "accepted") {
        setDeferredPrompt(null);
        setIsInstalled(true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const value = useMemo(
    () => ({
      canInstall: Boolean(deferredPrompt),
      isInstalled,
      isIOS,
      isAndroid,
      promptInstall,
    }),
    [deferredPrompt, isInstalled, isIOS, isAndroid, promptInstall]
  );

  const showFloatingPrompt =
    Boolean(deferredPrompt) &&
    !isInstalled &&
    !bannerDismissed &&
    pathname !== "/download" &&
    pathname !== "/offline";

  return (
    <PwaInstallContext.Provider value={value}>
      {children}

      {showFloatingPrompt && (
        <aside
          aria-label="Install TripCraft AI App"
          className="fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-md rounded-2xl border border-primary/30 bg-card/95 p-3.5 shadow-elevated backdrop-blur-md md:bottom-5 md:left-auto md:right-5"
        >
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="TripCraft AI App Icon"
              width={44}
              height={44}
              className="h-11 w-11 shrink-0 rounded-xl border border-border object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-foreground">Install TripCraft AI App</p>
              <p className="truncate text-xs text-muted-foreground">
                Quick home-screen launch &amp; offline travel diary access
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button size="sm" onClick={promptInstall} className="gap-1.5 px-3">
                <Download className="h-3.5 w-3.5" />
                Install
              </Button>
              <button
                type="button"
                aria-label="Dismiss install banner"
                onClick={dismissBanner}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <Smartphone className="h-3 w-3 text-primary" />
              Android, iOS, Windows &amp; macOS ready
            </span>
            <Link href="/download" className="font-semibold text-primary hover:underline">
              Install guide →
            </Link>
          </div>
        </aside>
      )}
    </PwaInstallContext.Provider>
  );
}
