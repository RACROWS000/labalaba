# Labalaba

Penghitung untung asli per produk untuk penjual Shopee dan TikTok Shop. Masukkan daftar pesanan dan laporan penghasilan, isi modal tiap produk, lalu lihat produk mana yang untung dan mana yang rugi.

Semuanya berjalan di browser. Tidak ada server, dan aturan di `vercel.json` (`connect-src 'none'`) membuat browser memblokir halaman ini mengirim data ke mana pun.

## Menjalankan di komputer

```
python -m http.server 8126
```

Lalu buka http://localhost:8126.

## Isi folder

| File | Isinya |
|---|---|
| `js/baca.js` | Membaca file .xlsx dan .csv |
| `js/kenali.js` | Mengenali kolom laporan. Kalau marketplace mengganti nama kolom, tambahkan nama barunya di sini |
| `js/hitung.js` | Rumus untung dan saran harga |
| `js/contoh.js` | Data contoh dari toko karangan |
| `js/app.js` | Tampilan dan interaksi |
| `css/gaya.css` | Gaya. Semua warna diatur di bagian paling atas |
| `js/grafik.js` | Grafik harian dan batang arus uang |
| `uji/uji.js` | Pemeriksaan hitungan, jalankan dengan `node uji/uji.js` |

## Cara menghitung

Untung = uang yang diterima dari marketplace − modal − kemasan − iklan.

- Uang yang diterima per pesanan dibagi ke tiap barang sesuai porsi harganya.
- Biaya iklan dibagi ke tiap produk sesuai porsi penjualannya.
- Pesanan yang uangnya belum cair tidak dihitung.
- Tanpa laporan penghasilan, potongan memakai perkiraan yang bisa diubah.

## Data yang disimpan

Modal dan biaya disimpan di localStorage, isi laporan di IndexedDB, keduanya hanya di browser pengguna. Nama, alamat, dan nomor telepon pembeli tidak diambil dari file.

## Deploy

Hubungkan repo ini di vercel.com/new dan biarkan semua pengaturannya.
