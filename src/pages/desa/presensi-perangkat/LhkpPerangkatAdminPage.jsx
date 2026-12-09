// LHKP perangkat desa untuk operator desa (periksa, setujui/tolak, teruskan ke DPMD) dan Bidang Pemdes
// (hanya melihat & mencetak yang sudah diteruskan desa). Daftar operator memuat semua perangkat
// supaya yang belum mengisi juga terlihat.
import React from "react";
import toast from "react-hot-toast";
import {
	FiHome, FiCheck, FiCheckCircle, FiChevronLeft, FiChevronRight, FiClock, FiEye, FiFileText,
	FiImage, FiMapPin, FiPrinter, FiRotateCcw, FiSearch, FiSend, FiUsers, FiX, FiXCircle,
} from "react-icons/fi";
import api from "../../../api";
import { getAvatarUrl } from "../../../utils/avatarUtils";
import Modal from "./Modal";
import { Avatar, Badge, Button, Card, EmptyState, Field, Input, Select, Skeleton, StatCard } from "./ui";
import { cetakLhkpPerangkat, LABEL_PRESENSI, NAMA_BULAN, tanggalPanjang, urlFoto } from "../../../utils/cetakLhkpPerangkat";

const STATUS = {
	dikirim: { label: "Menunggu", tone: "amber" },
	disetujui: { label: "Disetujui", tone: "green" },
	ditolak: { label: "Ditolak", tone: "rose" },
	draft: { label: "Draft", tone: "blue" },
	belum: { label: "Belum isi", tone: "slate" },
};

const TAB = [
	{ kunci: "semua", label: "Semua" },
	{ kunci: "dikirim", label: "Menunggu" },
	{ kunci: "disetujui", label: "Disetujui" },
	{ kunci: "ditolak", label: "Ditolak" },
	{ kunci: "draft", label: "Draft" },
	{ kunci: "belum", label: "Belum isi" },
];

const BASE = "/absensi-perangkat/admin/lhkp";

// Urutan: yang perlu tindakan perangkat dulu, lalu yang menunggu operator.
const statusHari = (daftar) => ["ditolak", "draft", "dikirim"].find((s) => daftar.some((k) => k.status === s)) || "disetujui";

