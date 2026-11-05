import { createClient } from '@supabase/supabase-js'
import './style.css'
const URL_ = import.meta.env.VITE_SUPABASE_URL, KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const sb = createClient(URL_ || 'http://localhost', KEY || 'x')
const $ = s => document.querySelector(s)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const S = { user: null, profile: null, tab: 'stok', loading: false, err: '', printers: [], codes: [], stocks: [], pickups: [], profiles: [], divs: [],
  f: { q: '', printer: '', code: '', status: '' }, pf: { q: '', from: '', to: '' } }
const LBL = { restok: '⚠ Perlu Restok', normal: '✓ Cukup', lebih: '▲ Melebihi Maksimum' }
const status = r => r.current_stock < r.min_stock ? 'restok' : r.current_stock > r.max_stock ? 'lebih' : 'normal'
const isAdmin = () => S.profile?.role === 'admin' && S.profile?.active
const cl = c => c.color ? `${c.code} - ${c.color}` : c.code
const oriSel = () => `<select id="ori" aria-label="Orientasi cetak"><option value="portrait"${S.ori !== 'landscape' ? ' selected' : ''}>Cetak potret</option><option value="landscape"${S.ori === 'landscape' ? ' selected' : ''}>Cetak lanskap</option></select>`
const today = () => new Date().toLocaleDateString('en-CA')
const idDate = d => new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
const badge = s => `<span class="badge ${s}">${LBL[s]}</span>${s === 'restok' ? '<span class="hint">Stok di bawah minimum — segera lakukan restok.</span>' : ''}`
const opts = (l, v, t, sel, blank) => (blank ? '<option value="">Pilih…</option>' : '') + l.map(x => `<option value="${x[v]}"${String(x[v]) === String(sel) ? ' selected' : ''}>${esc(t(x))}</option>`).join('')
const ok = ({ error }) => { if (error) throw new Error(error.code === '23505' ? 'Data sudah ada (duplikat).' : error.code === '23503' ? 'Data masih digunakan sehingga tidak dapat dihapus.' : error.code === '42501' ? 'Akses ditolak: izin tidak mencukupi.' : error.code === '23514' ? 'Nilai tidak valid (cek Min ≤ Max dan bilangan nonnegatif).' : error.message) }
function toast(m) { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 4000) }

async function load() {
  S.loading = true; S.err = ''; render()
  try {
    const { data: pr, error: e0 } = await sb.from('profiles').select('*').eq('id', S.user.id).maybeSingle()
    if (e0) throw e0
    S.profile = pr
    if (!pr || !pr.active) { await sb.auth.signOut(); S.user = null; S.loading = false; render(); $('#lerr').textContent = 'Akun Anda dinonaktifkan atau belum terdaftar. Hubungi admin.'; return }
    const q = [sb.from('printers').select('*').order('name'), sb.from('ink_codes').select('*').order('code').order('color'),
      sb.from('ink_stocks').select('*, printers(name), ink_codes(code,color)'),
      sb.from('pickups').select('*, ink_codes(code,color)').order('taken_on', { ascending: false }).order('id', { ascending: false }).limit(500),
      sb.from('divisions').select('*').order('name')]
    if (isAdmin()) q.push(sb.from('profiles').select('*').order('created_at'))
    const r = await Promise.all(q)
    const bad = r.find(x => x.error); if (bad) throw bad.error
    ;[S.printers, S.codes, S.stocks, S.pickups, S.divs] = r.slice(0, 5).map(x => x.data)
    S.profiles = r[5]?.data || []
  } catch (e) { S.err = e.message || 'Gagal memuat data.' }
  S.loading = false; render()
}

