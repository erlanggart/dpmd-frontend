import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronLeft, ChevronRight, Loader2, Search, X } from 'lucide-react';
import api from '../../../api';
import BarCapaian from '../../../components/kelembagaan/capaian/BarCapaian';
import { persen } from '../../../components/kelembagaan/capaian/warnaLembaga';
import TombolEkspor from '../../../components/shared/TombolEkspor';

const HIJAU = '#16a34a';
const KUNING = '#eab308';
const MERAH = '#e11d48';
const BASE = '/pemdes/aparatur-desa';

const JENIS = [
	{ key: 'perangkat', label: 'Perangkat Desa' },
	{ key: 'staf', label: 'Staf Desa' },
	{ key: 'bpd', label: 'BPD' },
];

const SUB_TABS = [
	{ key: 'jenis', label: 'Per Jenis' },
	{ key: 'kecamatan', label: 'Per Kecamatan' },
	{ key: 'desa', label: 'Per Desa' },
	{ key: 'tren', label: 'Tren Harian' },
	{ key: 'aktivitas', label: 'Aktivitas Verifikator' },
];

const fmt = (n) => (n || 0).toLocaleString('id-ID');
const pilihan = 'border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white';

const formatWaktu = (ms) =>
	ms
		? new Date(ms).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
		: '-';

