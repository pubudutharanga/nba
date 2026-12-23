"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  BUFFER_READY_RATIO,
  FADE_OUT_MS,
  INITIAL_PLAYER_COUNT,
  MIN_LOADING_MS,
  SLOW_NOTICE_MS,
  STALL_TIMEOUT_MS,
  VIDEO_SRC,
  getBufferedRatio,
  getLoadingMessage,
  getNextPlayerCount,
  getNextTickDelay,
} from "../lib/player";
import { readCachedVideo, writeCachedVideo } from "../lib/videoCache";
import {
  armPopunderCapture,
  capturePopunderUrl,
  disarmPopunderCapture,
  installPopunderCapture,
  isPopunderInCooldown,
  releaseExitPopunder,
} from "../lib/ads";
import styles from "./PlayExperience.module.css";

const INITIAL_COUNTER_STATE = {
  count: INITIAL_PLAYER_COUNT,
  prevCount: INITIAL_PLAYER_COUNT,
  direction: 0,
  tick: 0,
};

const SKIP_INERT_TAGS = new Set(["SCRIPT", "STYLE", "LINK", "TEMPLATE", "NEXT-ROUTE-ANNOUNCER"]);

function getFullscreenElement() {
  if (typeof document === "undefined") return null;
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

function isTouchDevice() {
  if (typeof window === "undefined") return false;
  return Boolean(window.matchMedia?.("(pointer: coarse)").matches || navigator.maxTouchPoints > 0);
}

function isPortraitOrientation() {
  if (typeof window === "undefined") return false;
  if (window.matchMedia) return window.matchMedia("(orientation: portrait)").matches;
  return window.innerHeight > window.innerWidth;
}

function isEventOnElement(el, e) {
  if (!el) return false;
  if (e.target instanceof Node && el.contains(e.target)) return true;
  if (e.detail === 0) return false;
  const { clientX, clientY } = e;
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return false;
  const rect = el.getBoundingClientRect();
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    clientX >= rect.left &&
    clientX <= rect.right &&
    clientY >= rect.top &&
    clientY <= rect.bottom
  );
}

function getOverlayAnchorHref(el, target) {
  if (!(target instanceof Element) || el?.contains(target)) return null;
  const anchor = target.closest("a[href]");
  return anchor ? anchor.href : null;
}

