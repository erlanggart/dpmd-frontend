// Content script (dunia terisolasi) di tab SIPD. Menyimpan header sesi yang ditangkap
// sipd-tangkap.js HANYA di memori tab ini, lalu menjalankan request baca ke API SIPD
// atas permintaan latar.js. Request berangkat dari asal sipd.kemendagri.go.id dengan
// cookie sesi pengguna, sama seperti aplikasi SIPD sendiri.
let kepala = null;
const AWALAN = `${location.origin}/penganggaran/v1/`;
const jeda = (ms) => new Promise((r) => setTimeout(r, ms));

window.addEventListener('message', (e) => {
	if (e.source !== window || e.origin !== location.origin || e.data?.sumber !== 'dpmd-tangkap-sipd') return;
	kepala = e.data.headers;
	if (e.data.urlDaftar?.startsWith(AWALAN)) chrome.storage.local.set({ urlDaftar: e.data.urlDaftar });
});

async function ambil(url, bentuk) {
	if (!url.startsWith(AWALAN)) return { galat: 'Alamat SIPD tidak sah', fatal: true };
	if (!kepala) {
		return { galat: 'Token SIPD belum tertangkap. Muat ulang (F5) tab SIPD, tunggu sampai halamannya tampil, lalu klik Sinkron lagi.', fatal: true };
	}
	const r = await fetch(url, { headers: kepala, credentials: 'include' });
	if (r.status === 401 || r.status === 403) {
		return { galat: `SIPD menolak (${r.status}): sesi habis atau tidak berhak. Muat ulang (F5) tab SIPD lalu ulangi.`, fatal: true };
	}
	if (r.status === 429) return { galat: 'SIPD membatasi akses (429). Tunggu beberapa menit lalu ulangi.', fatal: true };
	if (!r.ok) return { galat: `SIPD membalas ${r.status}` };
	return bentuk === 'json' ? { json: await r.json() } : { teks: await r.text() };
}

async function tarikDaftar() {
	const { urlDaftar } = await chrome.storage.local.get('urlDaftar');
	if (!urlDaftar) {
		return { galat: 'Alamat daftar sub kegiatan belum dikenali. Di SIPD buka menu Penganggaran → Sub Kegiatan Belanja sekali, lalu klik Sinkron lagi.', fatal: true };
	}
	const items = [];
	for (let page = 1; page <= 20; page++) {
		const u = new URL(urlDaftar);
		u.searchParams.set('page', String(page));
		u.searchParams.set('limit', '100');
		const r = await ambil(u.href, 'json');
		if (r.galat) return r;
		const isi = Array.isArray(r.json?.items) ? r.json.items : [];
		items.push(...isi);
		if (!isi.length || items.length >= Number(r.json?.meta?.total ?? 0)) break;
		await jeda(500);
	}
	if (!items.length) return { galat: 'Daftar sub kegiatan dari SIPD kosong. Pastikan tahun & SKPD yang dipilih di SIPD benar.', fatal: true };
	return { items };
}

chrome.runtime.onMessage.addListener((m, _pengirim, balas) => {
	const kerja =
		m?.jenis === 'DAFTAR' ? tarikDaftar()
		: m?.jenis === 'RKA' && /^\d+$/.test(String(m.id)) ? ambil(`${AWALAN}laporan/rka-skpd/sub-kegiatan/${m.id}`, 'teks')
		: null;
	if (!kerja) return false;
	kerja.then(balas, (e) => balas({ galat: `Gagal menghubungi SIPD: ${e.message}` }));
	return true; // balasan asinkron
});