function render() {
  const app = $('#app')
  if (!URL_ || !KEY) { app.innerHTML = '<div class="state err">VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY belum diatur. Lihat README.</div>'; return }
  if (!S.user) {
    app.innerHTML = `<form class="login" id="login"><img src="/logo.png" alt="B&amp;B Zipper"><h1>Stok Tinta Printer</h1><label>Email<input name="email" type="email" required autocomplete="username"></label><label>Kata sandi<input name="password" type="password" required autocomplete="current-password"></label><p class="err" id="lerr" role="alert"></p><button class="btn pri">Masuk</button></form>`; return
  }
  const tabs = isAdmin() ? [['stok', 'Stok Tinta'], ['printer', 'Data Printer'], ['kode', 'Kode Tinta'], ['ambil', 'Pengambilan Tinta'], ['admin', 'Pengaturan']] : [['stok', 'Stok Tinta'], ['ambil', 'Pengambilan Tinta']]
  app.innerHTML = `<header class="top"><img class="brand" src="/logo.png" alt="B&amp;B Zipper"><nav>${tabs.map(([k, l]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}</nav><span class="who">${esc(S.user.email)} <button data-act="out">Keluar</button></span></header><main id="main"></main><dialog id="dlg"></dialog><div id="pform"></div><div id="toast" role="status"></div>`
  const m = $('#main')
  if (S.loading) m.innerHTML = '<div class="state">Memuat data…</div>'
  else if (S.err) m.innerHTML = `<div class="state"><p class="err">Gagal memuat data: ${esc(S.err)}</p><button class="btn pri" data-act="retry">Coba lagi</button></div>`
  else ({ stok: stokView, printer: () => listView('printer'), kode: () => listView('kode'), ambil: pickView, admin: adminView })[S.tab]()
}

/* ---------- Stok ---------- */
function stokView() {
  const A = isAdmin(), f = S.f
  $('#main').innerHTML = `<div class="bar"><input id="q" type="search" placeholder="Cari printer, kode, atau warna" value="${esc(f.q)}" aria-label="Cari">
  <select id="fp" aria-label="Filter printer"><option value="">Semua printer</option>${opts(S.printers, 'id', p => p.name, f.printer)}</select>
  <select id="fc" aria-label="Filter kode tinta"><option value="">Semua kode/warna</option>${opts(S.codes, 'id', cl, f.code)}</select>
  <select id="fs" aria-label="Filter status"><option value="">Semua status</option>${['restok', 'normal', 'lebih'].map(k => `<option value="${k}"${f.status === k ? ' selected' : ''}>${LBL[k].slice(2)}</option>`).join('')}</select>
  <button class="btn" data-act="clear">Hapus filter</button>${A ? oriSel() + '<button class="btn prn" data-act="print">🖨 Cetak Stok</button>' : ''}${A ? '<button class="btn pri" data-act="add-stok">+ Tambah catatan stok</button>' : ''}</div>
  <div class="only-print"><img class="plogo" src="/logo.png" alt=""><h1>Stok Tinta Printer</h1><p>Tanggal cetak: ${idDate(new Date())}</p></div>
  <div class="wrap"><table><thead><tr class="sp"><td colspan="9"></td></tr><tr><th>Printer</th><th>Kode Tinta</th><th class="n">Min</th><th class="n">Max</th><th class="n">Stok Saat Ini</th><th>Status</th>${A ? '<th class="act">Aksi</th>' : ''}</tr></thead><tbody id="tb"></tbody><tfoot class="sp"><tr><td colspan="9"></td></tr></tfoot></table></div>`
  fillStok()
}
function fillStok() {
  const f = S.f, A = isAdmin(), qq = f.q.toLowerCase()
  const rows = S.stocks.filter(r => (!qq || `${r.printers.name} ${r.ink_codes.code} ${r.ink_codes.color}`.toLowerCase().includes(qq)) && (!f.printer || r.printer_id == f.printer) && (!f.code || r.ink_code_id == f.code) && (!f.status || status(r) === f.status))
    .sort((a, b) => a.printers.name.localeCompare(b.printers.name) || cl(a.ink_codes).localeCompare(cl(b.ink_codes)))
  let last = null
  $('#tb').innerHTML = rows.map(r => { const s = status(r), first = r.printer_id !== last; last = r.printer_id
    return `<tr class="${s === 'restok' ? 'rs ' : ''}${first ? 'first' : ''}"><td>${esc(r.printers.name)}</td><td>${esc(cl(r.ink_codes))}</td><td class="n">${r.min_stock}</td><td class="n">${r.max_stock}</td><td class="n">${r.current_stock}</td><td>${badge(s)}</td>${A ? `<td class="act"><button class="btn" data-act="edit-stok" data-id="${r.id}">Ubah</button> <button class="btn" data-act="del-stok" data-id="${r.id}">Hapus</button></td>` : ''}</tr>` }).join('')
    || `<tr><td colspan="8">Tidak ada data yang cocok. Ubah filter${A ? ' atau tambah catatan stok' : ''}.</td></tr>`
}
function stokForm(r = {}) {
  const num = (n, l, v) => `<label>${l}<input name="${n}" type="number" step="1" inputmode="numeric" value="${v ?? ''}"></label>`
  form(r.id ? 'Ubah catatan stok' : 'Tambah catatan stok', `<label>Printer<select name="printer_id">${opts(S.printers, 'id', p => p.name, r.printer_id, 1)}</select></label>
  <label>Kode Tinta<select name="ink_code_id">${opts(S.codes, 'id', cl, r.ink_code_id, 1)}</select></label>
  ${num('min_stock', 'Min', r.min_stock)}${num('max_stock', 'Max', r.max_stock)}${num('current_stock', 'Stok Saat Ini', r.current_stock)}<div id="prev"></div>`,
  async d => {
    const lab = { min_stock: 'Min', max_stock: 'Max', current_stock: 'Stok Saat Ini' }, v = {}
    if (!d.printer_id) throw new Error('Printer wajib dipilih.')
    if (!d.ink_code_id) throw new Error('Kode tinta wajib dipilih.')
    for (const k in lab) { if (d[k].trim() === '') throw new Error(`${lab[k]} wajib diisi.`); v[k] = Number(d[k]); if (!Number.isInteger(v[k]) || v[k] < 0) throw new Error(`${lab[k]} harus bilangan bulat nonnegatif.`) }
    if (v.min_stock > v.max_stock) throw new Error('Min tidak boleh lebih besar dari Max.')
    const row = { printer_id: +d.printer_id, ink_code_id: +d.ink_code_id, ...v }
    ok(r.id ? await sb.from('ink_stocks').update(row).eq('id', r.id) : await sb.from('ink_stocks').insert(row))
  },
  f => {
    const g = n => f.elements[n].value.trim(), mn = g('min_stock'), cu = g('current_stock'), mx = g('max_stock')
    $('#prev').innerHTML = mn === '' || cu === '' ? '' : badge(+cu < +mn ? 'restok' : mx !== '' && +cu > +mx ? 'lebih' : 'normal')
  })
}

