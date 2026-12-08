import { api } from "./api";

const root = "/api/practice/games";
const sessionPath = (id) => `${root}/sessions/${encodeURIComponent(id)}`;

export const practiceGameApi = {
  games: (signal) => api(root, { signal }),
  start: (body) => api(`${root}/sessions`, { method: "POST", body }),
  session: (id, signal) => api(sessionPath(id), { signal }),
  answer: (id, body) => api(`${sessionPath(id)}/answer`, { method: "POST", body }),
  complete: (id) => api(`${sessionPath(id)}/complete`, { method: "POST" }),
  abandon: (id) => api(`${sessionPath(id)}/abandon`, { method: "POST" }),
  result: (id, signal) => api(`${sessionPath(id)}/result`, { signal }),
  history: (game, signal) => api(`${root}/history${game ? `?game=${encodeURIComponent(game)}` : ""}`, { signal }),
};
