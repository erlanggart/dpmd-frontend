// Waktu unggah & ubah produk hukum, dalam WIB.
// Server menyimpan UTC; created_at bisa kosong pada data lama sebelum migrasi 20261130.

export const formatWaktu = (value) =>
	value
		? new Date(value).toLocaleString("id-ID", {
				timeZone: "Asia/Jakarta",
				day: "numeric",
				month: "short",
				year: "numeric",
				hour: "2-digit",
				minute: "2-digit",
			}) + " WIB"
		: null;

// diperbarui hanya diisi bila memang pernah diubah (selisih > 1 menit dari unggah),
// supaya baris yang dibuat dan updated_at-nya sama tidak tampil "diperbarui".
export const waktuUnggah = (item) => {
	const dibuat = item?.created_at ? new Date(item.created_at).getTime() : null;
	const diubah = item?.updated_at ? new Date(item.updated_at).getTime() : null;
	return {
		diunggah: formatWaktu(item?.created_at),
		diperbarui: diubah && (!dibuat || diubah - dibuat > 60_000) ? formatWaktu(item.updated_at) : null,
	};
};
