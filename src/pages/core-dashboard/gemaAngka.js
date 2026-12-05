// Mengubah nilai sel berformat ('Rp 1.234.567', '1.234,5', '45%') menjadi angka.
// Aturannya sama persis dengan backend.
export const keAngka = (v) => {
	if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
	if (typeof v !== 'string') return NaN;
	const s = v.trim().replace(/Rp|%|\s|\u00a0/g, '');
	if (/^-?[\d.]+,\d+$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
	if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
	if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
	if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
	return NaN;
};
