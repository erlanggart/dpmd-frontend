import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion, MotionConfig } from "framer-motion";
import { ChevronDown, ChevronsUpDown, LogOut, User, X } from "lucide-react";
import AnimatedIcon from "./AnimatedIcon";
import TombolSuara from "./ui/TombolSuara";
import "./Sidebar.css";

const cocok = (pathname, { path, exact }) =>
	pathname === path || (!exact && pathname.startsWith(`${path}/`));

const ringkas = (n) => (n > 99 ? "99+" : n);

// Balon nama di samping dok berposisi fixed (supaya tidak terpotong gulungan menu),
// jadi tinggi tombolnya dicatat saat disorot.
const catatTinggi = (e) => {
	const kotak = e.currentTarget.getBoundingClientRect();
	e.currentTarget.style.setProperty("--y", `${kotak.top + kotak.height / 2}px`);
};
const sorotan = { onMouseEnter: catatTinggi, onFocus: catatTinggi };

// Ikon boleh komponen (lucide/react-icons) atau nama ikon AnimatedIcon.
const Gambar = ({ ikon: Ikon }) =>
	typeof Ikon === "string" ? <AnimatedIcon type={Ikon} className="" /> : <Ikon />;

const Foto = ({ nama, foto }) => {
	const [gagal, setGagal] = useState(false);
	useEffect(() => setGagal(false), [foto]);
	return (
		<span className="sb-foto">
			{foto && !gagal ? (
				<img src={foto} alt="" onError={() => setGagal(true)} />
			) : (
				(nama || "U").charAt(0).toUpperCase()
			)}
		</span>
	);
};

const ItemMenu = ({ item, idAktif, onPilih }) => {
	const { pathname } = useLocation();
	// Submenu yang jalurnya paling panjang menang, supaya tidak ada dua yang aktif sekaligus.
	const submenus = item.submenus || [];
	const subAktif = submenus
		.filter((sub) => cocok(pathname, sub))
		.sort((a, b) => b.path.length - a.path.length)[0];
	const aktif = cocok(pathname, item) || Boolean(subAktif);
	const [buka, setBuka] = useState(aktif);
	const acuan = useRef(null);
	useEffect(() => {
		if (!aktif) return;
		setBuka(true);
		acuan.current?.scrollIntoView({ block: "nearest" }); // menu aktif bisa berada di bawah lipatan
	}, [aktif]);

	const daftarSub = (
		<ul>
			{submenus.map((sub) => (
				<li key={sub.path}>
					<Link to={sub.path} aria-current={sub === subAktif ? "page" : undefined} onClick={onPilih}>
						{sub.label}
					</Link>
				</li>
			))}
		</ul>
	);

	return (
		<li className="sb-induk" style={{ "--sub": submenus.length }} {...sorotan}>
			<div ref={acuan} className="sb-item" data-aktif={aktif}>
				{aktif && (
					<motion.span layoutId={idAktif} className="sb-ubin" transition={{ type: "spring", stiffness: 520, damping: 40 }} />
				)}
				<Link
					to={item.path}
					className="sb-tautan"
					aria-label={item.badge > 0 ? `${item.label}, ${item.badge} baru` : item.label}
					aria-current={aktif ? "page" : undefined}
					onClick={onPilih}
				>
					<Gambar ikon={item.icon} />
					<span className="sb-teks">{item.label}</span>
					{item.tag && <span className="sb-tag">{item.tag}</span>}
					{item.badge > 0 && <span className="sb-angka">{ringkas(item.badge)}</span>}
				</Link>
				{submenus.length > 0 && (
					<button
						type="button"
						className="sb-buka"
						onClick={() => setBuka((b) => !b)}
						aria-expanded={buka}
						aria-label={`${buka ? "Tutup" : "Buka"} submenu ${item.label}`}
					>
						<ChevronDown />
					</button>
				)}
			</div>
			{submenus.length > 0 && (
				<div className="sb-sub" data-buka={buka} inert={!buka}>
					{daftarSub}
				</div>
			)}
			<div className="sb-balon" data-panel={submenus.length > 0}>
				<p>
					{item.label}
					{item.tag && <small>{item.tag}</small>}
					{item.badge > 0 && <small>{ringkas(item.badge)} baru</small>}
				</p>
				{submenus.length > 0 && daftarSub}
			</div>
		</li>
	);
};

