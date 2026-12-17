import { useCallback, useEffect, useRef, useState } from "react";
import { callApi } from "../../services/api";
import { createCallPeer } from "../../services/videoCall/callPeer";
import { resolveRtcConfig } from "../../services/videoCall/rtcConfig";

export function useWebRTCCall(callId, role, { stream, mediaRevision, onError, onEnd, onReaction }) {
  const [state, setState] = useState("connecting");
  const remoteRef = useRef(null),
    connection = useRef(null);
  const callbacks = useRef({ onError, onEnd, onReaction });
  const latestStream = useRef(stream);

  useEffect(() => {
    latestStream.current = stream;
    callbacks.current = { onError, onEnd, onReaction };
  }, [stream, onError, onEnd, onReaction]);
  useEffect(() => {
    if (!callId) {
      return;
    }

    let disposed = false,
      timer,
      cursor = 0;
    let peer;
    const fail = (error) => {
      if (!disposed) {
        callbacks.current.onError(error.message || "Không thể kết nối cuộc gọi.");
      }
    };

    // Delay construction so StrictMode's discarded mount never sends an offer.
    const startTimer = setTimeout(async () => {
      try {
        const rtcConfig = resolveRtcConfig(await callApi.iceConfig(), import.meta.env);
        if (disposed) return;
        peer = createCallPeer({
          role,
          rtcConfig,
          signal: (type, payload) => callApi.signal(callId, type, payload),
          onState: setState,
          onError: fail,
          onStream: (remote) => {
            if (remoteRef.current) {
              remoteRef.current.srcObject = remote;
            }
          },
          onReaction: (emoji) => callbacks.current.onReaction(emoji),
          onTimeout: () => {
            callbacks.current.onError(
              "Không thể kết nối với đối tác. Hãy kiểm tra mạng và cấu hình TURN của máy chủ.",
            );
            void callbacks.current.onEnd();
          },
        });
        connection.current = peer;
        await peer.setStream(latestStream.current);
        async function poll() {
          try {
            const messages = await callApi.signals(callId, cursor);

            if (disposed) {
              return;
            }

            for (const message of messages) {
              if (disposed) return;
              try {
                await peer.receive(message);
              } catch (error) {
                // A malformed/stale ICE candidate must not block every later signal.
                // SDP delivery failures retain the cursor and retry next poll.
                if (message.type !== "ice" && !(error instanceof SyntaxError)) throw error;
                fail(error);
              }
              cursor = Math.max(cursor, message.id);
            }
          } catch (error) {
            fail(error);
          }

          if (!disposed) {
            timer = setTimeout(poll, 1000);
          }
        }

        if (!disposed) {
          void poll();
          await peer.start();
        }
      } catch (error) {
        fail(error);
        if (!disposed) setState("failed");
      }
    }, 0);

    return () => {
      disposed = true;
      clearTimeout(startTimer);
      clearTimeout(timer);
      peer?.close();
      connection.current = null;
    };
    // Local tracks are replaced by the effect below, without restarting negotiation.
  }, [callId, role]);
  useEffect(() => {
    void connection.current
      ?.setStream(stream)
      .catch((error) => callbacks.current.onError(error.message));
  }, [stream, mediaRevision]);

  const sendReaction = useCallback((emoji) => connection.current?.react(emoji) || false, []);

  return { state, remoteRef, sendReaction };
}
