// src/pages/core-dashboard/SipdRkaPage.jsx
//
// RKA hasil sinkron SIPD per bidang. Penarikan data dilakukan ekstensi Chrome
// (SIPD butuh sesi login pegawai di browser); halaman ini hanya memicu lewat
// window.postMessage, menampilkan hasilnya, dan — khusus pimpinan — mengatur
// pemetaan program / sub kegiatan ke bidang.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardList, Wallet, History, TrendingUp, Layers, RefreshCw, Search, Settings2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { showAlert } from '../../components/AlertPopup';
import { StatTile, PanelMemuat } from '../../components/bidang/BidangUI';
import { ambilToken } from '../../utils/tokenSesi';
import { LEBAR_CORE } from './lebarHalaman';
import { rupiah, warnaSelisih, selisihRp, BIDANG, namaBidang } from './sipd-rka/format';
import PanelRincian from './sipd-rka/PanelRincian';
import { PanelPetunjuk, PanelProgres } from './sipd-rka/PanelSinkron';

const ROLE_ATUR = ['superadmin', 'kepala_dinas', 'sekretaris_dinas'];
const SUMBER = 'dpmd-ekstensi-sipd';
const selectCls = 'rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-slate-900 focus:outline-none';

const jumlah = (rows, k) => rows.reduce((t, r) => t + (Number(r[k]) || 0), 0);