/* ---------- Printer & Kode ---------- */
function listView(kind) {
  const P = kind === 'printer', A = isAdmin(), rows = P ? S.printers : S.codes
  $('#main').innerHTML = `<div class="bar">${A ? `<button class="btn pri" data-act="add-${kind}">+ Tambah ${P ? 'printer' : 'kode tinta'}</button>` : ''}</div>
  <div class="wrap"><table><thead><tr>${P ? '<th>Nama / deskripsi printer</th>' : '<th>Kode</th><th>Warna / keterangan</th>'}${A ? '<th class="act">Aksi</th>' : ''}</tr></thead><tbody>
  ${rows.map(r => `<tr>${P ? `<td>${esc(r.name)}</td>` : `<td>${esc(r.code)}</td><td>${esc(r.color)}</td>`}${A ? `<td class="act"><button class="btn" data-act="edit-${kind}" data-id="${r.id}">Ubah</button> <button class="btn" data-act="del-${kind}" data-id="${r.id}">Hapus</button></td>` : ''}</tr>`).join('') || '<tr><td colspan="3">Belum ada data.</td></tr>'}</tbody></table></div>`
}
function simpleForm(kind, r = {}) {
  const P = kind === 'printer', t = P ? 'printers' : 'ink_codes'
  form(`${r.id ? 'Ubah' : 'Tambah'} ${P ? 'printer' : 'kode tinta'}`, P ? `<label>Nama / deskripsi printer<input name="name" value="${esc(r.name)}"></label>` : `<label>Kode<input name="code" value="${esc(r.code)}"></label><label>Warna / keterangan<input name="color" value="${esc(r.color)}"></label>`,
    async d => { for (const k in d) d[k] = d[k].trim(); if (!(P ? d.name : d.code)) throw new Error(`${P ? 'Nama printer' : 'Kode'} wajib diisi.`); ok(r.id ? await sb.from(t).update(d).eq('id', r.id) : await sb.from(t).insert(d)) })
}

