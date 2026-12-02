// Service worker: mengatur satu putaran sinkron. Meminta tab SIPD mengambil daftar
// sub kegiatan & HTML RKA satu per satu (pelan, agar tidak memicu pembatas SIPD),
// lalu meneruskannya ke API Super App memakai token login Super App pengguna.

// Token Super App hanya boleh dikirim ke asal ini.
const API_DIIZINKAN = ['https://dpmdbogorkab.id', 'https://dpmd.bogorkab.go.id', 'http://localhost:3001'];
const JEDA_MS = 800;
const jeda = (ms) => new Promise((r) => setTimeout(r, ms));
let sedangJalan = false;

class GalatFatal extends Error {}

chrome.runtime.onMessage.addListener((m, pengirim, balas) => {
	if (m?.jenis !== 'SIPD_SINKRON' || !pengirim.tab?.id) return false;
	sinkron(m, pengirim.tab.id);
	balas({ ok: true });
	return false;
});

async function sinkron({ tahun, token, apiBase }, tabApp) {
	const lapor = (pesan) => chrome.tabs.sendMessage(tabApp, pesan).catch(() => {});
	if (sedangJalan) return lapor({ jenis: 'GALAT', pesan: 'Sinkron lain masih berjalan. Tunggu sampai selesai.' });
	sedangJalan = true;
	try {
		lapor({ jenis: 'DITERIMA' });
		const th = Number(tahun);
		if (!Number.isInteger(th) || th < 2020 || th > 2100) throw new GalatFatal('Tahun tidak sah');
		if (!token) throw new GalatFatal('Sesi Super App tidak ditemukan. Login ulang Super App.');
		let dasar;
		try {
			dasar = new URL(apiBase);
		} catch {
			throw new GalatFatal('Alamat API Super App tidak sah');
		}
		if (!API_DIIZINKAN.includes(dasar.origin)) throw new GalatFatal(`Alamat API ${dasar.origin} tidak diizinkan ekstensi`);
		const akar = dasar.href.endsWith('/') ? dasar.href : `${dasar.href}/`;

		const [tabSipd] = await chrome.tabs.query({ url: 'https://sipd.kemendagri.go.id/penganggaran/*' });
		if (!tabSipd) {
			throw new GalatFatal(`Buka dan login SIPD Penganggaran (sipd.kemendagri.go.id/penganggaran) di tab lain, pastikan tahun ${th} terpilih, lalu klik Sinkron lagi.`);
		}

		const sipd = async (pesan) => {
			let r;
			try {
				r = await chrome.tabs.sendMessage(tabSipd.id, pesan);
			} catch {
				throw new GalatFatal('Tab SIPD belum tersambung dengan ekstensi. Muat ulang (F5) tab SIPD lalu ulangi.');
			}
			if (!r) throw new GalatFatal('Tab SIPD tidak menjawab. Muat ulang (F5) tab SIPD lalu ulangi.');
			if (r.galat) throw r.fatal ? new GalatFatal(r.galat) : new Error(r.galat);
			return r;
		};

		const kirim = async (jalur, body) => {
			const r = await fetch(new URL(jalur, akar), {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
				body: JSON.stringify(body),
			});
			const d = await r.json().catch(() => ({}));
			const pesan = d.message || `Super App membalas ${r.status}`;
			if (r.status === 401 || r.status === 403) throw new GalatFatal(`Super App menolak (${r.status}): ${pesan}. Login ulang Super App.`);
			// 409 tahun: tahun di SIPD berbeda, semua sub kegiatan pasti gagal → hentikan.
			if (r.status === 409 && /tahun/i.test(pesan)) throw new GalatFatal(pesan);
			if (!r.ok) throw new Error(pesan);
			return d.data;
		};

		const { items } = await sipd({ jenis: 'DAFTAR' });
		await kirim('sipd/sub-kegiatan', { tahun: th, items });

		const gagal = [];
		let tidakCocok = 0;
		for (let i = 0; i < items.length; i++) {
			const it = items[i];
			const nama = String(it.nama_sub_giat || '').replace(/\s+/g, ' ').trim();
			try {
				const { teks } = await sipd({ jenis: 'RKA', id: it.id_sub_bl });
				const hasil = await kirim(`sipd/rka/${it.id_sub_bl}`, { tahun: th, html: teks });
				if (!hasil?.cocok) tidakCocok++;
			} catch (e) {
				if (e instanceof GalatFatal) throw e;
				gagal.push({ id_sub_bl: it.id_sub_bl, nama, pesan: e.message });
			}
			lapor({ jenis: 'PROGRES', selesai: i + 1, total: items.length, nama });
			await jeda(JEDA_MS);
		}
		lapor({ jenis: 'SELESAI', jumlah: items.length, tidakCocok, gagal });
	} catch (e) {
		lapor({ jenis: 'GALAT', pesan: e.message });
	} finally {
		sedangJalan = false;
	}
}