/**
 * Sidebar bersama semua layout: dok ikon melayang di desktop, laci berdaftar lengkap di
 * layar kecil. Isi halaman di sebelahnya cukup diberi kelas `sb-isi` (harus bersaudara
 * dengan komponen ini).
 *
 * grup     : [{ title, items: [{ path, label, icon, badge?, tag?, exact?, submenus? }] }]
 * aksen    : warna ubin menu aktif, bawaan navy DPMD
 * terbuka  : laci terbuka (layar < 1024px); onTutup menutupnya
 * pengguna : { nama, keterangan, foto?, ke? } — ke = jalur halaman profil
 * aksi     : tombol ikon di kepala [{ ikon, label, onClick, badge? }]
 * children : catatan di menu akun
 */
export default function Sidebar({
	judul = "DPMD",
	keterangan = "Kabupaten Bogor",
	aksen,
	grup,
	terbuka = false,
	onTutup,
	pengguna,
	aksi = [],
	onKeluar,
	children,
}) {
	const id = useId();
	const menuAkun = useRef(null);

	const tutupLaci = () => {
		if (window.innerWidth < 1024) onTutup?.();
	};

	return (
		<MotionConfig reducedMotion="user">
			<motion.aside
				layoutRoot
				className="sb"
				data-terbuka={terbuka}
				style={{
					...(aksen && { "--sb-aksen": aksen }),
					// dipakai CSS menghitung ukuran ikon supaya dok muat di tinggi layar
					"--n": grup.reduce((n, g) => n + g.items.length, 0),
					"--g": grup.length,
					"--a": aksi.length,
				}}
			>
				<div className="sb-kepala">
					<div className="sb-induk" {...sorotan}>
						<img className="sb-logo" src="/logo-dpmd.png" alt="" />
						<div className="sb-balon"><p>{judul}<small>{keterangan}</small></p></div>
					</div>
					<span className="sb-nama">
						<strong>{judul}</strong>
						<small>{keterangan}</small>
					</span>
					{aksi.map(({ ikon: Ikon, label, onClick, badge }) => (
						<div key={label} className="sb-induk" {...sorotan}>
							<button type="button" className="sb-tombol" onClick={onClick} aria-label={badge > 0 ? `${label}, ${badge} belum dibaca` : label}>
								<Ikon />
								{badge > 0 && <span className="sb-titik" />}
							</button>
							<div className="sb-balon"><p>{label}{badge > 0 && <small>{badge} baru</small>}</p></div>
						</div>
					))}
					{onTutup && (
						<button type="button" className="sb-tombol sb-tutup" onClick={onTutup} aria-label="Tutup menu">
							<X />
						</button>
					)}
				</div>

				<motion.nav layoutScroll className="sb-nav" aria-label="Menu utama">
					{grup.map((g, i) => (
						<div key={g.title || i} className="sb-grup">
							{g.title && <p className="sb-judul">{g.title}</p>}
							<ul>
								{g.items.map((item) => (
									<ItemMenu key={item.path} item={item} idAktif={`${id}-aktif`} onPilih={tutupLaci} />
								))}
							</ul>
						</div>
					))}
				</motion.nav>

				<div className="sb-kaki sb-induk" {...sorotan}>
					<button type="button" className="sb-akun" popoverTarget={`${id}-akun`} aria-label={`Menu akun ${pengguna.nama}`}>
						<Foto nama={pengguna.nama} foto={pengguna.foto} />
						<span className="sb-nama">
							<strong>{pengguna.nama}</strong>
							<small>{pengguna.keterangan}</small>
						</span>
						<ChevronsUpDown />
					</button>
					<div className="sb-balon"><p>{pengguna.nama}<small>Akun</small></p></div>
					<div ref={menuAkun} id={`${id}-akun`} popover="auto" className="sb-menu" onClick={(e) => e.target.closest("[data-tutup]") && menuAkun.current.hidePopover()}>
						<p className="sb-nama">
							<strong>{pengguna.nama}</strong>
							<small>{pengguna.keterangan}</small>
						</p>
						{children && <p className="sb-catatan">{children}</p>}
						{pengguna.ke && (
							<Link to={pengguna.ke} data-tutup="" onClick={tutupLaci}>
								<User />
								Profil saya
							</Link>
						)}
						<TombolSuara varian="baris" />
						{onKeluar && (
							<button type="button" className="sb-keluar" data-tutup="" onClick={onKeluar}>
								<LogOut />
								Keluar
							</button>
						)}
					</div>
				</div>
			</motion.aside>

			{terbuka && <div className="sb-tirai" onClick={onTutup} aria-hidden="true" />}
		</MotionConfig>
	);
}
