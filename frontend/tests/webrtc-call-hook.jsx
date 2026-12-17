// Test-only room: real API, React hooks and WebRTC with synthetic local devices.
import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { useServerVideoCallFlow } from "../src/hooks/videoCall/useServerVideoCallFlow";
import { useWebRTCCall } from "../src/hooks/videoCall/useWebRTCCall";

function Room({ flow }) {
  const [stream, setStream] = useState(null);
  const [reactions, setReactions] = useState(0);
  const original = useRef(null);
  const { state, remoteRef, sendReaction } = useWebRTCCall(flow.call.id, flow.call.role, {
    stream,
    mediaRevision: 0,
    onError: flow.showNotice,
    onEnd: flow.endCall,
    onReaction: () => setReactions((value) => value + 1),
  });
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 240;
    const paint = setInterval(() => {
      const context = canvas.getContext("2d");
      context.fillStyle = Date.now() % 2 ? "green" : "blue";
      context.fillRect(0, 0, 320, 240);
    }, 80);
    const audio = new AudioContext();
    const destination = audio.createMediaStreamDestination();
    const oscillator = audio.createOscillator();
    oscillator.connect(destination);
    oscillator.start();
    void audio.resume();
    const local = canvas.captureStream(12);
    local.addTrack(destination.stream.getAudioTracks()[0]);
    original.current = local;
    // Reproduce media arriving while the ICE configuration request is in flight.
    const ready = setTimeout(() => setStream(local), 50);
    return () => {
      clearTimeout(ready);
      clearInterval(paint);
      local.getTracks().forEach((track) => track.stop());
      void audio.close();
    };
  }, []);
  return (
    <>
      <p id="connection">{state}</p>
      <p id="reactions">{reactions}</p>
      <video ref={remoteRef} autoPlay muted playsInline />
      <button id="reaction" onClick={() => sendReaction("👋")}>
        Reaction
      </button>
      <button id="media" onClick={() => setStream((value) => (value ? null : original.current))}>
        Toggle media
      </button>
      <button id="end" onClick={flow.endCall}>
        End call
      </button>
    </>
  );
}

function Probe() {
  const flow = useServerVideoCallFlow();
  return (
    <>
      <p id="stage">{flow.stage}</p>
      <p id="error">{flow.error || flow.notice}</p>
      {flow.stage === "devices" && (
        <button id="join" onClick={() => flow.startCall({})}>
          Join
        </button>
      )}
      {flow.stage === "call" && <Room flow={flow} />}
    </>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <Probe />
    </BrowserRouter>
  </StrictMode>,
);