/* ---------- Pengambilan ---------- */
function pickView() {
  const p = S.pf
  $('#main').innerHTML = `${isAdmin() ? '' : '<p class="noprint">Menampilkan catatan pengambilan Anda sendiri.</p>'}<div class="bar"><input id="pq" type="search" placeholder="Cari nama, divisi, atau kode" value="${esc(p.q)}" aria-label="Cari"><label>Dari <input id="pfrom" type="date" value="${p.from}"></label><label>Sampai <input id="pto" type="date" value="${p.to}"></label>
  <button class="btn" data-act="clear">Hapus filter</button>${isAdmin() ? oriSel() + '<button class="btn prn" data-act="print">🖨 Cetak Laporan</button>' : ''}<button class="btn pri" data-act="add-ambil">+ Catat pengambilan</button></div>
  <div class="only-print"><img class="plogo" src="/logo.png" alt=""><h1>Laporan Pengambilan Tinta</h1><p id="rng"></p></div>
  <div class="wrap noprint"><table><thead><tr class="sp"><td colspan="9"></td></tr><tr><th>Tanggal</th><th>Nama</th><th>Divisi</th><th>Keterangan</th><th class="act"></th></tr></thead><tbody id="tb"></tbody><tfoot class="sp"><tr><td colspan="9"></td></tr></tfoot></table></div><div id="rpt"></div>`
  fillPick()
}
function fillPick() {
  const p = S.pf, qq = p.q.toLowerCase(), d = x => idDate(x + 'T00:00'), g = new Map()
  for (const r of S.pickups) { const k = r.batch_id || r.id; if (!g.has(k)) g.set(k, []); g.get(k).push(r) }
  const rows = [...g.values()].map(a => a.sort((x, y) => x.id - y.id)).filter(a => { const h = a[0]
    return (!qq || `${h.name} ${h.division} ${a.map(x => cl(x.ink_codes)).join(' ')}`.toLowerCase().includes(qq)) && (!p.from || h.taken_on >= p.from) && (!p.to || h.taken_on <= p.to) })
  $('#rng').textContent = p.from || p.to ? `Periode: ${p.from ? d(p.from) : '…'} s.d. ${p.to ? d(p.to) : '…'}` : `Semua tanggal · dicetak ${idDate(new Date())}`
  $('#tb').innerHTML = rows.map(a => { const h = a[0]
    return `<tr><td>${d(h.taken_on)}</td><td>${esc(h.name)}</td><td>${esc(h.division)}</td><td>${esc(h.note)}</td><td class="act"><button class="btn" data-act="form-ambil" data-id="${h.id}">Buka form</button>${isAdmin() ? ` <button class="btn" data-act="del-ambil" data-id="${h.id}">Hapus</button>` : ''}</td></tr>` }).join('') || '<tr><td colspan="5">Belum ada catatan pengambilan yang cocok.</td></tr>'
  const kv = (a, b) => `<tr><th>${a}</th><td>${b}</td></tr>`
  $('#rpt').innerHTML = `<table class="flow"><thead><tr class="sp"><td></td></tr></thead><tbody><tr><td>${rows.map(a => { const h = a[0]
    return `<div class="slip rb"><table class="info">${kv('No.', 'PT-' + String(h.id).padStart(5, '0'))}${kv('Tanggal', d(h.taken_on))}${kv('Nama', esc(h.name))}${kv('Divisi', esc(h.division))}${h.note ? kv('Keterangan', esc(h.note)) : ''}</table><table><thead><tr><th>No.</th><th>Kode Tinta</th><th class="n">Jumlah</th></tr></thead><tbody>${a.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(cl(x.ink_codes))}</td><td class="n">${x.qty}</td></tr>`).join('')}</tbody></table></div>` }).join('') || '<p>Tidak ada data yang cocok.</p>'}</td></tr></tbody><tfoot class="sp"><tr><td></td></tr></tfoot></table>`
}
const inkLabel = r => `${cl(r.ink_codes)} · ${r.printers.name}`
const lineHtml = () => `<div class="line"><input class="li-ink" list="inkopts" placeholder="Ketik atau pilih tinta…" aria-label="Tinta" autocomplete="off"><input class="li-qty" type="number" min="1" step="1" placeholder="Jml" aria-label="Jumlah"><button type="button" class="btn" data-act="rm-line" aria-label="Hapus baris">✕</button></div>`
function pickForm() {
  const st = S.stocks.slice().sort((a, b) => inkLabel(a).localeCompare(inkLabel(b))), map = new Map(st.map(r => [inkLabel(r), r]))
  form('Catat pengambilan tinta', `<label>Tanggal<input name="taken_on" type="date" value="${today()}" ${isAdmin() ? '' : 'disabled'}></label><label>Nama<input name="name"></label>
  <label>Divisi<select name="division">${opts(S.divs, 'name', x => x.name, '', 1)}</select></label>${S.divs.length ? '' : '<p class="err">Kategori divisi belum ada. Minta admin menambahkannya di menu Pengaturan.</p>'}
  <datalist id="inkopts">${st.map(r => `<option value="${esc(inkLabel(r))}">stok ${r.current_stock}</option>`).join('')}</datalist>
  <b>Daftar tinta</b><div id="lines">${lineHtml()}</div><button type="button" class="btn" data-act="add-line">+ Tambah tinta</button>
  <label>Keterangan (opsional)<textarea name="note" rows="2"></textarea></label><p>Stok dikurangi otomatis sesuai jumlah yang diambil.</p>`,
  async d => {
    if (!d.name.trim() || !d.division) throw new Error('Nama dan divisi wajib diisi.')
    const items = [...document.querySelectorAll('#lines .line')].map((el, i) => {
      const r = map.get(el.querySelector('.li-ink').value.trim()), q = Number(el.querySelector('.li-qty').value)
      if (!r) throw new Error(`Baris ${i + 1}: pilih tinta dari daftar.`)
      if (!Number.isInteger(q) || q <= 0) throw new Error(`Baris ${i + 1}: jumlah harus bilangan bulat lebih dari nol.`)
      return { stock_id: r.id, qty: q }
    })
    const { data, error } = await sb.rpc('catat_pengambilan_multi', { p_date: d.taken_on || null, p_name: d.name, p_division: d.division, p_note: d.note, p_items: items })
    if (error) throw new Error(error.message)
    toast('Tersimpan. ' + data.items.map(i => { const r = S.stocks.find(x => x.id === i.stock_id); return `${cl(r.ink_codes)}: ${i.before}→${i.after}` }).join(', '))
  })
  $('#dlg').style.width = 'min(640px,96vw)'
}

/* ---------- Admin ---------- */
function adminView() {
  $('#main').innerHTML = `<h2>Kategori Divisi</h2><div class="bar"><button class="btn pri" data-act="add-div">+ Tambah divisi</button></div>
  <div class="wrap"><table><thead><tr><th>Nama divisi</th><th class="act">Aksi</th></tr></thead><tbody>${S.divs.map(x => `<tr><td>${esc(x.name)}</td><td class="act"><button class="btn" data-act="edit-div" data-id="${x.id}">Ubah</button> <button class="btn" data-act="del-div" data-id="${x.id}">Hapus</button></td></tr>`).join('') || '<tr><td colspan="2">Belum ada kategori divisi.</td></tr>'}</tbody></table></div>
  <h2>Pengguna</h2><p class="noprint">Akun baru dibuat lewat Supabase (Authentication → Users → Add user); akun otomatis berperan Pengguna.</p>
  <div class="wrap"><table><thead><tr><th>Email</th><th>Peran</th><th>Aktif</th></tr></thead><tbody>${S.profiles.map(u => `<tr><td>${esc(u.email)}</td><td><select data-uid="${u.id}" data-f="role"><option value="user"${u.role === 'user' ? ' selected' : ''}>Pengguna</option><option value="admin"${u.role === 'admin' ? ' selected' : ''}>Admin</option></select></td><td><input type="checkbox" data-uid="${u.id}" data-f="active" ${u.active ? 'checked' : ''}></td></tr>`).join('')}</tbody></table></div>`
}
function divForm(r = {}) {
  form(r.id ? 'Ubah divisi' : 'Tambah divisi', `<label>Nama divisi<input name="name" value="${esc(r.name)}"></label>`,
    async d => { const name = d.name.trim(); if (!name) throw new Error('Nama divisi wajib diisi.'); ok(r.id ? await sb.from('divisions').update({ name }).eq('id', r.id) : await sb.from('divisions').insert({ name })) })
}

/* ---------- Dialog ---------- */
function form(title, body, onSave, onInput) {
  const d = $('#dlg'); d.style.width = ''
  d.innerHTML = `<form id="df"><h2>${title}</h2>${body}<p class="err" id="ferr" role="alert"></p><div class="row"><button type="button" class="btn" data-act="close">Batal</button><button class="btn pri" id="fsave">Simpan</button></div></form>`
  const f = $('#df')
  if (onInput) { f.addEventListener('input', e => onInput(f, e)); onInput(f, { target: {} }) }
  f.onsubmit = async e => {
    e.preventDefault(); const b = $('#fsave'); b.disabled = true; b.textContent = 'Menyimpan…'; $('#ferr').textContent = ''
    try { await onSave(Object.fromEntries(new FormData(f))); d.close(); await load() }
    catch (x) { $('#ferr').textContent = x.message; b.disabled = false; b.textContent = 'Simpan' }
  }
  d.showModal()
}
async function del(table, id, msg, col = 'id') {
  if (!confirm(msg)) return
  try { ok(await sb.from(table).delete().eq(col, id)); await load(); toast('Data dihapus.') } catch (e) { toast(e.message) }
}

/* ---------- Form pengambilan ---------- */
const setPage = o => { const st = $('#pg') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'pg' })); st.textContent = `@page{size:${o === 'a5' ? 'A5 landscape' : 'A4 ' + (o === 'landscape' ? 'landscape' : 'portrait')};margin:0}` }
const slip = r => {
  const rows = (r.batch_id ? S.pickups.filter(x => x.batch_id === r.batch_id) : [r]).sort((a, b) => a.id - b.id), h = rows[0], kv = (a, b) => `<tr><th>${a}</th><td>${b}</td></tr>`
  return `<div class="slip"><div class="sh"><img class="plogo" src="/logo.png" alt=""><div class="st"><h1>Form Pengambilan Tinta</h1><span>No. PT-${String(h.id).padStart(5, '0')}</span></div></div><div class="ig"><table class="info">${kv('Tanggal', idDate(h.taken_on + 'T00:00'))}${kv('Nama', esc(h.name))}</table><table class="info">${kv('Divisi', esc(h.division))}${h.note ? kv('Keterangan', esc(h.note)) : ''}</table></div><table><thead><tr><th>No.</th><th>Kode Tinta</th><th class="n">Jumlah</th></tr></thead><tbody>${rows.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(cl(x.ink_codes))}</td><td class="n">${x.qty}</td></tr>`).join('')}</tbody></table><div class="sg"><div>Pengambil</div><div>Petugas</div></div></div>`
}
function slipDialog(r) {
  const d = $('#dlg')
  d.style.width = 'min(820px,96vw)'; d.innerHTML = `${slip(r)}<div class="row"><button class="btn" data-act="close">Tutup</button><button class="btn prn" data-act="print-slip" data-id="${r.id}">🖨 Cetak Form</button></div>`
  d.showModal()
}
function printSlip(r) {
  $('#pform').innerHTML = slip(r); document.body.classList.add('pf'); setPage('a5')
  const done = () => { document.body.classList.remove('pf'); window.removeEventListener('afterprint', done) }
  window.addEventListener('afterprint', done); window.print()
}

