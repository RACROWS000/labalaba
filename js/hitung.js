/* Menghitung untung per produk.
   untung = uang yang diterima dari marketplace - modal - kemasan - iklan */
(function (g) {
  'use strict';
  const LB = (g.LB = g.LB || {});

  LB.kunci = (i) => (i.sku || i.nama) + ' | ' + i.variasi;
  LB.ATUR = { kemasan: 0, iklan: 0, target: 15, returBaik: true, kiraPersen: 15, kiraTetap: 1250 };

  LB.hitung = function (files, modal, atur) {
    const a = { ...LB.ATUR, ...atur };
    const cair = new Map();
    for (const f of files) if (f.jenis === 'penghasilan')
      for (const [id, x] of f.cair) {
        const ada = cair.get(id);
        if (!ada) cair.set(id, { cair: x.cair, biaya: { ...x.biaya } });
        else if (Math.abs(ada.cair - x.cair) > 0.5) {
          ada.cair += x.cair;
          for (const k in x.biaya) ada.biaya[k] = (ada.biaya[k] || 0) + x.biaya[k];
        }
      }

    const produk = new Map();
    const sudah = new Set();
    const T = { omzet: 0, cair: 0, potongan: 0, modal: 0, kemasan: 0, iklan: 0, untung: 0, pesanan: 0, barang: 0 };
    const biaya = {};
    const hari = new Map();
    let tanpaTanggal = false;
    const cat = { menunggu: 0, batal: 0, kiraan: 0, tanpaPesanan: 0, tanpaPesananRp: 0, modalKosong: 0 };
    let dari = Infinity, sampai = -Infinity;

    for (const f of files) {
      if (f.jenis !== 'pesanan') continue;
      let cocok = false;
      for (const id of f.pesanan.keys()) if (cair.has(id)) { cocok = true; break; }
      for (const [id, o] of f.pesanan) {
        if (sudah.has(id)) continue;
        sudah.add(id);
        const c = cair.get(id);
        const batal = /batal|cancel/i.test(o.status);
        if (!c && batal) { cat.batal++; continue; }
        if (!c && (cocok || /belum bayar|unpaid/i.test(o.status))) { cat.menunggu++; continue; }

        const it = o.item.map((i) => {
          const tinggal = c && batal ? 0 : i.jumlah - i.retur;
          return { i, tinggal, omzet: (i.total * tinggal) / i.jumlah };
        });
        const omzet = it.reduce((s, x) => s + x.omzet, 0);
        const asli = o.item.reduce((s, i) => s + i.total, 0);
        let terima;
        if (c) {
          terima = c.cair;
          for (const k in c.biaya) biaya[k] = (biaya[k] || 0) + c.biaya[k];
        } else {
          cat.kiraan++;
          terima = omzet > 0 ? omzet * (1 - a.kiraPersen / 100) - a.kiraTetap : 0;
        }
        T.pesanan++;
        let hr = null;
        if (Number.isFinite(o.ms)) {
          const t = Math.floor(o.ms / 864e5) * 864e5;
          hr = hari.get(t);
          if (!hr) hari.set(t, (hr = { ms: t, omzet: 0, cair: 0, modal: 0, kemasan: 0, pesanan: 0 }));
          hr.pesanan++; hr.omzet += omzet; hr.cair += terima; hr.kemasan += a.kemasan;
        } else tanpaTanggal = true;
        if (o.ms < dari) dari = o.ms;
        if (o.ms > sampai) sampai = o.ms;

        for (const x of it) {
          /* Potongan per pesanan dibagi ke tiap barang sesuai porsi harganya. */
          const porsi = omzet > 0 ? x.omzet / omzet : asli > 0 ? x.i.total / asli : 1 / it.length;
          const k = LB.kunci(x.i);
          let p = produk.get(k);
          if (!p) produk.set(k, (p = { k, nama: x.i.nama, variasi: x.i.variasi, sku: x.i.sku, barang: 0, retur: 0, hilang: 0, omzet: 0, cair: 0, kemasan: 0 }));
          p.barang += x.tinggal;
          p.retur += x.i.jumlah - x.tinggal;
          p.omzet += x.omzet;
          p.cair += terima * porsi;
          p.kemasan += a.kemasan * porsi;
          if (hr && modal[k] >= 0) hr.modal += modal[k] * (x.tinggal + (a.returBaik ? 0 : x.i.jumlah - x.tinggal));
        }
      }
    }
    for (const [id, x] of cair) if (!sudah.has(id)) { cat.tanpaPesanan++; cat.tanpaPesananRp += x.cair; }

    const totalOmzet = [...produk.values()].reduce((s, p) => s + p.omzet, 0);
    const daftar = [...produk.values()].map((p) => {
      const m = modal[p.k];
      const ada = typeof m === 'number' && m >= 0;
      p.potongan = p.omzet - p.cair;
      p.iklan = totalOmzet > 0 ? (a.iklan * p.omzet) / totalOmzet : 0;
      p.modalSatuan = ada ? m : null;
      p.modal = (ada ? m : 0) * (p.barang + (a.returBaik ? 0 : p.retur));
      p.untung = p.cair - p.modal - p.kemasan - p.iklan;
      p.harga = p.barang ? p.omzet / p.barang : 0;
      p.untungSatuan = p.barang ? p.untung / p.barang : 0;
      p.margin = p.omzet > 0 ? p.untung / p.omzet : null;
      p.status = !ada ? 'kosong' : p.untung < 0 ? 'rugi' : p.margin !== null && p.margin * 100 < a.target ? 'tipis' : 'aman';
      p.saran = ada ? LB.hargaUntuk(p, a.target) : null;
      if (!ada) cat.modalKosong++;
      for (const k of ['omzet', 'cair', 'potongan', 'modal', 'kemasan', 'iklan', 'untung', 'barang']) T[k] += p[k];
      return p;
    });

    /* Rincian potongan hanya ditampilkan kalau jumlahnya masuk akal. */
    let rincian = LB.BIAYA.map((b) => ({ label: b.label, nilai: biaya[b.k] || 0 })).filter((b) => b.nilai > 0.5);
    const lain = T.potongan - rincian.reduce((s, b) => s + b.nilai, 0);
    if (cat.kiraan || lain < -1) rincian = [];
    else if (rincian.length && lain > 1) rincian.push({ label: 'Potongan lain (ongkir, pengembalian dana, penyesuaian)', nilai: lain });

    const harian = tanpaTanggal ? [] : [...hari.values()].sort((x, y) => x.ms - y.ms);
    for (const x of harian) {
      x.iklan = totalOmzet > 0 ? (a.iklan * x.omzet) / totalOmzet : 0;
      x.untung = x.cair - x.modal - x.kemasan - x.iklan;
    }

    return { total: T, produk: daftar, harian, rincian, catatan: cat, dari: isFinite(dari) ? dari : null, sampai: isFinite(sampai) ? sampai : null };
  };

  /* Biaya per barang sebuah produk: sebagian ikut harga, sebagian tetap. */
  function dasar(p) {
    if (!(p.omzet > 0) || !p.barang || p.modalSatuan === null) return null;
    return { rasio: (p.potongan + p.iklan) / p.omzet, tetap: (p.modal + p.kemasan) / p.barang };
  }
  LB.untungDiHarga = (p, harga) => { const d = dasar(p); return d ? harga * (1 - d.rasio) - d.tetap : null; };
  LB.hargaUntuk = (p, target) => {
    const d = dasar(p);
    if (!d) return null;
    const sisa = 1 - d.rasio - target / 100;
    return sisa <= 0.01 ? null : Math.ceil(Math.round((d.tetap / sisa) * 100) / 10000) * 100;
  };
})(typeof window !== 'undefined' ? window : globalThis);
