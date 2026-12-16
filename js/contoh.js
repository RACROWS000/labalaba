/* Data contoh: toko karangan. Bentuknya sama dengan laporan asli, jadi lewat pembaca yang sama. */
(function (g) {
  'use strict';
  const LB = (g.LB = g.LB || {});
  const P = [
    ['Kaos Polos Katun 24s', 'Hitam, L', 'KPS-HTM-L', 59000, 34500, 9],
    ['Kaos Polos Katun 24s', 'Putih, M', 'KPS-PTH-M', 59000, 34500, 6],
    ['Hijab Voal Motif', 'Sage', 'HVM-SGE', 39000, 17000, 8],
    ['Kaus Kaki Isi 3', 'Abu', 'KKI-ABU', 15000, 10800, 10],
    ['Totebag Kanvas', 'Natural', 'TBK-NTR', 35000, 18500, 5],
    ['Hoodie Fleece', 'Navy, XL', 'HDF-NVY-XL', 149000, 112000, 4],
    ['Topi Baseball Bordir', 'Hitam', 'TBB-HTM', 45000, 19000, 4],
  ];
  LB.contoh = function () {
    let s = 7;
    const acak = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const bobot = P.reduce((n, p) => n + p[5], 0);
    const pilih = () => { let r = acak() * bobot; for (const p of P) if ((r -= p[5]) < 0) return p; return P[0]; };
    const pesanan = [['No. Pesanan', 'Status Pesanan', 'Waktu Pesanan Dibuat', 'Nama Produk', 'Nomor Referensi SKU', 'Nama Variasi', 'Harga Setelah Diskon', 'Jumlah', 'Returned quantity']];
    const uang = [['No. Pesanan', 'Voucher disponsor oleh Penjual', 'Biaya Administrasi', 'Biaya Layanan', 'Biaya Proses Pesanan', 'Total Penghasilan']];
    for (let n = 0; n < 168; n++) {
      const tgl = 1 + Math.floor((n / 168) * 30);
      const id = '2611' + String(tgl).padStart(2, '0') + 'CTH' + String(1000 + n);
      const nasib = acak();
      const status = nasib < 0.05 ? 'Batal' : nasib < 0.09 ? 'Sedang Dikirim' : 'Selesai';
      const isi = new Set([pilih()]);
      if (acak() < 0.22) isi.add(pilih());
      let total = 0;
      const retur = status === 'Selesai' && acak() < 0.03;
      for (const p of isi) {
        const j = acak() < 0.18 ? 2 : 1;
        pesanan.push([id, status, '2026-11-' + String(tgl).padStart(2, '0') + ' 10:15', p[0], p[2], p[1], p[3].toLocaleString('id-ID'), String(j), retur ? String(j) : '0']);
        if (!retur) total += p[3] * j;
      }
      if (status !== 'Selesai') continue;
      const vou = acak() < 0.3 ? Math.round(total * 0.05) : 0;
      const adm = Math.round((total - vou) * 0.09), lay = Math.round((total - vou) * 0.055);
      uang.push([id, -vou, -adm, -lay, -1250, total - vou - adm - lay - 1250]);
    }
    const modal = {};
    for (const p of P) modal[LB.kunci({ nama: p[0], variasi: p[1], sku: p[2] })] = p[4];
    return {
      files: [
        { nama: 'contoh-pesanan-november.xlsx', sheets: [{ nama: 'orders', baris: pesanan }] },
        { nama: 'contoh-penghasilan-november.xlsx', sheets: [{ nama: 'Income', baris: uang }] },
      ],
      modal,
      atur: { kemasan: 1500, iklan: 350000, target: 15 },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
