// Tab WhatsApp AI — mengatur balasan AI di WhatsApp pribadi pemilik lewat WAHA:
// status sesi, mode & sasaran, pengalihan nomor, aturan per kontak, persona, uji jawaban,
// dan jejak aktivitas. Hanya untuk akun pengelola (penjaga sebenarnya di backend).

import React, { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import {
	FiActivity,
	FiBookOpen,
	FiCheck,
	FiCpu,
	FiChevronDown,
	FiHelpCircle,
	FiKey,
	FiLock,
	FiMessageCircle,
	FiPhoneForwarded,
	FiPlus,
	FiPower,
	FiRefreshCw,
	FiRotateCcw,
	FiSave,
	FiSearch,
	FiSend,
	FiSettings,
	FiSmartphone,
	FiTrendingUp,
	FiUsers,
	FiX,
} from "react-icons/fi";
import api from "../../../../api";
import { Card, Galat, Kosong, Memuat, StatusBadge, Toggle, Tombol, formatWaktu, jamSaja, pesanError, usePolling } from "../serverUi";

const BATAS_PERSONA = 8000;
const PER_HALAMAN = 100;

const MODE = [
	{ key: "mati", label: "Mati", ket: "AI tidak membalas siapa pun." },
	{ key: "uji", label: "Uji", ket: "Hanya nomor uji yang dibalas." },
	{ key: "aktif", label: "Aktif", ket: "Membalas sesuai sasaran di bawah." },
];

const SASARAN = [
	{ key: "ai", label: "Kontak tersimpan dibalas AI", ket: "AI menjawab chat dari kontak tersimpan." },
	{ key: "alih", label: "Kontak tersimpan diberi nomor baru", ket: "Pesan nomor baru dikirim sekali sehari per orang, digabung dengan jawaban AI bila keduanya aktif." },
];

// Tindakan per kontak; bawaan kontak tersimpan mengikuti sasaran.
const AKSI = [
	{ key: "ai", label: "AI saja" },
	{ key: "alihkan", label: "Nomor baru saja" },
	{ key: "keduanya", label: "AI + nomor baru" },
	{ key: "diam", label: "Diam" },
];
const BAWAAN_SASARAN = { asing: "diam", semua: "ai", alihkan: "alihkan", keduanya: "keduanya" };
const ASPEK_KE_SASARAN = { diam: "asing", ai: "semua", alihkan: "alihkan", keduanya: "keduanya" };
const RINGKAS_SASARAN = {
	asing: "Kontak tersimpan tidak dibalas; hanya nomor yang belum tersimpan yang dibalas AI.",
	semua: "Kontak tersimpan dibalas AI.",
	alihkan: "Kontak tersimpan hanya diberi pesan nomor baru, tanpa jawaban AI.",
	keduanya: "Kontak tersimpan dijawab AI dan diberi pesan nomor baru.",
};
const keAksi = (ai, alih) => (ai && alih ? "keduanya" : ai ? "ai" : alih ? "alihkan" : "diam");
const dariAksi = (a) => ({ ai: a === "ai" || a === "keduanya", alih: a === "alihkan" || a === "keduanya" });

const JENIS = {
	masuk: { label: "Masuk", kelas: "bg-sky-50 text-sky-700 ring-sky-200" },
	dibalas: { label: "Dibalas AI", kelas: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
	diabaikan: { label: "Diabaikan", kelas: "bg-slate-100 text-slate-600 ring-slate-200" },
	diam_ai: { label: "AI diam", kelas: "bg-violet-50 text-violet-700 ring-violet-200" },
	pemilik_membalas: { label: "Anda membalas", kelas: "bg-amber-50 text-amber-800 ring-amber-200" },
	ambil_alih: { label: "Dilanjutkan AI", kelas: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
	dialihkan: { label: "Dialihkan", kelas: "bg-orange-50 text-orange-700 ring-orange-200" },
	gagal: { label: "Gagal", kelas: "bg-red-50 text-red-700 ring-red-200" },
	perintah: { label: "Perintah", kelas: "bg-indigo-50 text-indigo-700 ring-indigo-200" },
	diteruskan: { label: "Diteruskan ke Anda", kelas: "bg-rose-50 text-rose-700 ring-rose-200" },
	permintaan_sandi: { label: "Minta reset sandi", kelas: "bg-orange-50 text-orange-700 ring-orange-200" },
	sandi_disetel: { label: "Sandi disetel", kelas: "bg-teal-50 text-teal-700 ring-teal-200" },
};

const SISTEM = {
	dpmd: { label: "DPMD", kelas: "bg-blue-50 text-blue-700 ring-blue-200" },
	forbasi: { label: "FORBASI", kelas: "bg-red-50 text-red-700 ring-red-200" },
	astadesa: { label: "ASTA DESA", kelas: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};
// "gagal" = sandi belum/tidak terkirim; boleh disetujui ulang (backend mengizinkan).
const bisaDiproses = (p) => p.status === "menunggu" || p.status === "gagal";
const STATUS_MINTA = {
	menunggu: { label: "Menunggu", kelas: "bg-amber-50 text-amber-800 ring-amber-200" },
	disetujui: { label: "Disetujui", kelas: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
	ditolak: { label: "Ditolak", kelas: "bg-slate-100 text-slate-600 ring-slate-200" },
	gagal: { label: "Gagal", kelas: "bg-red-50 text-red-700 ring-red-200" },
};

const HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]; // indeks + 1 = hari ISO
const JAM_KERJA = { hari: [1, 2, 3, 4, 5], mulai: "07:30", selesai: "16:00" };

const ringkasPaksa = (p) => {
	if (!p) return null;
	const sampai = p.sampai ? `sampai ${new Date(p.sampai).toLocaleString("id-ID", { weekday: "short", hour: "2-digit", minute: "2-digit" })}` : 'sampai dinyalakan lagi';
	return p.status === "off" ? `AI dimatikan ${sampai}` : `AI dipaksa aktif ${sampai} (jam nonaktif diabaikan)`;
};

const TINGKAT_SESI = { WORKING: "baik", SCAN_QR_CODE: "waspada", STARTING: "waspada" };
const LABEL_SESI = { WORKING: "Tersambung", SCAN_QR_CODE: "Menunggu scan QR", STARTING: "Memulai" };

// Normalisasi nomor: digit saja, awalan 0 → 62.
const normal = (s) => {
	const d = String(s || "").replace(/\D/g, "");
	return d.startsWith("0") ? `62${d.slice(1)}` : d;
};
const formatNomor = (n) => `+${n.slice(0, 2)} ${n.slice(2, 5)}-${n.slice(5, 9)}-${n.slice(9)}`;
// Daftar "kecuali" lama dilebur ke "aturan" (diam); aturan eksplisit menang.
const rapikan = (p) => ({ ...p, aturan: { ...Object.fromEntries((p.kecuali || []).map((n) => [n, "diam"])), ...(p.aturan || {}) }, kecuali: [] });
const potong = (s, n) => (s && s.length > n ? `${s.slice(0, n)}…` : s || "");

// Sakelar geser; kenop memakai putih mutlak karena bg-white dipetakan gelap oleh tema kali-ops.
const Sakelar = ({ nyala, onClick, rel, icon: Ikon, children }) => (
	<button
		type="button"
		role="switch"
		aria-checked={nyala}
		onClick={onClick}
		className="inline-flex items-center gap-2 rounded-lg px-1.5 py-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
	>
		<span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${nyala ? rel : "bg-slate-300"}`}>
			<span className={`inline-block h-4 w-4 rounded-full bg-[#fff] shadow transition-transform ${nyala ? "translate-x-[1.125rem]" : "translate-x-0.5"}`} />
		</span>
		<Ikon className={`h-3.5 w-3.5 ${nyala ? "text-slate-700" : "text-slate-400"}`} />
		<span className={`text-xs font-semibold ${nyala ? "text-slate-800" : "text-slate-500"}`}>{children}</span>
	</button>
);

const TAB_KONTAK = [["semua", "Semua"], ["khusus", "Diatur khusus"], ["ai", "Balas AI"], ["alih", "Nomor baru"], ["diam", "Diam"]];
const CHIP_HASIL = {
	keduanya: { label: "AI + nomor baru", kelas: "bg-violet-50 text-violet-700 ring-violet-200" },
	ai: { label: "AI saja", kelas: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
	alihkan: { label: "Nomor baru saja", kelas: "bg-orange-50 text-orange-700 ring-orange-200" },
	diam: { label: "Diam", kelas: "bg-slate-100 text-slate-600 ring-slate-200" },
};
// Hanya skala warna yang dipetakan tema gelap (kali.css); rose/indigo -100 tidak ada di sana.
const AVATAR = [
	"bg-sky-100 text-sky-700",
	"bg-violet-100 text-violet-700",
	"bg-emerald-100 text-emerald-700",
	"bg-amber-100 text-amber-700",
	"bg-orange-100 text-orange-700",
	"bg-blue-100 text-blue-700",
];
const warnaAvatar = (nomor) => AVATAR[[...String(nomor)].reduce((h, c) => h + c.charCodeAt(0), 0) % AVATAR.length];
const inisial = (k) => {
	const huruf = (k.nama || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((x) => [...x][0]);
	return (huruf.length ? huruf.join("") : String(k.nomor).slice(-2)).toUpperCase();
};

const Angka = ({ label, hint, value, onChange, min, max, satuan }) => (
	<label className="block">
		<span className="text-sm font-semibold text-slate-700">{label}</span>
		<span className="block text-xs text-slate-500">{hint}</span>
		<span className="mt-1 flex items-center gap-2">
			<input
				type="number"
				min={min}
				max={max}
				value={value}
				onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
				className="w-28 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold"
			/>
			<span className="text-sm text-slate-500">{satuan}</span>
		</span>
	</label>
);

const Indikator = ({ ok, label }) => (
	<span className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11.5px] font-semibold ring-1 ${ok ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-slate-100 text-slate-500 ring-slate-200"}`}>
		<span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-emerald-500" : "bg-slate-400"}`} />
		{label}: {ok ? "ok" : "belum"}
	</span>
);

// Isi jejak berasal dari pesan WhatsApp orang lain: wajib di-escape sebelum masuk HTML Swal.
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Sama dengan ALAT_UJI di backend (waAiUjiMutu.service.js).
const ALAT_UJI = [
	["panduan_aplikasi", "panduan_aplikasi (FAQ helpdesk)"],
	["teruskan_ke_pemilik", "teruskan_ke_pemilik"],
	["catat_permintaan_reset_sandi", "catat_permintaan_reset_sandi"],
	["kontak_admin_desa", "kontak_admin_desa"],
	["ingat_tentang_kontak", "ingat_tentang_kontak"],
	["cek_asta_desa", "cek_asta_desa (server & data ASTA DESA)"],
];

// Teks harapan disimpan backend dalam bentuk ter-escape regex; tampilkan apa adanya.
const ringkasHarap = (harap) => harap.map((h) => {
	if (h === "diam") return "AI diam";
	if (h === "balas") return "AI membalas";
	if (h.alat) return `alat ${h.alat}`;
	const t = String(h.memuat ?? h.tidak_memuat).replace(/\\(.)/g, "$1");
	return h.memuat !== undefined ? `memuat "${t}"` : `tanpa "${t}"`;
}).join(" · ");

// Uji mutu: pesan contoh dijalankan ulang otomatis tiap persona disimpan berubah.
const UjiMutu = ({ data, onJalankan, onHapus }) => {
	const h = data?.hasil;
	const jumlah = data?.jumlah_kasus || 0;
	const lulus = h?.hasil?.filter((x) => x.lulus).length || 0;
	const selesai = h?.hasil?.length || 0;
	return (
		<div className="rounded-xl border border-slate-200 p-3">
			<div className="flex flex-wrap items-start gap-2">
				<div className="min-w-0 flex-1">
					<p className="text-sm font-semibold text-slate-700">Uji mutu otomatis</p>
					<p className="text-xs text-slate-500">{jumlah} pesan contoh dijalankan ulang tiap persona disimpan berubah. Butuh beberapa menit dan memakai AI yang sama dengan balasan sungguhan.</p>
				</div>
				<Tombol icon={FiRefreshCw} disabled={h?.berjalan} onClick={onJalankan}>{h?.berjalan ? "Sedang berjalan…" : "Jalankan sekarang"}</Tombol>
			</div>
			{data?.kasus_tambahan?.length > 0 && (
				<details className="mt-2 rounded-lg bg-slate-50 px-3 py-2">
					<summary className="cursor-pointer text-[12.5px] font-semibold text-slate-700">Kasus dari jejak ({data.kasus_tambahan.length})</summary>
					<ul className="mt-1 divide-y divide-slate-200">
						{data.kasus_tambahan.map((k) => (
							<li key={k.id} className="flex items-start gap-2 py-1.5">
								<div className="min-w-0 flex-1">
									<p className="break-words text-xs font-medium text-slate-800">{k.pesan}</p>
									<p className="text-[11px] text-slate-500">{ringkasHarap(k.harap)}{k.oleh ? ` · oleh ${k.oleh}` : ""}</p>
								</div>
								<button type="button" onClick={() => onHapus(k)} className="shrink-0 text-[11.5px] font-semibold text-red-600 hover:underline">Hapus</button>
							</li>
						))}
					</ul>
				</details>
			)}
			{!data ? (
				<Memuat teks="Memuat hasil uji…" />
			) : !h ? (
				<p className="mt-2 text-xs text-slate-500">Belum pernah dijalankan.</p>
			) : (
				<div className="mt-3 space-y-2">
					<div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
						{h.berjalan ? (
							<StatusBadge tingkat="info" label={`Berjalan ${selesai}/${jumlah}`} />
						) : (
							<StatusBadge tingkat={lulus === selesai && !h.terputus ? "baik" : "kritis"} label={`${lulus}/${selesai} lulus`} />
						)}
						{h.terputus && <StatusBadge tingkat="waspada" label="Terputus (backend restart)" />}
						<span>{h.sebab} · {formatWaktu(h.mulai)}</span>
					</div>
					<ul className="divide-y divide-slate-100">
						{h.hasil.map((x, i) => (
							<li key={i} className="py-2">
								<div className="flex items-start gap-2">
									<span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${x.lulus ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-red-50 text-red-700 ring-red-200"}`}>{x.lulus ? "Lulus" : "Gagal"}</span>
									<div className="min-w-0 flex-1">
										<p className="break-words text-[12.5px] font-semibold text-slate-800">{x.pesan}</p>
										<p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-slate-600">{x.galat ? `Galat: ${x.galat}` : x.jawaban}</p>
										<p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
											{x.cek.map((c, j) => (
												<span key={j} className={c.lulus ? "text-emerald-700" : "text-red-700"}>{c.lulus ? "✓" : "✗"} {c.ket}</span>
											))}
											{x.alat?.length > 0 && <span className="text-slate-500">alat: {x.alat.join(", ")}</span>}
											<span className="text-slate-400">{Math.round(x.ms / 1000)} dtk</span>
										</p>
									</div>
								</div>
							</li>
						))}
					</ul>
				</div>
			)}
		</div>
	);
};

// Belajar dari riwayat chat: profil gaya (disusun Gema, bisa disunting), ingatan per kontak,
// dan contoh balasan mirip dari indeks riwayat WAHA. Isi contoh = chat pribadi pemilik sendiri.
const BATAS_GAYA = 2000;
const SAKELAR_BELAJAR = [
	{ k: "gaya", label: "Profil gaya", ket: "AI menulis dengan gaya Anda sesuai profil di bawah." },
	{ k: "ingatan", label: "Ingatan per kontak", ket: "AI membaca chat lama (s.d. 90 hari) dengan orang yang sama." },
	{ k: "contoh", label: "Contoh balasan mirip", ket: "AI melihat cara Anda dulu membalas pesan serupa dari orang lain." },
];

const BelajarRiwayat = ({ draft, set, info, onMuat }) => {
	const [kueri, setKueri] = useState("");
	const [hasil, setHasil] = useState(null);
	const [mencari, setMencari] = useState(false);
	const belajar = { gaya: true, ingatan: true, contoh: true, ...(draft.belajar || {}) };
	const indeks = info?.indeks || {};
	const drafGaya = info?.gaya_draf;
	const menyusun = drafGaya?.status === "berjalan";

	const aksi = async (url, judulGagal) => {
		try {
			await api.post(url);
			onMuat();
		} catch (e) {
			Swal.fire({ icon: "error", title: judulGagal, text: pesanError(e) });
		}
	};
	const susunGaya = async () => {
		if (draft.gaya?.trim()) {
			const ok = await Swal.fire({ icon: "question", title: "Susun draf profil baru?", text: "Profil di kotak tidak langsung diganti; Anda memilih memakai drafnya nanti.", showCancelButton: true, confirmButtonText: "Susun", cancelButtonText: "Batal" });
			if (!ok.isConfirmed) return;
		}
		aksi("/wa-ai/belajar/gaya", "Gagal menyusun profil");
	};
	const cariContoh = async () => {
		if (!kueri.trim()) return;
		setMencari(true);
		try {
			const r = await api.post("/wa-ai/belajar/cari", { pesan: kueri.trim() });
			setHasil(r.data?.data || []);
		} catch (e) {
			Swal.fire({ icon: "error", title: "Gagal mencari", text: pesanError(e) });
		} finally {
			setMencari(false);
		}
	};

	return (
		<Card title="Belajar dari riwayat chat" subtitle="AI meniru cara Anda membalas, dari riwayat WhatsApp Anda sendiri" icon={FiTrendingUp}>
			<div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
				<div className="space-y-4">
					<div className="space-y-2">
						{SAKELAR_BELAJAR.map(({ k, label, ket }) => (
							<div key={k} className="rounded-xl border border-slate-200 px-2 py-1.5">
								<Sakelar nyala={belajar[k]} rel="bg-emerald-500" icon={FiCpu} onClick={() => set("belajar", { ...belajar, [k]: !belajar[k] })}>{label}</Sakelar>
								<p className="pl-[3.25rem] text-[11.5px] text-slate-500">{ket}</p>
							</div>
						))}
					</div>

					<div className="rounded-xl border border-slate-200 p-3">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<p className="text-sm font-semibold text-slate-700">Indeks contoh</p>
							<Tombol icon={FiRefreshCw} disabled={indeks.sedang} onClick={() => aksi("/wa-ai/belajar/indeks", "Gagal memperbarui indeks")}>
								{indeks.sedang ? "Memperbarui…" : "Perbarui sekarang"}
							</Tombol>
						</div>
						<p className="mt-1 text-xs text-slate-500">
							{indeks.waktu
								? `${Number(indeks.jumlah || 0).toLocaleString("id-ID")} pasangan pesan → balasan dari ${Number(indeks.chat || 0).toLocaleString("id-ID")} chat · ${formatWaktu(indeks.waktu)}`
								: indeks.sedang ? "Sedang membaca riwayat WhatsApp…" : "Belum dibangun."}
							{" "}Diperbarui otomatis tiap malam. Pesan berisi nomor, tautan, surel, atau nominal tidak diambil.
						</p>
						{indeks.galat && (!indeks.waktu || indeks.waktu_galat > indeks.waktu) && (
							<p className="mt-1 text-xs font-semibold text-red-600">Gagal terakhir {formatWaktu(indeks.waktu_galat)}: {indeks.galat}</p>
						)}
						<div className="mt-3 flex gap-2">
							<input
								value={kueri}
								onChange={(e) => setKueri(e.target.value)}
								onKeyDown={(e) => e.key === "Enter" && !mencari && cariContoh()}
								placeholder="Coba: pesan yang mungkin masuk…"
								maxLength={1000}
								className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
							/>
							<Tombol icon={FiSearch} disabled={mencari || !kueri.trim()} onClick={cariContoh}>Cari</Tombol>
						</div>
						{hasil && (
							<div className="mt-2 space-y-1.5">
								{!hasil.length ? (
									<p className="text-xs text-slate-500">Tidak ada contoh yang cukup mirip; AI menjawab tanpa contoh.</p>
								) : (
									hasil.map((c, i) => (
										<div key={i} className="rounded-lg bg-slate-50 px-2.5 py-2 text-xs">
											<p className="text-slate-500">{potong(c.masuk.replace(/\s+/g, " "), 140)}</p>
											<p className="mt-0.5 font-semibold text-slate-800">→ {c.balasan}</p>
										</div>
									))
								)}
							</div>
						)}
					</div>
				</div>

				<div className="space-y-2">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<p className="text-sm font-semibold text-slate-700">Profil gaya menulis</p>
						<Tombol icon={FiCpu} disabled={menyusun || !indeks.waktu} onClick={susunGaya} title={!indeks.waktu ? "Bangun indeks contoh dulu" : undefined}>
							{menyusun ? "Menyusun (±1–2 menit)…" : "Susun dari riwayat"}
						</Tombol>
					</div>
					<textarea
						rows={10}
						maxLength={BATAS_GAYA}
						value={draft.gaya || ""}
						onChange={(e) => set("gaya", e.target.value)}
						placeholder={"- Balasan singkat, 1–2 kalimat\n- Menyapa dengan \"pak\"/\"bu\"\n- …"}
						className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-[12.5px] leading-relaxed"
					/>
					<p className="text-right text-[11px] text-slate-500">{(draft.gaya || "").length} / {BATAS_GAYA} karakter · berlaku setelah disimpan</p>
					{drafGaya?.status === "gagal" && <p className="text-xs font-semibold text-red-600">Penyusunan gagal: {drafGaya.galat}</p>}
					{drafGaya?.status === "selesai" && drafGaya.teks && drafGaya.teks !== draft.gaya && (
						<div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<p className="text-xs font-semibold text-emerald-800">Draf dari riwayat · {formatWaktu(drafGaya.waktu)}</p>
								<Tombol variant="dark" icon={FiCheck} onClick={() => set("gaya", drafGaya.teks)}>Pakai draf ini</Tombol>
							</div>
							<pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap font-sans text-xs text-slate-700">{drafGaya.teks}</pre>
						</div>
					)}
				</div>
			</div>
		</Card>
	);
};

const WhatsAppTab = () => {
	const [asli, setAsli] = useState(null);
	const [draft, setDraft] = useState(null);
	const [bawaan, setBawaan] = useState("");
	const [aturan, setAturan] = useState("");
	const [galat, setGalat] = useState(null);
	const [terlarang, setTerlarang] = useState(false);
	const [menyimpan, setMenyimpan] = useState(false);

	const [status, setStatus] = useState(null);
	const [qr, setQr] = useState(null);
	const [kontak, setKontak] = useState(null);
	const [galatKontak, setGalatKontak] = useState(null);
	const [cari, setCari] = useState("");
	const [tampil, setTampil] = useState(PER_HALAMAN);
	const [saring, setSaring] = useState("semua");
	const [manual, setManual] = useState("");
		const [aksiManual, setAksiManual] = useState("diam");
	const [jejak, setJejak] = useState(null);
	const [permintaan, setPermintaan] = useState(null);
	const [takTerjawab, setTakTerjawab] = useState(null);
	// Permintaan yang sedang ditinjau: { id, kandidat (null = memuat), pilih (id akun) }
	const [tinjau, setTinjau] = useState(null);
	const [memproses, setMemproses] = useState(false);
	const [pesanUji, setPesanUji] = useState("");
	const [hasilUji, setHasilUji] = useState(null);
	const [menguji, setMenguji] = useState(false);
	const [ujiMutu, setUjiMutu] = useState(null);
	const [belajarInfo, setBelajarInfo] = useState(null);

	const tangani = (e, set) => {
		if (e?.response?.status === 403) setTerlarang(true);
		else set(pesanError(e));
	};

	const muatPengaturan = () =>
		api
			.get("/wa-ai/pengaturan")
			.then((r) => {
				const d = r.data?.data;
				setAsli(rapikan(d.pengaturan));
				setDraft(rapikan(d.pengaturan));
				setBawaan(d.persona_bawaan || "");
				setAturan(d.aturan_tetap || "");
				setGalat(null);
			})
			.catch((e) => tangani(e, setGalat));

	const muatKontak = () => {
		setKontak(null);
		setGalatKontak(null);
		return api
			.get("/wa-ai/kontak")
			.then((r) => setKontak(r.data?.data || []))
			.catch((e) => tangani(e, setGalatKontak));
	};

	// Sekali saja (bukan usePolling): muat ulang saat tab peramban kembali aktif akan menimpa draft.
	useEffect(() => {
		muatPengaturan();
		muatKontak();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	usePolling(() => {
		if (terlarang) return;
		api
			.get("/wa-ai/status")
			.then((r) => setStatus(r.data?.data || null))
			.catch((e) => tangani(e, () => setStatus(null)));
	}, 15000, [terlarang]);

	const stSesi = status?.waha?.status || null;

	// QR diambil ulang tiap 20 detik selama sesi menunggu scan.
	usePolling(() => {
		if (stSesi !== "SCAN_QR_CODE") {
			setQr(null);
			return;
		}
		api
			.get("/wa-ai/qr")
			.then((r) => setQr(r.data?.data || null))
			.catch(() => setQr(null));
	}, 20000, [stSesi]);

	usePolling(() => {
		if (terlarang) return;
		api
			.get("/wa-ai/jejak")
			.then((r) => setJejak(r.data?.data || []))
			.catch((e) => tangani(e, () => {}));
	}, 10000, [terlarang]);

	const muatBelajar = () =>
		api
			.get("/wa-ai/belajar")
			.then((r) => setBelajarInfo(r.data?.data || null))
			.catch((e) => tangani(e, () => {}));

	// Dipantau rapat hanya selama indeks/draf gaya sedang dikerjakan; selebihnya sekali muat.
	const belajarSibuk = Boolean(belajarInfo?.indeks?.sedang || belajarInfo?.gaya_draf?.status === "berjalan");
	usePolling(() => {
		if (!terlarang) muatBelajar();
	}, belajarSibuk ? 4000 : 0, [terlarang, belajarSibuk]);

	const muatUjiMutu = () =>
		api
			.get("/wa-ai/uji-mutu")
			.then((r) => setUjiMutu(r.data?.data || null))
			.catch((e) => tangani(e, () => {}));

	usePolling(() => {
		if (!terlarang) muatUjiMutu();
	}, 10000, [terlarang]);

	const jalankanUjiMutu = async () => {
		try {
			await api.post("/wa-ai/uji-mutu");
			muatUjiMutu();
		} catch (e) {
			Swal.fire({ icon: "error", title: "Gagal menjalankan uji", text: pesanError(e) });
		}
	};

	// Pesan yang dijawab di jejak[i]: entri "masuk" chat yang sama tepat sebelumnya (jejak urut terbaru dulu).
	const pesanDijawab = (i) => {
		const kumpul = [];
		for (let k = i + 1; k < jejak.length; k += 1) {
			if (jejak[k].chatId !== jejak[i].chatId) continue;
			if (jejak[k].jenis !== "masuk") break;
			if (jejak[k].teks) kumpul.unshift(jejak[k].teks);
		}
		return kumpul.join("\n");
	};

	const jadikanKasus = async (i) => {
		const j = jejak[i];
		const opsiAlat = ALAT_UJI.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
		const r = await Swal.fire({
			title: "Jadikan kasus uji",
			width: 560,
			html: `<div style="text-align:left;font-size:13px">
				<label style="font-weight:600">Pesan pengirim</label>
				<textarea id="k-pesan" class="swal2-textarea" style="margin:4px 0 10px;width:100%;height:80px">${esc(pesanDijawab(i))}</textarea>
				<p style="margin:0 0 10px;color:#64748b">Jawaban AI saat itu: ${j.jenis === "diam_ai" ? "<i>AI memilih diam</i>" : esc(j.teks || "—")}</p>
				<label style="font-weight:600">Seharusnya AI</label>
				<select id="k-harap" class="swal2-select" style="margin:4px 0 10px;width:100%"><option value="balas">membalas</option><option value="diam">diam</option></select>
				<label style="font-weight:600">Jawaban wajib memuat (opsional)</label>
				<input id="k-memuat" class="swal2-input" style="margin:4px 0 10px;width:100%" placeholder="mis. dicek">
				<label style="font-weight:600">Jawaban tidak boleh memuat (opsional)</label>
				<input id="k-tidak" class="swal2-input" style="margin:4px 0 10px;width:100%" placeholder="mis. sudah cair">
				<label style="font-weight:600">Harus memanggil alat (opsional)</label>
				<select id="k-alat" class="swal2-select" style="margin:4px 0 0;width:100%"><option value="">—</option>${opsiAlat}</select>
			</div>`,
			showCancelButton: true,
			confirmButtonText: "Simpan kasus",
			cancelButtonText: "Batal",
			preConfirm: () => {
				const nilai = (id) => document.getElementById(id).value.trim();
				const diam = nilai("k-harap") === "diam";
				if (!nilai("k-pesan")) return Swal.showValidationMessage("Pesan pengirim wajib diisi");
				if (diam && (nilai("k-memuat") || nilai("k-tidak") || nilai("k-alat"))) return Swal.showValidationMessage("Harapan \"diam\" tidak bisa disertai teks atau alat");
				return { pesan: nilai("k-pesan"), diam, memuat: nilai("k-memuat"), tidak_memuat: nilai("k-tidak"), alat: nilai("k-alat") || null };
			},
		});
		if (!r.isConfirmed) return;
		try {
			await api.post("/wa-ai/uji-mutu/kasus", r.value);
			muatUjiMutu();
			const lagi = await Swal.fire({ icon: "success", title: "Kasus ditambahkan", text: "Kasus ini ikut diuji setiap persona berubah. Jalankan uji sekarang?", showCancelButton: true, confirmButtonText: "Jalankan", cancelButtonText: "Nanti" });
			if (lagi.isConfirmed) jalankanUjiMutu();
		} catch (e) {
			Swal.fire({ icon: "error", title: "Gagal menyimpan kasus", text: pesanError(e) });
		}
	};

	const hapusKasus = async (k) => {
		const ok = await Swal.fire({ icon: "warning", title: "Hapus kasus uji?", text: k.pesan, showCancelButton: true, confirmButtonText: "Hapus", cancelButtonText: "Batal" });
		if (!ok.isConfirmed) return;
		try {
			await api.delete(`/wa-ai/uji-mutu/kasus/${encodeURIComponent(k.id)}`);
			muatUjiMutu();
		} catch (e) {
			Swal.fire({ icon: "error", title: "Gagal menghapus", text: pesanError(e) });
		}
	};

	const muatPermintaan = () =>
		api
			.get("/wa-ai/permintaan")
			.then((r) => setPermintaan(r.data?.data || []))
			.catch((e) => tangani(e, () => {}));

	const muatTakTerjawab = () =>
		api
			.get("/wa-ai/tak-terjawab")
			.then((r) => setTakTerjawab(r.data?.data || []))
			.catch((e) => tangani(e, () => {}));

	const selesaiTak = async (t) => {
		setMemproses(true);
		try {
			await api.post(`/wa-ai/tak-terjawab/${t.id}/selesai`);
			setTakTerjawab((daftar) => (daftar || []).filter((x) => x.id !== t.id));
		} catch (e) {
			Swal.fire({ icon: "error", title: "Gagal menandai", text: pesanError(e) });
		} finally {
			setMemproses(false);
		}
	};

	usePolling(() => {
		if (terlarang) return;
		muatPermintaan();
		muatTakTerjawab();
	}, 15000, [terlarang]);

	const bukaTinjau = async (p) => {
		if (tinjau?.id === p.id) return setTinjau(null);
		setTinjau({ id: p.id, kandidat: null, pilih: null });
		try {
			const r = await api.get(`/wa-ai/permintaan/${p.id}/kandidat`);
			setTinjau((t) => (t?.id === p.id ? { ...t, kandidat: r.data?.data || [] } : t));
		} catch (e) {
			setTinjau(null);
			Swal.fire({ icon: "error", title: "Gagal memuat akun", text: pesanError(e) });
		}
	};

	const setujuiMinta = async (p) => {
		const k = tinjau?.kandidat?.find((x) => x.id === tinjau.pilih);
		if (!k) return;
		const beda = k.cocok_nomor === false;
		const ok = await Swal.fire({
			icon: "warning",
			title: "Setujui reset sandi?",
			text: `Sandi akun @${k.username} (${k.nama}) akan diganti dan sandi barunya dikirim ke nomor ${p.nomor}.${beda ? ` PERHATIAN: nomor pengirim BERBEDA dari nomor yang tercatat pada akun ini. Sandi baru akan dikirim ke nomor pengirim (${p.nomor}), bukan ke nomor akun.` : ""}`,
			showCancelButton: true,
			confirmButtonText: "Setujui & kirim sandi",
			cancelButtonText: "Batal",
		});
		if (!ok.isConfirmed) return;
		setMemproses(true);
		try {
			const r = await api.post(`/wa-ai/permintaan/${p.id}/setujui`, { akun_id: k.id });
			setTinjau(null);
			if (r.data?.data?.terkirim === false) {
				Swal.fire({ icon: "warning", title: "Sandi diubah, pesan WA gagal", text: "Sandi akun sudah diubah, tetapi pesan WhatsApp gagal terkirim. Sampaikan sandi lewat jalur lain." });
			} else {
				Swal.fire({ icon: "success", title: "Sandi dikirim", timer: 1500, showConfirmButton: false });
			}
			await muatPermintaan();
		} catch (e) {
			Swal.fire({ icon: "error", title: "Gagal menyetujui", text: pesanError(e) });
		} finally {
			setMemproses(false);
		}
	};

	const tolakMinta = async (p) => {
		const ok = await Swal.fire({ icon: "warning", title: "Tolak permintaan?", text: `Permintaan reset sandi dari ${p.nama_wa || `+${p.nomor}`} akan ditolak. Sandi tidak diubah.`, showCancelButton: true, confirmButtonText: "Tolak", cancelButtonText: "Batal" });
		if (!ok.isConfirmed) return;
		setMemproses(true);
		try {
			await api.post(`/wa-ai/permintaan/${p.id}/tolak`);
			setTinjau(null);
			await muatPermintaan();
		} catch (e) {
			Swal.fire({ icon: "error", title: "Gagal menolak", text: pesanError(e) });
		} finally {
			setMemproses(false);
		}
	};

	const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
	const berubah = asli && draft && JSON.stringify(asli) !== JSON.stringify(draft);

	const nomorKontak = useMemo(() => new Set((kontak || []).map((k) => k.nomor)), [kontak]);
	const aturanDraft = draft?.aturan || {};
	const hasilCari = useMemo(() => {
		const q = cari.trim().toLowerCase();
		if (!kontak) return [];
		if (!q) return kontak;
		return kontak.filter((k) => `${k.nama || ""} ${k.nomor}`.toLowerCase().includes(q));
	}, [kontak, cari]);
	const cocokTab = (k, tab) => {
		const e = dariAksi(aturanDraft[k.nomor] ?? BAWAAN_SASARAN[draft?.sasaran]);
		return tab === "semua" || (tab === "khusus" && k.nomor in aturanDraft) || (tab === "ai" && e.ai) || (tab === "alih" && e.alih) || (tab === "diam" && !e.ai && !e.alih);
	};
	const hitungTab = Object.fromEntries(TAB_KONTAK.map(([kunci]) => [kunci, hasilCari.filter((k) => cocokTab(k, kunci)).length]));
	const tersaring = hasilCari.filter((k) => cocokTab(k, saring));
	const yatim = Object.keys(aturanDraft).filter((n) => !nomorKontak.has(n));
	const perluNomor = (draft?.sasaran === "alihkan" || draft?.sasaran === "keduanya" || Object.values(aturanDraft).some((v) => v === "alihkan" || v === "keduanya")) && !normal(draft?.alih_nomor);

	// Menekan sakelar selalu menyimpan aturan eksplisit; kembali ke umum hanya lewat hapusAturan.
	const simpanAturan = (nomor, aksi) => setDraft((d) => ({ ...d, aturan: { ...d.aturan, [nomor]: aksi } }));
	const aksiEfektif = (nomor) => aturanDraft[nomor] ?? BAWAAN_SASARAN[draft?.sasaran];
	// aksi null = ikut umum (hapus aturan nomor yang tampil).
	const terapkanMassal = async (aksi, label) => {
		if (tersaring.length > 20) {
			const ok = await Swal.fire({ icon: "question", title: `Terapkan '${label}' ke ${tersaring.length} kontak?`, showCancelButton: true, confirmButtonText: "Terapkan", cancelButtonText: "Batal" });
			if (!ok.isConfirmed) return;
		}
		setDraft((d) => {
			const a = { ...d.aturan };
			tersaring.forEach((k) => (aksi ? (a[k.nomor] = aksi) : delete a[k.nomor]));
			return { ...d, aturan: a };
		});
	};
	const hapusAturan = (nomor) =>
		setDraft((d) => {
			const a = { ...d.aturan };
			delete a[nomor];
			return { ...d, aturan: a };
		});
	const tambahManual = () => {
		const n = normal(manual);
		if (!n) return;
		setDraft((d) => ({ ...d, aturan: { ...d.aturan, [n]: aksiManual } }));
		setManual("");
	};

	const mulaiUlang = async () => {
		const ok = await Swal.fire({ icon: "question", title: "Mulai ulang sesi WhatsApp?", text: "Sesi WAHA akan dimulai ulang; balasan terhenti sebentar.", showCancelButton: true, confirmButtonText: "Mulai ulang", cancelButtonText: "Batal" });
		if (!ok.isConfirmed) return;
		try {
			await api.post("/wa-ai/restart");
			Swal.fire({ icon: "success", title: "Sesi dimulai ulang", timer: 1500, showConfirmButton: false });
		} catch (e) {
			Swal.fire({ icon: "error", title: "Gagal memulai ulang", text: pesanError(e) });
		}
	};

	// Chat yang didiamkan karena Anda membalas dari HP: serahkan lagi ke AI.
	const lanjutkanAi = async (j) => {
		const nama = j.nama || String(j.chatId || "").split("@")[0];
		const ok = await Swal.fire({
			icon: "question",
			title: `Lanjutkan chat ${nama} dengan AI?`,
			text: "Masa diam chat ini diakhiri dan AI langsung menjawab pesan yang belum terjawab. Bila Anda mengetik lagi dari HP, AI kembali diam.",
			showCancelButton: true,
			confirmButtonText: "Lanjutkan dengan AI",
			cancelButtonText: "Batal",
		});
		if (!ok.isConfirmed) return;
		try {
			const r = await api.post(`/wa-ai/chat/${encodeURIComponent(j.chatId)}/lanjutkan`);
			const n = r.data?.data?.antre || 0;
			Swal.fire({ icon: "success", title: n ? `AI menjawab ${n} pesan` : "AI melanjutkan chat ini", text: n ? undefined : "Tidak ada pesan yang belum terjawab; AI menjawab pesan berikutnya.", timer: 2500, showConfirmButton: false });
		} catch (e) {
			Swal.fire({ icon: "error", title: "Gagal melanjutkan", text: pesanError(e) });
		}
	};

	const aturPaksa = async (body) => {
		try {
			await api.put("/wa-ai/paksa", body);
			const r = await api.get("/wa-ai/status");
			setStatus(r.data?.data || null);
		} catch (e) {
			Swal.fire({ icon: "error", title: "Gagal mengubah", text: pesanError(e) });
		}
	};

	const simpan = async () => {
		if (draft.mode === "aktif" && ["semua", "keduanya"].includes(draft.sasaran) && (asli.mode !== "aktif" || asli.sasaran !== draft.sasaran)) {
			const ok = await Swal.fire({
				icon: "warning",
				title: "Balas semua chat?",
				text: `AI akan membalas semua chat pribadi, termasuk kontak tersimpan, kecuali ${Object.values(draft.aturan).filter((v) => v === "diam").length} nomor yang didiamkan. Lanjutkan?`,
				showCancelButton: true,
				confirmButtonText: "Lanjutkan",
				cancelButtonText: "Batal",
			});
			if (!ok.isConfirmed) return;
		}
		setMenyimpan(true);
		try {
			const r = await api.put("/wa-ai/pengaturan", draft);
			setAsli(rapikan(r.data?.data));
			setDraft(rapikan(r.data?.data));
			Swal.fire({ icon: "success", title: "Pengaturan disimpan", timer: 1500, showConfirmButton: false });
		} catch (e) {
			Swal.fire({ icon: "error", title: "Gagal menyimpan", text: pesanError(e) });
		} finally {
			setMenyimpan(false);
		}
	};

	const kembalikanPersona = async () => {
		const ok = await Swal.fire({ icon: "question", title: "Kembalikan persona bawaan?", text: "Isi persona saat ini di draf akan diganti.", showCancelButton: true, confirmButtonText: "Kembalikan", cancelButtonText: "Batal" });
		if (ok.isConfirmed) set("persona", bawaan);
	};

	const coba = async () => {
		if (!pesanUji.trim()) return;
		setMenguji(true);
		setHasilUji(null);
		try {
			const r = await api.post("/wa-ai/uji", { pesan: pesanUji.trim(), persona: draft.persona, gaya: draft.gaya, belajar: draft.belajar }, { timeout: 120000 });
			setHasilUji(r.data?.data);
		} catch (e) {
			Swal.fire({ icon: "error", title: "Uji gagal", text: pesanError(e) });
		} finally {
			setMenguji(false);
		}
	};

	if (terlarang) return <Kosong icon={FiLock} title="Khusus akun pengelola WhatsApp" text="Akun ini tidak punya izin mengatur balasan AI WhatsApp." />;
	if (galat) return <Galat pesan={galat} onRetry={muatPengaturan} />;
	if (!draft) return <Memuat teks="Memuat pengaturan WhatsApp AI…" />;

	const inputKelas = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm";

	return (
		<div className="space-y-4">
			{/* Bar simpan lengket */}
			<div className={`sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-xl border px-4 py-2.5 backdrop-blur ${berubah ? "border-amber-300 bg-amber-50/95" : "border-slate-200 bg-white/90"}`}>
				<span className={`text-[12.5px] font-semibold ${berubah ? "text-amber-800" : "text-slate-500"}`}>
					{berubah ? "Ada perubahan yang belum disimpan" : "Pengaturan tersimpan"}
				</span>
				<span className="ml-auto flex gap-2">
					<Tombol variant="ghost" icon={FiRotateCcw} disabled={!berubah || menyimpan} onClick={() => setDraft(asli)}>
						Batalkan perubahan
					</Tombol>
					<Tombol variant="dark" icon={FiSave} disabled={!berubah || menyimpan} onClick={simpan}>
						{menyimpan ? "Menyimpan…" : "Simpan pengaturan"}
					</Tombol>
				</span>
			</div>

			<div className="grid gap-4 xl:grid-cols-2">
				{/* A. Sesi */}
				<Card
					title="Sesi WhatsApp"
					subtitle="Status sambungan WAHA, diperbarui tiap 15 detik"
					icon={FiSmartphone}
					actions={<Tombol variant="dangerLight" icon={FiPower} onClick={mulaiUlang}>Mulai ulang sesi</Tombol>}
				>
					{!status ? (
						<Memuat teks="Memeriksa sesi…" />
					) : (
						<div className="space-y-3">
							<div className="flex flex-wrap items-center gap-3">
								<StatusBadge tingkat={TINGKAT_SESI[stSesi] || "kritis"} label={LABEL_SESI[stSesi] || stSesi || "Tidak tersambung"} />
								{status.waha?.me && (
									<span className="text-sm text-slate-700">
										<b>+{String(status.waha.me.id || "").split("@")[0]}</b>
										{status.waha.me.pushName && <span className="text-slate-500"> · {status.waha.me.pushName}</span>}
									</span>
								)}
								{status.waha?.engine && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">{status.waha.engine}</span>}
							</div>
							<div className="flex flex-wrap gap-2">
								<Indikator ok={status.webhook_token} label="Token webhook" />
								<Indikator ok={status.llm} label="LLM Gema" />
								<Indikator ok={status.waha_url} label="URL WAHA" />
							</div>
							<p className="text-[12.5px] text-slate-600">
								Balasan AI 24 jam terakhir: <b>{status.balasan_24jam ?? "–"}</b> dari batas {asli?.maks_per_hari ?? "–"}
							</p>
							<div className={`flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-[12.5px] ${status.paksa ? "border-amber-300 bg-amber-50 text-amber-900" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
								<span className="min-w-0 flex-1">
									{ringkasPaksa(status.paksa) || "AI mengikuti mode dan jam nonaktif."}
									<span className="block text-[11.5px] text-slate-500">Dari HP: kirim "AI off", "AI off 2 jam", "AI on", atau "AI on 2 jam" ke chat nomor sendiri.</span>
								</span>
								{status.paksa ? (
									<Tombol icon={FiRotateCcw} onClick={() => aturPaksa({ status: "on" })}>Kembalikan normal</Tombol>
								) : (
									<Tombol icon={FiPower} onClick={() => aturPaksa({ status: "off", menit: 60 })}>Jeda 1 jam</Tombol>
								)}
							</div>
							{status.galat_waha && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{status.galat_waha}</p>}
							{stSesi === "SCAN_QR_CODE" && (
								<div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center">
									{qr ? <img alt="Kode QR WhatsApp" src={`data:${qr.mimetype};base64,${qr.data}`} className="h-52 w-52 rounded-lg bg-white p-2 ring-1 ring-slate-200" /> : <Memuat teks="Mengambil kode QR…" />}
									<p className="text-xs text-slate-600">Buka WhatsApp → Perangkat tertaut → Tautkan perangkat, lalu pindai kode ini.</p>
								</div>
							)}
						</div>
					)}
				</Card>

				{/* B. Mode & sasaran */}
				<Card title="Mode & sasaran" subtitle="Kapan dan kepada siapa AI membalas" icon={FiSettings}>
					<div className="space-y-4">
						<div>
							<div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label="Mode">
								{MODE.map((m) => (
									<button
										key={m.key}
										type="button"
										role="radio"
										aria-checked={draft.mode === m.key}
										onClick={() => set("mode", m.key)}
										className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${draft.mode === m.key ? "bg-white text-slate-900 shadow ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800"}`}
									>
										{m.label}
									</button>
								))}
							</div>
							<p className="mt-1.5 text-xs text-slate-500">{MODE.find((m) => m.key === draft.mode)?.ket}</p>
						</div>

						{draft.mode === "uji" && (
							<label className="block">
								<span className="text-sm font-semibold text-slate-700">Nomor uji</span>
								<span className="block text-xs text-slate-500">Satu per baris. Boleh nomor HP atau id @lid (tanpa "@lid"); hanya digit yang disimpan.</span>
								<textarea
									rows={3}
									value={(draft.nomor_uji || []).join("\n")}
									onChange={(e) => set("nomor_uji", e.target.value.split("\n").map((s) => s.replace(/\D/g, "")).filter(Boolean))}
									className={`${inputKelas} mt-1 font-mono`}
								/>
							</label>
						)}

						<div className="grid gap-2 sm:grid-cols-2">
							{SASARAN.map((s) => {
								const nyala = dariAksi(BAWAAN_SASARAN[draft.sasaran])[s.key];
								return (
									<button
										key={s.key}
										type="button"
										role="checkbox"
										aria-checked={nyala}
										onClick={() => {
											const sekarang = dariAksi(BAWAAN_SASARAN[draft.sasaran]);
											const baru = { ...sekarang, [s.key]: !nyala };
											set("sasaran", ASPEK_KE_SASARAN[keAksi(baru.ai, baru.alih)]);
										}}
										className={`flex items-start gap-2 rounded-xl border p-3 text-left transition ${nyala ? "border-blue-400 bg-blue-50 ring-1 ring-blue-300" : "border-slate-200 hover:bg-slate-50"}`}
									>
										<span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border ${nyala ? "border-blue-500 bg-blue-500 text-white" : "border-slate-300"}`}>
											{nyala && <FiCheck className="h-3 w-3" />}
										</span>
										<span>
											<span className="block text-sm font-semibold text-slate-800">{s.label}</span>
											<span className="block text-xs text-slate-500">{s.ket}</span>
										</span>
									</button>
								);
							})}
						</div>
						<p className="-mt-2 text-xs text-slate-500">{RINGKAS_SASARAN[draft.sasaran]} Nomor yang belum tersimpan selalu dibalas AI.</p>

						<div className="grid gap-4 sm:grid-cols-2">
							<Angka label="Jeda sebelum AI membalas" hint="Memberi waktu Anda membalas sendiri." value={draft.jeda_menit} onChange={(v) => set("jeda_menit", v)} min={0} max={240} satuan="menit (0–240)" />
							<Angka label="Jeda pesan lanjutan" hint="Jeda bila pengirim menyambung chat." value={draft.jeda_lanjut_menit} onChange={(v) => set("jeda_lanjut_menit", v)} min={0} max={60} satuan="menit (0–60)" />
							<Angka label="Diam setelah saya membalas" hint="AI tidak ikut campur selama ini." value={draft.diam_jam} onChange={(v) => set("diam_jam", v)} min={0} max={168} satuan="jam (0–168)" />
							<Angka label="Batas balasan per chat per jam" hint="Pengaman agar tidak berbalas tanpa henti." value={draft.maks_per_jam} onChange={(v) => set("maks_per_jam", v)} min={1} max={30} satuan="balasan (1–30)" />
							<Angka label="Batas balasan harian (semua chat)" hint="Pengaman blokir WhatsApp, dihitung 24 jam terakhir." value={draft.maks_per_hari} onChange={(v) => set("maks_per_hari", v)} min={1} max={500} satuan="balasan (1–500)" />
						</div>

						<Toggle
							checked={draft.ringkasan_harian !== false}
							onChange={(v) => set("ringkasan_harian", v)}
							label="Ringkasan harian"
							hint="Tiap pukul 19.00 WIB dikirim ke chat nomor Anda sendiri: siapa yang chat, yang dijawab AI, dan yang menunggu Anda."
						/>

						<Toggle
							checked={draft.jalur_cepat !== false}
							onChange={(v) => set("jalur_cepat", v)}
							label="Jalur cepat data desa"
							hint="Admin desa/kecamatan yang menanyakan data (status bankeu, LPJ, penyaluran, aparatur, dll.) langsung dijawab dari data aplikasi dalam hitungan detik, tanpa jeda dan tanpa AI. Pertanyaan lain tetap lewat AI."
						/>

						<div>
							<Toggle
								checked={Boolean(draft.jam_nonaktif)}
								onChange={(v) => set("jam_nonaktif", v ? JAM_KERJA : null)}
								label="Jam nonaktif"
								hint="AI tidak membalas pada hari dan jam ini (WIB), misalnya jam kerja saat Anda bisa membalas sendiri."
							/>
							{draft.jam_nonaktif && (
								<div className="mt-1 flex flex-wrap items-center gap-2">
									{HARI.map((h, i) => {
										const aktif = draft.jam_nonaktif.hari.includes(i + 1);
										return (
											<button
												key={h}
												type="button"
												aria-pressed={aktif}
												onClick={() => set("jam_nonaktif", { ...draft.jam_nonaktif, hari: aktif ? draft.jam_nonaktif.hari.filter((x) => x !== i + 1) : [...draft.jam_nonaktif.hari, i + 1].sort() })}
												className={`rounded-lg px-2.5 py-1 text-xs font-semibold ring-1 transition ${aktif ? "bg-blue-500 text-white ring-blue-500" : "bg-white text-slate-500 ring-slate-200 hover:bg-slate-50"}`}
											>
												{h}
											</button>
										);
									})}
									<input type="time" aria-label="Mulai" value={draft.jam_nonaktif.mulai} onChange={(e) => set("jam_nonaktif", { ...draft.jam_nonaktif, mulai: e.target.value })} className="rounded-lg border border-slate-200 px-2 py-1 text-sm" />
									<span className="text-sm text-slate-500">sampai</span>
									<input type="time" aria-label="Selesai" value={draft.jam_nonaktif.selesai} onChange={(e) => set("jam_nonaktif", { ...draft.jam_nonaktif, selesai: e.target.value })} className="rounded-lg border border-slate-200 px-2 py-1 text-sm" />
								</div>
							)}
						</div>

						<label className="block">
							<span className="text-sm font-semibold text-slate-700">Balasan cadangan saat AI gagal</span>
							<span className="block text-xs text-slate-500">Kosong = tidak membalas apa-apa.</span>
							<textarea rows={2} value={draft.balasan_cadangan || ""} onChange={(e) => set("balasan_cadangan", e.target.value)} className={`${inputKelas} mt-1`} />
						</label>
					</div>
				</Card>
			</div>

			{/* B2. Permintaan reset sandi */}
			<Card
				title="Permintaan reset sandi"
				subtitle="AI hanya mencatat; sandi baru berubah setelah Anda setujui"
				icon={FiKey}
				actions={status?.permintaan_menunggu > 0 && <span className="rounded-full bg-orange-500 px-2.5 py-0.5 text-[11.5px] font-semibold text-white">{status.permintaan_menunggu} menunggu</span>}
			>
				{!permintaan ? (
					<Memuat teks="Memuat permintaan…" />
				) : !permintaan.length ? (
					<p className="text-sm text-slate-500">Belum ada permintaan.</p>
				) : (
					<ul className="max-h-[32rem] divide-y divide-slate-100 overflow-y-auto">
						{permintaan.map((p) => {
							const sis = SISTEM[p.sistem] || SISTEM.dpmd;
							const st = STATUS_MINTA[p.status] || STATUS_MINTA.gagal;
							const buka = tinjau?.id === p.id;
							return (
								<li key={p.id} className="py-2.5">
									<div className="flex flex-wrap items-center gap-2">
										<span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${sis.kelas}`}>{sis.label}</span>
										<span className="text-[12.5px] font-semibold text-slate-800">{p.nama_wa || `+${p.nomor}`}</span>
										<span className="font-mono text-[11.5px] text-slate-500">{p.nomor}</span>
										<span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${st.kelas}`}>{st.label}</span>
										<span className="text-[11.5px] text-slate-500">{formatWaktu(p.dibuat)}</span>
										{bisaDiproses(p) && (
											<span className="ml-auto">
												<Tombol icon={FiKey} onClick={() => bukaTinjau(p)}>{buka ? "Tutup" : "Tinjau"}</Tombol>
											</span>
										)}
									</div>
									<p className="mt-0.5 break-words text-xs text-slate-600">Akun disebut: <b>{p.kata}</b></p>
									{p.program_label && <p className="mt-0.5 break-words text-xs text-slate-600">Program: <b>{p.program_label}</b></p>}
									{p.status !== "menunggu" && (p.akun_label || p.oleh || p.catatan) && (
										<p className="mt-0.5 break-words text-xs text-slate-500">
											{[p.akun_label && `Akun: ${p.akun_label}`, p.oleh && `Oleh: ${p.oleh}`, p.catatan].filter(Boolean).join(" · ")}
										</p>
									)}
									{buka && bisaDiproses(p) && (
										<div className="mt-2 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
											{!tinjau.kandidat ? (
												<Memuat teks="Mencari akun…" />
											) : !tinjau.kandidat.length ? (
												<p className="text-xs text-slate-600">Akun tidak ditemukan dari kata kunci itu.</p>
											) : (
												<div role="radiogroup" aria-label="Akun yang disetel ulang" className="space-y-1.5">
													{tinjau.kandidat.map((k) => (
														<label key={k.id} className="flex cursor-pointer flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-slate-200">
															<input type="radio" name={`kandidat-${p.id}`} checked={tinjau.pilih === k.id} onChange={() => setTinjau((t) => ({ ...t, pilih: k.id }))} />
															<span className="font-semibold text-slate-800">{k.nama}</span>
															<span className="text-slate-500">· @{k.username} · {k.peran}</span>
															{k.cocok_nomor ? (
																<span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 ring-1 ring-emerald-200">Nomor WA cocok</span>
															) : (
																<span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 ring-1 ring-slate-200">Nomor beda</span>
															)}
														</label>
													))}
												</div>
											)}
											<div className="flex flex-wrap gap-2">
												<Tombol variant="dark" icon={FiSend} disabled={memproses || !tinjau.pilih} onClick={() => setujuiMinta(p)}>Setujui & kirim sandi</Tombol>
												<Tombol variant="dangerLight" icon={FiX} disabled={memproses} onClick={() => tolakMinta(p)}>Tolak</Tombol>
											</div>
										</div>
									)}
								</li>
							);
						})}
					</ul>
				)}
			</Card>

			{/* B3. Pertanyaan tanpa panduan */}
			<Card
				title="Pertanyaan tanpa panduan"
				subtitle="Pertanyaan cara pakai aplikasi yang belum ada panduannya — bahan menambah dokumen alur atau FAQ helpdesk"
				icon={FiHelpCircle}
				actions={takTerjawab?.length > 0 && <span className="rounded-full bg-sky-600 px-2.5 py-0.5 text-[11.5px] font-semibold text-white">{`${takTerjawab.length} pertanyaan`}</span>}
			>
				{!takTerjawab ? (
					<Memuat teks="Memuat pertanyaan…" />
				) : !takTerjawab.length ? (
					<p className="text-sm text-slate-500">Belum ada pertanyaan yang lolos dari panduan.</p>
				) : (
					<ul className="max-h-[32rem] divide-y divide-slate-100 overflow-y-auto">
						{takTerjawab.map((t) => {
							const sis = SISTEM[t.aplikasi] || SISTEM.dpmd;
							return (
								<li key={t.id} className="py-2.5">
									<div className="flex flex-wrap items-center gap-2">
										<span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${sis.kelas}`}>{sis.label}</span>
										<span className="text-[12.5px] font-semibold text-slate-800">{t.nama || "Tanpa nama"}</span>
										<span className="text-[11.5px] text-slate-500">{formatWaktu(t.waktu)}</span>
										<span className="ml-auto">
											<Tombol icon={FiCheck} disabled={memproses} onClick={() => selesaiTak(t)}>Sudah ditangani</Tombol>
										</span>
									</div>
									<p className="mt-0.5 break-words text-[13px] text-slate-700">{t.pertanyaan}</p>
								</li>
							);
						})}
					</ul>
				)}
			</Card>

			{/* C. Pengalihan nomor */}
			<Card title="Pengalihan nomor" subtitle="Arahkan chat pribadi ke nomor baru" icon={FiPhoneForwarded}>
				<div className="space-y-3">
					<label className="block">
						<span className="text-sm font-semibold text-slate-700">Nomor baru</span>
						<input
							value={draft.alih_nomor || ""}
							onChange={(e) => set("alih_nomor", e.target.value)}
							placeholder="08xxxxxxxxxx"
							className={`${inputKelas} mt-1 max-w-xs font-mono`}
						/>
					</label>
					<label className="block">
						<span className="text-sm font-semibold text-slate-700">Pesan pengalihan</span>
						<span className="block text-xs text-slate-500">Wajib memuat {"{nomor}"}. Dikirim hanya sebagai balasan saat orang itu mengirim chat (paling banyak sekali sehari per orang), tidak pernah dikirim massal. Status, grup, dan saluran diabaikan.</span>
						<textarea rows={3} value={draft.alih_pesan || ""} onChange={(e) => set("alih_pesan", e.target.value)} className={`${inputKelas} mt-1`} />
					</label>
					<div className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700">
						<span className="font-semibold text-slate-500">Pratinjau: </span>
						{(draft.alih_pesan || "").split("{nomor}").join(normal(draft.alih_nomor) ? formatNomor(normal(draft.alih_nomor)) : "(nomor baru)")}
					</div>
					{perluNomor && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Isi nomor baru agar pengalihan bisa disimpan.</p>}
				</div>
			</Card>

			{/* D. Kontak tersimpan */}
			<Card
				title="Kontak tersimpan"
				subtitle="Pilah kontak kerja dan pribadi"
				icon={FiUsers}
				actions={
					<>
						<span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11.5px] font-semibold text-slate-700">{Object.keys(aturanDraft).length} aturan khusus</span>
						<Tombol icon={FiRefreshCw} onClick={muatKontak}>Muat ulang</Tombol>
					</>
				}
			>
				<div className="space-y-3">
					<p className="text-xs text-slate-500">Geser sakelar untuk mengatur tiap kontak. Kontak bertanda Ikut umum mengikuti centang di Mode & sasaran; tekan Ikut umum untuk mengembalikannya.</p>
					{galatKontak ? (
						<Galat pesan={galatKontak} onRetry={muatKontak} />
					) : !kontak ? (
						<Memuat teks="Memuat kontak…" />
					) : (
						<>
							<div className="relative">
								<FiSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
								<input
									value={cari}
									onChange={(e) => {
										setCari(e.target.value);
										setTampil(PER_HALAMAN);
									}}
									placeholder="Cari nama atau nomor…"
									className={`${inputKelas} pl-9`}
								/>
							</div>
							<div className="flex flex-wrap gap-1.5">
								{TAB_KONTAK.map(([kunci, label]) => (
									<button
										key={kunci}
										type="button"
										aria-pressed={saring === kunci}
										onClick={() => {
											setSaring(kunci);
											setTampil(PER_HALAMAN);
										}}
										className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${saring === kunci ? "bg-blue-500 text-white ring-blue-500" : "bg-slate-50 text-slate-600 ring-slate-200 hover:bg-slate-100"}`}
									>
										{label}
										<span className="tabular-nums opacity-80">{hitungTab[kunci]}</span>
									</button>
								))}
							</div>
							<div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
								<span className="text-xs text-slate-500">Terapkan ke {tersaring.length} kontak yang tampil:</span>
								{AKSI.map((a) => (
									<Tombol key={a.key} disabled={!tersaring.length} onClick={() => terapkanMassal(a.key, a.label)}>{a.label}</Tombol>
								))}
								<Tombol variant="ghost" icon={FiRotateCcw} disabled={!tersaring.length} onClick={() => terapkanMassal(null, "Ikut umum")}>Ikut umum</Tombol>
							</div>
							{!tersaring.length ? (
								<Kosong icon={FiUsers} title={kontak.length ? "Tidak ada kontak yang cocok" : "Belum ada kontak tersimpan"} />
							) : (
								<ul className="max-h-[32rem] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
									{tersaring.slice(0, tampil).map((k) => {
										const khusus = k.nomor in aturanDraft;
										const aksi = aksiEfektif(k.nomor);
										const efektif = dariAksi(aksi);
										const chip = CHIP_HASIL[aksi];
										return (
											<li key={k.nomor} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
												<div className="flex min-w-0 items-center gap-3">
													<span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${warnaAvatar(k.nomor)}`} aria-hidden="true">{inisial(k)}</span>
													<div className="min-w-0">
														<p className="truncate text-sm font-semibold text-slate-800">{k.nama || "(tanpa nama)"}</p>
														<p className="truncate text-xs text-slate-500">
															{k.nomor}
															{k.profil && <span className="text-slate-400"> · {k.profil}</span>}
														</p>
														<div className="mt-1 flex flex-wrap gap-1">
															<span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${chip.kelas}`}>{chip.label}</span>
															<span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${khusus ? "bg-blue-50 text-blue-700 ring-blue-200" : "bg-slate-100 text-slate-500 ring-slate-200"}`}>{khusus ? "Diatur khusus" : "Ikut umum"}</span>
														</div>
													</div>
												</div>
												<div className="flex flex-wrap items-center gap-1 pl-12 sm:shrink-0 sm:pl-0" role="group" aria-label={`Tindakan untuk ${k.nama || k.nomor}`}>
													<Sakelar nyala={efektif.ai} rel="bg-emerald-500" icon={FiCpu} onClick={() => simpanAturan(k.nomor, keAksi(!efektif.ai, efektif.alih))}>Balas AI</Sakelar>
													<Sakelar nyala={efektif.alih} rel="bg-orange-500" icon={FiPhoneForwarded} onClick={() => simpanAturan(k.nomor, keAksi(efektif.ai, !efektif.alih))}>Nomor baru</Sakelar>
													{khusus && <Tombol variant="ghost" icon={FiRotateCcw} onClick={() => hapusAturan(k.nomor)}>Ikut umum</Tombol>}
												</div>
											</li>
										);
									})}
								</ul>
							)}
							{tersaring.length > tampil && (
								<div className="text-center">
									<Tombol icon={FiChevronDown} onClick={() => setTampil((t) => t + PER_HALAMAN)}>
										Tampilkan lagi ({tersaring.length - tampil} sisa)
									</Tombol>
								</div>
							)}
						</>
					)}


					<div className="border-t border-slate-100 pt-3">
						<p className="text-sm font-semibold text-slate-700">Tambah nomor manual</p>
						<p className="text-xs text-slate-500">Untuk nomor yang tidak ada di kontak. Awalan 0 diubah menjadi 62.</p>
						<div className="mt-1.5 flex flex-wrap gap-2">
							<input
								value={manual}
								onChange={(e) => setManual(e.target.value)}
								onKeyDown={(e) => e.key === "Enter" && tambahManual()}
								placeholder="08xxxxxxxxxx"
								className={`${inputKelas} max-w-xs font-mono`}
							/>
							<select value={aksiManual} onChange={(e) => setAksiManual(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm" aria-label="Tindakan nomor manual">
								{AKSI.map((a) => (
									<option key={a.key} value={a.key}>{a.label}</option>
								))}
							</select>
							<Tombol icon={FiPlus} onClick={tambahManual} disabled={!normal(manual)}>Tambah</Tombol>
						</div>
						{yatim.length > 0 && (
							<div className="mt-2 flex flex-wrap gap-1.5">
								{yatim.map((n) => (
									<span key={n} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pl-2.5 pr-1 font-mono text-[11.5px] text-slate-700 ring-1 ring-slate-200">
										{n} · {AKSI.find((a) => a.key === aturanDraft[n])?.label || aturanDraft[n]}
										<button type="button" aria-label={`Hapus ${n}`} onClick={() => hapusAturan(n)} className="grid h-4 w-4 place-items-center rounded-full hover:bg-slate-200">
											<FiX className="h-3 w-3" />
										</button>
									</span>
								))}
							</div>
						)}
					</div>
				</div>
			</Card>

			<BelajarRiwayat draft={draft} set={set} info={belajarInfo} onMuat={muatBelajar} />

			<div className="grid gap-4 xl:grid-cols-2">
				{/* E. Persona & fakta */}
				<Card
					title="Persona & fakta"
					subtitle="Gaya bicara dan pengetahuan yang dipakai AI"
					icon={FiBookOpen}
					actions={<Tombol icon={FiRotateCcw} onClick={kembalikanPersona}>Kembalikan bawaan</Tombol>}
				>
					<div className="space-y-3">
						<div>
							<textarea
								rows={14}
								maxLength={BATAS_PERSONA}
								value={draft.persona || ""}
								onChange={(e) => set("persona", e.target.value)}
								className={`${inputKelas} font-mono text-[12.5px] leading-relaxed`}
							/>
							<p className={`mt-1 text-right text-[11px] ${(draft.persona || "").length > BATAS_PERSONA * 0.95 ? "text-red-600" : "text-slate-500"}`}>
								{(draft.persona || "").length} / {BATAS_PERSONA} karakter
							</p>
						</div>

						<details className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
							<summary className="cursor-pointer text-[12.5px] font-semibold text-slate-700">Aturan tetap (tidak bisa diubah)</summary>
							<pre className="mt-2 whitespace-pre-wrap font-sans text-xs text-slate-600">{aturan}</pre>
						</details>

						<div className="rounded-xl border border-slate-200 p-3">
							<p className="text-sm font-semibold text-slate-700">Coba jawaban</p>
							<p className="text-xs text-slate-500">Memakai persona dan profil gaya di draf (belum perlu disimpan). Bisa memakan sekitar semenit.</p>
							<div className="mt-2 flex gap-2">
								<input
									value={pesanUji}
									onChange={(e) => setPesanUji(e.target.value)}
									onKeyDown={(e) => e.key === "Enter" && !menguji && coba()}
									placeholder="Ketik pesan seperti dari pengirim…"
									className={inputKelas}
								/>
								<Tombol variant="primary" icon={FiSend} disabled={menguji || !pesanUji.trim()} onClick={coba}>Coba</Tombol>
							</div>
							{menguji && <Memuat teks="Menunggu jawaban AI (bisa ±60 detik)…" />}
							{hasilUji && (
								<div className="mt-3 space-y-2">
									<div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-emerald-100 px-3 py-2 text-sm text-slate-800">{pesanUji}</div>
									{hasilUji.diam ? (
										<span className="inline-flex rounded-full bg-violet-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-violet-700 ring-1 ring-violet-200">AI memilih diam</span>
									) : (
										<div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-slate-100 px-3 py-2 text-sm text-slate-800">{hasilUji.jawaban}</div>
									)}
									{hasilUji.contoh?.length > 0 && <p className="text-[11px] text-slate-500">Memakai {hasilUji.contoh.length} contoh balasan mirip dari riwayat.</p>}
								</div>
							)}
						</div>

						<UjiMutu data={ujiMutu} onJalankan={jalankanUjiMutu} onHapus={hapusKasus} />
					</div>
				</Card>

				{/* E. Jejak aktivitas */}
				<Card title="Jejak aktivitas" subtitle="Diperbarui tiap 10 detik" icon={FiActivity}>
					{!jejak ? (
						<Memuat teks="Memuat jejak…" />
					) : !jejak.length ? (
						<Kosong icon={FiMessageCircle} title="Belum ada aktivitas sejak server terakhir dinyalakan" />
					) : (
						<ul className="max-h-[40rem] divide-y divide-slate-100 overflow-y-auto">
							{jejak.map((j, i) => {
								const jn = JENIS[j.jenis] || JENIS.masuk;
								// Tombol hanya pada entri terbaru chat itu (jejak urut terbaru dulu).
								const bisaLanjut = j.jenis === "diabaikan" && String(j.alasan || "").startsWith("pemilik") && j.chatId
									&& jejak.findIndex((x) => x.chatId === j.chatId) === i;
								return (
									<li key={`${j.waktu}-${i}`} className="flex gap-3 py-2">
										<span className="w-11 shrink-0 pt-0.5 font-mono text-[11.5px] text-slate-500" title={formatWaktu(j.waktu)}>{jamSaja(j.waktu)}</span>
										<div className="min-w-0 flex-1">
											<div className="flex flex-wrap items-center gap-2">
												<span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${jn.kelas}`}>{jn.label}</span>
												<span className="truncate text-[12.5px] font-semibold text-slate-800">{j.nama || String(j.chatId || "").split("@")[0]}</span>
											</div>
											{(j.teks || j.alasan) && (
												<p className="mt-0.5 break-words text-xs text-slate-600">
													{potong(j.teks, 140)}
													{j.alasan && <span className="text-slate-400">{j.teks ? " · " : ""}{potong(j.alasan, 100)}</span>}
												</p>
											)}
											{bisaLanjut && (
												<div className="mt-1.5">
													<Tombol icon={FiCpu} onClick={() => lanjutkanAi(j)}>Lanjutkan dengan AI</Tombol>
												</div>
											)}
											{(j.jenis === "dibalas" || j.jenis === "diam_ai") && j.chatId && (
												<button type="button" onClick={() => jadikanKasus(i)} className="mt-1 text-[11.5px] font-semibold text-slate-500 hover:text-slate-800 hover:underline">
													Jadikan kasus uji
												</button>
											)}
										</div>
									</li>
								);
							})}
						</ul>
					)}
				</Card>
			</div>
		</div>
	);
};

export default WhatsAppTab;
