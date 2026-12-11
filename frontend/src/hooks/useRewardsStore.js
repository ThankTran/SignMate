import { useCallback, useState } from "react";
import { api } from "../services/api";
import { assertMediaUploadSize } from "../services/aiGateway.js";
import { useApiResource } from "./useApiResource";
import { useAuth } from "./useAuth";

const STORE = "/api/v1/store";
const emptyWallet = {
  points: 0,
  free: 0,
  paid: 0,
  pointsEarned: 0,
  pointsSpent: 0,
  earned: false,
  owned: [],
  inventory: {},
  equipped: {},
  history: [],
};
export const PRACTICE_REWARD = 30;

export function useRewardsStore(enabled = true) {
  const { user, authRevision } = useAuth();
  const uid = user?.uid;
  const loader = useCallback(
    () => (enabled && uid ? api(STORE) : Promise.resolve(null)),
    [enabled, uid],
  );
  const resource = useApiResource(loader, authRevision);
  const [latest, setLatest] = useState(null);
  const store = latest?.uid === uid ? latest.data : resource.data;

  async function mutate(path, body, signal) {
    const response = await api(STORE + path, { method: "POST", body, signal });
    setLatest({ uid, data: response.store ?? response });
    return response;
  }

  return {
    store,
    wallet: store?.wallet ?? emptyWallet,
    error: resource.error,
    refresh: async () => setLatest({ uid, data: await api(STORE) }),
    redeem: (item, requestId) =>
      mutate("/redeem", { sku: item.id, expectedPrice: item.price, requestId }),
    equip: (item) => mutate("/equip", { sku: item.id }),
    consumeTicket: (id) => mutate("/demo-use-ticket", { sku: id }),
    gradeExam: async (examId, questionId, clip, signal) => {
      assertMediaUploadSize(clip.video);
      const form = new FormData();
      form.append("examId", examId);
      form.append("questionId", questionId);
      form.append("requestId", clip.requestId);
      form.append(
        "video",
        clip.video,
        clip.video.type.includes("mp4") ? "attempt.mp4" : "attempt.webm",
      );
      return mutate("/practice", form, AbortSignal.any([signal, AbortSignal.timeout(135000)]));
    },
    grade: async (label, video, signal) => {
      assertMediaUploadSize(video);
      const form = new FormData();
      form.append("label", label);
      form.append("video", video, video.type.includes("mp4") ? "attempt.mp4" : "attempt.webm");
      const response = await mutate(
        "/practice",
        form,
        AbortSignal.any([signal, AbortSignal.timeout(135000)]),
      );
      return response.result;
    },
  };
}
