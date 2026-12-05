// Grafik jawaban Gema (batang/garis/pai) dari kolom & baris jawaban yang sama.
import React from 'react';
import {
	ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
	XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts';
import { keAngka } from './gemaAngka';

const PALET = ['#0f172a', '#10b981', '#f59e0b'];
const PALET_PAI = [...PALET, '#6366f1', '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#64748b', '#a855f7'];
const format = (v) => (typeof v === 'number' ? v.toLocaleString('id-ID') : v);

export default function GemaGrafik({ grafik, kolom, baris }) {
	if (!grafik || !baris?.length) return null;
	const pai = grafik.jenis === 'pai';
	const kunci = (pai ? grafik.nilai.slice(0, 1) : grafik.nilai.slice(0, 3));
	const batas = pai ? 10 : 40;
	const data = baris.slice(0, batas)
		.map((b) => {
			const o = { label: String(b[grafik.label] ?? '—') };
			for (const k of kunci) o[k] = keAngka(b[k]);
			return o;
		})
		.filter((o) => kunci.some((k) => Number.isFinite(o[k])))
		.map((o) => { for (const k of kunci) if (!Number.isFinite(o[k])) o[k] = 0; return o; });
	if (!data.length) return null;

	const namaSeri = (k) => kolom?.find((c) => c.kunci === k)?.label || k;
	// Nama kecamatan panjang ("Babakan Madang") sudah bertabrakan mulai 5 batang.
	const miring = data.length > 4 || data.some((d) => d.label.length > 12);
	const sumbuX = (
		<XAxis
			dataKey="label"
			tick={{ fontSize: 11, fill: '#64748b' }}
			interval={0}
			angle={miring ? -35 : 0}
			textAnchor={miring ? 'end' : 'middle'}
			height={miring ? 80 : 30}
		/>
	);
	const sumbuY = <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={format} width={64} />;

	return (
		<div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
			{grafik.judul && (
				<p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">{grafik.judul}</p>
			)}
			<ResponsiveContainer width="100%" height={320}>
				{pai ? (
					<PieChart>
						<Pie data={data} dataKey={kunci[0]} nameKey="label" outerRadius={110} label={false}>
							{data.map((_, i) => <Cell key={i} fill={PALET_PAI[i % PALET_PAI.length]} />)}
						</Pie>
						<Tooltip formatter={format} />
						<Legend wrapperStyle={{ fontSize: 12 }} />
					</PieChart>
				) : grafik.jenis === 'garis' ? (
					<LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
						<CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
						{sumbuX}{sumbuY}
						<Tooltip formatter={format} />
						{kunci.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
						{kunci.map((k, i) => (
							<Line key={k} type="monotone" dataKey={k} name={namaSeri(k)} stroke={PALET[i]} strokeWidth={2} dot={{ r: 3 }} />
						))}
					</LineChart>
				) : (
					<BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
						<CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
						{sumbuX}{sumbuY}
						<Tooltip formatter={format} />
						{kunci.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
						{kunci.map((k, i) => (
							<Bar key={k} dataKey={k} name={namaSeri(k)} fill={PALET[i]} radius={[4, 4, 0, 0]} />
						))}
					</BarChart>
				)}
			</ResponsiveContainer>
			{baris.length > batas && (
				<p className="mt-2 text-xs text-slate-400">Menampilkan {batas} data pertama</p>
			)}
		</div>
	);
}
