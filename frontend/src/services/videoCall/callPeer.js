// The API stores signaling; media travels directly or through the configured TURN relay.
export function createCallPeer({
  role,
  rtcConfig,
  signal,
  onStream,
  onState,
  onReaction,
  onError,
  onTimeout,
  Peer = RTCPeerConnection,
  Stream = MediaStream,
  disconnectMs = 15000,
  connectMs = 90000,
}) {
  const peer = new Peer(rtcConfig);
  const senders = new Map(
    (role === "caller" ? ["video", "audio"] : []).map((kind) => [
      kind,
      peer.addTransceiver(kind, { direction: "sendrecv" }).sender,
    ]),
  );
  const remote = new Stream();
  let closed = false,
    channel,
    timeout,
    remoteReady = false;
  let pendingIce = [],
    queue = Promise.resolve(),
    outgoing = Promise.resolve(),
    lastAnswer = null,
    restarting = false,
    localStream = null;
  const applyTracks = () =>
    Promise.all(
      [...senders].map(([kind, sender]) =>
        sender.replaceTrack(
          localStream
            ?.getTracks()
            .find((track) => track.kind === kind && track.readyState !== "ended") || null,
        ),
      ),
    );
  const report = (error) => {
    if (!closed) {
      onError(error);
    }
  };

  const send = (type, payload) => {
    const message = JSON.stringify(payload);
    const sent = outgoing.then(async () => {
      for (let attempt = 0; !closed; attempt++) {
        try {
          return await signal(type, message);
        } catch (error) {
          if (attempt >= 2 || (error.status >= 400 && error.status < 500 && error.status !== 429)) {
            throw error;
          }
          await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
        }
      }
    });
    outgoing = sent.catch(() => {});
    return sent;
  };

  async function offer(restart = false) {
    if (role !== "caller" || closed) return;
    const description = await peer.createOffer(restart ? { iceRestart: true } : undefined);
    if (closed) return;
    remoteReady = false;
    await peer.setLocalDescription(description);
    await send("offer", peer.localDescription);
  }

  function restart() {
    if (closed || role !== "caller" || restarting || peer.signalingState !== "stable") return;
    restarting = true;
    const pending = queue.then(() => offer(true));
    queue = pending.catch(report);
    void pending
      .finally(() => {
        restarting = false;
      })
      .catch(() => {});
  }

  function attachChannel(value) {
    channel = value;
    channel.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === "reaction" && ["👋", "👍", "❤️", "👏", "😊", "🎉"].includes(data.emoji)) {
          onReaction(data.emoji);
        }
      } catch {
        /* Ignore malformed peer data. */
      }
    };
  }

  peer.ondatachannel = (event) => attachChannel(event.channel);

  if (role === "caller") {
    attachChannel(peer.createDataChannel("reactions"));
  }

  peer.ontrack = (event) => {
    if (!remote.getTracks().some((track) => track.id === event.track.id)) {
      remote.addTrack(event.track);
    }

    onStream(remote);
  };

  peer.onicecandidate = (event) => {
    if (event.candidate) {
      void send("ice", event.candidate.toJSON()).catch(report);
    }
  };

  function armTimeout(delay = disconnectMs) {
    if (!timeout) {
      timeout = setTimeout(() => {
        timeout = null;

        if (!closed) {
          onState("failed");
          onTimeout();
        }
      }, delay);
    }
  }

  peer.onconnectionstatechange = () => {
    if (closed) {
      return;
    }

    const state = peer.connectionState;

    if (state === "connected") {
      clearTimeout(timeout);
      timeout = null;
      onState("connected");
    } else if (state === "disconnected" || state === "failed") {
      onState("reconnecting");
      clearTimeout(timeout);
      timeout = null;
      armTimeout();
      restart();
    } else if (state === "connecting") {
      onState("connecting");
    }
  };

  onState("connecting");
  armTimeout(connectMs);

  return {
    async start() {
      await offer();
    },
    receive(message) {
      const received = queue.then(async () => {
        if (closed) {
          return;
        }

        const data = JSON.parse(message.payload);

        if (message.type === "ice") {
          if (remoteReady) {
            await peer.addIceCandidate(data).catch(report);
          } else {
            pendingIce.push(data);
          }
        } else if (
          (message.type === "offer" && role === "callee") ||
          (message.type === "answer" && role === "caller")
        ) {
          // A POST may commit even when its HTTP response is lost. Replayed
          // descriptions must not put a stable peer back into negotiation.
          if (
            peer.remoteDescription?.type === data.type &&
            peer.remoteDescription?.sdp === data.sdp &&
            (message.type === "answer" || lastAnswer?.offerSdp === data.sdp)
          ) {
            if (message.type === "offer") await send("answer", lastAnswer.description);
            return;
          }
          await peer.setRemoteDescription(data);
          if (closed) return;
          if (role === "callee") {
            // Bind to the offer's transceivers; pre-created callee transceivers
            // are not the negotiated senders and can produce one-way media.
            for (const transceiver of peer.getTransceivers()) {
              const kind = transceiver.receiver.track.kind;
              if (kind === "audio" || kind === "video") {
                transceiver.direction = "sendrecv";
                senders.set(kind, transceiver.sender);
              }
            }
            await applyTracks();
          }
          remoteReady = true;
          for (const candidate of pendingIce) {
            // Old ICE generations can arrive after a restart. One rejected
            // candidate must not prevent sending the answer for a valid offer.
            await peer.addIceCandidate(candidate).catch(report);
          }

          pendingIce = [];

          if (message.type === "offer") {
            await peer.setLocalDescription(await peer.createAnswer());
            lastAnswer = { offerSdp: data.sdp, description: peer.localDescription };
            await send("answer", peer.localDescription);
          }
        }
      });

      queue = received.catch(() => {});
      return received;
    },
    async setStream(stream) {
      if (closed) {
        return;
      }

      localStream = stream;
      await applyTracks();
    },
    react(emoji) {
      if (channel?.readyState !== "open") {
        return false;
      }

      channel.send(JSON.stringify({ type: "reaction", emoji }));

      return true;
    },
    close() {
      closed = true;
      clearTimeout(timeout);
      channel?.close();
      peer.close();
      remote.getTracks().forEach((track) => track.stop());
    },
  };
}
