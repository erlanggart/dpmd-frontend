import { useEffect, useState } from "react";
import { FiLock, FiEye, FiEyeOff } from "react-icons/fi";
import { LuLogOut } from "react-icons/lu";
import api from "../../api";
import { useAuth } from "../../context/AuthContext";
import { showAlert } from "../../components/AlertPopup";
import { getAvatarUrl } from "../../utils/avatarUtils";

// Tab Profil PWA perangkat desa: identitas, ganti kata sandi, dan Keluar.

const INPUT = "h-11 w-full rounded-xl border border-slate-200 px-3 pr-11 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500";

const Isian = ({ label, value, onChange, autoComplete }) => {
	const [lihat, setLihat] = useState(false);
	return (
		<label className="block">
			<span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
			<div className="relative">
				<input type={lihat ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)}
					autoComplete={autoComplete} className={INPUT} />
				<button type="button" onClick={() => setLihat((v) => !v)} tabIndex={-1}
					className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-slate-400"
					aria-label={lihat ? "Sembunyikan sandi" : "Tampilkan sandi"}>
					{lihat ? <FiEyeOff className="h-4 w-4" /> : <FiEye className="h-4 w-4" />}
				</button>
			</div>
		</label>
	);
};

const ProfilPerangkat = ({ onKeluar }) => {
	const { user } = useAuth();
	const [data, setData] = useState(null);
	const [memuat, setMemuat] = useState(true);
	const [lama, setLama] = useState("");
	const [baru, setBaru] = useState("");
	const [ulang, setUlang] = useState("");
	const [galat, setGalat] = useState("");
	const [mengirim, setMengirim] = useState(false);

	useEffect(() => {
		let batal = false;
		api.get(`/absensi-perangkat/check-eligible?_t=${Date.now()}`)
			.then((res) => { if (!batal) setData(res.data.data); })
			.catch(() => {})
			.finally(() => { if (!batal) setMemuat(false); });
		return () => { batal = true; };
	}, []);

	const nama = data?.nama || user?.name || "";
	const foto = getAvatarUrl(data?.foto || user?.avatar);
	const kecamatan = typeof data?.desa?.kecamatan === "string" ? data.desa.kecamatan : data?.desa?.kecamatan?.nama;

	const simpan = async (e) => {
		e.preventDefault();
		if (!lama || !baru || !ulang) return setGalat("Semua isian wajib diisi");
		if (baru.length < 8) return setGalat("Sandi baru minimal 8 karakter");
		if (baru === lama) return setGalat("Sandi baru tidak boleh sama dengan sandi saat ini");
		if (baru !== ulang) return setGalat("Ulangi sandi baru tidak sama");
		setGalat("");
		setMengirim(true);
		try {
			await api.put("/settings/change-password", { current_password: lama, new_password: baru, confirm_password: ulang });
			showAlert({ icon: "success", title: "Berhasil", text: "Kata sandi diganti", timer: 1800 });
			setLama(""); setBaru(""); setUlang("");
		} catch (err) {
			setGalat(err.response?.data?.message || "Gagal mengganti kata sandi");
		} finally {
			setMengirim(false);
		}
	};

	const keluar = async () => {
		const r = await showAlert({
			icon: "warning", title: "Keluar dari aplikasi?", showCancelButton: true,
			confirmButtonText: "Keluar", cancelButtonText: "Batal",
		});
		if (r?.isConfirmed) onKeluar();
	};

	return (
		<div className="fixed inset-0 z-[70] overflow-y-auto bg-slate-50 pt-[env(safe-area-inset-top)]">
			<div className="mx-auto max-w-lg space-y-4 px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
				<div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-slate-950 via-[#112642] to-slate-900 p-5 text-white shadow-xl shadow-slate-900/25">
					<div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-brand-600/25 blur-3xl" />
					<div className="pointer-events-none absolute -bottom-12 -left-8 h-36 w-36 rounded-full bg-sky-500/20 blur-3xl" />
					<div className="relative">
						<p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/60">Profil</p>
						{memuat ? (
							<div className="mt-3 flex animate-pulse items-center gap-3">
								<div className="h-16 w-16 rounded-2xl bg-white/15" />
								<div className="space-y-2"><div className="h-4 w-40 rounded bg-white/15" /><div className="h-3 w-28 rounded bg-white/10" /></div>
							</div>
						) : (
							<div className="mt-3 flex items-center gap-3">
								{foto ? (
									<img src={foto} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-2 ring-white/25" />
								) : (
									<div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-2xl font-black ring-2 ring-white/25">
										{nama.charAt(0).toUpperCase()}
									</div>
								)}
								<div className="min-w-0">
									<p className="truncate text-lg font-black">{nama}</p>
									{data?.jabatan && <p className="truncate text-xs text-white/70">{data.jabatan}</p>}
									{data?.desa?.nama && (
										<p className="truncate text-[11px] text-white/55">{`Desa ${data.desa.nama}${kecamatan ? `, Kec. ${kecamatan}` : ""}`}</p>
									)}
									{data?.nipd && (
										<span className="mt-1.5 inline-block rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold ring-1 ring-white/15">NIPD {data.nipd}</span>
									)}
								</div>
							</div>
						)}
					</div>
				</div>

				<form onSubmit={simpan} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
					<div>
						<h2 className="flex items-center gap-2 text-sm font-bold text-slate-800"><FiLock className="h-4 w-4" /> Ganti Kata Sandi</h2>
						<p className="mt-0.5 text-xs text-slate-500">Minimal 8 karakter dan berbeda dari sandi saat ini.</p>
					</div>
					<Isian label="Sandi saat ini" value={lama} onChange={setLama} autoComplete="current-password" />
					<Isian label="Sandi baru" value={baru} onChange={setBaru} autoComplete="new-password" />
					<Isian label="Ulangi sandi baru" value={ulang} onChange={setUlang} autoComplete="new-password" />
					{galat && <p className="text-xs text-red-600">{galat}</p>}
					<button type="submit" disabled={mengirim}
						className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 font-bold text-white disabled:opacity-60">
						{mengirim && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
						Simpan Sandi
					</button>
				</form>

				<button onClick={keluar}
					className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white font-bold text-red-600">
					<LuLogOut className="h-4 w-4" /> Keluar
				</button>
			</div>
		</div>
	);
};

export default ProfilPerangkat;