const formatTanggal = (iso) =>
	new Date(`${iso}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

const Kartu = ({ label, nilai, keterangan, kelas = 'text-slate-900' }) => (
	<div className="bg-white rounded-xl border border-slate-200 p-4">
		<div className="text-xs font-medium text-slate-500">{label}</div>
		<div className={`text-2xl font-bold mt-1 ${kelas}`}>{nilai}</div>
		{keterangan && <div className="text-xs text-slate-400 mt-0.5">{keterangan}</div>}
	</div>
);

const Memuat = ({ teks }) => (
	<div className="flex items-center justify-center gap-2 text-slate-500 py-10">
		<Loader2 className="h-5 w-5 animate-spin" />
		<span className="text-sm">{teks}</span>
	</div>
);

const Kotak = ({ judul, deskripsi, aksi, children }) => (
	<div className="bg-white rounded-xl border border-slate-200 p-5">
		<div className="flex flex-wrap items-start justify-between gap-3 mb-4">
			<div>
				<h3 className="text-lg font-bold text-slate-900">{judul}</h3>
				{deskripsi && <p className="text-sm text-slate-500">{deskripsi}</p>}
			</div>
			{aksi && <div className="flex flex-wrap items-center gap-2">{aksi}</div>}
		</div>
		{children}
	</div>
);

const Th = ({ children, kiri }) => (
	<th className={`font-medium py-2 px-2 ${kiri ? 'text-left' : 'text-right'}`}>{children}</th>
);

const Capaian = ({ verified, total, warna = HIJAU }) => {
	const p = persen(verified, total);
	return (
		<div className="flex items-center gap-2 min-w-[140px]">
			<BarCapaian persen={p} warna={warna} />
			<span className="w-10 text-right text-xs font-semibold" style={{ color: warna }}>
				{p}%
			</span>
		</div>
	);
};

const Rentang = ({ pilihanHari, nilai, onChange }) => (
	<div className="inline-flex rounded-lg border border-slate-200 p-0.5">
		{pilihanHari.map((r) => (
			<button
				key={r.hari}
				type="button"
				onClick={() => onChange(r.hari)}
				aria-pressed={nilai === r.hari}
				className={`px-3 py-1 text-sm rounded-md font-medium transition-colors ${
					nilai === r.hari ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-50'
				}`}
			>
				{r.label}
			</button>
		))}
	</div>
);

const tuntas = (d) => d.total > 0 && d.terverifikasi === d.total;

/* ---------- Per Jenis ---------- */
const PerJenis = ({ data, jenis }) => {
	const baris = JENIS.map(({ key, label }) => {
		const t = data.per_jenis?.[key] || { total: 0, terverifikasi: 0, ditolak: 0, belum: 0 };
		let punya = 0;
		let selesai = 0;
		data.desa.forEach((d) => {
			const x = d.per_jenis?.[key];
			if (x?.total > 0) {
				punya++;
				if (x.terverifikasi === x.total) selesai++;
			}
		});
		return { key, label, ...t, punya, selesai, persen: persen(t.terverifikasi, t.total) };
	});
	const jml = (f) => baris.reduce((a, b) => a + (b[f] || 0), 0);
	const total = { total: jml('total'), terverifikasi: jml('terverifikasi'), belum: jml('belum'), ditolak: jml('ditolak') };
	const desaTotal = data.desa.filter((d) => JENIS.some((j) => d.per_jenis?.[j.key]?.total > 0));
	const desaTuntas = desaTotal.filter((d) => JENIS.every((j) => !d.per_jenis[j.key]?.total || d.per_jenis[j.key].terverifikasi === d.per_jenis[j.key].total));

	const kolom = [
		{ label: 'Jenis', nilai: (b) => b.label },
		{ label: 'Total', nilai: (b) => b.total },
		{ label: 'Terverifikasi', nilai: (b) => b.terverifikasi },
		{ label: 'Belum', nilai: (b) => b.belum },
		{ label: 'Ditolak', nilai: (b) => b.ditolak },
		{ label: 'Capaian (%)', nilai: (b) => b.persen },
		{ label: 'Desa Tuntas', nilai: (b) => b.selesai },
		{ label: 'Desa Ada Data', nilai: (b) => b.punya },
	];

	return (
		<Kotak
			judul="Capaian Verifikasi per Jenis"
			deskripsi="Status verifikasi perangkat desa, staf desa, dan BPD"
			aksi={
				<TombolEkspor kolom={kolom} baris={baris} namaBerkas="capaian-aparatur-per-jenis" judul="Capaian Verifikasi Aparatur per Jenis" subjudul={`Total ${fmt(total.total)} aparatur aktif`} keterangan={false} />
			}
		>
			<div className="overflow-x-auto">
				<table className="w-full text-sm">
					<thead>
						<tr className="text-xs text-slate-500 border-b border-slate-200">
							<Th kiri>Jenis</Th>
							<Th>Total</Th>
							<Th>Terverifikasi</Th>
							<Th>Belum</Th>
							<Th>Ditolak</Th>
							<Th kiri>Capaian</Th>
							<Th>Desa tuntas</Th>
						</tr>
					</thead>
					<tbody className="divide-y divide-slate-100">
						{baris.map((b) => (
							<tr key={b.key} className={b.key === jenis ? 'bg-slate-50' : ''}>
								<td className="py-3 px-2 font-medium text-slate-800">
									{b.label}
									{b.key === jenis && <span className="ml-2 text-xs font-normal text-slate-400">halaman ini</span>}
								</td>
								<td className="py-3 px-2 text-right">{fmt(b.total)}</td>
								<td className="py-3 px-2 text-right font-semibold text-green-700">{fmt(b.terverifikasi)}</td>
								<td className="py-3 px-2 text-right text-amber-700">{fmt(b.belum)}</td>
								<td className="py-3 px-2 text-right text-red-600">{fmt(b.ditolak)}</td>
								<td className="py-3 px-2">
									<Capaian verified={b.terverifikasi} total={b.total} />
								</td>
								<td className="py-3 px-2 text-right text-slate-700">{b.selesai} / {b.punya}</td>
							</tr>
						))}
						<tr className="border-t-2 border-slate-200 font-bold text-slate-900">
							<td className="py-3 px-2">Total</td>
							<td className="py-3 px-2 text-right">{fmt(total.total)}</td>
							<td className="py-3 px-2 text-right text-green-700">{fmt(total.terverifikasi)}</td>
							<td className="py-3 px-2 text-right text-amber-700">{fmt(total.belum)}</td>
							<td className="py-3 px-2 text-right text-red-600">{fmt(total.ditolak)}</td>
							<td className="py-3 px-2">
								<Capaian verified={total.terverifikasi} total={total.total} warna="#334155" />
							</td>
							<td className="py-3 px-2 text-right">{desaTuntas.length} / {desaTotal.length}</td>
						</tr>
					</tbody>
				</table>
			</div>
			<p className="text-xs text-slate-400 mt-3">
				Desa tuntas = desa yang punya aparatur jenis tersebut dan semuanya sudah terverifikasi. Baris Total menghitung desa yang tuntas di ketiga jenis.
			</p>
		</Kotak>
	);
};

/* ---------- Per Kecamatan ---------- */
const PerKecamatan = ({ data, onBuka }) => {
	const rows = useMemo(() => {
		const map = new Map();
		data.desa.forEach((d) => {
			const id = d.kecamatan_id || '-';
			let k = map.get(id);
			if (!k) {
				k = { id, nama: d.kecamatan || '(tanpa kecamatan)', total: 0, terverifikasi: 0, belum: 0, ditolak: 0, desa: 0, punya: 0, tuntas: 0 };
				map.set(id, k);
			}
			k.desa++;
			k.total += d.total;
			k.terverifikasi += d.terverifikasi;
			k.belum += d.belum;
			k.ditolak += d.ditolak;
			if (d.total > 0) {
				k.punya++;
				if (tuntas(d)) k.tuntas++;
			}
		});
		return [...map.values()].sort(
			(a, b) => persen(b.terverifikasi, b.total) - persen(a.terverifikasi, a.total) || a.nama.localeCompare(b.nama)
		);
	}, [data]);

	const kolom = [
		{ label: 'Kecamatan', nilai: (k) => k.nama },
		{ label: 'Total', nilai: (k) => k.total },
		{ label: 'Terverifikasi', nilai: (k) => k.terverifikasi },
		{ label: 'Belum', nilai: (k) => k.belum },
		{ label: 'Ditolak', nilai: (k) => k.ditolak },
		{ label: 'Capaian (%)', nilai: (k) => (k.total ? persen(k.terverifikasi, k.total) : '') },
		{ label: 'Desa Tuntas', nilai: (k) => k.tuntas },
		{ label: 'Desa Ada Data', nilai: (k) => k.punya },
		{ label: 'Desa Belum Ada Data', nilai: (k) => k.desa - k.punya },
	];

	return (
		<Kotak
			judul="Capaian Verifikasi per Kecamatan"
			deskripsi="Peringkat capaian tiap kecamatan. Klik baris untuk membuka daftar aparaturnya."
			aksi={<TombolEkspor kolom={kolom} baris={rows} namaBerkas="capaian-aparatur-per-kecamatan" judul="Capaian Verifikasi Aparatur per Kecamatan" subjudul={`${rows.length} kecamatan`} keterangan={false} />}
		>
			<div className="overflow-x-auto">
				<table className="w-full text-sm">
					<thead>
						<tr className="text-xs text-slate-500 border-b border-slate-200">
							<Th kiri>Kecamatan</Th>
							<Th>Total</Th>
							<Th>Terverifikasi</Th>
							<Th>Belum</Th>
							<Th>Ditolak</Th>
							<Th kiri>Capaian</Th>
							<Th>Desa tuntas</Th>
							<Th>Belum ada data</Th>
						</tr>
					</thead>
					<tbody className="divide-y divide-slate-100">
						{rows.map((k) => (
							<tr
								key={k.id}
								onClick={() => k.id !== '-' && onBuka({ kecamatan_id: k.id }, `Kecamatan ${k.nama}`)}
								className="cursor-pointer hover:bg-slate-50"
							>
								<td className="py-2.5 px-2 font-medium text-slate-800">{k.nama}</td>
								<td className="py-2.5 px-2 text-right">{fmt(k.total)}</td>
								<td className="py-2.5 px-2 text-right text-green-700">{fmt(k.terverifikasi)}</td>
								<td className="py-2.5 px-2 text-right text-amber-700">{fmt(k.belum)}</td>
								<td className="py-2.5 px-2 text-right text-red-600">{fmt(k.ditolak)}</td>
								<td className="py-2.5 px-2"><Capaian verified={k.terverifikasi} total={k.total} /></td>
								<td className="py-2.5 px-2 text-right">{k.tuntas} / {k.punya}</td>
								<td className="py-2.5 px-2 text-right text-slate-500">{k.desa - k.punya}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</Kotak>
	);
};

/* ---------- Per Desa ---------- */
const KEADAAN = [
	{ value: 'semua', label: 'Semua' },
	{ value: 'tuntas', label: 'Tuntas' },
	{ value: 'belum', label: 'Belum tuntas' },
	{ value: 'ditolak', label: 'Ada yang dikembalikan' },
	{ value: 'kosong', label: 'Belum ada data' },
];

const cocokKeadaan = (d, k) =>
	k === 'semua' ||
	(k === 'tuntas' && tuntas(d)) ||
	(k === 'belum' && d.total > 0 && !tuntas(d)) ||
	(k === 'ditolak' && d.ditolak > 0) ||
	(k === 'kosong' && d.total === 0);

const PerDesa = ({ data, onBuka }) => {
	const [cari, setCari] = useState('');
	const [kecamatan, setKecamatan] = useState('');
	const [keadaan, setKeadaan] = useState('semua');

	const kecamatanList = useMemo(() => {
		const map = new Map();
		data.desa.forEach((d) => d.kecamatan_id && map.set(d.kecamatan_id, d.kecamatan));
		return [...map].sort((a, b) => a[1].localeCompare(b[1]));
	}, [data]);

	const rows = useMemo(() => {
		const q = cari.trim().toLowerCase();
		return data.desa
			.filter((d) => (!q || d.nama.toLowerCase().includes(q)) && (!kecamatan || d.kecamatan_id === kecamatan) && cocokKeadaan(d, keadaan))
			.sort((a, b) => (a.kecamatan || '').localeCompare(b.kecamatan || '') || a.nama.localeCompare(b.nama));
	}, [data, cari, kecamatan, keadaan]);

	const kolom = [
		{ label: 'Desa/Kelurahan', nilai: (d) => d.nama },
		{ label: 'Kecamatan', nilai: (d) => d.kecamatan },
		{ label: 'Total', nilai: (d) => d.total },
		{ label: 'Terverifikasi', nilai: (d) => d.terverifikasi },
		{ label: 'Belum', nilai: (d) => d.belum },
		{ label: 'Ditolak', nilai: (d) => d.ditolak },
		{ label: 'Capaian (%)', nilai: (d) => (d.total ? persen(d.terverifikasi, d.total) : '') },
	];
	const subjudul = [
		kecamatan ? `Kecamatan ${kecamatanList.find(([id]) => id === kecamatan)?.[1] || kecamatan}` : 'Seluruh kecamatan',
		`Keadaan: ${KEADAAN.find((k) => k.value === keadaan)?.label}`,
		cari.trim() && `Pencarian: "${cari.trim()}"`,
	]
		.filter(Boolean)
		.join(' · ');

	return (
		<Kotak
			judul="Capaian Verifikasi per Desa"
			deskripsi={`${fmt(rows.length)} desa/kelurahan. Klik baris untuk membuka daftar aparaturnya.`}
			aksi={<TombolEkspor kolom={kolom} baris={rows} namaBerkas="capaian-aparatur-per-desa" judul="Capaian Verifikasi Aparatur per Desa" subjudul={subjudul} keterangan={false} />}
		>
			<div className="flex flex-wrap gap-2 mb-4">
				<div className="relative">
					<Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
					<input
						value={cari}
						onChange={(e) => setCari(e.target.value)}
						placeholder="Cari nama desa..."
						aria-label="Cari nama desa"
						className={`${pilihan} pl-9`}
					/>
				</div>
				<select value={kecamatan} onChange={(e) => setKecamatan(e.target.value)} aria-label="Kecamatan" className={pilihan}>
					<option value="">Semua kecamatan</option>
					{kecamatanList.map(([id, nama]) => (
						<option key={id} value={id}>{nama}</option>
					))}
				</select>
				<select value={keadaan} onChange={(e) => setKeadaan(e.target.value)} aria-label="Keadaan" className={pilihan}>
					{KEADAAN.map((k) => (
						<option key={k.value} value={k.value}>{k.label}</option>
					))}
				</select>
			</div>
			<div className="overflow-x-auto">
				<table className="w-full text-sm">
					<thead>
						<tr className="text-xs text-slate-500 border-b border-slate-200">
							<Th kiri>Desa</Th>
							<Th kiri>Kecamatan</Th>
							<Th>Total</Th>
							<Th>Terverifikasi</Th>
							<Th>Belum</Th>
							<Th>Ditolak</Th>
							<Th kiri>Capaian</Th>
						</tr>
					</thead>
					<tbody className="divide-y divide-slate-100">
						{rows.map((d) => (
							<tr
								key={d.id}
								onClick={() => d.total > 0 && onBuka({ desa_id: d.id }, `Desa ${d.nama}`)}
								className={d.total > 0 ? 'cursor-pointer hover:bg-slate-50' : 'text-slate-400'}
							>
								<td className="py-2 px-2 font-medium">{d.nama}</td>
								<td className="py-2 px-2">{d.kecamatan}</td>
								<td className="py-2 px-2 text-right">{fmt(d.total)}</td>
								<td className="py-2 px-2 text-right text-green-700">{fmt(d.terverifikasi)}</td>
								<td className="py-2 px-2 text-right text-amber-700">{fmt(d.belum)}</td>
								<td className="py-2 px-2 text-right text-red-600">{fmt(d.ditolak)}</td>
								<td className="py-2 px-2">
									{d.total > 0 ? <Capaian verified={d.terverifikasi} total={d.total} /> : <span className="text-xs">belum ada data</span>}
								</td>
							</tr>
						))}
						{rows.length === 0 && (
							<tr><td colSpan={7} className="py-6 text-center text-slate-500">Tidak ada desa yang cocok.</td></tr>
						)}
					</tbody>
				</table>
			</div>
		</Kotak>
	);
};

/* ---------- Tren Harian ---------- */
const Statistik = ({ label, nilai }) => (
	<div className="rounded-lg bg-slate-50 px-4 py-3">
		<div className="text-xs text-slate-500">{label}</div>
		<div className="text-lg font-bold text-slate-900">{nilai}</div>
	</div>
);

const Tren = ({ jenis }) => {
	const [hari, setHari] = useState(30);
	const [data, setData] = useState(null);
	const [error, setError] = useState(null);

	useEffect(() => {
		let batal = false;
		setData(null);
		setError(null);
		api
			.get(`${BASE}/capaian/tren`, { params: { hari, ...(jenis ? { jenis } : {}) } })
			.then((res) => !batal && setData(res.data.data))
			.catch((err) => !batal && setError(err.response?.data?.message || 'Gagal memuat tren verifikasi'));
		return () => {
			batal = true;
		};
	}, [hari, jenis]);

	const baris = useMemo(
		() =>
			data
				? data.tanggal.map((tgl, i) => ({
						tanggal: tgl,
						label: formatTanggal(tgl),
						terverifikasi: data.terverifikasi[i] || 0,
						ditolak: data.ditolak[i] || 0,
						total: (data.terverifikasi[i] || 0) + (data.ditolak[i] || 0),
					}))
				: [],
		[data]
	);
	const totalPeriode = baris.reduce((a, b) => a + b.total, 0);
	const puncak = baris.reduce((m, b) => (b.total > (m?.total || 0) ? b : m), null);
	const hariIni = baris[baris.length - 1]?.total || 0;

	const kolom = [
		{ label: 'Tanggal', nilai: (b) => b.tanggal },
		{ label: 'Terverifikasi', nilai: (b) => b.terverifikasi },
		{ label: 'Dikembalikan', nilai: (b) => b.ditolak },
		{ label: 'Total', nilai: (b) => b.total },
	];

	return (
		<Kotak
			judul="Tren Verifikasi Harian"
			deskripsi="Jumlah aparatur yang diputuskan verifikasinya per hari"
			aksi={
				<>
					<Rentang pilihanHari={[7, 30, 90].map((h) => ({ hari: h, label: `${h} hari` }))} nilai={hari} onChange={setHari} />
					<TombolEkspor kolom={kolom} baris={baris} namaBerkas={`tren-verifikasi-aparatur-${hari}-hari`} judul="Tren Verifikasi Aparatur Harian" subjudul={`${hari} hari terakhir · ${totalPeriode} keputusan`} keterangan={false} />
				</>
			}
		>
			{error ? (
				<p className="text-sm text-red-600 text-center py-6">{error}</p>
			) : !data ? (
				<Memuat teks="Memuat tren verifikasi..." />
			) : (
				<>
					<div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
						<Statistik label={`Total ${hari} hari`} nilai={fmt(totalPeriode)} />
						<Statistik label="Hari ini" nilai={fmt(hariIni)} />
						<Statistik label="Puncak" nilai={puncak ? `${fmt(puncak.total)} (${puncak.label})` : '-'} />
					</div>
					<div className="h-80">
						<ResponsiveContainer width="100%" height="100%">
							<BarChart data={baris}>
								<CartesianGrid strokeDasharray="3 3" vertical={false} />
								<XAxis dataKey="label" interval="preserveStartEnd" minTickGap={16} tick={{ fontSize: 11 }} />
								<YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
								<Tooltip />
								<Legend />
								<Bar dataKey="terverifikasi" name="Terverifikasi" stackId="a" fill={HIJAU} />
								<Bar dataKey="ditolak" name="Dikembalikan" stackId="a" fill={MERAH} />
							</BarChart>
						</ResponsiveContainer>
					</div>
				</>
			)}
		</Kotak>
	);
};

/* ---------- Aktivitas Verifikator ---------- */
const RENTANG_AKTIVITAS = [
	{ hari: 7, label: '7 hari' },
	{ hari: 30, label: '30 hari' },
	{ hari: 90, label: '90 hari' },
	{ hari: 0, label: 'Semua' },
];
const LIMIT = 20;
const AKSI = {
	terverifikasi: { label: 'Terverifikasi', kelas: 'bg-green-50 text-green-700' },
	ditolak: { label: 'Dikembalikan', kelas: 'bg-red-50 text-red-700' },
	verifikasi_dibatalkan: { label: 'Dibatalkan', kelas: 'bg-slate-100 text-slate-600' },
};

const Aktivitas = ({ jenis, detailBasePath }) => {
	const [hari, setHari] = useState(30);
	const [olehId, setOlehId] = useState(null);
	const [page, setPage] = useState(1);
	const [data, setData] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(null);

	useEffect(() => {
		let batal = false;
		setLoading(true);
		setError(null);
		api
			.get(`${BASE}/capaian/aktivitas`, {
				params: { hari, page, limit: LIMIT, ...(jenis ? { jenis } : {}), ...(olehId ? { oleh_id: olehId } : {}) },
			})
			.then((res) => !batal && setData(res.data.data))
			.catch((err) => !batal && setError(err.response?.data?.message || 'Gagal memuat aktivitas verifikator'))
			.finally(() => !batal && setLoading(false));
		return () => {
			batal = true;
		};
	}, [hari, olehId, page, jenis]);

	const gantiRentang = (h) => {
		setHari(h);
		setPage(1);
	};
	const pilihVerifikator = (id) => {
		setOlehId((cur) => (cur === id ? null : id));
		setPage(1);
	};

	const verifikator = data?.verifikator || [];
	const riwayat = data?.riwayat || [];
	const totalHalaman = data ? Math.max(1, Math.ceil(data.pagination.total / LIMIT)) : 1;
	const namaTerpilih = verifikator.find((v) => v.oleh_id === olehId)?.nama;
	const subjudulRentang = hari === 0 ? 'Seluruh waktu' : `${hari} hari terakhir`;

	const kolom = [
		{ label: 'Verifikator', nilai: (v) => v.nama || 'Tanpa nama' },
		{ label: 'Peran', nilai: (v) => v.peran },
		{ label: 'Total Tindakan', nilai: (v) => v.total },
		{ label: 'Terverifikasi', nilai: (v) => v.terverifikasi },
		{ label: 'Dikembalikan', nilai: (v) => v.ditolak },
		{ label: 'Dibatalkan', nilai: (v) => v.dibatalkan },
		{ label: 'Hari Aktif', nilai: (v) => v.hari_aktif },
		{ label: 'Terakhir', nilai: (v) => formatWaktu(v.terakhir) },
	];

	return (
		<div className="space-y-6">
			<Kotak
				judul="Aktivitas Verifikator"
				deskripsi="Seluruh keputusan verifikasi aparatur. Klik baris untuk menyaring riwayat verifikator tersebut."
				aksi={
					<>
						<Rentang pilihanHari={RENTANG_AKTIVITAS} nilai={hari} onChange={gantiRentang} />
						<TombolEkspor kolom={kolom} baris={verifikator} namaBerkas="rekap-verifikator-aparatur" judul="Rekap Aktivitas Verifikator Aparatur" subjudul={subjudulRentang} keterangan={false} />
					</>
				}
			>
				{error ? (
					<p className="text-sm text-red-600 text-center py-6">{error}</p>
				) : !data ? (
					<Memuat teks="Memuat aktivitas..." />
				) : verifikator.length === 0 ? (
					<p className="text-sm text-slate-500 text-center py-6">Belum ada aktivitas verifikasi pada rentang ini.</p>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full text-sm">
							<thead>
								<tr className="text-xs text-slate-500 border-b border-slate-200">
									<Th kiri>Verifikator</Th>
									<Th>Total</Th>
									<Th>Terverifikasi</Th>
									<Th>Dikembalikan</Th>
									<Th>Dibatalkan</Th>
									<Th>Hari aktif</Th>
									<Th>Terakhir</Th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100">
								{verifikator.map((v) => (
									<tr
										key={v.oleh_id}
										onClick={() => pilihVerifikator(v.oleh_id)}
										className={`cursor-pointer transition-colors ${olehId === v.oleh_id ? 'bg-indigo-50' : 'hover:bg-slate-50'}`}
									>
										<td className="py-2.5 px-2">
											<div className="font-medium text-slate-800">{v.nama || 'Tanpa nama'}</div>
											<div className="text-xs text-slate-400">{v.peran}</div>
										</td>
										<td className="py-2.5 px-2 text-right font-bold text-slate-900">{v.total}</td>
										<td className="py-2.5 px-2 text-right text-green-700">{v.terverifikasi}</td>
										<td className="py-2.5 px-2 text-right text-red-600">{v.ditolak}</td>
										<td className="py-2.5 px-2 text-right text-slate-500">{v.dibatalkan}</td>
										<td className="py-2.5 px-2 text-right">{v.hari_aktif}</td>
										<td className="py-2.5 px-2 text-right text-xs text-slate-500 whitespace-nowrap">{formatWaktu(v.terakhir)}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</Kotak>

			<Kotak
				judul={`Riwayat Verifikasi${data ? ` (${fmt(data.pagination.total)} aktivitas)` : ''}`}
				aksi={
					olehId && (
						<button
							type="button"
							onClick={() => pilihVerifikator(olehId)}
							className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-full"
						>
							{namaTerpilih || 'Verifikator'}
							<X className="w-3.5 h-3.5" />
						</button>
					)
				}
			>
				<div className={`overflow-x-auto ${loading ? 'opacity-50' : ''}`}>
					<table className="w-full text-sm">
						<thead>
							<tr className="text-xs text-slate-500 border-b border-slate-200">
								<Th kiri>Waktu</Th>
								<Th kiri>Verifikator</Th>
								<Th kiri>Aparatur</Th>
								<Th kiri>Jabatan</Th>
								<Th kiri>Desa / Kecamatan</Th>
								<Th kiri>Aksi</Th>
								<Th kiri>Keterangan</Th>
							</tr>
						</thead>
						<tbody className="divide-y divide-slate-100">
							{riwayat.map((r) => {
								const a = AKSI[r.aksi] || { label: r.aksi, kelas: 'bg-slate-100 text-slate-600' };
								return (
									<tr key={r.id}>
										<td className="py-2.5 px-2 text-xs text-slate-500 whitespace-nowrap">{formatWaktu(r.waktu)}</td>
										<td className="py-2.5 px-2">{r.oleh_nama}</td>
										<td className="py-2.5 px-2 font-medium">
											{r.nama_lengkap ? (
												<Link to={`${detailBasePath}/${r.aparatur_id}`} className="text-indigo-600 hover:underline">
													{r.nama_lengkap}
												</Link>
											) : (
												<span className="text-slate-400">(data terhapus)</span>
											)}
										</td>
										<td className="py-2.5 px-2">{r.jabatan || '-'}</td>
										<td className="py-2.5 px-2 text-xs text-slate-600">
											{r.desa || '-'}
											{r.kecamatan && `, Kec. ${r.kecamatan}`}
										</td>
										<td className="py-2.5 px-2">
											<span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${a.kelas}`}>{a.label}</span>
										</td>
										<td className="py-2.5 px-2 max-w-[220px] truncate text-slate-600" title={r.keterangan || ''}>
											{r.keterangan || '-'}
										</td>
									</tr>
								);
							})}
							{riwayat.length === 0 && !loading && (
								<tr><td colSpan={7} className="py-6 text-center text-slate-500">Tidak ada riwayat.</td></tr>
							)}
						</tbody>
					</table>
				</div>
				{totalHalaman > 1 && (
					<div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100">
						<button
							type="button"
							disabled={page <= 1 || loading}
							onClick={() => setPage((p) => p - 1)}
							className="flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
						>
							<ChevronLeft className="w-4 h-4" /> Sebelumnya
						</button>
						<span className="text-sm text-slate-500">Halaman {page} dari {totalHalaman}</span>
						<button
							type="button"
							disabled={page >= totalHalaman || loading}
							onClick={() => setPage((p) => p + 1)}
							className="flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
						>
							Berikutnya <ChevronRight className="w-4 h-4" />
						</button>
					</div>
				)}
			</Kotak>
		</div>
	);
};

