// Persetujuan pengajuan cuti perangkat desa oleh operator desa.
import React from "react";
import toast from "react-hot-toast";
import { FiCalendar, FiPaperclip } from "react-icons/fi";
import api from "../../../api";
import { getAvatarUrl } from "../../../utils/avatarUtils";
import Modal from "./Modal";
import { Avatar, Badge, Button, Card, EmptyState, Select, Skeleton } from "./ui";

const BASE = "/absensi-perangkat/admin/cuti";

const fmtTgl = (iso) =>
	new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
const rentang = (p) =>
	p.tanggal_mulai === p.tanggal_selesai ? fmtTgl(p.tanggal_mulai) : `${fmtTgl(p.tanggal_mulai)} – ${fmtTgl(p.tanggal_selesai)}`;
const namaDari = (u) => u?.pegawai?.nama_pegawai || u?.name || "-";

const STATUS = {
	menunggu: { label: "Menunggu", tone: "amber" },
	disetujui: { label: "Disetujui", tone: "green" },
	ditolak: { label: "Ditolak", tone: "rose" },
};

const PengajuanCutiPanel = ({ onBerubah }) => {
	const [filter, setFilter] = React.useState("menunggu");
	const [data, setData] = React.useState([]);
	const [menunggu, setMenunggu] = React.useState(0);
	const [loading, setLoading] = React.useState(true);
	const [prosesId, setProsesId] = React.useState(null);
	const [tolak, setTolak] = React.useState(null); // pengajuan yang akan ditolak
	const [alasanTolak, setAlasanTolak] = React.useState("");

	const muat = React.useCallback(async () => {
		try {
			const res = await api.get(BASE, { params: { status: filter } });
			setData(res.data?.data || []);
			setMenunggu(res.data?.meta?.menunggu || 0);
		} catch (err) {
			toast.error(err.response?.data?.message || "Gagal memuat pengajuan cuti");
		} finally {
			setLoading(false);
		}
	}, [filter]);

	React.useEffect(() => {
		setLoading(true);
		muat();
	}, [muat]);

	const putuskan = async (p, keputusan, alasan) => {
		setProsesId(p.id);
		try {
			const res = await api.post(`${BASE}/${p.id}/putuskan`, { keputusan, alasan_tolak: alasan });
			toast.success(res.data?.message || "Tersimpan");
			setTolak(null);
			setAlasanTolak("");
			await muat();
			onBerubah?.();
		} catch (err) {
			toast.error(err.response?.data?.message || "Gagal memproses pengajuan");
		} finally {
			setProsesId(null);
		}
	};

	const setujui = (p) => {
		if (window.confirm(`Setujui cuti ${namaDari(p.user)} ${rentang(p)}? Hari kerja di rentang ini akan tercatat Cuti.`)) putuskan(p, "setujui");
	};

	return (
		<Card>
			<div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
				<div>
					<h2 className="text-sm font-semibold text-slate-900">Pengajuan Cuti</h2>
					<p className="mt-0.5 text-xs text-slate-500">{menunggu > 0 ? `${menunggu} pengajuan menunggu keputusan` : "Tidak ada pengajuan menunggu"}</p>
				</div>
				<Select value={filter} onChange={(e) => setFilter(e.target.value)} className="w-auto" aria-label="Filter status cuti">
					<option value="menunggu">Menunggu</option>
					<option value="semua">Semua</option>
				</Select>
			</div>

			{loading ? (
				<div className="space-y-3 p-5">
					<Skeleton className="h-14" />
					<Skeleton className="h-14" />
				</div>
			) : data.length === 0 ? (
				<EmptyState icon={FiCalendar} title="Tidak ada pengajuan cuti" />
			) : (
				<ul className="divide-y divide-slate-100">
					{data.map((p) => {
						const st = STATUS[p.status] || STATUS.menunggu;
						return (
							<li key={p.id} className="flex flex-wrap items-start gap-3 px-5 py-4">
								<Avatar name={namaDari(p.user)} src={p.user?.avatar ? getAvatarUrl(p.user.avatar) : null} />
								<div className="min-w-0 flex-1">
									<div className="flex flex-wrap items-center gap-2">
										<p className="text-sm font-semibold text-slate-900">{namaDari(p.user)}</p>
										<Badge tone={st.tone}>{st.label}</Badge>
									</div>
									{p.user?.pegawai?.jabatan && <p className="text-xs text-slate-500">{p.user.pegawai.jabatan}</p>}
									<p className="mt-1 text-xs font-medium text-slate-700">
										{rentang(p)} · {p.hari_kerja} hari kerja
									</p>
									<p className="mt-1 text-xs text-slate-600">{p.alasan}</p>
									{p.surat && (
										<a href={getAvatarUrl(`/storage/${p.surat}`)} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:underline">
											<FiPaperclip className="h-3 w-3" /> Lihat surat
										</a>
									)}
									{p.status === "disetujui" && <p className="mt-1 text-xs text-emerald-700">{p.hari_dicatat ?? 0} hari dicatat</p>}
									{p.status === "ditolak" && <p className="mt-1 text-xs text-rose-700">Ditolak: {p.alasan_tolak}</p>}
									<p className="mt-1 text-[11px] text-slate-400">
										Diajukan {new Date(p.created_at).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
									</p>
								</div>
								{p.status === "menunggu" && (
									<div className="flex items-center gap-2">
										<Button size="sm" onClick={() => setujui(p)} disabled={prosesId === p.id}>Setujui</Button>
										<Button size="sm" variant="secondary" onClick={() => { setAlasanTolak(""); setTolak(p); }} disabled={prosesId === p.id}>Tolak</Button>
									</div>
								)}
							</li>
						);
					})}
				</ul>
			)}

			<Modal
				open={!!tolak}
				onClose={() => setTolak(null)}
				title="Tolak pengajuan cuti"
				description={tolak ? `${namaDari(tolak.user)} · ${rentang(tolak)}` : ""}
				size="sm"
				footer={
					<div className="flex justify-end gap-2">
						<Button variant="secondary" onClick={() => setTolak(null)}>Batal</Button>
						<Button variant="danger" onClick={() => putuskan(tolak, "tolak", alasanTolak.trim())} disabled={!alasanTolak.trim() || prosesId === tolak?.id}>Tolak</Button>
					</div>
				}
			>
				<textarea
					value={alasanTolak}
					onChange={(e) => setAlasanTolak(e.target.value)}
					rows={3}
					placeholder="Alasan penolakan (wajib)..."
					className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-[13px] text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15"
				/>
			</Modal>
		</Card>
	);
};

export default PengajuanCutiPanel;
