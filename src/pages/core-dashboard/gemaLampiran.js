// Membaca berkas unggahan di peramban menjadi lampiran untuk Gema.
export const MAKS_TEKS = 16000;

const MAKS_BERKAS = 20 * 1024 * 1024;
const MAKS_GAMBAR = 5 * 1024 * 1024;

const bacaPdf = async (file) => {
	const pdfjsLib = await import('pdfjs-dist');
	const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
	pdfjsLib.GlobalWorkerOptions.workerSrc = `${workerUrl}?v=mjs2`;
	const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
	let teks = '';
	for (let n = 1; n <= pdf.numPages && teks.length <= MAKS_TEKS; n++) {
		const halaman = await pdf.getPage(n);
		const { items } = await halaman.getTextContent();
		teks += `\n[Halaman ${n}]\n` + items.map((it) => it.str + (it.hasEOL ? '\n' : ' ')).join('');
	}
	if (!teks.replace(/\[Halaman \d+\]/g, '').trim()) {
		throw new Error('PDF ini berisi gambar hasil pindaian. Unggah foto/tangkapan layar halamannya saja.');
	}
	return teks;
};

const bacaExcel = async (file) => {
	const XLSX = await import('xlsx');
	const buku = XLSX.read(await file.arrayBuffer());
	return buku.SheetNames
		.map((nama) => `# Sheet: ${nama}\n` + XLSX.utils.sheet_to_csv(buku.Sheets[nama]))
		.join('\n');
};

const bacaDataUrl = (file) => new Promise((resolve, reject) => {
	const pembaca = new FileReader();
	pembaca.onload = () => resolve(pembaca.result);
	pembaca.onerror = () => reject(new Error('Gagal membaca berkas'));
	pembaca.readAsDataURL(file);
});

export const bacaLampiran = async (file, { bolehGambar }) => {
	if (file.size > MAKS_BERKAS) throw new Error('Berkas terlalu besar (maks 20 MB)');
	const ekstensi = (file.name.split('.').pop() || '').toLowerCase();
	let isi;

	if (ekstensi === 'pdf') isi = await bacaPdf(file);
	else if (['xlsx', 'xls', 'csv'].includes(ekstensi)) isi = await bacaExcel(file);
	else if (['txt', 'md', 'json', 'sql', 'js', 'py', 'log'].includes(ekstensi)) isi = await file.text();
	else if (['png', 'jpg', 'jpeg', 'webp'].includes(ekstensi)) {
		if (!bolehGambar) throw new Error('Pembaca gambar Gema belum aktif');
		if (file.size > MAKS_GAMBAR) throw new Error('Gambar maks 5 MB');
		if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Format gambar tidak dikenali. Pakai PNG, JPG, atau WebP.');
		return { nama: file.name, jenis: 'gambar', isi: await bacaDataUrl(file), terpotong: false };
	} else if (ekstensi === 'doc' || ekstensi === 'docx') {
		throw new Error('Word belum didukung. Simpan sebagai PDF dulu.');
	} else {
		throw new Error('Jenis berkas belum didukung (PDF, Excel, CSV, teks, atau gambar).');
	}

	const terpotong = isi.length > MAKS_TEKS;
	return { nama: file.name, jenis: 'teks', isi: terpotong ? isi.slice(0, MAKS_TEKS) : isi, terpotong };
};
