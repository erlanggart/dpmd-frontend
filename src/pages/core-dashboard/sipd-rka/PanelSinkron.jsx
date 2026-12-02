// Modal petunjuk pemasangan ekstensi dan modal progres sinkron SIPD.
import React from 'react';
import { Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';

const Kerangka = ({ judul, children }) => (
	<div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4">
		<div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
			<h2 className="mb-4 text-lg font-bold text-slate-900">{judul}</h2>
			{children}
		</div>
	</div>
);

const Tutup = ({ onTutup }) => (
	<div className="mt-5 text-right">
		<button onClick={onTutup} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">
			Tutup
		</button>
	</div>
);

export const PanelPetunjuk = ({ onTutup }) => (
	<Kerangka judul="Ekstensi belum terpasang">
		<p className="mb-3 text-sm text-slate-600">
			Sinkron dari SIPD memakai ekstensi Chrome. Pasang sekali dengan langkah berikut:
		</p>
		<ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
			<li>Buka <code className="rounded bg-slate-100 px-1">chrome://extensions</code></li>
			<li>Aktifkan <b>Developer mode</b></li>
			<li>Klik <b>Load unpacked</b>, lalu pilih folder ekstensi "DPMD Sinkron SIPD" dari tim IT</li>
			<li>Muat ulang halaman ini</li>
		</ol>
		<Tutup onTutup={onTutup} />
	</Kerangka>
);

/** s: { fase: 'menghubungi'|'progres'|'selesai'|'galat', selesai, total, nama, hasil, pesan } */
export const PanelProgres = ({ s, onTutup }) => {
	const berjalan = s.fase === 'menghubungi' || s.fase === 'progres';
	const persen = s.total ? Math.round((s.selesai / s.total) * 100) : 0;
	return (
		<Kerangka judul="Sinkron dari SIPD">
			{s.fase === 'menghubungi' && (
				<p className="flex items-center gap-2 text-sm text-slate-600">
					<Loader2 className="h-4 w-4 animate-spin" /> Menghubungi SIPD…
				</p>
			)}
			{s.fase === 'progres' && (
				<div>
					<div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
						<div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${persen}%` }} />
					</div>
					<p className="mt-2 text-sm font-semibold tabular-nums text-slate-700">{s.selesai} / {s.total} sub kegiatan</p>
					{s.nama && <p className="mt-1 truncate text-xs text-slate-500">{s.nama}</p>}
				</div>
			)}
			{s.fase === 'selesai' && (
				<div className="text-sm text-slate-700">
					<p className="flex items-center gap-2 font-semibold text-emerald-700">
						<CheckCircle2 className="h-5 w-5" /> {s.hasil.jumlah} sub kegiatan tersinkron
					</p>
					{s.hasil.tidakCocok > 0 && (
						<p className="mt-2 text-amber-700">{s.hasil.tidakCocok} sub kegiatan: rincian tidak sama dengan total.</p>
					)}
					{s.hasil.gagal?.length > 0 && (
						<div className="mt-3">
							<p className="font-semibold text-rose-700">{s.hasil.gagal.length} gagal:</p>
							<ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-xs text-slate-600">
								{s.hasil.gagal.map((g) => (
									<li key={g.id_sub_bl}>{g.nama} — {g.pesan}</li>
								))}
							</ul>
						</div>
					)}
				</div>
			)}
			{s.fase === 'galat' && (
				<p className="flex items-start gap-2 text-sm text-rose-700">
					<AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /> {s.pesan}
				</p>
			)}
			{!berjalan && <Tutup onTutup={onTutup} />}
		</Kerangka>
	);
};