/* ---------- Induk ---------- */
const CapaianVerifikasiAparatur = ({ jenis, detailBasePath, onBuka }) => {
	const [tab, setTab] = useState('jenis');
	const [data, setData] = useState(null);
	const [error, setError] = useState(null);

	useEffect(() => {
		let batal = false;
		setData(null);
		setError(null);
		api
			.get(`${BASE}/capaian`, { params: jenis ? { jenis } : {} })
			.then((res) => !batal && setData(res.data.data))
			.catch((err) => !batal && setError(err.response?.data?.message || 'Gagal memuat capaian verifikasi'));
		return () => {
			batal = true;
		};
	}, [jenis]);

	const ringkas = useMemo(() => {
		if (!data) return null;
		const t = data.desa.reduce(
			(a, d) => {
				a.total += d.total;
				a.terverifikasi += d.terverifikasi;
				a.belum += d.belum;
				a.ditolak += d.ditolak;
				if (d.total > 0) {
					a.punya++;
					if (tuntas(d)) a.tuntas++;
				}
				return a;
			},
			{ total: 0, terverifikasi: 0, belum: 0, ditolak: 0, punya: 0, tuntas: 0 }
		);
		return t;
	}, [data]);

	return (
		<div className="space-y-5">
			{error ? (
				<div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center text-sm text-red-600">{error}</div>
			) : !data ? (
				<div className="bg-white rounded-xl border border-slate-200"><Memuat teks="Memuat capaian verifikasi..." /></div>
			) : (
				<div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
					<Kartu label="Total Aparatur" nilai={fmt(ringkas.total)} />
					<Kartu label="Terverifikasi" nilai={fmt(ringkas.terverifikasi)} keterangan={`${persen(ringkas.terverifikasi, ringkas.total)}% dari total`} kelas="text-green-700" />
					<Kartu label="Belum Diverifikasi" nilai={fmt(ringkas.belum)} kelas="text-amber-700" />
					<Kartu label="Dikembalikan ke Desa" nilai={fmt(ringkas.ditolak)} kelas="text-red-600" />
					<Kartu label="Desa Tuntas" nilai={fmt(ringkas.tuntas)} keterangan={`dari ${fmt(ringkas.punya)} desa yang punya data`} kelas="text-indigo-700" />
				</div>
			)}

			<div role="tablist" className="flex gap-1 overflow-x-auto bg-white rounded-xl border border-slate-200 p-1">
				{SUB_TABS.map(({ key, label }) => (
					<button
						key={key}
						type="button"
						role="tab"
						aria-selected={tab === key}
						onClick={() => setTab(key)}
						className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
							tab === key ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
						}`}
					>
						{label}
					</button>
				))}
			</div>

			{(tab === 'tren' || tab === 'aktivitas' || data) && (
				<>
					{tab === 'jenis' && data && <PerJenis data={data} jenis={jenis} />}
					{tab === 'kecamatan' && data && <PerKecamatan data={data} onBuka={onBuka} />}
					{tab === 'desa' && data && <PerDesa data={data} onBuka={onBuka} />}
					{tab === 'tren' && <Tren jenis={jenis} />}
					{tab === 'aktivitas' && <Aktivitas jenis={jenis} detailBasePath={detailBasePath} />}
				</>
			)}

			<p className="text-xs text-slate-400">
				Hanya aparatur berstatus Aktif. Tren dihitung dari waktu keputusan terakhir; aktivitas dari riwayat keputusan, jadi verifikasi ulang tercatat terpisah.
			</p>
		</div>
	);
};

export default CapaianVerifikasiAparatur;
