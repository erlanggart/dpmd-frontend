// Penampil markdown mini untuk uraian Gema: judul, daftar, kode, **tebal**, `kode`.
// Sengaja tanpa dependensi dan tanpa dangerouslySetInnerHTML: semua jadi node React.
import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';

const inline = (teks) => {
	const bagian = teks.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
	return bagian.map((b, i) => {
		if (b.length > 2 && b.startsWith('`') && b.endsWith('`')) {
			return <code key={i} className="rounded bg-slate-100 px-1 font-mono text-[13px]">{b.slice(1, -1)}</code>;
		}
		if (b.length > 4 && b.startsWith('**') && b.endsWith('**')) {
			return <strong key={i} className="font-semibold text-slate-900">{b.slice(2, -2)}</strong>;
		}
		return b;
	});
};

const BlokKode = ({ bahasa, kode }) => {
	const [tersalin, setTersalin] = useState(false);
	const salin = () => {
		navigator.clipboard?.writeText(kode).then(() => {
			setTersalin(true);
			setTimeout(() => setTersalin(false), 1500);
		}).catch(() => {});
	};
	return (
		<div className="overflow-hidden rounded-xl bg-slate-950">
			<div className="flex items-center justify-between border-b border-slate-800 px-3 py-1.5">
				<span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{bahasa || 'kode'}</span>
				<button
					type="button"
					onClick={salin}
					className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
				>
					{tersalin ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
					{tersalin ? 'Tersalin' : 'Salin'}
				</button>
			</div>
			<pre className="overflow-x-auto p-3 font-mono text-[13px] leading-relaxed text-slate-100"><code>{kode}</code></pre>
		</div>
	);
};

// Satu potongan teks biasa -> daftar blok (judul, paragraf, ul, ol).
const susunBlok = (teks) => {
	const blok = [];
	let para = [];
	let daftar = null;
	const tutupPara = () => { if (para.length) blok.push({ t: 'p', isi: para.join(' ') }); para = []; };
	const tutupDaftar = () => { if (daftar) blok.push(daftar); daftar = null; };
	for (const mentah of teks.split(/\r?\n/)) {
		const baris = mentah.trim();
		let m;
		if (!baris) { tutupPara(); tutupDaftar(); }
		else if (baris.startsWith('|')) {
			// Tabel markdown: baris pemisah |---|---| dilewati, baris pertama jadi kepala.
			tutupPara();
			if (daftar?.t !== 'tabel') { tutupDaftar(); daftar = { t: 'tabel', item: [] }; }
			if (!/^\|[\s:|-]+\|?$/.test(baris)) daftar.item.push(baris.replace(/^\||\|$/g, '').split('|').map((s) => s.trim()));
		} else if (/^(-{3,}|\*{3,})$/.test(baris)) { tutupPara(); tutupDaftar(); blok.push({ t: 'hr' }); }
		else if ((m = baris.match(/^(#{1,3})\s+(.*)$/))) { tutupPara(); tutupDaftar(); blok.push({ t: 'h', isi: m[2] }); }
		else if ((m = baris.match(/^[-*]\s+(.*)$/))) {
			tutupPara();
			if (daftar?.t !== 'ul') { tutupDaftar(); daftar = { t: 'ul', item: [] }; }
			daftar.item.push(m[1]);
		} else if ((m = baris.match(/^\d+\.\s+(.*)$/))) {
			tutupPara();
			if (daftar?.t !== 'ol') { tutupDaftar(); daftar = { t: 'ol', item: [] }; }
			daftar.item.push(m[1]);
		} else { tutupDaftar(); para.push(baris); }
	}
	tutupPara(); tutupDaftar();
	return blok;
};

export default function GemaUraian({ teks, besar }) {
	if (!teks) return null;
	const potongan = [];
	const re = /```([\w+-]*)\n?([\s\S]*?)(```|$)/g;
	let akhir = 0;
	let m;
	while ((m = re.exec(teks)) !== null) {
		if (m.index > akhir) potongan.push({ kode: false, isi: teks.slice(akhir, m.index) });
		potongan.push({ kode: true, bahasa: m[1], isi: m[2].replace(/\n$/, '') });
		akhir = re.lastIndex;
		if (m[0] === '') re.lastIndex++; // jaga-jaga agar tidak berputar di tempat
	}
	if (akhir < teks.length) potongan.push({ kode: false, isi: teks.slice(akhir) });

	return (
		<div className={`space-y-3 ${besar ? 'text-[15px] leading-7 text-slate-800' : 'text-sm leading-7 text-slate-700'}`}>
			{potongan.map((p, i) => {
				if (p.kode) return <BlokKode key={i} bahasa={p.bahasa} kode={p.isi} />;
				return susunBlok(p.isi).map((b, j) => {
					const k = `${i}-${j}`;
					if (b.t === 'hr') return <hr key={k} className="border-slate-200" />;
					if (b.t === 'h') return <p key={k} className="font-semibold text-slate-900">{inline(b.isi)}</p>;
					if (b.t === 'ul') return <ul key={k} className="list-disc space-y-1 pl-5">{b.item.map((x, n) => <li key={n}>{inline(x)}</li>)}</ul>;
					if (b.t === 'tabel') {
						const [kepala, ...isi] = b.item;
						return (
							<div key={k} className="overflow-x-auto rounded-xl border border-slate-200">
								<table className="w-full text-left text-[13px]">
									<thead className="bg-slate-50"><tr>{kepala.map((x, n) => <th key={n} className="px-3 py-2 font-semibold text-slate-600">{inline(x)}</th>)}</tr></thead>
									<tbody className="divide-y divide-slate-100">{isi.map((r, n) => <tr key={n}>{r.map((x, c) => <td key={c} className="px-3 py-1.5">{inline(x)}</td>)}</tr>)}</tbody>
								</table>
							</div>
						);
					}
					if (b.t === 'ol') return <ol key={k} className="list-decimal space-y-1 pl-5">{b.item.map((x, n) => <li key={n}>{inline(x)}</li>)}</ol>;
					return <p key={k}>{inline(b.isi)}</p>;
				});
			})}
		</div>
	);
}
