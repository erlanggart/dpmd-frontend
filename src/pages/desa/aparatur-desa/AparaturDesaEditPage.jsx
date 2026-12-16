import React, { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import AparaturDesaForm from "../../../components/aparatur-desa/AparaturDesaForm";
import {
	getAparaturDesaById,
	getProdukHukumList,
	updateAparaturDesa,
} from "../../../api/aparaturDesaApi";

const AparaturDesaEditPage = () => {
	const { id } = useParams();
	const [searchParams] = useSearchParams();
	const nav = useNavigate();
	const [initialData, setInitialData] = useState(null);
	const [produkHukum, setProdukHukum] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(null);
	const [gagalSimpan, setGagalSimpan] = useState(null);

	useEffect(() => {
		const load = async () => {
			try {
				setLoading(true);
				const detailRes = await getAparaturDesaById(id);
				setInitialData(detailRes.data.data);
			} catch (e) {
				console.error("Error loading edit data:", e);
				setError("Gagal memuat data edit aparatur.");
			} finally {
				setLoading(false);
			}
		};

		// Daftar produk hukum dimuat terpisah, bukan dalam satu Promise.all dengan
		// detail aparatur: endpoint-nya dijaga izin "produk-hukum" tersendiri, jadi
		// operator desa yang hanya diberi hak "aparatur-desa" mendapat 403 di sini —
		// dan itu dulu menggagalkan seluruh halaman edit, bukan cuma daftar
		// pilihannya. Halaman daftar aparatur sudah lama menanganinya seperti ini.
		const loadProdukHukum = async () => {
			try {
				const phRes = await getProdukHukumList({ all: true });
				const data = phRes.data.data;
				setProdukHukum(Array.isArray(data) ? data : data?.data || []);
			} catch (e) {
				console.error("Gagal memuat produk hukum untuk pilihan:", e);
				setProdukHukum([]);
			}
		};

		loadProdukHukum();
		load();
	}, [id]);

	const handleSubmit = async (payload) => {
		try {
			let dataToSend = payload;
			// If payload is a plain object (fallback), convert to FormData
			if (!(payload instanceof FormData)) {
				const fd = new FormData();
				const fileKeys = new Set([
					"file_bpjs_kesehatan",
					"file_bpjs_ketenagakerjaan",
					"file_pas_foto",
					"file_ktp",
					"file_kk",
					"file_akta_kelahiran",
					"file_ijazah_terakhir",
				]);
				Object.entries(payload || {}).forEach(([k, v]) => {
					if (fileKeys.has(k)) return; // add below only if Blob
					if (v === undefined) return;
					fd.append(k, v === null ? "" : v);
				});
				fileKeys.forEach((k) => {
					const v = payload?.[k];
					if (
						v &&
						typeof v === "object" &&
						(v instanceof File || v instanceof Blob)
					) {
						fd.append(k, v);
					}
				});
				dataToSend = fd;
			}
			setGagalSimpan(null);
			const res = await updateAparaturDesa(id, dataToSend);
			if (initialData.status_verifikasi === "terverifikasi" && res.data?.data?.status_verifikasi !== "terverifikasi") {
				toast("Verifikasi gugur: perangkat ini tidak bisa presensi sampai diperiksa ulang Bidang Pemerintahan Desa.", { icon: "⚠️", duration: 9000 });
			}
			nav(`/desa/aparatur-desa/${id}`);
		} catch (e) {
			console.error("Error updating aparatur:", e);
			// Formulir tetap ditampilkan (isian tidak hilang) dan alasan dari
			// server ikut disebut — dulu seluruh halaman diganti pesan umum
			// "Gagal menyimpan perubahan" tanpa penyebab.
			const status = e.response?.status;
			const pesan =
				status === 413
					? "Ukuran berkas terlalu besar (maks. 2 MB per berkas). Kompres atau foto ulang dengan resolusi lebih kecil, lalu simpan lagi."
					: e.response?.data?.message || (e.response ? "Gagal menyimpan perubahan." : "Koneksi terputus saat mengunggah. Periksa internet lalu coba lagi.");
			setGagalSimpan(pesan);
			toast.error(pesan, { duration: 7000 });
			window.scrollTo({ top: 0, behavior: "smooth" });
		}
	};

	if (loading) {
		return (
			<div className="flex min-h-64 items-center justify-center rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-500">
				Memuat data aparatur...
			</div>
		);
	}
	if (error) {
		return (
			<div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
				{error}
			</div>
		);
	}
	if (!initialData) {
		return (
			<div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm font-medium text-slate-500">
				Data tidak ditemukan.
			</div>
		);
	}

	return (
		<div className="space-y-5">
			<div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-4">
				<div>
					<p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
						Aparatur Desa
					</p>
					<h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
						Ubah Aparatur Desa
					</h1>
				</div>
				<button
					className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
					onClick={() => nav(`/desa/aparatur-desa/${id}`)}
				>
					Kembali
				</button>
			</div>
			{gagalSimpan && (
				<div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
					Gagal menyimpan: {gagalSimpan}
				</div>
			)}
			<AparaturDesaForm
				sorotKolom={searchParams.get("lengkapi")}
				onSubmit={handleSubmit}
				initialData={initialData}
				produkHukumList={produkHukum}
				onCancel={() => nav(`/desa/aparatur-desa/${id}`)}
			/>
		</div>
	);
};

export default AparaturDesaEditPage;
