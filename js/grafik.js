/* Alat tampilan bersama: pembuat elemen, format angka, batang arus uang, dan grafik harian. */
(function () {
  'use strict';
  const LB = window.LB;

  /* Semua teks dari file pengguna masuk lewat textContent, tidak pernah sebagai HTML. */
  function buat(ns, tag, sifat, anak) {
    const e = ns ? document.createElementNS(ns, tag) : document.createElement(tag);
    for (const [k, v] of Object.entries(sifat || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'kelas') e.setAttribute('class', v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...anak.flat().filter((a) => a !== null && a !== undefined && a !== false));
    return e;
  }
  const h = (tag, sifat, ...anak) => buat(null, tag, sifat, anak);
  const g = (tag, sifat, ...anak) => buat('http://www.w3.org/2000/svg', tag, sifat, anak);

  const bulat = (n) => Math.round(n) || 0;
  const ribuan = (n) => bulat(n).toLocaleString('id-ID');
  const rp = (n) => (bulat(n) < 0 ? '−' : '') + 'Rp' + Math.abs(bulat(n)).toLocaleString('id-ID');
  const persen = (n) => (n * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 }).replace('-', '−') + '%';
  const tanggal = (ms, pendek) => new Date(ms).toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: pendek ? 'short' : 'long', ...(pendek ? {} : { year: 'numeric' }) });
  function singkat(n) {
    const a = Math.abs(n), s = n < 0 ? '−' : '';
    const f = (x) => x.toLocaleString('id-ID', { maximumFractionDigits: 1 });
    return s + (a >= 1e9 ? f(a / 1e9) + ' M' : a >= 1e6 ? f(a / 1e6) + ' jt' : a >= 1e3 ? f(a / 1e3) + ' rb' : f(a));
  }
  Object.assign(LB, { h, rp, ribuan, persen, tanggal, bulat });

  /* Batang arus uang: tiap bagian punya label dan angka di daftar bawahnya. */
  LB.gambarArus = function (kotak, hasil) {
    const { total: T, rincian, catatan: C } = hasil;
    if (!(T.omzet > 0)) { kotak.replaceChildren(h('p', { kelas: 'bantu' }, 'Belum ada penjualan yang bisa dihitung.')); return; }
    const ada = T.untung >= 0;
    const bagian = [
      { k: 'mp', label: C.kiraan ? 'Potongan marketplace (perkiraan)' : 'Potongan marketplace', n: T.potongan },
      { k: 'modal', label: 'Modal barang', n: T.modal },
      { k: 'kemas', label: 'Kemasan', n: T.kemasan },
      { k: 'iklan', label: 'Iklan', n: T.iklan },
    ].filter((b) => Math.abs(b.n) >= 0.5);
    if (ada) bagian.push({ k: 'untung', label: C.modalKosong ? 'Sisa sementara' : 'Untung bersih', n: T.untung });
    const jumlah = bagian.reduce((s, b) => s + Math.max(0, b.n), 0) || 1;
    const buka = kotak.querySelector('details')?.open;
    const baris = (b) => {
      const isi = [h('i', { kelas: 'warna ' + b.k }), h('span', null, b.label), h('small', null, persen(b.n / T.omzet)), h('b', null, rp(b.n))];
      if (b.k !== 'mp' || !rincian.length) return h('li', { kelas: b.k }, h('div', { kelas: 'br' }, isi));
      return h('li', null, h('details', { open: buka }, h('summary', { kelas: 'br' }, isi),
        h('ul', null, rincian.map((r) => h('li', null, h('span', null, r.label), h('b', null, rp(r.nilai)))))));
    };
    kotak.replaceChildren(
      h('div', { kelas: 'bar', 'aria-hidden': 'true' }, bagian.filter((b) => b.n > 0).map((b) =>
        h('div', { kelas: 'ruas ' + b.k, style: `flex-basis:${((b.n / jumlah) * 100).toFixed(3)}%`, title: `${b.label}: ${rp(b.n)}` }))),
      h('ul', { kelas: 'arus' }, bagian.map(baris), ada ? null : baris({ k: 'rugi', label: 'Rugi bersih', n: T.untung })));
  };

  /* Lebih dari 45 hari digabung per minggu supaya batangnya tetap terbaca. */
  LB.kelompok = function (harian) {
    if (!harian.length) return [];
    const DAY = 864e5, awal = harian[0].ms, akhir = harian[harian.length - 1].ms;
    const lebar = (akhir - awal) / DAY + 1 > 45 ? 7 : 1;
    const isi = [];
    for (let t = awal; t <= akhir; t += lebar * DAY) isi.push({ ms: t, sampai: Math.min(akhir, t + (lebar - 1) * DAY), omzet: 0, untung: 0, pesanan: 0 });
    for (const x of harian) { const e = isi[Math.floor((x.ms - awal) / DAY / lebar)]; e.omzet += x.omzet; e.untung += x.untung; e.pesanan += x.pesanan; }
    return isi;
  };

  function skala(min, maks) {
    const kasar = (maks - min) / 4 || 1, p = 10 ** Math.floor(Math.log10(kasar));
    const langkah = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= kasar);
    const t = [];
    for (let v = Math.floor(min / langkah) * langkah; v < maks + langkah * 0.999; v += langkah) t.push(v);
    return t;
  }

  const pengamat = new ResizeObserver((x) => x.forEach((e) => e.target._gambar?.()));
  LB.gambarTren = function (kotak, harian, kunci, tinggi = 230) {
    const data = LB.kelompok(harian);
    kotak._gambar = () => {
      const W = kotak.clientWidth;
      if (!W) return;
      if (!data.length) { kotak.replaceChildren(h('p', { kelas: 'bantu' }, 'Tanggal pesanan tidak ada di file ini, jadi grafiknya tidak bisa dibuat.')); return; }
      const nilai = data.map((d) => d[kunci]);
      const tik = skala(Math.min(0, ...nilai), Math.max(0, ...nilai));
      const kiri = 52, kanan = 4, atas = 8, bawah = 26;
      const lo = tik[0], hi = tik[tik.length - 1] || 1;
      const y = (v) => atas + ((hi - v) / (hi - lo)) * (tinggi - atas - bawah);
      const L = (W - kiri - kanan) / data.length;
      const b = Math.min(26, Math.max(2, L - Math.max(2, L * 0.28)));
      const nama = (d) => (d.sampai > d.ms ? tanggal(d.ms, 1) + ' sampai ' + tanggal(d.sampai, 1) : tanggal(d.ms, 1));
      const info = h('div', { kelas: 'info', hidden: true });
      const sorot = g('rect', { kelas: 'sorot', y: atas, height: tinggi - atas - bawah, width: L, visibility: 'hidden' });
      const tiap = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor((W - kiri) / 74))));
      const batang = data.map((d, i) => {
        const v = d[kunci], a = y(Math.max(0, v)), t = Math.max(v ? 1.5 : 0, Math.abs(y(v) - y(0)));
        const x = kiri + i * L + (L - b) / 2, r = Math.min(3, b / 2, t);
        const p = v >= 0 ? `M${x} ${a + t}V${a + r}q0 ${-r} ${r} ${-r}H${x + b - r}q${r} 0 ${r} ${r}V${a + t}Z` : `M${x} ${a}V${a + t - r}q0 ${r} ${r} ${r}H${x + b - r}q${r} 0 ${r} ${-r}V${a}Z`;
        return t ? g('path', { d: p, kelas: v < 0 ? 'turun' : kunci === 'untung' ? 'naik' : 'netral' }) : null;
      });
      const svg = g('svg', { width: W, height: tinggi, viewBox: `0 0 ${W} ${tinggi}`, role: 'img', tabindex: 0,
        'aria-label': `${kunci === 'untung' ? 'Untung' : 'Penjualan'} ${data[0].sampai > data[0].ms ? 'per minggu' : 'per hari'}. Tertinggi ${nama(data[nilai.indexOf(Math.max(...nilai))])}, ${rp(Math.max(...nilai))}. Gunakan panah kiri dan kanan untuk membaca satu per satu.` },
        tik.map((v) => g('g', null, g('line', { kelas: v ? 'garis' : 'nol', x1: kiri, x2: W - kanan, y1: y(v), y2: y(v) }), g('text', { x: kiri - 8, y: y(v) + 4, 'text-anchor': 'end' }, singkat(v)))),
        sorot, batang,
        data.map((d, i) => (i % tiap === 0 ? g('text', { x: kiri + i * L + L / 2, y: tinggi - 6, 'text-anchor': data.length > 8 && i === 0 ? 'start' : 'middle' }, tanggal(d.ms, 1)) : null)));
      let kini = -1;
      const pilih = (i) => {
        kini = i;
        const d = data[i];
        sorot.setAttribute('visibility', d ? 'visible' : 'hidden');
        info.hidden = !d;
        if (!d) return;
        sorot.setAttribute('x', kiri + i * L);
        info.replaceChildren(h('b', null, nama(d)), h('span', null, 'Untung ', h('b', { kelas: d.untung < 0 ? 'minus' : '' }, rp(d.untung))), h('span', null, 'Penjualan ', h('b', null, rp(d.omzet))), h('span', null, ribuan(d.pesanan) + ' pesanan'));
        const s = kiri + (i + 0.5) * L, w = info.offsetWidth;
        info.style.left = Math.max(0, Math.min(W - w, s + (s > W / 2 ? -w - L : L))) + 'px';
      };
      svg.addEventListener('pointermove', (e) => { const i = Math.floor((e.clientX - svg.getBoundingClientRect().left - kiri) / L); pilih(i >= 0 && i < data.length ? i : -1); });
      svg.addEventListener('pointerleave', () => pilih(-1));
      svg.addEventListener('blur', () => pilih(-1));
      svg.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        pilih(Math.max(0, Math.min(data.length - 1, kini + (e.key === 'ArrowRight' ? 1 : -1))));
      });
      info.setAttribute('aria-live', 'polite');
      kotak.replaceChildren(svg, info);
    };
    kotak._gambar();
    pengamat.observe(kotak);
  };
})();
