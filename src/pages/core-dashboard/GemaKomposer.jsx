// Kotak ketik Gema: textarea yang tumbuh sendiri, lampiran, mik, dan kirim/stop.
import React, { useEffect, useRef } from 'react';
import {
	Mic, MicOff, Paperclip, FileText, Image as IkonGambar, X, Loader2, ArrowUp, Square,
} from 'lucide-react';

export default function GemaKomposer({
	nilai, onUbah, onKirim, onStop, sibuk, lampiran, membacaLampiran,
	onPilihBerkas, onHapusLampiran, bisaSuara, sedangDengar, transkrip, onMik, placeholder,
}) {
	const areaRef = useRef(null);
	const inputBerkasRef = useRef(null);

	// Tinggi mengikuti isi sampai 200px, sesudah itu menggulir.
	useEffect(() => {
		const el = areaRef.current;
		if (!el) return;
		el.style.height = 'auto';
		el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
	}, [nilai]);

	const kosong = !nilai.trim() && !lampiran;
	const nonaktifKirim = kosong || membacaLampiran;

	const saatTombol = (e) => {
		if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
		e.preventDefault();
		if (!sibuk && !nonaktifKirim) onKirim();
	};

	return (
		<div>
			<div className="rounded-[28px] border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-12px_rgba(15,23,42,0.18)] transition focus-within:border-slate-300">
				{(lampiran || membacaLampiran) && (
					<div className="px-3 pt-3">
						<div className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
							{membacaLampiran ? (
								<><Loader2 className="h-4 w-4 flex-shrink-0 animate-spin" /><span>Membaca berkas…</span></>
							) : (
								<>
									{lampiran.jenis === 'gambar' ? <IkonGambar className="h-4 w-4 flex-shrink-0" /> : <FileText className="h-4 w-4 flex-shrink-0" />}
									<span className="min-w-0 truncate font-medium text-slate-900">{lampiran.nama}</span>
									{lampiran.terpotong && <span className="flex-shrink-0">· dipotong, hanya bagian awal</span>}
									<button
										type="button"
										aria-label="Hapus lampiran"
										onClick={onHapusLampiran}
										className="ml-auto flex-shrink-0 rounded-md p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
									>
										<X className="h-4 w-4" />
									</button>
								</>
							)}
						</div>
					</div>
				)}

				{sedangDengar && (
					<div className="flex items-center gap-2 px-5 pt-3 text-xs text-emerald-700">
						<span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
						<span className="font-medium">Mendengarkan…</span>
						{transkrip && <span className="min-w-0 truncate italic text-slate-600">{transkrip}</span>}
					</div>
				)}

				<textarea
					ref={areaRef}
					rows={1}
					value={nilai}
					onChange={(e) => onUbah(e.target.value)}
					onKeyDown={saatTombol}
					placeholder={placeholder}
					aria-label="Pertanyaan untuk Gema"
					// text-base (16px) di HP: Safari iOS memperbesar halaman bila di bawah itu.
					className="block w-full resize-none bg-transparent px-4 pt-3.5 text-base outline-none placeholder:text-slate-400 sm:text-[15px]"
					style={{ maxHeight: 200 }}
				/>

				<div className="flex items-center justify-between px-2.5 pb-2.5 pt-1">
					<div className="flex items-center gap-1">
						<input
							ref={inputBerkasRef}
							type="file"
							hidden
							accept=".pdf,.xlsx,.xls,.csv,.txt,.md,.json,.sql,.js,.py,.log,.png,.jpg,.jpeg,.webp"
							onChange={(e) => {
								const file = e.target.files?.[0];
								e.target.value = '';
								if (file) onPilihBerkas(file);
							}}
						/>
						<button
							type="button"
							aria-label="Lampirkan berkas"
							title="Lampirkan berkas"
							onClick={() => inputBerkasRef.current?.click()}
							className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
						>
							<Paperclip className="h-[18px] w-[18px]" />
						</button>
						{bisaSuara && (
							<button
								type="button"
								aria-label={sedangDengar ? 'Matikan mikrofon' : 'Bicara dengan Gema'}
								title={sedangDengar ? 'Matikan mikrofon' : 'Bicara dengan Gema'}
								onClick={onMik}
								className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
									sedangDengar
										? 'bg-emerald-50 text-emerald-700'
										: 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
								}`}
							>
								{sedangDengar ? <MicOff className="h-[18px] w-[18px]" /> : <Mic className="h-[18px] w-[18px]" />}
							</button>
						)}
					</div>

					{sibuk ? (
						<button
							type="button"
							aria-label="Hentikan"
							title="Hentikan"
							onClick={onStop}
							className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-white transition-colors hover:bg-slate-700"
						>
							<Square className="h-3.5 w-3.5 fill-current" />
						</button>
					) : (
						<button
							type="button"
							aria-label="Kirim"
							title="Kirim"
							disabled={nonaktifKirim}
							onClick={onKirim}
							className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
								nonaktifKirim
									? 'cursor-not-allowed bg-slate-200 text-white'
									: 'bg-slate-900 text-white hover:bg-slate-700'
							}`}
						>
							<ArrowUp className="h-[18px] w-[18px]" />
						</button>
					)}
				</div>
			</div>
			<p className="mt-2 text-center text-[11px] text-slate-400">
				Gema memakai AI lokal di server DPMD. Periksa kembali angka penting.
			</p>
		</div>
	);
}
