// Content script di Super App DPMD: jembatan antara halaman Core Dashboard → RKA SIPD
// (window.postMessage) dan latar.js (chrome.runtime).
const keHalaman = (pesan) => window.postMessage({ sumber: 'dpmd-ekstensi-sipd', ...pesan }, location.origin);

window.addEventListener('message', (e) => {
	if (e.source !== window || e.origin !== location.origin || e.data?.sumber !== 'dpmd-superapp') return;
	const d = e.data;
	if (d.jenis === 'PING') keHalaman({ jenis: 'SIAP', versi: chrome.runtime.getManifest().version });
	if (d.jenis === 'SIPD_SINKRON') {
		chrome.runtime
			.sendMessage({ jenis: 'SIPD_SINKRON', tahun: d.tahun, token: d.token, apiBase: d.apiBase })
			.catch((err) => keHalaman({ jenis: 'GALAT', pesan: `Ekstensi tidak merespons: ${err.message}. Muat ulang halaman ini.` }));
	}
});

// Umumkan diri juga tanpa diminta, untuk halaman yang sudah mengirim PING sebelum skrip ini siap.
keHalaman({ jenis: 'SIAP', versi: chrome.runtime.getManifest().version });

chrome.runtime.onMessage.addListener((m) => {
	if (['DITERIMA', 'PROGRES', 'SELESAI', 'GALAT'].includes(m?.jenis)) keHalaman(m);
});
