// Panel geser rincian RKA satu sub kegiatan (GET /sipd/rka/:id).
import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import api from '../../../api';
import { PanelMemuat } from '../../../components/bidang/BidangUI';
import { rupiah, warnaSelisih, selisihRp } from './format';

const nol = (r) => Number(r.jumlah_sebelum) === 0 && Number(r.jumlah) === 0;

const PanelRincian = ({ baris, tahun, onTutup }) => {
	const [rinci, setRinci] = useState(null);
	const [galat, setGalat] = useState(null);
	const [tampilNol, setTampilNol] = useState(false);

	useEffect(() => {
		let batal = false;
		api.get(`/sipd/rka/${baris.id_sub_bl}`, { params: { tahun } })
			.then((r) => { if (!batal) setRinci(r.data?.data || []); })
			.catch((e) => { if (!batal) setGalat(e.response?.data?.message || 'Gagal memuat rincian'); });
		return () => { batal = true; };
	}, [baris.id_sub_bl, tahun]);

	const jumlahNol = useMemo(() => (rinci || []).filter(nol).length, [rinci]);

	// rekening -> paket -> item
	const kelompok = useMemo(() => {
		const rek = new Map();
		(rinci || []).filter((r) => tampilNol || !nol(r)).forEach((r) => {
			const kr = `${r.kode_rekening} ${r.nama_rekening}`;
			if (!rek.has(kr)) rek.set(kr, { sebelum: 0, sesudah: 0, paket: new Map() });
			const g = rek.get(kr);
			g.sebelum += Number(r.jumlah_sebelum) || 0;
			g.sesudah += Number(r.jumlah) || 0;
			const pk = r.paket || '';
			if (!g.paket.has(pk)) g.paket.set(pk, { ket: r.keterangan, dana: r.sumber_dana, item: [] });
			g.paket.get(pk).item.push(r);
		});
		return [...rek.entries()];
	}, [rinci, tampilNol]);

	return (
		<div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40" onClick={onTutup}>
			<div className="flex h-full w-full max-w-5xl flex-col bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
				<div className="flex items-start justify-between gap-3 border-b border-slate-200 p-5">
					<div className="min-w-0">
						<p className="text-xs font-semibold text-slate-500">{baris.kode_sub_giat}</p>
						<h2 className="text-lg font-bold text-slate-900">{baris.nama_sub_giat}</h2>
						<p className="mt-1 text-sm text-slate-500">
							Pagu {rupiah(baris.pagu)}
							{baris.diubah_sipd && ` · diubah ${baris.diubah_sipd} oleh ${baris.diubah_oleh_sipd || '-'}`}
						</p>
					</div>
					<button onClick={onTutup} aria-label="Tutup" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
						<X className="h-5 w-5" />
					</button>
				</div>

				<div className="flex-1 overflow-y-auto p-5">
					{galat ? (
						<p className="py-10 text-center text-sm text-rose-600">{galat}</p>
					) : !rinci ? (
						<PanelMemuat pesan="Memuat rincian…" />
					) : rinci.length === 0 ? (
						<p className="py-10 text-center text-sm text-slate-500">Rincian belum ditarik dari SIPD.</p>
					) : (
						<div className="space-y-6">
							{kelompok.map(([nama, g]) => (
								<div key={nama} className="overflow-hidden rounded-xl border border-slate-200">
									<div className="flex items-center justify-between gap-3 bg-slate-50 px-4 py-2.5">
										<p className="text-sm font-bold text-slate-800">{nama}</p>
										<p className="text-sm font-bold tabular-nums text-slate-900">
											{rupiah(g.sesudah)}{' '}
											<span className={`text-xs ${warnaSelisih(g.sesudah - g.sebelum)}`}>
												{selisihRp(g.sesudah - g.sebelum)}
											</span>
										</p>
									</div>
									{[...g.paket.entries()].map(([pk, p]) => (
										<div key={pk} className="border-t border-slate-100">
											{pk && (
												<div className="bg-white px-4 pt-3 text-xs font-semibold text-slate-600">
													{pk}
													{(p.ket || p.dana) && (
														<span className="ml-2 font-normal text-slate-400">
															{[p.ket, p.dana].filter(Boolean).join(' · ')}
														</span>
													)}
												</div>
											)}
											<div className="overflow-x-auto">
												<table className="w-full text-xs">
													<thead className="text-left text-slate-400">
														<tr>
															<th className="px-4 py-2 font-medium">Uraian</th>
															<th className="px-2 py-2 font-medium">Koefisien</th>
															<th className="px-2 py-2 text-right font-medium">Harga</th>
															<th className="px-2 py-2 text-right font-medium">PPN</th>
															<th className="px-2 py-2 text-right font-medium">Sebelum</th>
															<th className="px-2 py-2 text-right font-medium">Sesudah</th>
															<th className="px-4 py-2 text-right font-medium">Selisih</th>
														</tr>
													</thead>
													<tbody className="divide-y divide-slate-50">
														{p.item.map((r, i) => {
															const sel = Number(r.jumlah) - Number(r.jumlah_sebelum);
															return (
																<tr key={i} className="align-top">
																	<td className="px-4 py-2 text-slate-800">
																		{r.uraian}
																		{r.spesifikasi && <span className="block text-slate-400">{r.spesifikasi}</span>}
																	</td>
																	<td className="whitespace-nowrap px-2 py-2 text-slate-600">{r.koefisien} {r.satuan}</td>
																	<td className="px-2 py-2 text-right tabular-nums">{rupiah(r.harga)}</td>
																	<td className="px-2 py-2 text-right tabular-nums">{Number(r.ppn) || 0}%</td>
																	<td className="px-2 py-2 text-right tabular-nums text-slate-500">{rupiah(r.jumlah_sebelum)}</td>
																	<td className="px-2 py-2 text-right font-semibold tabular-nums">{rupiah(r.jumlah)}</td>
																	<td className={`px-4 py-2 text-right tabular-nums ${warnaSelisih(sel)}`}>{selisihRp(sel)}</td>
																</tr>
															);
														})}
													</tbody>
												</table>
											</div>
										</div>
									))}
								</div>
							))}
							{jumlahNol > 0 && (
								<button
									onClick={() => setTampilNol((v) => !v)}
									className="text-sm font-semibold text-blue-600 hover:underline"
								>
									{tampilNol ? 'Sembunyikan item bernilai 0' : `Tampilkan item bernilai 0 (${jumlahNol})`}
								</button>
							)}
						</div>
					)}
				</div>
			</div>
		</div>
	);
};

export default PanelRincian;