function getFocusableElements(container) {
  if (!container) return [];
  return Array.from(
    container.querySelectorAll(
      'button:not([disabled]):not([tabindex="-1"]), a[href]:not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => el instanceof HTMLElement && el.offsetParent !== null);
}

function releaseVideoElement(video) {
  if (!video) return;
  try {
    video.pause();
    video.removeAttribute("src");
    video.load();
  } catch {
    // Ignore teardown errors from detached media elements.
  }
}

export default function PlayExperience({ className = "play", label = "Play Now", isPlayPage = false }) {
  const router = useRouter();

  const [mounted, setMounted] = useState(false);
  const [portalEl, setPortalEl] = useState(null);
  const [phase, setPhase] = useState("idle");
  const [progress, setProgress] = useState(0);
  const [hasProgressData, setHasProgressData] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isSlow, setIsSlow] = useState(false);
  const [showLoadingLayer, setShowLoadingLayer] = useState(false);
  const [loadingFading, setLoadingFading] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [rotatePrompt, setRotatePrompt] = useState(false);
  const [fullscreenMode, setFullscreenMode] = useState("fallback");
  const [errorInfo, setErrorInfo] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [blobUrl, setBlobUrl] = useState(null);
  const [counter, setCounter] = useState(INITIAL_COUNTER_STATE);
  const [endExiting, setEndExiting] = useState(false);

  const triggerRef = useRef(null);
  const stageRef = useRef(null);
  const videoRef = useRef(null);
  const endCardRef = useRef(null);
  const endBackBtnRef = useRef(null);
  const endGuidesLinkRef = useRef(null);
  const endCompatLinkRef = useRef(null);
  const cancelBtnRef = useRef(null);
  const tapBtnRef = useRef(null);
  const rotateBtnRef = useRef(null);
  const retryBtnRef = useRef(null);
  const errorBackBtnRef = useRef(null);
  const errorCardRef = useRef(null);
  const tapCardRef = useRef(null);
  const rotateCardRef = useRef(null);
  const portalContainerRef = useRef(null);

  const launchingRef = useRef(false);
  const endExitingRef = useRef(false);
  const closingRef = useRef(false);
  const phaseRef = useRef("idle");
  const enteredNativeFullscreenRef = useRef(false);
  const fullscreenSettledRef = useRef(false);
  const orientationLockedRef = useRef(false);
  const rotateBypassedRef = useRef(false);
  const rotatePromptRef = useRef(false);

  const minLoadingTimerRef = useRef(null);
  const slowTimerRef = useRef(null);
  const stallTimerRef = useRef(null);
  const fadeTimerRef = useRef(null);
  const counterTimerRef = useRef(null);

  const minLoadingElapsedRef = useRef(false);
  const canPlayRef = useRef(false);
  const canPlayThroughRef = useRef(false);
  const bufferedRatioRef = useRef(0);
  const lastProgressMarkRef = useRef(0);
  const playRequestedRef = useRef(false);
  const startedPlaybackRef = useRef(false);

  const loadIdRef = useRef(0);
  const fetchAbortRef = useRef(null);
  const blobUrlRef = useRef(null);

  const countRef = useRef(INITIAL_PLAYER_COUNT);
  const counterDirRef = useRef(1);
  const hasTickedRef = useRef(false);

  const scrollLockRef = useRef(null);
  const savedInertRef = useRef([]);

  useEffect(() => {
    setMounted(true);
    installPopunderCapture();
  }, []);

  const clearTimer = (ref) => {
    if (ref.current !== null) {
      window.clearTimeout(ref.current);
      ref.current = null;
    }
  };

  const clearAllTimers = useCallback(() => {
    clearTimer(minLoadingTimerRef);
    clearTimer(slowTimerRef);
    clearTimer(stallTimerRef);
    clearTimer(fadeTimerRef);
    clearTimer(counterTimerRef);
  }, []);

  const abortActiveFetch = useCallback(() => {
    if (fetchAbortRef.current) {
      try {
        fetchAbortRef.current.abort();
      } catch {
        // Ignore abort errors.
      }
      fetchAbortRef.current = null;
    }
  }, []);

  const revokeBlobUrl = useCallback((clearState = true) => {
    if (blobUrlRef.current) {
      try {
        URL.revokeObjectURL(blobUrlRef.current);
      } catch {
        // Ignore revoke errors.
      }
      blobUrlRef.current = null;
    }
    if (clearState) {
      setBlobUrl(null);
    }
  }, []);

  const lockScroll = useCallback(() => {
    if (scrollLockRef.current || typeof document === "undefined") return;
    const html = document.documentElement;
    const body = document.body;
    const scrollBarWidth = window.innerWidth - html.clientWidth;
    scrollLockRef.current = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyPaddingRight: body.style.paddingRight,
      bodyOverscroll: body.style.overscrollBehavior,
    };
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    if (scrollBarWidth > 0) {
      const currentPadding = parseFloat(window.getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${currentPadding + scrollBarWidth}px`;
    }
  }, []);

  const unlockScroll = useCallback(() => {
    if (!scrollLockRef.current || typeof document === "undefined") return;
    const html = document.documentElement;
    const body = document.body;
    const prev = scrollLockRef.current;
    html.style.overflow = prev.htmlOverflow;
    body.style.overflow = prev.bodyOverflow;
    body.style.paddingRight = prev.bodyPaddingRight;
    body.style.overscrollBehavior = prev.bodyOverscroll;
    scrollLockRef.current = null;
  }, []);

  const markBackgroundInert = useCallback((excludeNode) => {
    if (typeof document === "undefined") return;
    if (savedInertRef.current.length > 0) return;
    const saved = [];
    Array.from(document.body.children).forEach((child) => {
      if (!(child instanceof HTMLElement)) return;
      if (child === excludeNode) return;
      if (SKIP_INERT_TAGS.has(child.tagName)) return;
      saved.push([child, Boolean(child.inert)]);
      child.inert = true;
    });
    savedInertRef.current = saved;
  }, []);

  const restoreBackgroundInert = useCallback(() => {
    savedInertRef.current.forEach(([el, prev]) => {
      try {
        el.inert = prev;
      } catch {
        // Ignore removed nodes during navigation.
      }
    });
    savedInertRef.current = [];
  }, []);

  const unlockOrientation = useCallback(() => {
    if (!orientationLockedRef.current) return;
    orientationLockedRef.current = false;
    try {
      window.screen?.orientation?.unlock?.();
    } catch {
      // Unsupported or already unlocked.
    }
  }, []);

  const exitFullscreenCompat = useCallback(() => {
    const fsEl = getFullscreenElement();
    if (!fsEl) return;
    try {
      if (document.exitFullscreen) {
        const res = document.exitFullscreen();
        if (res && typeof res.catch === "function") res.catch(() => {});
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    } catch {
      // Ignore fullscreen exit errors.
    }
  }, []);

  const setRotatePromptSynced = useCallback((value) => {
    rotatePromptRef.current = value;
    setRotatePrompt(value);
  }, []);

  const setPhaseSynced = useCallback((nextPhase) => {
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
  }, []);

  const enterError = useCallback(
    (title, message) => {
      if (closingRef.current || phaseRef.current === "idle" || phaseRef.current === "ended") return;
      loadIdRef.current += 1;
      abortActiveFetch();
      clearAllTimers();
      playRequestedRef.current = false;
      startedPlaybackRef.current = false;
      releaseVideoElement(videoRef.current);
      revokeBlobUrl(true);
      setRotatePromptSynced(false);
      setNeedsTap(false);
      setShowLoadingLayer(false);
      setLoadingFading(false);
      setErrorInfo({ title, message });
      setPhaseSynced("error");
      window.requestAnimationFrame(() => {
        errorCardRef.current?.focus({ preventScroll: true });
      });
    },
    [abortActiveFetch, clearAllTimers, revokeBlobUrl, setPhaseSynced, setRotatePromptSynced]
  );

  const scheduleStallTimer = useCallback(() => {
    clearTimer(stallTimerRef);
    stallTimerRef.current = window.setTimeout(() => {
      if (
        closingRef.current ||
        startedPlaybackRef.current ||
        phaseRef.current === "rotate-prompt" ||
        phaseRef.current === "needs-tap" ||
        phaseRef.current === "ended" ||
        phaseRef.current === "error" ||
        phaseRef.current === "idle"
      ) {
        return;
      }
      enterError("Loading is taking too long", "The video stalled while loading. Check your connection and try again.");
    }, STALL_TIMEOUT_MS);
  }, [enterError]);

  const scheduleCounterTick = useCallback(() => {
    if (counterTimerRef.current !== null) return;
    if (phaseRef.current !== "playing" || closingRef.current) return;
    const delay = getNextTickDelay(!hasTickedRef.current);
    counterTimerRef.current = window.setTimeout(() => {
      counterTimerRef.current = null;
      if (phaseRef.current !== "playing" || closingRef.current) return;
      const video = videoRef.current;
      if (!video || video.paused || video.ended) return;

      hasTickedRef.current = true;
      const { value, direction, nextDirection } = getNextPlayerCount(countRef.current, counterDirRef.current);
      const prevValue = countRef.current;
      countRef.current = value;
      counterDirRef.current = nextDirection;
      setCounter((prev) => ({
        count: value,
        prevCount: prevValue,
        direction,
        tick: prev.tick + 1,
      }));
      scheduleCounterTick();
    }, delay);
  }, []);

  const attemptPlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || closingRef.current || playRequestedRef.current || startedPlaybackRef.current) return;
    if (phaseRef.current === "idle" || phaseRef.current === "error" || phaseRef.current === "ended") return;

    playRequestedRef.current = true;
    video.muted = false;

    let playResult;
    try {
      playResult = video.play();
    } catch (err) {
      playRequestedRef.current = false;
      if (closingRef.current || phaseRef.current === "idle") return;
      if (err?.name === "NotAllowedError") {
        setNeedsTap(true);
        setPhaseSynced("needs-tap");
        window.requestAnimationFrame(() => tapCardRef.current?.focus({ preventScroll: true }));
      } else {
        enterError("Playback couldn’t start", "Your browser could not start playback. Try again.");
      }
      return;
    }

    if (playResult && typeof playResult.then === "function") {
      playResult.catch((err) => {
        playRequestedRef.current = false;
        if (closingRef.current || phaseRef.current === "idle" || phaseRef.current === "closing") return;
        if (err?.name === "AbortError") return;
        if (err?.name === "NotAllowedError") {
          setNeedsTap(true);
          setPhaseSynced("needs-tap");
          window.requestAnimationFrame(() => tapCardRef.current?.focus({ preventScroll: true }));
        } else {
          enterError("Playback couldn’t start", "Your browser could not start playback. Try again.");
        }
      });
    }
  }, [enterError, setPhaseSynced]);

  const shouldShowRotatePrompt = useCallback(() => {
    if (rotateBypassedRef.current || orientationLockedRef.current) return false;
    return isTouchDevice() && isPortraitOrientation();
  }, []);

  const evaluateReadiness = useCallback(() => {
    if (closingRef.current || startedPlaybackRef.current || playRequestedRef.current) return;
    if (phaseRef.current === "idle" || phaseRef.current === "error" || phaseRef.current === "ended") return;
    if (phaseRef.current === "needs-tap") return;

    const bufferedReady =
      canPlayThroughRef.current || (canPlayRef.current && bufferedRatioRef.current >= BUFFER_READY_RATIO);

    if (bufferedReady) {
      setIsReady(true);
      setIsSlow(false);
      clearTimer(slowTimerRef);
      setProgress(99);
      setHasProgressData(true);
    }

    if (!bufferedReady || !minLoadingElapsedRef.current) return;

    clearTimer(stallTimerRef);

    if (shouldShowRotatePrompt()) {
      setRotatePromptSynced(true);
      setPhaseSynced("rotate-prompt");
      window.requestAnimationFrame(() => rotateCardRef.current?.focus({ preventScroll: true }));
      return;
    }

    setRotatePromptSynced(false);
    setPhaseSynced("ready");
    attemptPlay();
  }, [attemptPlay, setPhaseSynced, setRotatePromptSynced, shouldShowRotatePrompt]);

  const resetLoadingState = useCallback(() => {
    loadIdRef.current += 1;
    abortActiveFetch();
    clearAllTimers();
    releaseVideoElement(videoRef.current);
    revokeBlobUrl(true);
    minLoadingElapsedRef.current = false;
    canPlayRef.current = false;
    canPlayThroughRef.current = false;
    bufferedRatioRef.current = 0;
    lastProgressMarkRef.current = 0;
    playRequestedRef.current = false;
    startedPlaybackRef.current = false;

    countRef.current = INITIAL_PLAYER_COUNT;
    counterDirRef.current = 1;
    hasTickedRef.current = false;

    setProgress(0);
    setHasProgressData(false);
    setIsReady(false);
    setIsSlow(false);
    setNeedsTap(false);
    setErrorInfo(null);
    setEndExiting(false);
    setCounter(INITIAL_COUNTER_STATE);
    setShowLoadingLayer(true);
    setLoadingFading(false);
  }, [abortActiveFetch, clearAllTimers, revokeBlobUrl]);

  const loadVideoSource = useCallback(
    async (loadId) => {
      const isStale = () => loadIdRef.current !== loadId || closingRef.current || phaseRef.current === "idle";

      // Check local browser storage (Cache API / IndexedDB) first so repeat plays need 0 network download.
      const cachedBlob = await readCachedVideo(VIDEO_SRC);
      if (isStale()) return;

      if (cachedBlob) {
        const url = URL.createObjectURL(cachedBlob);
        if (isStale()) {
          URL.revokeObjectURL(url);
          return;
        }
        blobUrlRef.current = url;
        setHasProgressData(true);
        setProgress(99);
        setBlobUrl(url);
        scheduleStallTimer();
        return;
      }

      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        enterError("Playback couldn’t start", "You appear to be offline. Reconnect and try again.");
        return;
      }

      const controller = new AbortController();
      fetchAbortRef.current = controller;

      try {
        const response = await fetch(VIDEO_SRC, {
          signal: controller.signal,
          credentials: "same-origin",
        });

        if (isStale()) return;
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const contentType = response.headers.get("content-type") || "video/mp4";
        const contentLengthHeader = response.headers.get("content-length");
        const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;
        let fullBlob;

        if (response.body && typeof response.body.getReader === "function") {
          const reader = response.body.getReader();
          const chunks = [];
          let received = 0;

          while (true) {
            const { done, value } = await reader.read();
            if (isStale()) {
              try {
                await reader.cancel();
              } catch {
                // Ignore cancel errors.
              }
              return;
            }
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.byteLength;
              if (phaseRef.current === "loading") {
                scheduleStallTimer();
              }
              if (totalBytes > 0) {
                setHasProgressData(true);
                const pct = Math.min(99, Math.round((received / totalBytes) * 100));
                setProgress((prev) => (pct > prev ? pct : prev));
              }
            }
          }

          fullBlob = new Blob(chunks, { type: contentType });
        } else {
          fullBlob = await response.blob();
          if (isStale()) return;
        }

        if (fetchAbortRef.current === controller) {
          fetchAbortRef.current = null;
        }

        if (!fullBlob || fullBlob.size === 0) {
          throw new Error("Empty video response");
        }

        // Persist complete video in browser cache in the background for instant future launches.
        void writeCachedVideo(VIDEO_SRC, fullBlob);

        const url = URL.createObjectURL(fullBlob);
        if (isStale()) {
          URL.revokeObjectURL(url);
          return;
        }
        blobUrlRef.current = url;
        setHasProgressData(true);
        setProgress(99);
        setBlobUrl(url);
        scheduleStallTimer();
      } catch (err) {
        if (fetchAbortRef.current === controller) {
          fetchAbortRef.current = null;
        }
        if (isStale() || err?.name === "AbortError") return;
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          enterError("Playback couldn’t start", "You appear to be offline. Reconnect and try again.");
        } else {
          enterError("Playback couldn’t start", "We couldn’t load the video right now. Check your connection and try again.");
        }
      }
    },
    [enterError, scheduleStallTimer]
  );

  const startLoadingTimers = useCallback(() => {
    minLoadingTimerRef.current = window.setTimeout(() => {
      minLoadingTimerRef.current = null;
      minLoadingElapsedRef.current = true;
      evaluateReadiness();
    }, MIN_LOADING_MS);

    slowTimerRef.current = window.setTimeout(() => {
      slowTimerRef.current = null;
      if (closingRef.current || startedPlaybackRef.current) return;
      if (phaseRef.current === "loading") {
        setIsSlow(true);
      }
    }, SLOW_NOTICE_MS);

    scheduleStallTimer();
  }, [evaluateReadiness, scheduleStallTimer]);

  const removePortalContainer = useCallback(() => {
    const node = portalContainerRef.current;
    if (node && node.parentNode) {
      node.parentNode.removeChild(node);
    }
    portalContainerRef.current = null;
    setPortalEl(null);
  }, []);

  const closeExperience = useCallback(
    ({ navigateTo = null, fromUnmount = false, scrollToTop = false } = {}) => {
      if (closingRef.current || phaseRef.current === "idle") return;
      closingRef.current = true;
      phaseRef.current = "closing";

      disarmPopunderCapture({ clear: true });
      loadIdRef.current += 1;
      abortActiveFetch();
      clearAllTimers();
      releaseVideoElement(videoRef.current);
      revokeBlobUrl(!fromUnmount);
      unlockOrientation();
      exitFullscreenCompat();
      restoreBackgroundInert();
      unlockScroll();

      enteredNativeFullscreenRef.current = false;
      fullscreenSettledRef.current = false;
      rotateBypassedRef.current = false;
      rotatePromptRef.current = false;
      playRequestedRef.current = false;
      startedPlaybackRef.current = false;
      minLoadingElapsedRef.current = false;
      canPlayRef.current = false;
      canPlayThroughRef.current = false;
      bufferedRatioRef.current = 0;
      lastProgressMarkRef.current = 0;
      countRef.current = INITIAL_PLAYER_COUNT;
      counterDirRef.current = 1;
      hasTickedRef.current = false;

      removePortalContainer();

      if (!fromUnmount) {
        setPhase("idle");
        setShowLoadingLayer(false);
        setLoadingFading(false);
        setNeedsTap(false);
        setRotatePrompt(false);
        setErrorInfo(null);
        setProgress(0);
        setHasProgressData(false);
        setIsReady(false);
        setIsSlow(false);
        setEndExiting(false);
        setCounter(INITIAL_COUNTER_STATE);
      }

      phaseRef.current = "idle";
      closingRef.current = false;
      launchingRef.current = false;
      endExitingRef.current = false;

      if (fromUnmount) return;

      if (navigateTo) {
        router.push(navigateTo);
        return;
      }

      if (scrollToTop) {
        window.scrollTo({ top: 0, behavior: "auto" });
      }

      window.requestAnimationFrame(() => {
        triggerRef.current?.focus({ preventScroll: true });
      });
    },
    [
      abortActiveFetch,
      clearAllTimers,
      exitFullscreenCompat,
      removePortalContainer,
      restoreBackgroundInert,
      revokeBlobUrl,
      router,
      unlockOrientation,
      unlockScroll,
    ]
  );

  const attemptOrientationLock = useCallback(() => {
    if (!isTouchDevice()) return;
    const lockFn = window.screen?.orientation?.lock;
    if (typeof lockFn !== "function") {
      if (isPortraitOrientation() && !rotateBypassedRef.current) {
        setRotatePromptSynced(true);
      }
      return;
    }
    try {
      const lockPromise = lockFn.call(window.screen.orientation, "landscape");
      if (lockPromise && typeof lockPromise.then === "function") {
        lockPromise.then(
          () => {
            if (closingRef.current || phaseRef.current === "idle") {
              try {
                window.screen?.orientation?.unlock?.();
              } catch {
                // Ignore unlock error.
              }
              return;
            }
            orientationLockedRef.current = true;
            setRotatePromptSynced(false);
            if (phaseRef.current === "rotate-prompt") {
              setPhaseSynced("ready");
              attemptPlay();
            }
          },
          () => {
            if (closingRef.current || phaseRef.current === "idle") return;
            orientationLockedRef.current = false;
            if (isPortraitOrientation() && !rotateBypassedRef.current) {
              setRotatePromptSynced(true);
            }
          }
        );
      }
    } catch {
      if (isPortraitOrientation() && !rotateBypassedRef.current) {
        setRotatePromptSynced(true);
      }
    }
  }, [attemptPlay, setPhaseSynced, setRotatePromptSynced]);

  const handleLaunch = useCallback(() => {
    // Synchronous double-click guard.
    if (launchingRef.current || phaseRef.current !== "idle") return;
    launchingRef.current = true;
    endExitingRef.current = false;

    // Arm popunder capture synchronously before this click propagates to document-level ad tags.
    armPopunderCapture();

    // Request fullscreen synchronously inside the click gesture before any await or state update.
    let fsPromise = null;
    let legacyRequested = false;
    const root = document.documentElement;
    try {
      if (typeof root.requestFullscreen === "function") {
        fsPromise = root.requestFullscreen({ navigationUI: "hide" });
      } else if (typeof root.webkitRequestFullscreen === "function") {
        root.webkitRequestFullscreen();
        legacyRequested = true;
      }
    } catch {
      fsPromise = null;
    }

    const portalNode = document.createElement("div");
    portalNode.setAttribute("data-play-experience-portal", "true");
    document.body.appendChild(portalNode);
    portalContainerRef.current = portalNode;
    setPortalEl(portalNode);

    lockScroll();
    markBackgroundInert(portalNode);

    enteredNativeFullscreenRef.current = Boolean(getFullscreenElement());
    fullscreenSettledRef.current = false;
    orientationLockedRef.current = false;
    rotateBypassedRef.current = false;
    setRotatePromptSynced(false);
    setFullscreenMode(enteredNativeFullscreenRef.current ? "native" : "fallback");

    resetLoadingState();
    setAttempt((n) => n + 1);
    setPhaseSynced("loading");
    startLoadingTimers();
    void loadVideoSource(loadIdRef.current);

    if (fsPromise && typeof fsPromise.then === "function") {
      fsPromise.then(
        () => {
          fullscreenSettledRef.current = true;
          if (closingRef.current || phaseRef.current === "idle") {
            exitFullscreenCompat();
            return;
          }
          enteredNativeFullscreenRef.current = true;
          setFullscreenMode("native");
          attemptOrientationLock();
        },
        () => {
          fullscreenSettledRef.current = true;
          if (closingRef.current || phaseRef.current === "idle") return;
          setFullscreenMode("fallback");
          if (isTouchDevice() && isPortraitOrientation() && !rotateBypassedRef.current) {
            setRotatePromptSynced(true);
          }
        }
      );
    } else if (legacyRequested) {
      fullscreenSettledRef.current = true;
      setFullscreenMode("native");
      attemptOrientationLock();
    } else {
      fullscreenSettledRef.current = true;
      setFullscreenMode("fallback");
      if (isTouchDevice() && isPortraitOrientation() && !rotateBypassedRef.current) {
        setRotatePromptSynced(true);
      }
    }

    window.requestAnimationFrame(() => {
      stageRef.current?.focus({ preventScroll: true });
    });
  }, [
    attemptOrientationLock,
    exitFullscreenCompat,
    loadVideoSource,
    lockScroll,
    markBackgroundInert,
    resetLoadingState,
    setPhaseSynced,
    setRotatePromptSynced,
    startLoadingTimers,
  ]);

  const handleRetry = useCallback(() => {
    if (closingRef.current || phaseRef.current !== "error") return;
    resetLoadingState();
    setPhaseSynced("loading");
    setAttempt((n) => n + 1);
    startLoadingTimers();
    void loadVideoSource(loadIdRef.current);
    window.requestAnimationFrame(() => {
      stageRef.current?.focus({ preventScroll: true });
    });
  }, [loadVideoSource, resetLoadingState, setPhaseSynced, startLoadingTimers]);

  const handleContinuePortrait = useCallback(() => {
    rotateBypassedRef.current = true;
    setRotatePromptSynced(false);
    if (phaseRef.current === "rotate-prompt") {
      setPhaseSynced("ready");
      attemptPlay();
    } else if (phaseRef.current === "loading") {
      evaluateReadiness();
    }
  }, [attemptPlay, evaluateReadiness, setPhaseSynced, setRotatePromptSynced]);

  const handleTapToPlay = useCallback(() => {
    setNeedsTap(false);
    setPhaseSynced("ready");
    attemptPlay();
  }, [attemptPlay, setPhaseSynced]);

  const handleBackToMainPage = useCallback(() => {
    if (endExitingRef.current) return;
    endExitingRef.current = true;
    setEndExiting(true);
    closeExperience({ navigateTo: isPlayPage ? "/" : null, scrollToTop: !isPlayPage });
  }, [closeExperience, isPlayPage]);

  const handleRetentionNavigate = useCallback(
    (href) => {
      if (endExitingRef.current) return;
      endExitingRef.current = true;
      setEndExiting(true);
      closeExperience({ navigateTo: href, scrollToTop: false });
    },
    [closeExperience]
  );

  // Window-level capture listeners run before document-level ad scripts across pointerdown,
  // mousedown, touchstart, and click, using coordinate hit-testing so primary buttons work
  // on first click even when ad scripts listen early or render invisible overlays.
  useEffect(() => {
    const onEarlyGestureCapture = (e) => {
      const target = e.target;
      if (!(target instanceof Node)) return;

      if (phaseRef.current === "idle" && isEventOnElement(triggerRef.current, e)) {
        armPopunderCapture({ reset: e.type === "pointerdown" });
        const overlayHref = getOverlayAnchorHref(triggerRef.current, target);
        if (overlayHref) {
          capturePopunderUrl(overlayHref);
          e.preventDefault();
        }
        // Prevent early mousedown/pointerdown/mouseup/touchstart ad handlers from stealing focus or blocking click.
        e.stopPropagation();
        return;
      }

      if (phaseRef.current === "ended" && isEventOnElement(endBackBtnRef.current, e)) {
        armPopunderCapture({ reset: false });
        const overlayHref = getOverlayAnchorHref(endBackBtnRef.current, target);
        if (overlayHref) {
          capturePopunderUrl(overlayHref);
          e.preventDefault();
        }
        e.stopPropagation();
      }
    };

    const onWindowClickCapture = (e) => {
      const target = e.target;
      if (!(target instanceof Node)) return;

      if (phaseRef.current === "idle" && isEventOnElement(triggerRef.current, e)) {
        const overlayHref = getOverlayAnchorHref(triggerRef.current, target);
        // Launch first (preserves any URL captured on pointerdown/mousedown).
        handleLaunch();
        if (overlayHref) {
          capturePopunderUrl(overlayHref);
          e.preventDefault();
          e.stopPropagation();
        }
        // Without an overlay anchor, let the click propagate so a document-level tag hits our window.open hook.
        return;
      }

      if (phaseRef.current === "ended") {
        if (isEventOnElement(endBackBtnRef.current, e)) {
          const overlayHref = getOverlayAnchorHref(endBackBtnRef.current, target);
          const inCooldown = isPopunderInCooldown();
          if (overlayHref && !inCooldown) {
            capturePopunderUrl(overlayHref);
          }
          const released = releaseExitPopunder();
          e.preventDefault();
          if (released || inCooldown || overlayHref) {
            e.stopPropagation();
          }
          handleBackToMainPage();
          return;
        }
        if (isEventOnElement(endGuidesLinkRef.current, e)) {
          e.stopPropagation();
          e.preventDefault();
          handleRetentionNavigate("/guides");
          return;
        }
        if (isEventOnElement(endCompatLinkRef.current, e)) {
          e.stopPropagation();
          e.preventDefault();
          handleRetentionNavigate("/compatibility");
          return;
        }
      }

      if (cancelBtnRef.current && !cancelBtnRef.current.disabled && isEventOnElement(cancelBtnRef.current, e)) {
        e.stopPropagation();
        e.preventDefault();
        closeExperience();
        return;
      }

      if (phaseRef.current === "needs-tap" && isEventOnElement(tapBtnRef.current, e)) {
        e.stopPropagation();
        e.preventDefault();
        handleTapToPlay();
        return;
      }

      if (rotateBtnRef.current && isEventOnElement(rotateBtnRef.current, e)) {
        e.stopPropagation();
        e.preventDefault();
        handleContinuePortrait();
        return;
      }

      if (phaseRef.current === "error") {
        if (isEventOnElement(retryBtnRef.current, e)) {
          e.stopPropagation();
          e.preventDefault();
          handleRetry();
          return;
        }
        if (isEventOnElement(errorBackBtnRef.current, e)) {
          e.stopPropagation();
          e.preventDefault();
          closeExperience({ navigateTo: isPlayPage ? "/" : null, scrollToTop: !isPlayPage });
        }
      }
    };

    window.addEventListener("pointerdown", onEarlyGestureCapture, true);
    window.addEventListener("mousedown", onEarlyGestureCapture, true);
    window.addEventListener("mouseup", onEarlyGestureCapture, true);
    window.addEventListener("touchstart", onEarlyGestureCapture, true);
    window.addEventListener("click", onWindowClickCapture, true);
    return () => {
      window.removeEventListener("pointerdown", onEarlyGestureCapture, true);
      window.removeEventListener("mousedown", onEarlyGestureCapture, true);
      window.removeEventListener("mouseup", onEarlyGestureCapture, true);
      window.removeEventListener("touchstart", onEarlyGestureCapture, true);
      window.removeEventListener("click", onWindowClickCapture, true);
    };
  }, [
    closeExperience,
    handleBackToMainPage,
    handleContinuePortrait,
    handleLaunch,
    handleRetentionNavigate,
    handleRetry,
    handleTapToPlay,
    isPlayPage,
  ]);

  const updateBufferProgress = useCallback(() => {
    const video = videoRef.current;
    if (!video || closingRef.current || startedPlaybackRef.current) return;

    const ratio = getBufferedRatio(video);
    bufferedRatioRef.current = ratio;

    if (Number.isFinite(video.duration) && video.duration > 0) {
      setHasProgressData(true);
      const pct = Math.min(99, Math.round(ratio * 100));
      setProgress((prev) => (pct > prev ? pct : prev));
    }

    const marker = ratio + video.readyState * 0.001;
    if (marker > lastProgressMarkRef.current) {
      lastProgressMarkRef.current = marker;
      if (phaseRef.current === "loading") {
        scheduleStallTimer();
      }
    }

    evaluateReadiness();
  }, [evaluateReadiness, scheduleStallTimer]);

  const handleCanPlay = useCallback(() => {
    canPlayRef.current = true;
    updateBufferProgress();
  }, [updateBufferProgress]);

  const handleCanPlayThrough = useCallback(() => {
    canPlayRef.current = true;
    canPlayThroughRef.current = true;
    updateBufferProgress();
  }, [updateBufferProgress]);

  const handlePlaying = useCallback(() => {
    if (closingRef.current || phaseRef.current === "idle" || phaseRef.current === "ended") return;

    if (!startedPlaybackRef.current) {
      startedPlaybackRef.current = true;
      playRequestedRef.current = false;
      clearTimer(slowTimerRef);
      clearTimer(stallTimerRef);
      setIsSlow(false);
      setIsReady(true);
      setHasProgressData(true);
      setProgress(100);
      setNeedsTap(false);
      setRotatePromptSynced(false);

      countRef.current = INITIAL_PLAYER_COUNT;
      counterDirRef.current = 1;
      hasTickedRef.current = false;
      setCounter(INITIAL_COUNTER_STATE);

      setLoadingFading(true);
      setPhaseSynced("playing");

      fadeTimerRef.current = window.setTimeout(() => {
        fadeTimerRef.current = null;
        if (closingRef.current || phaseRef.current !== "playing") return;
        setShowLoadingLayer(false);
        setLoadingFading(false);
      }, FADE_OUT_MS);

      window.requestAnimationFrame(() => {
        stageRef.current?.focus({ preventScroll: true });
      });

      scheduleCounterTick();
      return;
    }

    if (phaseRef.current === "playing") {
      scheduleCounterTick();
    }
  }, [scheduleCounterTick, setPhaseSynced, setRotatePromptSynced]);

  const handleFreezeCounter = useCallback(() => {
    if (closingRef.current || phaseRef.current !== "playing") return;
    clearTimer(counterTimerRef);
  }, []);

  const handleEnded = useCallback(() => {
    if (closingRef.current || phaseRef.current === "idle" || phaseRef.current === "ended") return;
    loadIdRef.current += 1;
    abortActiveFetch();
    clearAllTimers();
    releaseVideoElement(videoRef.current);
    revokeBlobUrl(true);
    setShowLoadingLayer(false);
    setLoadingFading(false);
    setNeedsTap(false);
    setRotatePromptSynced(false);
    setEndExiting(false);
    setPhaseSynced("ended");
    window.requestAnimationFrame(() => {
      endCardRef.current?.focus({ preventScroll: true });
    });
  }, [abortActiveFetch, clearAllTimers, revokeBlobUrl, setPhaseSynced, setRotatePromptSynced]);

  const handleVideoError = useCallback((e) => {
    if (closingRef.current || phaseRef.current === "idle" || phaseRef.current === "ended") return;
    if (!e?.currentTarget?.getAttribute?.("src")) return;
    if (startedPlaybackRef.current || phaseRef.current === "playing") {
      enterError("Playback was interrupted", "Playback stopped unexpectedly. Try again to restart.");
    } else {
      enterError("Playback couldn’t start", "We couldn’t load the video right now. Check your connection and try again.");
    }
  }, [enterError]);

  // Apply non-standard/imperative media restrictions directly to the video element.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.setAttribute("controlsList", "nodownload noplaybackrate noremoteplayback");
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.controls = false;
    try {
      video.disablePictureInPicture = true;
    } catch {
      // Unsupported.
    }
    try {
      video.disableRemotePlayback = true;
    } catch {
      // Unsupported.
    }
  }, [phase, attempt, blobUrl]);

  // Active global listeners while the experience is open.
  useEffect(() => {
    if (phase === "idle") return undefined;

    const handleFullscreenChange = () => {
      const currentFs = getFullscreenElement();
      if (currentFs) {
        enteredNativeFullscreenRef.current = true;
        setFullscreenMode("native");
        return;
      }
      if (enteredNativeFullscreenRef.current && !closingRef.current && phaseRef.current !== "idle") {
        closeExperience();
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
        e.preventDefault();
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        closeExperience();
        return;
      }

      if (phaseRef.current === "playing") {
        const key = e.key?.toLowerCase();
        if (
          e.code === "Space" ||
          key === " " ||
          key === "m" ||
          key === "mediaplaypause" ||
          key === "k" ||
          key === "arrowleft" ||
          key === "arrowright"
        ) {
          e.preventDefault();
          return;
        }
      }

      if (e.key === "Tab") {
        const stage = stageRef.current;
        if (!stage) return;
        if (phaseRef.current === "playing" && !showLoadingLayer && !rotatePrompt) {
          e.preventDefault();
          stage.focus({ preventScroll: true });
          return;
        }
        const focusables = getFocusableElements(stage);
        if (focusables.length === 0) {
          e.preventDefault();
          stage.focus({ preventScroll: true });
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || !stage.contains(active)) {
            e.preventDefault();
            last.focus({ preventScroll: true });
          }
        } else if (active === last || !stage.contains(active)) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };

    const handleOrientation = () => {
      if (!isTouchDevice() || closingRef.current) return;
      if (!isPortraitOrientation()) {
        if (rotatePromptRef.current) {
          setRotatePromptSynced(false);
          if (phaseRef.current === "rotate-prompt") {
            setPhaseSynced("ready");
            attemptPlay();
          }
        }
        return;
      }
      if (
        fullscreenSettledRef.current &&
        !orientationLockedRef.current &&
        !rotateBypassedRef.current &&
        !startedPlaybackRef.current &&
        (phaseRef.current === "loading" || phaseRef.current === "ready")
      ) {
        setRotatePromptSynced(true);
      }
    };

    const handleOffline = () => {
      if (closingRef.current || phaseRef.current === "idle" || phaseRef.current === "ended") return;
      // Once the video Blob is already in local memory/cache, losing internet should not interrupt playback.
      if (blobUrlRef.current) return;
      enterError("Playback couldn’t start", "You appear to be offline. Reconnect and try again.");
    };

    const handlePageHide = () => {
      closeExperience({ fromUnmount: true });
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleOrientation);
    window.addEventListener("orientationchange", handleOrientation);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleOrientation);
      window.removeEventListener("orientationchange", handleOrientation);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [
    attemptPlay,
    closeExperience,
    enterError,
    phase,
    rotatePrompt,
    setPhaseSynced,
    setRotatePromptSynced,
    showLoadingLayer,
  ]);

  // Ensure unmount cleans up video, timers, scroll lock, inert, orientation lock, and fullscreen.
  useEffect(() => {
    return () => {
      closeExperience({ fromUnmount: true });
    };
  }, [closeExperience]);

  const shouldMountVideo =
    Boolean(blobUrl) &&
    (phase === "loading" ||
      phase === "ready" ||
      phase === "rotate-prompt" ||
      phase === "needs-tap" ||
      phase === "playing");

  const loadingText = getLoadingMessage(progress, isReady, isSlow);
  const displayProgress = phase === "playing" ? 100 : Math.min(99, progress);
  const currDigits = String(counter.count).split("");
  const prevDigits = String(counter.prevCount).padStart(currDigits.length, "0").split("");

  const modalOverlay =
    mounted && portalEl && phase !== "idle"
      ? createPortal(
          <div
            ref={stageRef}
            className={styles.stage}
            role="dialog"
            aria-modal="true"
            aria-label={
              phase === "playing"
                ? "NBA 2K27 playback"
                : phase === "ended"
                  ? "Server load is full"
                  : phase === "error"
                    ? errorInfo?.title || "Playback error"
                    : "Loading NBA 2K27"
            }
            data-fullscreen-mode={fullscreenMode}
            tabIndex={-1}
            onContextMenu={(e) => e.preventDefault()}
            onDragStart={(e) => e.preventDefault()}
          >
            {shouldMountVideo && (
              <video
                key={`${attempt}-${blobUrl}`}
                ref={videoRef}
                className={`${styles.video} ${phase !== "playing" ? styles.videoHidden : ""}`}
                src={blobUrl}
                preload="auto"
                playsInline
                controls={false}
                controlsList="nodownload noplaybackrate noremoteplayback"
                disablePictureInPicture
                disableRemotePlayback
                draggable={false}
                tabIndex={-1}
                onContextMenu={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
                onLoadedMetadata={updateBufferProgress}
                onProgress={updateBufferProgress}
                onCanPlay={handleCanPlay}
                onCanPlayThrough={handleCanPlayThrough}
                onPlaying={handlePlaying}
                onWaiting={handleFreezeCounter}
                onPause={handleFreezeCounter}
                onEnded={handleEnded}
                onError={handleVideoError}
              />
            )}

            {/* Video-only bottom-left live counter */}
            {phase === "playing" && (
              <div
                className={`${styles.counter} ${
                  counter.tick > 0 ? (counter.tick % 2 === 1 ? styles.counterPulseA : styles.counterPulseB) : ""
                }`}
                aria-hidden="true"
              >
                <span className={styles.liveDot} />
                <span className={styles.counterDigits}>
                  {currDigits.map((digit, i) => {
                    const prevDigit = prevDigits[i];
                    const changed = counter.tick > 0 && prevDigit !== digit && counter.direction !== 0;
                    if (!changed) {
                      return (
                        <span className={styles.digitSlot} key={`slot-${i}`}>
                          <span className={styles.digitStatic}>{digit}</span>
                        </span>
                      );
                    }
                    if (counter.direction > 0) {
                      return (
                        <span className={styles.digitSlot} key={`slot-${i}-${counter.tick}`}>
                          <span className={styles.digitTrackUp}>
                            <span>{prevDigit}</span>
                            <span>{digit}</span>
                          </span>
                        </span>
                      );
                    }
                    return (
                      <span className={styles.digitSlot} key={`slot-${i}-${counter.tick}`}>
                        <span className={styles.digitTrackDown}>
                          <span>{digit}</span>
                          <span>{prevDigit}</span>
                        </span>
                      </span>
                    );
                  })}
                </span>
                <span className={styles.counterLabel}>playing now</span>
              </div>
            )}

            {/* Loading overlay (fades out ~220ms on playing, then unmounts completely) */}
            {showLoadingLayer && (phase === "loading" || phase === "ready" || phase === "rotate-prompt" || loadingFading) && (
              <div
                className={`${styles.loading} ${loadingFading ? styles.loadingFadeOut : ""}`}
                aria-hidden={loadingFading}
              >
                <button
                  ref={cancelBtnRef}
                  type="button"
                  className={styles.cancelBtn}
                  aria-label="Cancel loading"
                  disabled={loadingFading}
                  tabIndex={loadingFading ? -1 : 0}
                  onClick={() => closeExperience()}
                >
                  ×
                </button>

                <div className={styles.loadingInner}>
                  <div className={styles.brandRow}>
                    <img src="/logo.svg" alt="" width="40" height="40" className={styles.brandLogo} />
                    <span className={styles.wordmark}>NBA 2K27</span>
                  </div>

                  <div className={styles.courtLoader} aria-hidden="true">
                    <span className={styles.courtRing} />
                    <span className={styles.ballWrap}>
                      <img src="/logo.svg" alt="" width="44" height="44" className={styles.loaderBall} />
                    </span>
                  </div>

                  <div className={styles.progressWrap}>
                    <div
                      className={styles.progressTrack}
                      role="progressbar"
                      aria-label="Loading progress"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={hasProgressData ? displayProgress : undefined}
                    >
                      {hasProgressData ? (
                        <div className={styles.progressFill} style={{ width: `${displayProgress}%` }} />
                      ) : (
                        <div className={styles.progressIndeterminate} />
                      )}
                    </div>
                    <div className={styles.progressMeta}>
                      <span className={styles.progressLabel}>{loadingText}</span>
                      {hasProgressData && <span className={styles.progressPercent}>{displayProgress}%</span>}
                    </div>
                  </div>

                  <span className={styles.srOnly} aria-live="polite" aria-atomic="true">
                    {loadingFading ? "" : loadingText}
                  </span>
                </div>
              </div>
            )}

            {/* One-time autoplay fallback prompt */}
            {phase === "needs-tap" && needsTap && (
              <div className={styles.cardBackdrop}>
                <div ref={tapCardRef} className={styles.card} tabIndex={-1} aria-labelledby="play-tap-title">
                  <div className={styles.cardIcon} aria-hidden="true">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                      <polygon points="7,4 7,20 20,12" />
                    </svg>
                  </div>
                  <h2 id="play-tap-title" className={styles.cardTitle}>
                    Ready to play
                  </h2>
                  <p className={styles.cardBody}>Tap below to start with sound.</p>
                  <div className={styles.cardActions}>
                    <button ref={tapBtnRef} type="button" className={styles.primaryBtn} onClick={handleTapToPlay}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <polygon points="7,4 7,20 20,12" />
                      </svg>
                      Tap to Play
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Mobile rotate gate */}
            {rotatePrompt && (phase === "loading" || phase === "ready" || phase === "rotate-prompt") && (
              <div className={`${styles.cardBackdrop} ${styles.rotateBackdrop}`}>
                <div
                  ref={rotateCardRef}
                  className={styles.card}
                  tabIndex={-1}
                  aria-labelledby="play-rotate-title"
                >
                  <div className={`${styles.cardIcon} ${styles.cardIconWarn}`} aria-hidden="true">
                    <svg
                      className={styles.rotateIcon}
                      width="30"
                      height="30"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="6" y="2" width="12" height="20" rx="2" />
                      <line x1="12" y1="18" x2="12.01" y2="18" />
                    </svg>
                  </div>
                  <h2 id="play-rotate-title" className={styles.cardTitle}>
                    Rotate your device
                  </h2>
                  <p className={styles.cardBody}>Turn your phone sideways for the best view.</p>
                  <div className={styles.cardActions}>
                    <button ref={rotateBtnRef} type="button" className={styles.primaryBtn} onClick={handleContinuePortrait}>
                      Continue anyway
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Error screen */}
            {phase === "error" && errorInfo && (
              <div className={styles.cardBackdrop}>
                <div
                  ref={errorCardRef}
                  className={styles.card}
                  role="alert"
                  tabIndex={-1}
                  aria-labelledby="play-error-title"
                >
                  <div className={`${styles.cardIcon} ${styles.cardIconWarn}`} aria-hidden="true">
                    <svg
                      width="28"
                      height="28"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="9" />
                      <line x1="12" y1="8" x2="12" y2="12" />
                      <line x1="12" y1="16" x2="12.01" y2="16" />
                    </svg>
                  </div>
                  <h2 id="play-error-title" className={styles.cardTitle}>
                    {errorInfo.title}
                  </h2>
                  <p className={styles.cardBody}>{errorInfo.message}</p>
                  <div className={styles.cardActions}>
                    <button ref={retryBtnRef} type="button" className={styles.primaryBtn} onClick={handleRetry}>
                      Try Again
                    </button>
                    <button
                      ref={errorBackBtnRef}
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => closeExperience({ navigateTo: isPlayPage ? "/" : null, scrollToTop: !isPlayPage })}
                    >
                      Back to Main Page
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* End screen (triggered only by video ended event) */}
            {phase === "ended" && (
              <div className={styles.cardBackdrop}>
                <div
                  ref={endCardRef}
                  className={styles.card}
                  role="region"
                  tabIndex={-1}
                  aria-labelledby="play-ended-title"
                >
                  <div className={`${styles.cardIcon} ${styles.cardIconWarn}`} aria-hidden="true">
                    <svg
                      width="28"
                      height="28"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="2" y="3" width="20" height="8" rx="2" />
                      <rect x="2" y="13" width="20" height="8" rx="2" />
                      <line x1="6" y1="7" x2="6.01" y2="7" />
                      <line x1="6" y1="17" x2="6.01" y2="17" />
                    </svg>
                  </div>
                  <h2 id="play-ended-title" className={styles.cardTitle}>
                    Server load is full
                  </h2>
                  <p className={styles.cardBody}>All servers are at capacity right now. Please try again later.</p>
                  <div className={styles.cardActions}>
                    <button
                      ref={endBackBtnRef}
                      type="button"
                      className={styles.primaryBtn}
                      disabled={endExiting}
                      onClick={() => {
                        releaseExitPopunder();
                        handleBackToMainPage();
                      }}
                    >
                      Back to Main Page
                    </button>
                  </div>
                  <div className={styles.retentionLinks}>
                    <a
                      ref={endGuidesLinkRef}
                      href="/guides"
                      className={styles.retentionLink}
                      onClick={(e) => {
                        e.preventDefault();
                        handleRetentionNavigate("/guides");
                      }}
                    >
                      Device setup guides
                    </a>
                    <span className={styles.retentionSep} aria-hidden="true">·</span>
                    <a
                      ref={endCompatLinkRef}
                      href="/compatibility"
                      className={styles.retentionLink}
                      onClick={(e) => {
                        e.preventDefault();
                        handleRetentionNavigate("/compatibility");
                      }}
                    >
                      Check compatibility
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>,
          portalEl
        )
      : null;

  return (
    <>
      <button ref={triggerRef} type="button" className={className} onClick={handleLaunch}>
        {label}
      </button>
      {modalOverlay}
    </>
  );
}
