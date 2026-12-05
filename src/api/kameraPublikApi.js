import api from "../api";

/** Kamera Publik (superadmin) — jembatan frontend ke /api/kamera-publik. */
export const getKameraPublik = () => api.get("/kamera-publik");
export const getKameraPublikById = (id) => api.get(`/kamera-publik/${id}`);
export const buatKameraPublik = (data) => api.post("/kamera-publik", data);
export const ubahKameraPublik = (id, data) => api.patch(`/kamera-publik/${id}`, data);
export const hapusKameraPublik = (id) => api.delete(`/kamera-publik/${id}`);
