// Berjalan di dunia halaman SIPD (world MAIN). Hanya MENGAMATI request yang dikirim
// aplikasi SIPD sendiri untuk menyalin header Authorization/x-* dan alamat API daftar
// sub kegiatan. Tidak mengubah request dan tidak memanggil endpoint refresh token.
(() => {
	const AWALAN = '/penganggaran/v1/';

	const amati = (url, headers) => {
		try {
			const u = new URL(url, location.href);
			if (u.origin !== location.origin || !u.pathname.startsWith(AWALAN)) return;
			const salinan = {};
			for (const [k, v] of Object.entries(headers || {})) {
				const kecil = k.toLowerCase();
				if (kecil === 'authorization' || kecil.startsWith('x-')) salinan[kecil] = String(v);
			}
			if (!salinan.authorization) return;
			const urlDaftar = /\/sub-kegiatan$/.test(u.pathname) && u.searchParams.has('page') ? u.href : null;
			window.postMessage({ sumber: 'dpmd-tangkap-sipd', headers: salinan, urlDaftar }, location.origin);
		} catch {
			// Pengamatan tidak boleh mengganggu aplikasi SIPD.
		}
	};

	const fetchAsli = window.fetch;
	window.fetch = function (input, init) {
		try {
			const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
			const h = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
			amati(url, Object.fromEntries(h.entries()));
		} catch {
			// abaikan
		}
		return fetchAsli.apply(this, arguments);
	};

	const proto = XMLHttpRequest.prototype;
	const buka = proto.open;
	const pasangHeader = proto.setRequestHeader;
	const kirim = proto.send;
	proto.open = function (_metode, url) {
		this.__dpmdUrl = url;
		this.__dpmdHeader = {};
		return buka.apply(this, arguments);
	};
	proto.setRequestHeader = function (k, v) {
		if (this.__dpmdHeader) this.__dpmdHeader[k] = v;
		return pasangHeader.apply(this, arguments);
	};
	proto.send = function () {
		if (this.__dpmdUrl) amati(this.__dpmdUrl, this.__dpmdHeader);
		return kirim.apply(this, arguments);
	};
})();
