// Percobaan absen yang ditolak sistem (di luar radius, dll) — bukti untuk keluhan jam telat.
import React from "react";
import toast from "react-hot-toast";
import { FiAlertTriangle, FiMapPin } from "react-icons/fi";
import api from "../../../api";
import { getAvatarUrl } from "../../../utils/avatarUtils";
import { Avatar, Badge, Card, CardHeader, EmptyState, Input, Skeleton } from "./ui";

const getTodayKeyWIB = () =>
	new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

const namaDari = (u) => u?.pegawai?.nama_pegawai || u?.name || "-";

// Ringkasan hasil akhir hari itu di kanan nama.
const BadgeHasil = ({ hasil }) => {
	if (!hasil) return <Badge tone="rose">Tidak berhasil</Badge>;
	if (hasil.jam_masuk) return <Badge tone="green">Berhasil masuk {hasil.jam_masuk.slice(0, 5)}</Badge>;
	return <Badge tone="slate" className="capitalize">{hasil.status}</Badge>;
};

const AbsenDitolakPanel = ({ base, query = "", tanggalAwal }) => {
	const [tanggal, setTanggal] = React.useState(tanggalAwal || getTodayKeyWIB);
	const [data, setData] = React.useState([]);
	const [loading, setLoading] = React.useState(true);

	React.useEffect(() => {
		if (tanggalAwal) setTanggal(tanggalAwal);
	}, [tanggalAwal]);

	React.useEffect(() => {
		let batal = false;
		setLoading(true);
		api.get(`${base}/ditolak?tanggal=${tanggal}${query}`)
			.then((res) => !batal && setData(res.data?.data || []))
			.catch((err) => {
				if (batal) return;
				setData([]);
				toast.error(err.response?.data?.message || "Gagal memuat absen ditolak");
			})
			.finally(() => !batal && setLoading(false));
		return () => {
			batal = true;
		};
	}, [base, tanggal, query]);

	// Kelompokkan per user; urut menurut percobaan pertama (terawal di atas), percobaan urut jam naik.
	const kelompok = React.useMemo(() => {
		const peta = new Map();
		[...data].sort((a, b) => a.jam.localeCompare(b.jam)).forEach((r) => {
			if (!peta.has(r.user_id)) peta.set(r.user_id, { user: r.user, hasil: r.hasil, percobaan: [] });
			peta.get(r.user_id).percobaan.push(r);
		});
		return [...peta.values()];
	}, [data]);

	return (
		<Card>
			<CardHeader
				icon={FiAlertTriangle}
				title="Absen Ditolak"
				description="Percobaan absen yang ditolak sistem — untuk memeriksa keluhan jam telat."
				action={<Input type="date" value={tanggal} max={getTodayKeyWIB()} onChange={(e) => e.target.value && setTanggal(e.target.value)} className="w-40" />}
			/>
			{loading ? (
				<div className="space-y-3 p-5">
					<Skeleton className="h-14" />
					<Skeleton className="h-14" />
				</div>
			) : kelompok.length === 0 ? (
				<EmptyState icon={FiAlertTriangle} title="Tidak ada absen yang ditolak pada tanggal ini" />
			) : (
				<ul className="divide-y divide-slate-100">
					{kelompok.map(({ user, hasil, percobaan }) => (
						<li key={percobaan[0].user_id} className="px-5 py-4">
							<div className="flex flex-wrap items-center gap-3">
								<Avatar name={namaDari(user)} src={user?.avatar ? getAvatarUrl(user.avatar) : null} />
								<div className="min-w-0 flex-1">
									<p className="text-sm font-semibold text-slate-900">{namaDari(user)}</p>
									{user?.desa?.nama && <p className="text-xs text-slate-500">{user.desa.nama}</p>}
								</div>
								<BadgeHasil hasil={hasil} />
							</div>
							<ul className="mt-3 space-y-2 border-l-2 border-slate-100 pl-4">
								{percobaan.map((p) => (
									<li key={p.id} className="text-xs">
										<div className="flex flex-wrap items-center gap-2">
											<span className="font-semibold tabular-nums text-slate-800">{p.jam}</span>
											<Badge tone={p.jenis === "masuk" ? "blue" : "amber"}>{p.jenis === "masuk" ? "Masuk" : "Pulang"}</Badge>
											{p.latitude != null && p.longitude != null && (
												<a href={`https://www.google.com/maps?q=${p.latitude},${p.longitude}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-sky-600 hover:underline">
													<FiMapPin className="h-3 w-3" /> Lihat lokasi
												</a>
											)}
										</div>
										<p className="mt-1 text-slate-600">{p.alasan}</p>
										{(p.jarak != null || p.akurasi != null) && (
											<p className="mt-0.5 text-slate-500">
												{p.jarak != null && `Jarak ${Math.round(p.jarak)} m / radius ${Math.round(p.radius ?? 0)} m`}
												{p.jarak != null && p.akurasi != null && " · "}
												{p.akurasi != null && `Akurasi GPS ±${Math.round(p.akurasi)} m`}
											</p>
										)}
									</li>
								))}
							</ul>
						</li>
					))}
				</ul>
			)}
		</Card>
	);
};

export default AbsenDitolakPanel;