const LhkpPerangkatAdminPage = ({ peran = "operator" }) => {
	const operator = peran === "operator";
	const sekarang = new Date();
	const [periode, setPeriode] = React.useState({ tahun: sekarang.getFullYear(), bulan: sekarang.getMonth() + 1 });
	const [daftar, setDaftar] = React.useState([]);
	const [meta, setMeta] = React.useState({});
	const [loading, setLoading] = React.useState(true);
	const [tab, setTab] = React.useState("semua");
	const [cari, setCari] = React.useState("");
	const [kecamatan, setKecamatan] = React.useState("");
	const [desa, setDesa] = React.useState("");
	const [detail, setDetail] = React.useState(null); // data LHKP yang sedang dibuka
	const [memuatDetail, setMemuatDetail] = React.useState(null);
	const [lihatFoto, setLihatFoto] = React.useState(null);
	const [tolakTanggal, setTolakTanggal] = React.useState(null); // tanggal yang akan ditolak, null = modal tertutup
	const [alasan, setAlasan] = React.useState("");
	const [memutuskan, setMemutuskan] = React.useState(false);
	const [meneruskan, setMeneruskan] = React.useState(false);

	const muat = React.useCallback(() => {
		setLoading(true);
		api.get(BASE, { params: periode })
			.then((res) => {
				setDaftar(res.data.data || []);
				setMeta(res.data.meta || {});
			})
			.catch((e) => toast.error(e.response?.data?.message || "Gagal memuat LHKP"))
			.finally(() => setLoading(false));
	}, [periode]);
	React.useEffect(muat, [muat]);

	/** keputusan: "setujui" | "tolak". Alasan wajib saat menolak, tampil ke perangkat desa. tanggal kosong = semua yang menunggu. */
	const putuskan = async (keputusan, catatan, tanggal) => {
		setMemutuskan(true);
		try {
			const res = await api.post(`${BASE}/${detail.id}/putuskan`, { keputusan, catatan, tanggal });
			toast.success(res.data.message || (keputusan === "setujui" ? "LHKP disetujui" : "LHKP ditolak"));
			setTolakTanggal(null);
			setAlasan("");
			// detail tetap terbuka supaya operator bisa lanjut memeriksa hari lain
			const det = await api.get(`${BASE}/${detail.id}`);
			setDetail(det.data.data);
			muat();
		} catch (e) {
			toast.error(e.response?.data?.message || "Gagal menyimpan keputusan");
		} finally {
			setMemutuskan(false);
		}
	};

	// Persetujuan satu hari dibatalkan: kegiatan kembali menunggu, selama bulannya belum diteruskan ke DPMD.
	const batalkanSetuju = async (tanggal) => {
		if (!window.confirm(`Batalkan persetujuan LHKP ${tanggalPanjang(tanggal)}? Hari itu kembali menunggu pemeriksaan.`)) return;
		setMemutuskan(true);
		try {
			const res = await api.post(`${BASE}/${detail.id}/batal`, { tanggal });
			toast.success(res.data.message || "Persetujuan dibatalkan");
			const det = await api.get(`${BASE}/${detail.id}`);
			setDetail(det.data.data);
			muat();
		} catch (e) {
			toast.error(e.response?.data?.message || "Gagal membatalkan persetujuan");
		} finally {
			setMemutuskan(false);
		}
	};

	const siap = meta.siap_diteruskan || 0;
	const teruskan = async () => {
		if (!window.confirm(`Kirim ${siap} LHKP ${NAMA_BULAN[periode.bulan - 1]} ${periode.tahun} yang disetujui ke DPMD? Setelah dikirim, Bidang Pemdes dapat melihatnya.`)) return;
		setMeneruskan(true);
		try {
			const res = await api.post(`${BASE}/teruskan`, periode);
			toast.success(res.data.message || "LHKP dikirim ke DPMD");
			muat();
		} catch (e) {
			toast.error(e.response?.data?.message || "Gagal mengirim ke DPMD");
		} finally {
			setMeneruskan(false);
		}
	};

	const bulanIni = periode.tahun === sekarang.getFullYear() && periode.bulan === sekarang.getMonth() + 1;
	const geser = (n) => setPeriode(({ tahun, bulan }) => {
		const d = new Date(tahun, bulan - 1 + n, 1);
		return { tahun: d.getFullYear(), bulan: d.getMonth() + 1 };
	});

	const jumlah = React.useMemo(() => Object.fromEntries(
		Object.keys(STATUS).map((k) => [k, daftar.filter((x) => x.status === k).length]),
	), [daftar]);

	const daftarKecamatan = React.useMemo(() => [...new Set(daftar.map((x) => x.kecamatan).filter(Boolean))].sort(), [daftar]);
	const daftarDesa = React.useMemo(
		() => [...new Set(daftar.filter((x) => !kecamatan || x.kecamatan === kecamatan).map((x) => x.desa).filter(Boolean))].sort(),
		[daftar, kecamatan],
	);

	const tampil = React.useMemo(() => {
		const kata = cari.trim().toLowerCase();
		return daftar.filter((x) =>
			(!operator || tab === "semua" || x.status === tab) &&
			(!kecamatan || x.kecamatan === kecamatan) &&
			(!desa || x.desa === desa) &&
			(!kata || x.nama.toLowerCase().includes(kata) || (x.jabatan || "").toLowerCase().includes(kata) || (x.desa || "").toLowerCase().includes(kata)));
	}, [daftar, operator, tab, kecamatan, desa, cari]);

	const buka = async (item, cetak = false) => {
		setMemuatDetail(item.lhkp_id);
		try {
			const res = await api.get(`${BASE}/${item.lhkp_id}`);
			if (cetak) cetakLhkpPerangkat(res.data.data);
			else setDetail(res.data.data);
		} catch (e) {
			toast.error(e.response?.data?.message || "Gagal membuka LHKP");
		} finally {
			setMemuatDetail(null);
		}
	};

	// Cetak semua LHKP yang sedang tampil (ikut filter), satu laporan per halaman.
	const [mencetakSemua, setMencetakSemua] = React.useState(false);
	const bisaDicetak = tampil.filter((x) => x.lhkp_id && x.jumlah_kegiatan > 0);
	const cetakSemua = async () => {
		setMencetakSemua(true);
		try {
			const res = await api.get(`${BASE}/semua`, { params: periode });
			const idTampil = new Set(bisaDicetak.map((x) => x.lhkp_id));
			const pilihan = (res.data.data || []).filter((l) => idTampil.has(l.id));
			if (!pilihan.length) toast.error("Tidak ada LHKP untuk dicetak");
			else cetakLhkpPerangkat(pilihan);
		} catch (e) {
			toast.error(e.response?.data?.message || "Gagal menyiapkan cetakan");
		} finally {
			setMencetakSemua(false);
		}
	};

	const totalKegiatan = daftar.reduce((n, x) => n + (x.jumlah_kegiatan || 0), 0);
	const jumlahDesa = new Set(daftar.map((x) => `${x.kecamatan}|${x.desa}`)).size;
	const jumlahKecamatan = new Set(daftar.map((x) => x.kecamatan)).size;
	const fmtTgl = (t) => new Date(t).toLocaleDateString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
	// Kegiatan di modal detail dikelompokkan per tanggal (naik).
	const kelompok = React.useMemo(() => {
		const m = new Map();
		for (const k of detail?.kegiatan || []) m.set(k.tanggal, [...(m.get(k.tanggal) || []), k]);
		return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
	}, [detail]);

	return (
		<div className="mx-auto w-full max-w-[1400px] space-y-5 px-4 py-5 sm:px-6">
			{/* ── Judul & periode ── */}
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">LHKP Perangkat Desa</h1>
					<p className="mt-1 text-sm text-slate-500">
						{operator
							? "Periksa laporan harian perangkat desa Anda, lalu kirim yang disetujui ke DPMD."
							: "Laporan perangkat desa yang sudah disetujui dan dikirim operator desa."}
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{operator && (
						<Button onClick={teruskan} disabled={meneruskan || loading || siap === 0}>
							<FiSend className="h-4 w-4" />
							{meneruskan ? "Mengirim…" : `Kirim ke DPMD (${siap})`}
						</Button>
					)}
					<Button variant="secondary" onClick={cetakSemua} disabled={mencetakSemua || loading || !bisaDicetak.length}>
						<FiPrinter className="h-4 w-4" />
						{mencetakSemua ? "Menyiapkan…" : `Cetak semua (${bisaDicetak.length})`}
					</Button>
					<div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-0.5">
						<button type="button" onClick={() => geser(-1)} aria-label="Bulan sebelumnya" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100">
							<FiChevronLeft className="h-4 w-4" />
						</button>
						<span className="min-w-[140px] text-center text-sm font-bold text-slate-800">{NAMA_BULAN[periode.bulan - 1]} {periode.tahun}</span>
						<button type="button" onClick={() => geser(1)} disabled={bulanIni} aria-label="Bulan berikutnya" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30">
							<FiChevronRight className="h-4 w-4" />
						</button>
					</div>
				</div>
			</div>

			{/* ── Statistik ── */}
			<div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
				{operator ? (
					<>
						<StatCard label="Menunggu Diperiksa" value={jumlah.dikirim} hint={`${meta.hari_menunggu || 0} hari menunggu`} icon={FiClock} accent="blue" loading={loading} />
						<StatCard label="Disetujui" value={jumlah.disetujui} hint={`${daftar.filter((x) => x.diteruskan_at).length} terkirim ke DPMD`} icon={FiCheckCircle} accent="green" loading={loading} />
						<StatCard label="Belum Mengisi" value={jumlah.belum} hint="Belum ada kegiatan" icon={FiFileText} accent="pink" loading={loading} />
						<StatCard label="Perangkat Desa" value={daftar.length} hint="Wajib presensi" icon={FiUsers} accent="indigo" loading={loading} />
					</>
				) : (
					<>
						<StatCard label="LHKP Diterima" value={daftar.length} hint="Sudah dikirim operator desa" icon={FiFileText} accent="blue" loading={loading} />
						<StatCard label="Desa Mengirim" value={jumlahDesa} hint="Desa unik" icon={FiHome} accent="green" loading={loading} />
						<StatCard label="Total Kegiatan" value={totalKegiatan} hint="Seluruh laporan" icon={FiCheckCircle} accent="pink" loading={loading} />
						<StatCard label="Kecamatan" value={jumlahKecamatan} hint="Kecamatan yang mengirim" icon={FiMapPin} accent="indigo" loading={loading} />
					</>
				)}
			</div>

			{/* ── Filter ── */}
			<Card className="p-3">
				<div className="flex flex-wrap items-center gap-2">
					{operator ? (
						<div className="flex gap-1 overflow-x-auto rounded-md bg-slate-100 p-0.5">
							{TAB.map((t) => (
								<button key={t.kunci} type="button" onClick={() => setTab(t.kunci)}
									className={`inline-flex shrink-0 items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition ${tab === t.kunci ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
									{t.label}
									{t.kunci !== "semua" && <span className="text-[10px] text-slate-400">{jumlah[t.kunci]}</span>}
								</button>
							))}
						</div>
					) : (
						<>
							<Select value={kecamatan} onChange={(e) => { setKecamatan(e.target.value); setDesa(""); }} className="w-full sm:w-52">
								<option value="">Semua kecamatan</option>
								{daftarKecamatan.map((k) => <option key={k} value={k}>{k}</option>)}
							</Select>
							<Select value={desa} onChange={(e) => setDesa(e.target.value)} className="w-full sm:w-52">
								<option value="">Semua desa</option>
								{daftarDesa.map((d) => <option key={d} value={d}>{d}</option>)}
							</Select>
						</>
					)}
					<div className="relative min-w-[200px] flex-1">
						<FiSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
						<Input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama, jabatan, atau desa…" className="pl-10" />
					</div>
				</div>
			</Card>

			{/* ── Daftar ── */}
			{loading ? (
				<div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)}</div>
			) : tampil.length === 0 ? (
				<Card><EmptyState icon={FiFileText} title="Tidak ada data" description={operator ? "Tidak ada perangkat desa yang cocok dengan filter ini." : "Belum ada LHKP yang dikirim operator desa untuk bulan ini."} /></Card>
			) : (
				<Card className="overflow-hidden p-0">
					<div className="divide-y divide-slate-100">
						{tampil.map((x) => (
							<div key={x.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3 transition hover:bg-slate-50/70">
								<Avatar name={x.nama} src={x.avatar ? getAvatarUrl(x.avatar) : undefined} />
								<div className="min-w-0 flex-1">
									<p className="truncate text-sm font-bold text-slate-900">{x.nama}</p>
									<p className="truncate text-xs text-slate-500">
										{x.jabatan || "-"}{!operator && ` · Desa ${x.desa}, Kec. ${x.kecamatan}`}
									</p>
								</div>
								<div className="hidden w-28 text-right sm:block">
									<p className="text-sm font-bold text-slate-800 tabular-nums">{x.jumlah_kegiatan}</p>
									<p className="text-[11px] text-slate-400">kegiatan</p>
								</div>
								<div className="w-36 text-right">
									<Badge tone={STATUS[x.status].tone}>{STATUS[x.status].label}</Badge>
									{operator && x.hari?.dikirim > 0 && <p className="mt-1 text-[11px] font-semibold text-amber-600">{x.hari.dikirim} hari menunggu</p>}
									{x.diteruskan_at && <Badge tone="blue" className="mt-1 !px-2 !text-[10px]">Terkirim ke DPMD</Badge>}
									{x.dikirim_at && <p className="mt-1 text-[11px] text-slate-400">{fmtTgl(x.dikirim_at)}</p>}
								</div>
								<div className="flex w-full justify-end gap-2 sm:w-auto">
									<Button variant="secondary" size="sm" disabled={!x.lhkp_id || memuatDetail === x.lhkp_id} onClick={() => buka(x)}>
										<FiEye className="h-3.5 w-3.5" /> Lihat
									</Button>
									<Button variant="secondary" size="sm" disabled={!x.lhkp_id || memuatDetail === x.lhkp_id} onClick={() => buka(x, true)}>
										<FiPrinter className="h-3.5 w-3.5" /> Cetak
									</Button>
								</div>
							</div>
						))}
					</div>
				</Card>
			)}

			{/* ── Detail ── */}
			<Modal
				open={!!detail}
				onClose={() => setDetail(null)}
				title={detail ? detail.perangkat.nama : ""}
				description={detail ? `LHKP ${NAMA_BULAN[detail.bulan - 1]} ${detail.tahun} · ${detail.perangkat.jabatan || "-"}` : ""}
				icon={FiFileText}
				size="xl"
				footer={
					<div className="flex flex-wrap gap-2">
						<Button variant="secondary" className="flex-1" onClick={() => setDetail(null)}>Tutup</Button>
						<Button variant="secondary" className="flex-1" onClick={() => cetakLhkpPerangkat(detail)}><FiPrinter className="h-4 w-4" /> Cetak / PDF</Button>
						{operator && detail?.hari?.dikirim > 0 && (
							<Button className="flex-1" disabled={memutuskan} onClick={() => putuskan("setujui")}>
								<FiCheck className="h-4 w-4" /> {memutuskan ? "Memproses…" : `Setujui semua menunggu (${detail.hari.dikirim} hari)`}
							</Button>
						)}
					</div>
				}
			>
				{detail && (
					<div className="space-y-5">
						<div className="flex flex-wrap items-center gap-2 text-xs">
							<Badge tone={STATUS[detail.status]?.tone}>{STATUS[detail.status]?.label}</Badge>
							{detail.perangkat.nipd && <span className="text-slate-500">NIPD {detail.perangkat.nipd}</span>}
							{detail.perangkat.desa && <span className="text-slate-500">· Desa {detail.perangkat.desa}, Kec. {detail.perangkat.kecamatan}</span>}
						</div>
						<div>
							<p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Rekap presensi</p>
							<div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
								{LABEL_PRESENSI.map(([k, l]) => (
									<div key={k} className="rounded-xl bg-slate-50 py-2 text-center">
										<p className="text-lg font-bold text-slate-900">{detail.presensi[k] ?? 0}</p>
										<p className="text-[10px] font-semibold text-slate-500">{l}</p>
									</div>
								))}
							</div>
						</div>

						<div>
							<p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Kegiatan ({detail.kegiatan.length})</p>
							<div className="space-y-3">
								{kelompok.map(([tgl, daftarHari]) => {
									const sh = statusHari(daftarHari);
									const badge = { ...STATUS[sh], ...(sh === "draft" && { label: "Belum dikirim" }) };
									const catatan = [...new Map(daftarHari.filter((k) => ["ditolak", "disetujui"].includes(k.status) && k.catatan).map((k) => [k.catatan, k.status])).entries()];
									const menunggu = daftarHari.some((k) => k.status === "dikirim");
									return (
										<div key={tgl} className="rounded-2xl ring-1 ring-slate-100">
											<div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 px-3 py-2">
												<div className="flex items-center gap-2">
													<p className="text-xs font-bold text-slate-700">{tanggalPanjang(tgl)}</p>
													<Badge tone={badge.tone}>{badge.label}</Badge>
												</div>
												{operator && (menunggu || (!detail.diteruskan_at && daftarHari.some((k) => k.status === "disetujui"))) && (
													<div className="flex gap-2">
														{!detail.diteruskan_at && daftarHari.some((k) => k.status === "disetujui") && (
															<Button variant="secondary" size="sm" disabled={memutuskan} onClick={() => batalkanSetuju(tgl)}>
																<FiRotateCcw className="h-3.5 w-3.5" /> Batalkan persetujuan
															</Button>
														)}
														{menunggu && (
															<>
																<Button variant="danger" size="sm" disabled={memutuskan} onClick={() => { setAlasan(""); setTolakTanggal(tgl); }}>
																	<FiX className="h-3.5 w-3.5" /> Tolak
																</Button>
																<Button size="sm" disabled={memutuskan} onClick={() => putuskan("setujui", undefined, tgl)}>
																	<FiCheck className="h-3.5 w-3.5" /> Setujui
																</Button>
															</>
														)}
													</div>
												)}
											</div>
											{catatan.map(([teks, status]) => (
												<p key={teks} className={`mx-3 mt-2 rounded-lg px-3 py-2 text-xs leading-5 ${status === "ditolak" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
													<span className="font-bold">{status === "ditolak" ? "Alasan ditolak: " : "Catatan: "}</span>{teks}
												</p>
											))}
											<div className="divide-y divide-slate-100">
												{daftarHari.map((k) => (
													<div key={k.id} className="flex gap-3 p-3">
														{k.foto ? (
															<button type="button" onClick={() => setLihatFoto(urlFoto(k.foto))} className="shrink-0 overflow-hidden rounded-lg">
																<img src={urlFoto(k.foto)} alt="Bukti kegiatan" loading="lazy" className="h-16 w-16 object-cover" />
															</button>
														) : (
															<div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-300"><FiImage className="h-5 w-5" /></div>
														)}
														<div className="min-w-0 flex-1">
															<p className="whitespace-pre-line text-sm font-semibold text-slate-800">{k.uraian}</p>
															{(k.hasil || k.volume != null) && (
																<p className="mt-0.5 text-xs text-slate-500">
																	{k.hasil}{k.hasil && k.volume != null ? " · " : ""}{k.volume != null ? `${k.volume} ${k.satuan || ""}` : ""}
																</p>
															)}
														</div>
													</div>
												))}
											</div>
										</div>
									);
								})}
							</div>
						</div>
					</div>
				)}
			</Modal>

			{/* ── Alasan penolakan ── */}
			<Modal
				open={tolakTanggal !== null}
				onClose={() => setTolakTanggal(null)}
				title="Tolak LHKP"
				description={detail && tolakTanggal ? `${detail.perangkat.nama} · ${tanggalPanjang(tolakTanggal)}` : ""}
				icon={FiXCircle}
				size="sm"
				footer={
					<div className="flex gap-2">
						<Button variant="secondary" className="flex-1" onClick={() => setTolakTanggal(null)}>Batal</Button>
						<Button type="submit" form="tolak-lhkp" variant="danger" className="flex-1" disabled={memutuskan}>
							{memutuskan ? "Memproses…" : "Tolak LHKP"}
						</Button>
					</div>
				}
			>
				<form id="tolak-lhkp" onSubmit={(e) => {
					e.preventDefault();
					if (!alasan.trim()) return toast.error("Alasan penolakan wajib diisi");
					return putuskan("tolak", alasan.trim(), tolakTanggal);
				}}>
					<Field label="Alasan penolakan" required hint="Alasan ini dikirim ke perangkat desa. Kegiatan hari itu terbuka lagi untuk diperbaiki dan dikirim ulang.">
						<Input value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: kegiatan tanggal 12 belum ada foto bukti" autoFocus />
					</Field>
				</form>
			</Modal>

			{lihatFoto && (
				<div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/90 p-4" onClick={() => setLihatFoto(null)}>
					<button type="button" aria-label="Tutup" className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white"><FiX className="h-5 w-5" /></button>
					<img src={lihatFoto} alt="Bukti kegiatan" className="max-h-full max-w-full rounded-xl" />
				</div>
			)}
		</div>
	);
};

export default LhkpPerangkatAdminPage;
