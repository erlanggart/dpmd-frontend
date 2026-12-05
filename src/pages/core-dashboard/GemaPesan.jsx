// Satu pesan Gema di utas percakapan: berpikir, mengalir, selesai, galat, dihentikan.
import React, { useState } from 'react';
import {
	Sparkles, AlertCircle, Volume2, Loader2, RotateCcw, ThumbsUp, ThumbsDown,
	ShieldAlert, KeyRound, Copy, Check, Download, FileSpreadsheet,
} from 'lucide-react';
import GemaUraian from './GemaUraian';
import GemaGrafik from './GemaGrafik';

const TombolIkon = ({ children, className = '', ...sisa }) => (
	<button
		type="button"
		className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 ${className}`}
		{...sisa}
	>
		{children}
	</button>
);

export default function GemaPesan({
	pesan, terakhir, onSaran, onUlang, onUnduh, onDengarkan,
	nilai, onNilai, konfirmasiJalan, onKonfirmasi, onBatalKonfirmasi,
}) {
	const [tersalin, setTersalin] = useState(false);
	const { status, alir, mencari, jawaban, galat, tanya } = pesan;
	const aktif = status === 'berpikir' || status === 'mengalir';
	const nilaiIni = nilai?.nilai || 0;
	const galatNilai = nilai?.galat || null;

	const salin = () => {
		const teks = jawaban?.markdown || [jawaban?.kalimat, jawaban?.uraian].filter(Boolean).join('\n\n');
		navigator.clipboard?.writeText(teks).then(() => {
			setTersalin(true);
			setTimeout(() => setTersalin(false), 1500);
		}).catch(() => {});
	};

	return (
		<div className="flex items-start gap-3">
			<span
				className={`mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-slate-800 text-white ${
					aktif ? 'animate-pulse ring-4 ring-slate-900/10' : ''
				}`}
			>
				<Sparkles className="h-3.5 w-3.5" />
			</span>

			<div className="min-w-0 flex-1">
				{status === 'berpikir' && (
					<div className="flex items-center gap-2.5 py-1.5">
						<span className="flex items-center gap-1" aria-hidden="true">
							{[0, 150, 300].map((d) => (
								<span
									key={d}
									className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400"
									style={{ animationDelay: `${d}ms` }}
								/>
							))}
						</span>
						<span className="text-xs text-slate-500">
							{mencari ? 'Mencari data…' : 'Gema sedang berpikir…'}
						</span>
					</div>
				)}

				{status === 'mengalir' && (
					<div className="text-[15px] leading-7 text-slate-800">
						<GemaUraian teks={alir} besar />
						<span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-slate-900 align-middle" />
					</div>
				)}

				{status === 'dihentikan' && (
					<div>
						{alir && <div className="text-[15px] leading-7 text-slate-800"><GemaUraian teks={alir} besar /></div>}
						<p className="mt-1 text-xs text-slate-400">Dihentikan.</p>
					</div>
				)}

				{status === 'galat' && (
					<div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/60 px-4 py-3 text-sm text-rose-800">
						<AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
						<div className="min-w-0 flex-1">
							<p className="leading-6">{galat}</p>
							<button
								type="button"
								onClick={() => onUlang(tanya)}
								className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50"
							>
								<RotateCcw className="h-3.5 w-3.5" />
								Coba lagi
							</button>
						</div>
					</div>
				)}

				{status === 'selesai' && jawaban && (
					<div className="space-y-4">
						{jawaban.markdown ? (
							<GemaUraian teks={jawaban.markdown} besar />
						) : (
							<>
								{jawaban.kalimat && (
									<p className="whitespace-pre-wrap break-words text-[15px] leading-7 text-slate-800">{jawaban.kalimat}</p>
								)}
								{jawaban.uraian && <GemaUraian teks={jawaban.uraian} />}
							</>
						)}

						{/* Tindakan yang mengubah data berhenti di sini sampai ditekan. */}
						{terakhir && jawaban.konfirmasi && (
							<div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
								<div className="flex items-start gap-3">
									<span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
										<ShieldAlert className="h-4 w-4" />
									</span>
									<div className="min-w-0">
										<p className="text-sm font-semibold text-amber-900">Perlu konfirmasi Anda</p>
										<p className="mt-1 text-sm leading-6 text-amber-800">
											{jawaban.konfirmasi.peringatan}
										</p>
										{jawaban.konfirmasi.akun && (
											<p className="mt-1 text-xs text-amber-700">
												{jawaban.konfirmasi.akun.nama} · {jawaban.konfirmasi.akun.email}
											</p>
										)}
									</div>
								</div>
								<div className="mt-3 flex flex-wrap gap-2">
									<button
										type="button"
										onClick={onKonfirmasi}
										disabled={konfirmasiJalan}
										className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-amber-700 disabled:opacity-60"
									>
										{konfirmasiJalan
											? <Loader2 className="h-4 w-4 animate-spin" />
											: <KeyRound className="h-4 w-4" />}
										{jawaban.konfirmasi.label || 'Ya, lanjutkan'}
									</button>
									<button
										type="button"
										onClick={onBatalKonfirmasi}
										disabled={konfirmasiJalan}
										className="rounded-lg border border-amber-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-60"
									>
										Batal
									</button>
								</div>
							</div>
						)}

						{/* Jawaban tentang SATU hal (rapor desa/kecamatan) berupa daftar rincian. */}
						{jawaban.rincian?.length > 0 && (
							<dl className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
								{jawaban.rincian.map((r) => (
									<div key={r.label}>
										<dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{r.label}</dt>
										<dd className="mt-0.5 text-sm font-medium text-slate-900">{r.nilai}</dd>
									</div>
								))}
							</dl>
						)}

						{jawaban.grafik && jawaban.baris?.length > 0 && (
							<GemaGrafik grafik={jawaban.grafik} kolom={jawaban.kolom} baris={jawaban.baris} />
						)}

						{jawaban.baris?.length > 0 && (
							<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
								<div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
									<div className="min-w-0">
										{jawaban.judul && (
											<p className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
												{jawaban.judul}
											</p>
										)}
										{jawaban.total > 0 && (
											<p className="text-xs text-slate-500">
												{jawaban.baris.length < jawaban.total
													? `Menampilkan ${jawaban.baris.length} dari ${jawaban.total} baris`
													: `${jawaban.total} baris`}
											</p>
										)}
									</div>
									<div className="flex flex-shrink-0 items-center gap-2">
										<button type="button" onClick={() => onUnduh('excel', jawaban)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900">
											<FileSpreadsheet className="h-3.5 w-3.5" />Excel
										</button>
										<button type="button" onClick={() => onUnduh('pdf', jawaban)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900">
											<Download className="h-3.5 w-3.5" />PDF
										</button>
									</div>
								</div>
								<div className="max-h-[28rem] overflow-auto">
									<table className="w-full min-w-[36rem]">
										<thead className="sticky top-0 bg-slate-50">
											<tr className="border-b border-slate-200 text-left">
												{jawaban.kolom.map((k) => (
													<th key={k.kunci} className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
														{k.label}
													</th>
												))}
											</tr>
										</thead>
										<tbody className="divide-y divide-slate-100">
											{jawaban.baris.map((b, i) => (
												<tr key={i} className="transition-colors hover:bg-slate-50">
													{jawaban.kolom.map((k) => (
														<td key={k.kunci} className="px-4 py-2.5 text-sm text-slate-700">
															{b[k.kunci] ?? '—'}
														</td>
													))}
												</tr>
											))}
										</tbody>
									</table>
								</div>
							</div>
						)}

						<div className="-ml-2 flex flex-wrap items-center gap-0.5">
							<TombolIkon title="Salin" aria-label="Salin jawaban" onClick={salin}>
								{tersalin ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
							</TombolIkon>
							<TombolIkon title="Dengarkan" aria-label="Dengarkan jawaban" onClick={() => onDengarkan(jawaban.kalimat)}>
								<Volume2 className="h-4 w-4" />
							</TombolIkon>
							{jawaban.id_tanya && (
								<>
									<TombolIkon
										title="Tepat"
										aria-label="Jawaban tepat"
										aria-pressed={nilaiIni === 1}
										onClick={() => onNilai(jawaban.id_tanya, 1)}
										className={nilaiIni === 1 ? '!bg-emerald-50 !text-emerald-700' : ''}
									>
										<ThumbsUp className="h-4 w-4" />
									</TombolIkon>
									<TombolIkon
										title="Keliru"
										aria-label="Jawaban keliru"
										aria-pressed={nilaiIni === -1}
										onClick={() => onNilai(jawaban.id_tanya, -1)}
										className={nilaiIni === -1 ? '!bg-rose-50 !text-rose-700' : ''}
									>
										<ThumbsDown className="h-4 w-4" />
									</TombolIkon>
									{galatNilai && <span className="ml-1 text-xs text-rose-600">{galatNilai}</span>}
									{!galatNilai && nilaiIni === 1 && (
										<span className="ml-1 text-xs text-slate-500">Terima kasih, Gema mencatatnya.</span>
									)}
									{!galatNilai && nilaiIni === -1 && (
										<span className="ml-1 text-xs text-slate-500">Terima kasih, Gema tidak akan meniru jawaban ini.</span>
									)}
								</>
							)}
							{jawaban.ditenagai === 'model' && (
								<span className="ml-auto pl-2 pr-2 text-[11px] text-slate-400">AI lokal</span>
							)}
							{(jawaban.ditenagai === 'mesin' || jawaban.ditenagai === 'mesin-cadangan') && (
								<span
									className="ml-auto pl-2 pr-2 text-[11px] text-slate-400"
									title={jawaban.ditenagai === 'mesin-cadangan'
										? 'Model bahasa tidak bisa dihubungi — dijawab pencarian langsung.'
										: undefined}
								>
									Pencarian langsung
								</span>
							)}
						</div>

						{terakhir && jawaban.saran?.length > 0 && (
							<div className="flex flex-wrap gap-2">
								{/* Jalur mesin bisa mengirim 15 contoh; lebih dari 4 chip jadi tembok tombol. */}
								{jawaban.saran.slice(0, 4).map((s) => (
									<button
										key={s}
										type="button"
										onClick={() => onSaran(s)}
										className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
									>
										{s}
									</button>
								))}
							</div>
						)}
					</div>
				)}
			</div>
		</div>
	);
}
