"use client";
import { useState } from "react";

export default function Checker() {
  const [rows, setRows] = useState(null);
  function run() {
    const codecs = window.RTCRtpReceiver?.getCapabilities?.("video")?.codecs || [];
    const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
    setRows([
      ["WebRTC streaming", !!window.RTCPeerConnection],
      ["H.264 video", codecs.some((c) => /h264/i.test(c.mimeType))],
      ["Gamepad support", !!navigator.getGamepads],
      ["Controller detected (press a button, then check)", !!pad],
      ["Full screen (on iPhone, use Add to Home Screen)", !!document.documentElement.requestFullscreen],
      ["Screen at least 1280 pixels on its long side", Math.max(screen.width, screen.height) >= 1280],
    ]);
  }
  return (
    <>
      <button className="play" onClick={run}>Check my browser</button>
      <ul aria-live="polite">{rows?.map(([label, ok]) => <li key={label}>{ok ? "✅ Yes" : "❌ No"}: {label}</li>)}</ul>
    </>
  );
}
