"use client";

import { useEffect, useState } from "react";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Registers the service worker and offers "Install app" when the phone allows it. */
export function AppChrome() {
  const [bip, setBip] = useState<BIPEvent | null>(null);
  const [iosTip, setIosTip] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    let dismissed = false;
    try { dismissed = localStorage.getItem("em-install-dismissed") === "1"; } catch {}
    if (standalone || dismissed) return;
    const ua = navigator.userAgent;
    const isIOS = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
    if (isIOS) { setIosTip(true); setHidden(false); }
    const onBip = (e: Event) => { e.preventDefault(); setBip(e as BIPEvent); setHidden(false); };
    window.addEventListener("beforeinstallprompt", onBip);
    return () => window.removeEventListener("beforeinstallprompt", onBip);
  }, []);

  if (hidden || (!bip && !iosTip)) return null;
  const close = () => { setHidden(true); try { localStorage.setItem("em-install-dismissed", "1"); } catch {} };
  return (
    <div className="install" role="region" aria-label="Install the app">
      <img src="/icon-192.png" alt="" width={40} height={40} />
      <div className="install-t">
        <b>Get the Easton Made app</b>
        {bip ? <span>Add it to your home screen.</span> : <span>Tap the Share button, then <b>Add to Home Screen</b>.</span>}
      </div>
      {bip && (
        <button className="go sm" onClick={async () => { await bip.prompt(); await bip.userChoice; setBip(null); close(); }}>
          Install
        </button>
      )}
      <button className="x" aria-label="Dismiss" onClick={close}>×</button>
    </div>
  );
}
