# DPMD Sinkron SIPD (ekstensi Chrome)

Menarik RKA SKPD dari SIPD Penganggaran ke Super App (Core Dashboard → RKA SIPD) memakai sesi login SIPD pegawai sendiri. Server Super App tidak pernah login ke SIPD dan tidak menyimpan password SIPD.

## Pasang (sekali per komputer)
1. Salin folder `ekstensi-sipd` ke komputer pegawai.
2. Buka `chrome://extensions`, aktifkan **Developer mode**.
3. **Load unpacked** → pilih folder `ekstensi-sipd`.

## Pakai
1. Tab 1: login SIPD Penganggaran, pilih **tahun** yang akan ditarik. Sekali saja per komputer: buka menu **Penganggaran → Sub Kegiatan Belanja** supaya ekstensi mengenali alamat daftarnya.
2. Tab 2: Super App → Core Dashboard → **RKA SIPD** → pilih tahun yang sama → **Sinkron dari SIPD**.
3. Biarkan kedua tab terbuka sampai selesai (±1–2 menit untuk 75 sub kegiatan).

Bila muncul "Token SIPD belum tertangkap" atau "Tab SIPD belum tersambung", muat ulang (F5) tab SIPD lalu ulangi.

## Cara kerja & keamanan
- `sipd-tangkap.js` hanya mengamati request yang dikirim aplikasi SIPD sendiri untuk menyalin header `Authorization`/`x-*`. Ekstensi ini tidak memanggil refresh token. Header disimpan di memori tab, tidak di disk.
- `sipd.js` hanya mengirim GET ke `sipd.kemendagri.go.id/penganggaran/v1/` dengan jeda antar-request.
- `latar.js` mengirim hasil ke API Super App hanya bila alamatnya ada di daftar `API_DIIZINKAN`.
- Domain Super App baru: tambahkan di `manifest.json` (`host_permissions` + `content_scripts`) dan di `API_DIIZINKAN` (`latar.js`), lalu naikkan `version`.