/* ---------- Event ---------- */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act],[data-tab]'); if (!t) return
  if (t.dataset.tab) { S.tab = t.dataset.tab; return render() }
  const id = +t.dataset.id, a = t.dataset.act
  const find = l => l.find(x => x.id === id)
  if (a === 'out') { await sb.auth.signOut(); S.user = null; render() }
  else if (a === 'retry') load()
  else if (a === 'close') $('#dlg').close()
  else if (a === 'print') { if (!isAdmin()) return; setPage(S.ori); window.print() }
  else if (a === 'clear') { S.f = { q: '', printer: '', code: '', status: '' }; S.pf = { q: '', from: '', to: '' }; render() }
  else if (a === 'add-stok') stokForm()
  else if (a === 'edit-stok') stokForm(find(S.stocks))
  else if (a === 'del-stok') del('ink_stocks', id, 'Hapus catatan stok ini?')
  else if (a === 'add-printer') simpleForm('printer')
  else if (a === 'edit-printer') simpleForm('printer', find(S.printers))
  else if (a === 'del-printer') del('printers', id, 'Hapus printer ini? Printer yang masih dipakai catatan stok tidak dapat dihapus.')
  else if (a === 'add-kode') simpleForm('kode')
  else if (a === 'edit-kode') simpleForm('kode', find(S.codes))
  else if (a === 'del-kode') del('ink_codes', id, 'Hapus kode tinta ini? Kode yang masih dipakai tidak dapat dihapus.')
  else if (a === 'add-ambil') pickForm()
  else if (a === 'add-line') $('#lines').insertAdjacentHTML('beforeend', lineHtml()), [...document.querySelectorAll('#lines .li-ink')].pop().focus()
  else if (a === 'rm-line') { if (document.querySelectorAll('#lines .line').length > 1) t.closest('.line').remove() }
  else if (a === 'add-div') divForm()
  else if (a === 'edit-div') divForm(find(S.divs))
  else if (a === 'del-div') del('divisions', id, 'Hapus kategori divisi ini? Catatan pengambilan lama tidak berubah.')
  else if (a === 'form-ambil') slipDialog(find(S.pickups))
  else if (a === 'print-slip') printSlip(find(S.pickups))
  else if (a === 'del-ambil') { const r = find(S.pickups); del('pickups', r.batch_id || id, 'Hapus catatan pengambilan ini (semua tinta di dalamnya)? Stok tidak dikembalikan otomatis.', r.batch_id ? 'batch_id' : 'id') }
})
document.addEventListener('input', e => {
  if (e.target.id === 'ori') { S.ori = e.target.value; return }
  if (e.target.classList.contains('li-ink')) {
    const q = e.target.parentElement.querySelector('.li-qty')
    if (!q.value && [...document.querySelectorAll('#inkopts option')].some(o => o.value === e.target.value.trim())) q.value = 1
    return
  }
  const t = e.target, m = { q: ['f', 'q'], fp: ['f', 'printer'], fc: ['f', 'code'], fs: ['f', 'status'], pq: ['pf', 'q'], pfrom: ['pf', 'from'], pto: ['pf', 'to'] }[t.id]
  if (m) { S[m[0]][m[1]] = t.value; S.tab === 'stok' ? fillStok() : fillPick() }
})
document.addEventListener('change', async e => {
  const t = e.target
  try {
    if (t.dataset.uid) {
      const u = S.profiles.find(x => x.id === t.dataset.uid), v = t.dataset.f === 'active' ? t.checked : t.value
      if (u.id === S.user.id && ((t.dataset.f === 'active' && !v) || (t.dataset.f === 'role' && v !== 'admin'))) { toast('Anda tidak dapat menurunkan atau menonaktifkan akun sendiri.'); return adminView() }
      ok(await sb.from('profiles').update({ [t.dataset.f]: v }).eq('id', u.id)); u[t.dataset.f] = v; toast('Perubahan disimpan.')
    }
  } catch (x) { toast(x.message); load() }
})
document.addEventListener('submit', async e => {
  if (e.target.id !== 'login') return
  e.preventDefault(); const f = e.target, b = f.querySelector('button'); b.disabled = true; b.textContent = 'Masuk…'
  const { data, error } = await sb.auth.signInWithPassword({ email: f.email.value, password: f.password.value })
  if (error) { $('#lerr').textContent = 'Email atau kata sandi salah.'; b.disabled = false; b.textContent = 'Masuk'; return }
  S.user = data.user; load()
})
;(async () => { render(); if (!URL_) return; const { data } = await sb.auth.getSession(); S.user = data.session?.user ?? null; S.user ? load() : render() })()
