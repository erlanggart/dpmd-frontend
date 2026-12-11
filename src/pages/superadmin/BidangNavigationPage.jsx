// src/pages/superadmin/BidangNavigationPage.jsx
// Pintu masuk ke lima bidang DPMD.
//
// Identitas bidang (nama, urutan, warna) tidak ditulis di sini — diambil dari
// `constants/bidang.js`, sumber yang sama dengan pengelompokan output Prolap,
// supaya satu bidang selalu berwarna sama di seluruh aplikasi.
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LayoutGrid, FileText, Hammer, Wallet, Users2, Landmark, ArrowUpRight } from 'lucide-react';
import { BIDANG } from '../../constants/bidang';
import { jumlahOutputBidang } from '../../constants/prolapOutputs';

// Ikon dipetakan per slug, bukan disimpan di konstanta bidang: pustaka ikon
// adalah urusan tampilan, bukan bagian dari identitas bidang.
const IKON = {
	sekretariat: FileText,
	spked: Hammer,
	kkd: Wallet,
	pmd: Users2,
	pemdes: Landmark,
};

// Disamakan dengan halaman SPKED supaya berpindah bidang tidak membuat isi melompat lebar.
const LEBAR = 'mx-auto w-full max-w-[1800px]';

const KartuBidang = ({ bidang, nomor, onClick }) => {
	const Icon = IKON[bidang.slug] || LayoutGrid;
	const output = jumlahOutputBidang(bidang.slug);
	return (
		<button
			onClick={onClick}
			style={{ '--aksen': bidang.accent }}
			className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-left transition-all duration-300 hover:-translate-y-1 hover:border-[color:var(--aksen)] hover:shadow-[0_24px_48px_-24px_var(--aksen)] focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
		>
			{/* Kepala: gradien warna bidang + ikon raksasa sebagai cap air. Warna dari
			    inline style beralfa rendah, jadi tetap pas di tema terang maupun gelap. */}
			<div
				className="relative isolate h-44 overflow-hidden px-6 pt-6"
				style={{ backgroundImage: `linear-gradient(135deg, ${bidang.accent}2e 0%, ${bidang.accent}0a 70%)` }}
			>
				{/* Pola titik halus, memudar ke bawah. */}
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 -z-10 opacity-[0.18]"
					style={{
						backgroundImage: `radial-gradient(${bidang.accent} 1px, transparent 1px)`,
						backgroundSize: '14px 14px',
						maskImage: 'linear-gradient(to bottom, black, transparent)',
						WebkitMaskImage: 'linear-gradient(to bottom, black, transparent)',
					}}
				/>
				<Icon
					aria-hidden="true"
					className="pointer-events-none absolute -bottom-8 -right-6 -z-10 h-40 w-40 opacity-[0.16] transition-transform duration-500 ease-out group-hover:-translate-y-1.5 group-hover:-rotate-6 group-hover:scale-110"
					style={{ color: bidang.accent }}
					strokeWidth={1.5}
				/>

				<div className="flex items-start justify-between">
					<span
						className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-lg"
						style={{ backgroundColor: bidang.accent, boxShadow: `0 10px 24px -10px ${bidang.accent}` }}
					>
						<Icon className="h-5 w-5" />
					</span>
					<span className="font-mono text-xs font-semibold tabular-nums text-slate-400">
						{String(nomor).padStart(2, '0')}
					</span>
				</div>

				<h2 className="absolute bottom-5 left-6 right-6 truncate text-3xl font-extrabold tracking-tight text-slate-900">
					{bidang.short}
				</h2>
			</div>

			<div className="flex flex-1 flex-col px-6 pb-6 pt-5">
				<p className="text-[11px] font-bold uppercase leading-relaxed tracking-[0.12em]" style={{ color: bidang.accent }}>
					{bidang.label}
				</p>
				<p className="mt-2 flex-1 text-sm leading-relaxed text-slate-500">{bidang.description}</p>

				<div className="mt-6 flex items-center justify-between gap-3">
					<span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
						{output > 0 ? (
							<>
								<span className="font-bold tabular-nums text-slate-800">{output}</span> output Prolap
							</>
						) : (
							'Belum ada output'
						)}
					</span>
					{/* Tombol panah terisi warna bidang saat kartu disorot. */}
					<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition-all duration-300 group-hover:border-transparent group-hover:bg-[color:var(--aksen)] group-hover:text-white">
						<ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
					</span>
				</div>
			</div>
		</button>
	);
};

const BidangNavigationPage = () => {
	const navigate = useNavigate();
	const totalOutput = BIDANG.reduce((jumlah, bidang) => jumlah + jumlahOutputBidang(bidang.slug), 0);

	return (
		<div className="min-h-screen bg-slate-50">
			<div className={`${LEBAR} px-4 py-8 sm:px-6 lg:px-10`}>
				{/* ---------- Kepala ---------- */}
				<div className="relative isolate overflow-hidden rounded-3xl border border-slate-200 bg-white px-6 py-8 sm:px-10 sm:py-10">
					{/* Cahaya lima warna bidang di latar kepala. */}
					<div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
						{BIDANG.map((bidang, i) => (
							<span
								key={bidang.id}
								className="absolute h-64 w-64 rounded-full opacity-[0.14] blur-3xl"
								style={{ backgroundColor: bidang.accent, right: `${i * 9}%`, top: i % 2 ? '-30%' : '20%' }}
							/>
						))}
					</div>

					<div className="flex flex-wrap items-end justify-between gap-6">
						<div>
							<p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">DPMD Kabupaten Bogor</p>
							<h1 className="mt-3 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
								Bidang &amp; Program
							</h1>
							<p className="mt-3 max-w-xl text-sm text-slate-500 sm:text-base">
								Pilih bidang untuk membuka modul dan datanya.
							</p>
						</div>
						<div className="flex gap-3">
							{[
								{ nilai: BIDANG.length, label: 'Bidang aktif' },
								{ nilai: totalOutput, label: 'Output Prolap' },
							].map((stat) => (
								<div key={stat.label} className="rounded-2xl border border-slate-200 bg-white/70 px-5 py-3 backdrop-blur">
									<p className="text-2xl font-extrabold leading-none tabular-nums text-slate-900">{stat.nilai}</p>
									<p className="mt-1.5 text-xs font-medium text-slate-500">{stat.label}</p>
								</div>
							))}
						</div>
					</div>
				</div>

				{/* ---------- Kartu bidang ---------- */}
				<div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
					{BIDANG.map((bidang, i) => (
						<KartuBidang
							key={bidang.id}
							bidang={bidang}
							nomor={i + 1}
							onClick={() => navigate(`/superadmin/bidang/${bidang.slug}`)}
						/>
					))}
				</div>
			</div>
		</div>
	);
};

export default BidangNavigationPage;
