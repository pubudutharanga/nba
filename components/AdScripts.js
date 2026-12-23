"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import { POPUNDER_SRC, SOCIAL_BAR_SRC } from "../lib/ads";

const FALLBACK_DELAY_MS = 5000;
const INTERACTION_EVENTS = ["pointerdown", "scroll", "keydown", "touchstart"];

export default function AdScripts() {
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    if (shouldLoad) return undefined;

    let triggered = false;
    let timeoutId = null;

    const cleanup = () => {
      INTERACTION_EVENTS.forEach((evt) => {
        window.removeEventListener(evt, trigger, { capture: true });
      });
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const trigger = () => {
      if (triggered) return;
      triggered = true;
      cleanup();
      setShouldLoad(true);
    };

    INTERACTION_EVENTS.forEach((evt) => {
      window.addEventListener(evt, trigger, { capture: true, passive: true, once: true });
    });

    timeoutId = window.setTimeout(trigger, FALLBACK_DELAY_MS);

    return cleanup;
  }, [shouldLoad]);

  if (!shouldLoad) return null;

  return (
    <>
      <Script
        id="nba2k27-popunder"
        src={POPUNDER_SRC}
        strategy="lazyOnload"
        data-cfasync="false"
      />
      <Script
        id="nba2k27-social-bar"
        src={SOCIAL_BAR_SRC}
        strategy="lazyOnload"
        data-cfasync="false"
      />
    </>
  );
}
