import api from "../api";

/** Kamera Publik (superadmin) — jembatan frontend ke /api/kamera-publik. */
export const getKameraPublik = () => api.get("/kamera-publik");
// Cuplikan JPEG buatan server (ffmpeg, cache 60 dtk); antre di server bisa beberapa detik.
export const getCuplikanKameraPublik = (id) => api.get(`/kamera-publik/${id}/cuplikan`, { responseType: "blob", timeout: 30000 });
export const getKameraPublikById = (id) => api.get(`/kamera-publik/${id}`);
export const buatKameraPublik = (data) => api.post("/kamera-publik", data);
export const ubahKameraPublik = (id, data) => api.patch(`/kamera-publik/${id}`, data);
export const hapusKameraPublik = (id) => api.delete(`/kamera-publik/${id}`);
