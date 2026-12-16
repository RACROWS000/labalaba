/* Jalankan dari folder labalaba: node uji/uji.js [folder-berisi-xlsx] */
const fs = require('fs');
const path = require('path');
for (const f of ['baca', 'kenali', 'hitung', 'contoh']) require('../js/' + f + '.js');
const LB = globalThis.LB;

let gagal = 0, n = 0;
function cek(nama, dapat, harap) {
  n++;
  const sama = typeof harap === 'number' ? Math.abs(dapat - harap) < 0.01 || (Number.isNaN(harap) && Number.isNaN(dapat)) : JSON.stringify(dapat) === JSON.stringify(harap);
  if (!sama) { gagal++; console.log('GAGAL', nama, '| dapat', dapat, '| harap', harap); }
}
const csv = (s) => LB.bacaFile('x.csv', new TextEncoder().encode(s));
const masuk = async (s) => { const sh = await csv(s); return LB.ambil(sh, LB.kenali(sh)); };

(async () => {
  for (const [a, b] of [['Rp 45.000', 45000], ['45,000.00', 45000], ['45.000,50', 45000.5], ['IDR 1.250.000', 1250000], ['-1.250', -1250], ['(2.000)', -2000], ['Rp-500', -500], ['45rb', 45000], ['1,5 jt', 1500000], ['45000', 45000], ['0', 0], ['12,5', 12.5], [980, 980], ['', NaN], ['abc', NaN]])
    cek('angka ' + a, LB.angka(a), b);

  /* Shopee, dihitung tangan: lihat komentar di bawah. */
  const pesanan = await masuk(
    'No. Pesanan,Status Pesanan,Waktu Pesanan Dibuat,Nama Produk,Nomor Referensi SKU,Nama Variasi,Harga Setelah Diskon,Jumlah,Returned quantity,Username (Pembeli),Nama Penerima\n' +
    'A1,Selesai,2026-11-02 08:00,"Kaos, Polos",K1,L,50.000,2,0,rahasia,Orang\n' +
    'A1,Selesai,2026-11-02 08:00,Topi,T1,,50.000,1,0,rahasia,Orang\n' +
    'A2,Selesai,2026-11-05 08:00,"Kaos, Polos",K1,L,50.000,1,1,rahasia,Orang\n' +
    'A3,Batal,2026-11-06 08:00,Topi,T1,,50.000,1,0,rahasia,Orang\n' +
    'A4,Sedang Dikirim,2026-11-07 08:00,Topi,T1,,50.000,1,0,rahasia,Orang\n');
  cek('asal', pesanan.asal, 'Shopee');
  cek('data pembeli tidak ikut', /rahasia|Orang/.test(JSON.stringify([...pesanan.pesanan])), false);
  const uang = await masuk(
    'Laporan Penghasilan\nDari,2026-11-01\n\n' +
    'No.,Lihat,No. Pesanan,Biaya Administrasi,Biaya Layanan,Total Penghasilan\n' +
    '1,Order,A1,-20.000,-7.000,120.000\n1,Sku,A1,-20.000,-7.000,120.000\n2,Order,A2,0,0,-5.000\n3,Order,Z9,0,0,9.000\n');
  cek('jumlah baris penghasilan', uang.n, 3);
  const K = 'K1 | L', T = 'T1 | ';
  const h = LB.hitung([pesanan, uang], { [K]: 30000, [T]: 45000 }, { kemasan: 1000, iklan: 15000 });
  const p = Object.fromEntries(h.produk.map((x) => [x.k, x]));
  /* Kaos: terima 80.000 - 5.000, modal 60.000, kemasan 666,67 + 1.000, iklan 10.000 */
  cek('untung kaos', p[K].untung, 3333.3333);
  cek('barang kaos', p[K].barang, 2);
  /* Topi: terima 40.000, modal 45.000, kemasan 333,33, iklan 5.000 */
  cek('untung topi', p[T].untung, -10333.3333);
  cek('status topi', p[T].status, 'rugi');
  cek('total untung', h.total.untung, -7000);
  cek('total = penjumlahan', h.total.omzet - h.total.potongan - h.total.modal - h.total.kemasan - h.total.iklan, h.total.untung);
  cek('batal, menunggu, tanpa pesanan', [h.catatan.batal, h.catatan.menunggu, h.catatan.tanpaPesanan, h.catatan.tanpaPesananRp], [1, 1, 1, 9000]);
  cek('harian', h.harian.map((x) => [new Date(x.ms).getUTCDate(), x.pesanan]), [[2, 1], [5, 1]]);
  cek('jumlah harian = total', h.harian.reduce((s, x) => s + x.untung, 0), -7000);
  cek('rincian', h.rincian.map((r) => r.nilai), [20000, 7000, 8000]);
  cek('retur rusak menambah modal', LB.hitung([pesanan, uang], { [K]: 30000, [T]: 45000 }, { kemasan: 1000, iklan: 15000, returBaik: false }).total.untung, -37000);

  /* Saran harga harus benar-benar mencapai target, dan 100 rupiah di bawahnya tidak. */
  const s = p[T].saran;
  cek('saran capai target', LB.untungDiHarga(p[T], s) / s >= 0.15, true);
  cek('saran tidak berlebihan', LB.untungDiHarga(p[T], s - 100) / (s - 100) < 0.15, true);
  cek('untung di harga sekarang', LB.untungDiHarga(p[T], p[T].harga), p[T].untungSatuan);

  /* Tanpa laporan penghasilan: 15% + 1.250 per pesanan. A1, A2, A4 dihitung, A3 batal. */
  const k = LB.hitung([pesanan], {}, {});
  cek('kiraan', [k.catatan.kiraan, k.catatan.batal, k.catatan.modalKosong], [3, 1, 2]);
  cek('uang kiraan', k.total.cair, 150000 * 0.85 - 1250 + 50000 * 0.85 - 1250);

  /* File yang rentangnya tumpang tindih tidak dihitung dua kali. */
  cek('file dobel', LB.hitung([pesanan, pesanan, uang, uang], { [K]: 30000, [T]: 45000 }, { kemasan: 1000, iklan: 15000 }).total.untung, -7000);

  /* TikTok Shop: baris kedua berisi penjelasan, nomor 18 digit, diskon platform tidak mengurangi penjualan. */
  const tk = await masuk(
    'Order ID\tOrder Status\tSeller SKU\tProduct Name\tVariation\tQuantity\tSku Quantity of return\tSKU Subtotal Before Discount\tSKU Platform Discount\tSKU Seller Discount\tSKU Subtotal After Discount\tCreated Time\n' +
    'Platform unique order ID.\tStatus\tSKU\tName\tVar\tQty\tRet\tx\tx\tx\tx\tx\n' +
    '579876543210987654\tCompleted\tTB\tTotebag\tDefault\t2\t0\tIDR 100.000\tIDR 5.000\tIDR 20.000\tIDR 75.000\t16/11/2026 10:22:33\n');
  cek('tiktok', [tk.asal, tk.n, [...tk.pesanan.keys()][0]], ['TikTok Shop', 1, '579876543210987654']);
  cek('tiktok penjualan', tk.pesanan.get('579876543210987654').item[0].total, 80000);
  cek('tiktok tanggal', new Date(tk.pesanan.get('579876543210987654').ms).toISOString().slice(0, 10), '2026-11-16');

  const aneh = await masuk('No. Pesanan;Nama Produk;Harga Setelah Diskon;Jumlah\nB1;Kaos;45;1\nB2;Kaos;45;1\n');
  cek('peringatan ribuan hilang', aneh.peringatan.length, 1);
  cek('kolom asing tidak ditebak', LB.kenali(await csv('foo,bar,baz\n1,2,3\n')), null);
  for (const [nama, isi] of [['pdf', '%PDF-1.4'], ['xls', new Uint8Array([0xd0, 0xcf, 1, 2])], ['zip rusak', 'PK\u0003\u0004rusak'], ['kosong', '']]) {
    let m = null;
    try { await LB.bacaFile(nama, typeof isi === 'string' ? new TextEncoder().encode(isi) : isi); } catch (e) { m = e instanceof LB.SalahFile; }
    cek('pesan jelas untuk ' + nama, m, true);
  }

  const c = LB.contoh();
  const hc = LB.hitung(c.files.map((f) => LB.ambil(f.sheets, LB.kenali(f.sheets))), c.modal, c.atur);
  cek('contoh lengkap', [hc.produk.length, hc.catatan.modalKosong, hc.catatan.kiraan, hc.catatan.tanpaPesanan], [7, 0, 0, 0]);
  console.log('contoh: untung', Math.round(hc.total.untung), hc.produk.map((x) => x.nama + ' ' + x.status + ' ' + Math.round(x.untungSatuan)).join(' | '));

  const folder = process.argv[2];
  if (folder) for (const f of fs.readdirSync(folder).filter((x) => x.endsWith('.xlsx'))) {
    const mulai = Date.now();
    const sh = await LB.bacaFile(f, fs.readFileSync(path.join(folder, f)));
    const kn = LB.kenali(sh);
    const d = kn && LB.ambil(sh, kn);
    console.log(f, '->', d ? `${d.jenis}, ${d.n} pesanan, ${d.asal || '-'}` : 'tidak dikenal', Date.now() - mulai + 'ms');
    if (d && d.pesanan) { const o = [...d.pesanan][0]; console.log('   ', o[0], JSON.stringify(o[1])); }
    if (d && d.cair) console.log('   ', JSON.stringify([...d.cair][0]));
  }
  console.log(gagal ? `${gagal} dari ${n} GAGAL` : `${n} pemeriksaan lulus`);
  process.exitCode = gagal ? 1 : 0;
})();
