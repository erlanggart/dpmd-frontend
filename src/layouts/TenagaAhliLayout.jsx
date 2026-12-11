// src/layouts/TenagaAhliLayout.jsx
//
// Kerangka halaman untuk akun Tenaga Ahli.
//
// Dibuat sebagai layout TERSENDIRI, bukan dengan menumpang DPMDStaffLayout lalu
// menyembunyikan menunya. Menu yang disembunyikan tetap punya rute, dan akun
// luar yang menebak alamat akan sampai ke halaman yang tidak pernah dimaksudkan
// untuknya. Di sini yang ada di sidebar adalah seluruh yang bisa dibuka — tidak
// ada menu tersembunyi, karena tidak ada rute lain di bawah /tenaga-ahli.
//
// Tiga pintu saja, jadi tidak ada sub-menu dan tidak ada status terbuka/tertutup
// yang perlu diingat antar halaman.
import TombolSuara from "../components/ui/TombolSuara";
import Sidebar from "../components/Sidebar";
import React, { useEffect, useRef, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { FiChevronDown, FiLogOut, FiMenu } from 'react-icons/fi';
import { LuBuilding2, LuChartPie, LuHandshake, LuUserCog } from 'react-icons/lu';
import { useAuth } from '../context/AuthContext';

const MENU = [
	{ id: 'ikhtisar', label: 'Ikhtisar', path: '/tenaga-ahli/ikhtisar', icon: LuChartPie },
	{ id: 'bumdes', label: 'BUM Desa', path: '/tenaga-ahli/bumdes', icon: LuBuilding2 },
	{ id: 'kerjasama', label: 'Kerja Sama Desa', path: '/tenaga-ahli/kerjasama', icon: LuHandshake },
];

const TenagaAhliLayout = () => {
	const { user, logout } = useAuth();
	const navigate = useNavigate();
	const [sidebarTerbuka, setSidebarTerbuka] = useState(false); // laci di layar kecil
	const [dropdownTerbuka, setDropdownTerbuka] = useState(false);
	const acuanDropdown = useRef(null);

	useEffect(() => {
		const tutupDiLuar = (e) => {
			if (acuanDropdown.current && !acuanDropdown.current.contains(e.target)) {
				setDropdownTerbuka(false);
			}
		};
		document.addEventListener('mousedown', tutupDiLuar);
		return () => document.removeEventListener('mousedown', tutupDiLuar);
	}, []);

	const keluar = () => {
		logout();
		navigate('/', { replace: true });
	};

	const nama = user?.name || 'Tenaga Ahli';
	const inisial = nama.charAt(0).toUpperCase();

	return (
		<div className="flex h-screen bg-slate-100">
			{/* Bilah atas — hanya layar kecil */}
			<div className="fixed inset-x-0 top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-sm lg:hidden">
				<button
					onClick={() => setSidebarTerbuka(true)}
					className="rounded-lg p-2 text-slate-600 transition-colors hover:bg-cyan-50 hover:text-cyan-700"
					aria-label="Buka menu"
				>
					<FiMenu className="text-2xl" />
				</button>
				<div className="flex items-center gap-2">
					<div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-teal-600 shadow-sm">
						<LuUserCog className="h-5 w-5 text-white" />
					</div>
					<span className="font-bold text-slate-800">Tenaga Ahli</span>
				</div>
				<div className="w-10" />
			</div>

			{/* Sidebar */}
			<Sidebar
				judul="Tenaga Ahli"
				keterangan="DPMD Kab. Bogor"
				aksen="#0f7f93"
				grup={[{ items: MENU }]}
				terbuka={sidebarTerbuka}
				onTutup={() => setSidebarTerbuka(false)}
				// Disebut terang-terangan supaya tidak ada yang mencari tombol simpan
				// yang memang tidak ada di halaman mana pun.
				pengguna={{ nama, keterangan: 'Akses lihat & ekspor' }}
				onKeluar={keluar}
			/>

			{/* Area isi */}
			<div
				className="sb-isi mt-16 flex min-w-0 flex-1 flex-col lg:mt-0"
			>
				<header className="hidden items-center justify-between border-b border-slate-200 bg-white px-6 py-3 lg:flex">
					<div className="flex items-center gap-2">
						<span className="text-sm text-slate-500">Portal Tenaga Ahli</span>
					</div>

					<div className="relative" ref={acuanDropdown}>
						<button
							onClick={() => setDropdownTerbuka((t) => !t)}
							className="flex items-center gap-2 rounded-lg px-3 py-1.5 transition-colors hover:bg-slate-50"
						>
							<div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-teal-600 text-sm font-bold text-white">
								{inisial}
							</div>
							<span className="max-w-[160px] truncate text-sm font-medium text-slate-700">{nama}</span>
							<FiChevronDown
								className={`text-slate-400 transition-transform ${dropdownTerbuka ? 'rotate-180' : ''}`}
							/>
						</button>

						{dropdownTerbuka && (
							<div className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
								<div className="border-b border-slate-100 bg-gradient-to-br from-cyan-50 to-teal-50 px-4 py-3">
									<p className="truncate text-sm font-semibold text-slate-800">{nama}</p>
									<p className="truncate text-xs text-slate-500">{user?.email || '—'}</p>
								</div>
									<TombolSuara varian="baris" className="text-slate-600 hover:bg-slate-50" />
								<button
									onClick={keluar}
									className="flex w-full items-center gap-3 px-4 py-3 text-sm text-slate-600 transition-colors hover:bg-red-50 hover:text-red-600"
								>
									<FiLogOut className="text-base" />
									Keluar
								</button>
							</div>
						)}
					</div>
				</header>

				<main className="flex-1 overflow-y-auto">
					<div className="p-3 sm:p-4 md:p-6">
						<Outlet />
					</div>
				</main>
			</div>
		</div>
	);
};

export default TenagaAhliLayout;