const SipdRkaPage = () => {
	const { user } = useAuth();
	const bisaAtur = ROLE_ATUR.includes(user?.role);
	const tahunIni = new Date().getFullYear();

	const [tahun, setTahun] = useState(null);
	const [tahunOpsi, setTahunOpsi] = useState([tahunIni]);
	const [rows, setRows] = useState([]);
	const [memuat, setMemuat] = useState(true);
	const [galat, setGalat] = useState(null);
	const [bidang, setBidang] = useState(() => (user?.bidang_id >= 2 && user?.bidang_id <= 6 ? String(user.bidang_id) : 'semua'));
	const [cari, setCari] = useState('');
	const [rincian, setRincian] = useState(null);
	const [atur, setAtur] = useState(false);
	const [peta, setPeta] = useState({});

	const [ekstensiAda, setEkstensiAda] = useState(null);
	const [petunjuk, setPetunjuk] = useState(false);
	const [sinkron, setSinkron] = useState(null);
	const tahunSinkronRef = useRef(null);

	const muat = useCallback(async (t) => {
		setMemuat(true);
		setGalat(null);
		try {
			const res = await api.get('/sipd/ringkasan', { params: t ? { tahun: t } : {} });
			const d = res.data?.data || {};
			setRows(d.data || []);
			setTahunOpsi([...new Set([...(d.tahun_tersedia || []), tahunIni])].sort((a, b) => b - a));
			setTahun((lama) => lama ?? d.data?.[0]?.tahun ?? d.tahun_tersedia?.[0] ?? tahunIni);
		} catch (e) {
			setGalat(e.response?.data?.message || 'Gagal memuat data RKA SIPD');
		} finally {
			setMemuat(false);
		}
	}, [tahunIni]);

	useEffect(() => { muat(tahun); }, [muat, tahun]);

	// Pemetaan hanya dimuat saat mode atur dibuka.
	const muatPeta = useCallback(async () => {
		try {
			const res = await api.get('/sipd/peta');
			setPeta(Object.fromEntries((res.data?.data || []).map((p) => [p.kode, p.bidang_id])));
		} catch {
			showAlert({ icon: 'error', title: 'Gagal', text: 'Gagal memuat pemetaan bidang' });
		}
	}, []);
	useEffect(() => { if (atur) muatPeta(); }, [atur, muatPeta]);

	const simpanPeta = async (kode, nilai) => {
		try {
			await api.put('/sipd/peta', { kode, bidang_id: nilai === '' ? null : Number(nilai) });
			showAlert({ icon: 'success', title: 'Tersimpan', text: 'Pemetaan bidang diperbarui', timer: 1500 });
			await Promise.all([muatPeta(), muat(tahun)]);
		} catch (e) {
			showAlert({ icon: 'error', title: 'Gagal', text: e.response?.data?.message || 'Gagal menyimpan pemetaan' });
		}
	};

	// Kontrak dengan ekstensi: abaikan pesan yang bukan dari ekstensi di jendela ini.
	useEffect(() => {
		const timer = setTimeout(() => setEkstensiAda((v) => v ?? false), 1500);
		const onPesan = (event) => {
			if (event.source !== window || event.data?.sumber !== SUMBER) return;
			const m = event.data;
			if (m.jenis === 'SIAP') { setEkstensiAda(true); return; }
			if (m.jenis === 'DITERIMA') setSinkron({ fase: 'menghubungi' });
			else if (m.jenis === 'PROGRES') setSinkron({ fase: 'progres', selesai: m.selesai, total: m.total, nama: m.nama });
			else if (m.jenis === 'SELESAI') {
				setSinkron({ fase: 'selesai', hasil: m });
				muat(tahunSinkronRef.current);
			} else if (m.jenis === 'GALAT') setSinkron({ fase: 'galat', pesan: m.pesan });
		};
		window.addEventListener('message', onPesan);
		window.postMessage({ sumber: 'dpmd-superapp', jenis: 'PING' }, window.location.origin);
		return () => { clearTimeout(timer); window.removeEventListener('message', onPesan); };
	}, [muat]);

	const sinkronBerjalan = sinkron && (sinkron.fase === 'menghubungi' || sinkron.fase === 'progres');

	const mulaiSinkron = () => {
		if (!ekstensiAda) { setPetunjuk(true); return; }
		tahunSinkronRef.current = tahun;
		setSinkron({ fase: 'menghubungi' });
		window.postMessage({
			sumber: 'dpmd-superapp',
			jenis: 'SIPD_SINKRON',
			tahun,
			token: ambilToken(),
			apiBase: new URL(api.defaults.baseURL, window.location.origin).href,
		}, window.location.origin);
	};

	const tersaring = useMemo(() => {
		const q = cari.trim().toLowerCase();
		return rows.filter((r) => {
			if (bidang === 'belum' ? r.bidang_id != null : bidang !== 'semua' && r.bidang_id !== Number(bidang)) return false;
			return !q || `${r.kode_sub_giat} ${r.nama_sub_giat}`.toLowerCase().includes(q);
		});
	}, [rows, bidang, cari]);

	// program -> kegiatan -> baris
	const grup = useMemo(() => {
		const prog = new Map();
		tersaring.forEach((r) => {
			if (!prog.has(r.kode_program)) prog.set(r.kode_program, { nama: r.nama_program, giat: new Map(), rows: [] });
			const p = prog.get(r.kode_program);
			p.rows.push(r);
			if (!p.giat.has(r.kode_giat)) p.giat.set(r.kode_giat, { nama: r.nama_giat, rows: [] });
			p.giat.get(r.kode_giat).rows.push(r);
		});
		return [...prog.entries()];
	}, [tersaring]);

	const pagu = jumlah(tersaring, 'pagu');
	const paguSebelum = jumlah(tersaring, 'pagu_sebelum');
	const tidakCocok = tersaring.filter((r) => r.rka_cocok === 0).length;
	const tanpaRinci = tersaring.filter((r) => r.jumlah_rinci === 0).length;
	const terakhir = rows.reduce((t, r) => (r.disinkron_at && r.disinkron_at > t ? r.disinkron_at : t), '');

	const statusRinci = (r) => {
		if (r.jumlah_rinci === 0) return <span className="text-xs text-slate-400">belum ditarik</span>;
		if (r.rka_cocok === 0) return <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600"><AlertTriangle className="h-3.5 w-3.5" />tidak cocok</span>;
		return <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" />cocok</span>;
	};

	const pilihBidang = (kode, kosong) => (
		<select
			value={peta[kode] ?? ''}
			onChange={(e) => simpanPeta(kode, e.target.value)}
			onClick={(e) => e.stopPropagation()}
			className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
		>
			<option value="">{kosong}</option>
			{BIDANG.map((b) => <option key={b.id} value={b.id}>{b.nama}</option>)}
		</select>
	);

	return (
		<div className="min-h-screen bg-slate-50 p-4 pt-20 sm:p-6 lg:p-8 lg:pt-8">
			<div className={`mx-auto ${LEBAR_CORE} space-y-5`}>
				<div className="flex flex-wrap items-start justify-between gap-4">
					<div className="flex items-start gap-4">
						<div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
							<ClipboardList className="h-6 w-6" />
						</div>
						<div>
							<h1 className="text-2xl font-bold tracking-tight text-slate-900">RKA SIPD</h1>
							<p className="mt-1 text-sm text-slate-500">Rencana Kerja dan Anggaran dari SIPD Penganggaran</p>
						</div>
					</div>
					<div className="flex flex-wrap items-center gap-2.5">
						<select value={tahun ?? ''} onChange={(e) => setTahun(Number(e.target.value))} className={selectCls} aria-label="Tahun">
							{tahunOpsi.map((t) => <option key={t} value={t}>{t}</option>)}
						</select>
						<select value={bidang} onChange={(e) => setBidang(e.target.value)} className={selectCls} aria-label="Bidang">
							<option value="semua">Semua bidang</option>
							{BIDANG.map((b) => <option key={b.id} value={b.id}>{b.nama}</option>)}
							<option value="belum">Belum dipetakan</option>
						</select>
						<div className="relative">
							<Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
							<input
								value={cari}
								onChange={(e) => setCari(e.target.value)}
								placeholder="Cari kode / nama sub kegiatan"
								className="w-64 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-slate-900 focus:outline-none"
							/>
						</div>
						{bisaAtur && (
							<button
								onClick={() => setAtur((v) => !v)}
								className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold ${atur ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
							>
								<Settings2 className="h-4 w-4" /> Atur bidang
							</button>
						)}
						<button
							onClick={mulaiSinkron}
							disabled={sinkronBerjalan}
							className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
						>
							<RefreshCw className={`h-4 w-4 ${sinkronBerjalan ? 'animate-spin' : ''}`} /> Sinkron dari SIPD
						</button>
					</div>
				</div>

				<div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
					<StatTile icon={Wallet} label="Pagu" value={rupiah(pagu)} />
					<StatTile icon={History} label="Pagu sebelum perubahan" value={rupiah(paguSebelum)} accent="#64748b" />
					<StatTile icon={TrendingUp} label="Selisih" value={selisihRp(pagu - paguSebelum)} accent={pagu >= paguSebelum ? '#0ca30c' : '#e34948'} />
					<StatTile icon={Layers} label="Sub kegiatan" value={tersaring.length} accent="#4a3aa7" />
				</div>

				{(tidakCocok > 0 || tanpaRinci > 0) && (
					<div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
						{tidakCocok > 0 && <p className="flex items-center gap-2"><AlertTriangle className="h-4 w-4" />{tidakCocok} sub kegiatan: rincian tidak sama dengan total — cek di SIPD</p>}
						{tanpaRinci > 0 && <p className="flex items-center gap-2"><AlertTriangle className="h-4 w-4" />{tanpaRinci} sub kegiatan belum punya rincian</p>}
					</div>
				)}

				{memuat ? (
					<PanelMemuat pesan="Memuat data RKA…" />
				) : galat ? (
					<p className="py-16 text-center text-sm text-rose-600">{galat}</p>
				) : grup.length === 0 ? (
					<div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500">
						Tidak ada data. Gunakan tombol "Sinkron dari SIPD" untuk menarik RKA tahun {tahun}.
					</div>
				) : (
					grup.map(([kodeProg, p]) => (
						<div key={kodeProg} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
							<div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-5 py-3 text-white">
								<p className="text-sm font-bold">{kodeProg} {p.nama}</p>
								<div className="flex items-center gap-3">
									{atur && pilihBidang(kodeProg, 'Belum dipetakan')}
									<p className="text-sm font-bold tabular-nums">{rupiah(jumlah(p.rows, 'pagu'))}</p>
								</div>
							</div>
							{[...p.giat.entries()].map(([kodeGiat, g]) => (
								<div key={kodeGiat}>
									<p className="bg-slate-50 px-5 py-2 text-xs font-bold text-slate-600">{kodeGiat} {g.nama}</p>
									<div className="divide-y divide-slate-100">
										{g.rows.map((r) => (
											<div
												key={r.id_sub_bl}
												onClick={() => setRincian(r)}
												className="grid cursor-pointer grid-cols-12 items-center gap-3 px-5 py-3 text-sm hover:bg-slate-50"
											>
												<div className="col-span-12 lg:col-span-5">
													<p className="text-[11px] font-semibold text-slate-400">{r.kode_sub_giat}</p>
													<p className="font-medium text-slate-800">{r.nama_sub_giat}</p>
												</div>
												<p className="col-span-4 text-right tabular-nums text-slate-500 lg:col-span-2">{rupiah(r.pagu_sebelum)}</p>
												<p className="col-span-4 text-right font-semibold tabular-nums text-slate-900 lg:col-span-2">{rupiah(r.pagu)}</p>
												<p className={`col-span-4 text-right text-xs font-semibold tabular-nums lg:col-span-1 ${warnaSelisih(Number(r.pagu) - Number(r.pagu_sebelum))}`}>
													{selisihRp(Number(r.pagu) - Number(r.pagu_sebelum))}
												</p>
												<div className="col-span-12 flex flex-wrap items-center gap-2 lg:col-span-2 lg:justify-end">
													{atur ? pilihBidang(r.kode_sub_giat, 'ikut program') : (
														<span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
															{r.bidang_id ? namaBidang(r.bidang_id) : 'Belum dipetakan'}
															{r.sumber_bidang === 'master_anggaran' && <span className="ml-1 font-normal text-slate-400">dari Anggaran Bidang</span>}
														</span>
													)}
													{statusRinci(r)}
												</div>
											</div>
										))}
									</div>
								</div>
							))}
						</div>
					))
				)}

				{terakhir && <p className="text-xs text-slate-400">Terakhir disinkron {new Date(terakhir).toLocaleString('id-ID')}</p>}
			</div>

			{rincian && <PanelRincian baris={rincian} tahun={tahun} onTutup={() => setRincian(null)} />}
			{petunjuk && <PanelPetunjuk onTutup={() => setPetunjuk(false)} />}
			{sinkron && <PanelProgres s={sinkron} onTutup={() => setSinkron(null)} />}
		</div>
	);
};

export default SipdRkaPage;
