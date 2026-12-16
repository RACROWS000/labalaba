/* Mengenali jenis laporan dan kolomnya, lalu mengambil kolom yang perlu saja.
   Nama, alamat, dan nomor telepon pembeli tidak pernah diambil. */
(function (g) {
  'use strict';
  const LB = (g.LB = g.LB || {});
  const rapi = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  /* Nama kolom yang dikenal. Kalau marketplace mengganti nama kolom, tambahkan di sini. */
  const KOLOM = {
    pesanan: {
      id: { label: 'Nomor pesanan', wajib: 1, al: ['no pesanan', 'nomor pesanan', 'order id', 'order sn', 'id pesanan', 'order no', 'order number', 'nomor invoice'] },
      nama: { label: 'Nama produk', wajib: 1, al: ['nama produk', 'product name', 'nama barang', 'item name'] },
      jumlah: { label: 'Jumlah barang', wajib: 1, al: ['jumlah', 'quantity', 'qty', 'kuantitas', 'jumlah produk', 'jumlah produk dibeli'] },
      harga: { label: 'Harga jual per barang', wajib: 1, al: ['harga setelah diskon', 'deal price', 'harga jual', 'harga satuan', 'unit price', 'harga jual idr'] },
      variasi: { label: 'Variasi', al: ['nama variasi', 'variation', 'variation name', 'variasi'] },
      sku: { label: 'Kode SKU', al: ['nomor referensi sku', 'seller sku', 'sku penjual', 'sku reference no', 'kode sku', 'nomor sku', 'sku'] },
      retur: { label: 'Jumlah diretur', al: ['returned quantity', 'sku quantity of return', 'jumlah retur', 'jumlah dikembalikan', 'jumlah pengembalian'] },
      status: { label: 'Status pesanan', al: ['status pesanan', 'order status', 'status terakhir', 'status'] },
      tanggal: { label: 'Tanggal pesanan', al: ['waktu pesanan dibuat', 'created time', 'order creation date', 'tanggal pesanan', 'waktu dibuat', 'tanggal pembayaran', 'tanggal'] },
      bruto: { al: ['sku subtotal before discount'] },
      diskon: { al: ['sku seller discount'] },
      neto: { al: ['sku subtotal after discount'] },
    },
    penghasilan: {
      id: { label: 'Nomor pesanan', wajib: 1, al: ['no pesanan', 'nomor pesanan', 'order id', 'order adjustment id', 'id pesanan', 'id pesanan penyesuaian', 'order sn'] },
      cair: { label: 'Uang yang kamu terima', wajib: 1, al: ['total penghasilan', 'total settlement amount', 'total released amount', 'jumlah penyelesaian total', 'total jumlah penyelesaian', 'total pencairan', 'jumlah dana dilepaskan'] },
    },
  };
  /* Rincian potongan. Yang tidak ada di daftar ini masuk ke "Potongan lain". */
  const BIAYA = [
    { k: 'admin', label: 'Biaya admin dan komisi', al: ['biaya administrasi', 'commission fee', 'platform commission fee', 'dynamic commission', 'biaya komisi platform', 'biaya komisi dinamis', 'komisi dinamis'] },
    { k: 'layanan', label: 'Biaya layanan dan program', al: ['biaya layanan', 'service fee', 'biaya program hemat biaya kirim', 'bonus cashback service fee', 'voucher xtra service fee', 'premi', 'biaya kampanye', 'campaign fee'] },
    { k: 'proses', label: 'Biaya proses dan transaksi', al: ['biaya proses pesanan', 'biaya transaksi', 'order processing fee', 'transaction fee', 'payment fee'] },
    { k: 'afiliasi', label: 'Komisi afiliasi', al: ['biaya komisi ams', 'ams commission fee', 'affiliate commission', 'affiliate partner commission', 'komisi afiliasi'] },
    { k: 'voucher', label: 'Voucher dan koin dari tokomu', al: ['voucher disponsor oleh penjual', 'cashback koin disponsor penjual', 'cofund voucher disponsor penjual', 'voucher sponsored by seller', 'seller absorbed coin cashback'] },
  ];
  LB.KOLOM = KOLOM;
  LB.BIAYA = BIAYA;

  function cari(judul, al) {
    for (const a of al) { const i = judul.indexOf(a); if (i >= 0) return i; }
    for (const a of al) if (a.length >= 12) { const i = judul.findIndex((j) => j.startsWith(a + ' ')); if (i >= 0) return i; }
    return -1;
  }
  function petakan(judul, jenis) {
    const peta = {};
    for (const [k, d] of Object.entries(KOLOM[jenis])) { const i = cari(judul, d.al); if (i >= 0) peta[k] = i; }
    return peta;
  }
  const cukup = {
    pesanan: (p) => ['id', 'nama', 'jumlah'].every((k) => k in p) && ('harga' in p || 'bruto' in p || 'neto' in p),
    penghasilan: (p) => 'id' in p && 'cair' in p,
  };

  /* Judul tabel tidak selalu di baris pertama, jadi cari di 30 baris awal setiap sheet. */
  LB.kenali = function (sheets) {
    let terbaik = null;
    sheets.forEach((s, si) => {
      for (let b = 0; b < Math.min(30, s.baris.length); b++) {
        const judul = s.baris[b].map(rapi);
        if (judul.filter(Boolean).length < 2) continue;
        for (const jenis of ['pesanan', 'penghasilan']) {
          const peta = petakan(judul, jenis);
          if (!cukup[jenis](peta)) continue;
          const nilai = Object.keys(peta).length + (jenis === 'penghasilan' ? 4 : 0);
          if (!terbaik || nilai > terbaik.nilai) terbaik = { jenis, sheet: si, kepala: b, peta, nilai };
        }
      }
    });
    return terbaik;
  };

  /* Tebakan baris judul untuk file yang kolomnya dipilih manual. */
  LB.tebakKepala = function (sheets) {
    let pilih = { sheet: 0, kepala: 0, n: 0 };
    sheets.forEach((s, si) => {
      s.baris.slice(0, 30).forEach((r, b) => {
        const n = r.filter((c) => typeof c === 'string' && c && !/^[\d.,\s-]+$/.test(c)).length;
        if (n > pilih.n) pilih = { sheet: si, kepala: b, n };
      });
    });
    return pilih;
  };

  const idRapi = (x) => String(x ?? '').replace(/[\s'"]/g, '');

  function tanggalMs(x, hariDulu) {
    if (typeof x === 'number') return x > 30000 && x < 70000 ? Date.UTC(1899, 11, 30) + x * 864e5 : NaN;
    const s = String(x ?? '');
    let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
    if (m) return Date.UTC(+m[1], m[2] - 1, +m[3]);
    m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/.exec(s);
    if (m) return hariDulu ? Date.UTC(+m[3], m[2] - 1, +m[1]) : Date.UTC(+m[3], m[1] - 1, +m[2]);
    return NaN;
  }

  LB.ambil = function (sheets, kenal) {
    const { baris } = sheets[kenal.sheet];
    const { peta, kepala, jenis } = kenal;
    const judul = baris[kepala].map(rapi);
    const isi = baris.slice(kepala + 1);
    const A = LB.angka;
    const peringatan = [];

    if (jenis === 'penghasilan') {
      const kolBiaya = BIAYA.map((b) => ({ k: b.k, kol: b.al.map((a) => judul.indexOf(a)).filter((i, n, s) => i >= 0 && s.indexOf(i) === n) }));
      const cair = new Map();
      for (const r of isi) {
        const id = idRapi(r[peta.id]);
        const n = A(r[peta.cair]);
        if (!id || !/\d/.test(id) || Number.isNaN(n)) continue;
        /* Laporan Shopee yang baru punya baris "Order" dan baris "Sku" untuk pesanan yang sama. */
        if (r.slice(0, 4).some((c) => /^sku$/i.test(String(c).trim()))) continue;
        const x = cair.get(id) || { cair: 0, biaya: {} };
        x.cair += n;
        for (const { k, kol } of kolBiaya) for (const i of kol) { const v = A(r[i]); if (v) x.biaya[k] = (x.biaya[k] || 0) - v; }
        cair.set(id, x);
      }
      return { jenis, cair, n: cair.size, peringatan };
    }

    const tgl = 'tanggal' in peta ? isi.map((r) => String(r[peta.tanggal] ?? '')) : [];
    const hariDulu = !tgl.some((s) => { const m = /^(\d{1,2})[-/](\d{1,2})[-/]\d{4}/.exec(s); return m && +m[2] > 12; });
    const pesanan = new Map();
    const satuan = [];
    let rusak = 0;
    for (const r of isi) {
      const id = idRapi(r[peta.id]);
      const jumlah = A(r[peta.jumlah]);
      const nama = String(r[peta.nama] ?? '').trim();
      if (!id || !/\d/.test(id) || !nama || !(jumlah > 0)) continue;
      if (/^\d(\.\d+)?e\+?\d+$/i.test(id)) rusak++;
      let total;
      if ('bruto' in peta) total = A(r[peta.bruto]) - Math.abs('diskon' in peta ? A(r[peta.diskon]) || 0 : 0);
      else if ('harga' in peta) total = A(r[peta.harga]) * jumlah;
      else total = A(r[peta.neto]);
      if (Number.isNaN(total)) continue;
      satuan.push(total / jumlah);
      const retur = Math.min(jumlah, Math.max(0, 'retur' in peta ? A(r[peta.retur]) || 0 : 0));
      const status = String('status' in peta ? r[peta.status] ?? '' : '').trim();
      const o = pesanan.get(id) || { status, item: [], ms: 'tanggal' in peta ? tanggalMs(r[peta.tanggal], hariDulu) : NaN };
      const sku = String('sku' in peta ? r[peta.sku] ?? '' : '').trim();
      const variasi = String('variasi' in peta ? r[peta.variasi] ?? '' : '').trim();
      o.item.push({ nama, variasi: /^(default|-)$/i.test(variasi) ? '' : variasi, sku: sku === '-' ? '' : sku, jumlah, retur, total });
      pesanan.set(id, o);
    }
    satuan.sort((a, b) => a - b);
    const tengah = satuan[satuan.length >> 1];
    if (tengah > 0 && tengah < 500)
      peringatan.push('Harga barangnya terbaca sekitar Rp' + Math.round(tengah) + '. Kemungkinan titik ribuannya hilang karena file pernah dibuka dan disimpan ulang. Unggah file asli dari marketplace.');
    if (rusak)
      peringatan.push('Nomor pesanannya sudah berubah jadi format seperti 5,7E+17. Unggah file asli yang belum pernah disimpan ulang di Excel.');
    const asal = judul.includes('sku subtotal before discount') || judul.includes('sku subtotal after discount') ? 'TikTok Shop'
      : judul.includes('nomor referensi sku') || judul.includes('harga setelah diskon') ? 'Shopee' : '';
    return { jenis, pesanan, n: pesanan.size, asal, peringatan };
  };
})(typeof window !== 'undefined' ? window : globalThis);
