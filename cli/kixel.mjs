#!/usr/bin/env node
// Kixel pela linha de comando: cria e edita projetos .kixel sem abrir o editor (feito para scripts e IAs).
// Sem dependências: só Node 18 ou mais novo.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { gzipSync, gunzipSync, deflateSync } from 'node:zlib'

const SWEETIE = ['#1a1c2c', '#5d275d', '#b13e53', '#ef7d57', '#ffcd75', '#a7f070', '#38b764', '#257179', '#29366f', '#3b5dc9', '#41a6f6', '#73eff7', '#f4f4f4', '#94b0c2', '#566c86', '#333c57']
const HELP = `kixel: pixel art pela linha de comando, no formato do editor Kixel (.kixel)

  kixel new  <proj> [--w 16] [--h 16] [--name Nome]     projeto novo com um quadro
  kixel info <proj>                                     lista quadros e animações
  kixel add  <proj> <nome> [--w 16] [--h 16] [--from quadro] [--x N] [--y N]
                                                        quadro novo (--from copia os pixels)
  kixel draw <proj> <quadro> [grade.txt|-] [--pal "k=#000000,r=#ff0000"] [--x 0] [--y 0] [--clear]
                                                        desenha uma grade de texto (lê da entrada se faltar o arquivo)
  kixel show <proj> <quadro>                            mostra o quadro como grade de texto, com a legenda
  kixel pixel <proj> <quadro> x y #cor [x y #cor ...]
  kixel line <proj> <quadro> x0 y0 x1 y1 #cor
  kixel rect <proj> <quadro> x y w h #cor [--fill]
  kixel fill <proj> <quadro> x y #cor                   balde (4 vizinhos)
  kixel anim <proj> <nome> <q1,q2,...> [--fps 8]        põe os quadros lado a lado numa animação
  kixel png  <proj> <quadro> <saida.png> [--scale 1]
  kixel sheet <proj> <animação|q1,q2,...> <saida.png> [--scale 1]   tira horizontal

Grade: uma linha por fileira de pixels. "." deixa o pixel como está, "_" apaga.
Sem --pal, 0 a 9 e a a f são as 16 cores da Sweetie 16:
${SWEETIE.map((c, i) => `  ${i.toString(16)} ${c}`).join('\n')}
Cores: #rgb, #rrggbb ou #rrggbbaa. <quadro> aceita o nome ou o número (id).`

// ------------------------------------------------------------------ argumentos
const argv = process.argv.slice(2), pos = [], opt = {}
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  if (a.startsWith('--')) { const k = a.slice(2), n = argv[i + 1]; if (n === undefined || n.startsWith('--')) opt[k] = true; else { opt[k] = n; i++ } }
  else pos.push(a)
}
const fail = m => { console.error('kixel: ' + m); process.exit(1) }
const int = (v, nome) => { const n = Number(v); if (!Number.isInteger(n)) fail(`${nome} precisa ser um número inteiro (recebi "${v}")`); return n }

// ------------------------------------------------------------------ projeto
const load = p => {
  if (!existsSync(p)) fail(`não achei ${p}`)
  const raw = readFileSync(p), d = JSON.parse((raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw).toString('utf8'))
  if (d?.kixel !== 1) fail(`${p} não é um projeto do Kixel`)
  for (const f of d.frames) { f._px = new Uint8Array(Buffer.from(f.px, 'base64')); for (const l of f.layers ?? []) l._px = new Uint8Array(Buffer.from(l.px, 'base64')) }
  return d
}
const save = (p, d) => {
  for (const f of d.frames) { composite(f); f.px = Buffer.from(f._px).toString('base64'); for (const l of f.layers ?? []) l.px = Buffer.from(l._px).toString('base64') }
  writeFileSync(p, gzipSync(JSON.stringify(d, (k, v) => (k[0] === '_' ? undefined : v))))
}
const empty = () => ({ kixel: 1, nextId: 1, nextLayer: 2, zorder: [], frames: [], conts: [], refs: [], notes: [] })
const findFrame = (d, ref) => {
  const f = d.frames.find(f => f.name === ref) ?? d.frames.find(f => String(f.id) === String(ref))
  if (!f) fail(`não achei o quadro "${ref}". Quadros: ${d.frames.map(f => f.name ?? f.id).join(', ') || 'nenhum'}`)
  return f
}
const addFrame = (d, name, w, h, x, y) => {
  if (w < 1 || h < 1 || w > 2048 || h > 2048) fail('o quadro vai de 1 a 2048 pixels de lado')
  if (d.frames.some(f => f.name === name)) fail(`já existe um quadro "${name}"`)
  if (x === undefined) { x = 0; y = 0; for (const f of d.frames) x = Math.max(x, f.x + f.w + 8) }
  const f = { id: d.nextId++, x, y: y ?? 0, w, h, name, activeLayer: 1, _px: new Uint8Array(w * h * 4) }
  d.frames.push(f); d.zorder.push('f:' + f.id)
  return f
}
/** Buffer onde os traços entram: a camada ativa, ou o próprio quadro quando não há camadas. */
const target = f => f.layers?.find(l => l.id === f.activeLayer)?._px ?? f.layers?.[0]?._px ?? f._px
/** Junta as camadas visíveis no buffer do quadro (mesclagem normal com opacidade). */
function composite(f) {
  if (!f.layers) return
  const out = new Uint8Array(f.w * f.h * 4)
  for (const l of f.layers) {
    if (l.vis === false) continue
    const op = (l.op ?? 100) / 100, s = l._px
    for (let i = 0; i < out.length; i += 4) {
      const a = (s[i + 3] / 255) * op; if (!a) continue
      const b = out[i + 3] / 255, oa = a + b * (1 - a)
      for (let c = 0; c < 3; c++) out[i + c] = Math.round((s[i + c] * a + out[i + c] * b * (1 - a)) / oa)
      out[i + 3] = Math.round(oa * 255)
    }
  }
  f._px = out
}

// ------------------------------------------------------------------ cores e desenho
const color = s => {
  let h = String(s).replace(/^#/, '')
  if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('')
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h)) fail(`cor inválida: ${s}`)
  return [0, 2, 4, 6].map(i => (i < h.length ? parseInt(h.slice(i, i + 2), 16) : 255))
}
const hex = c => '#' + c.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('') + (c[3] < 255 ? c[3].toString(16).padStart(2, '0') : '')
const put = (f, buf, x, y, c) => { if (x < 0 || y < 0 || x >= f.w || y >= f.h) return; buf.set(c, (y * f.w + x) * 4) }
function line(f, buf, x0, y0, x1, y1, c) {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1
  let e = dx + dy
  for (;;) { put(f, buf, x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx } if (e2 <= dx) { e += dx; y0 += sy } }
}
function fill(f, buf, x, y, c) {
  if (x < 0 || y < 0 || x >= f.w || y >= f.h) fail('o ponto está fora do quadro')
  const o0 = (y * f.w + x) * 4, t = [...buf.slice(o0, o0 + 4)]
  if (t.every((v, i) => v === c[i])) return
  const st = [x, y]
  while (st.length) {
    const cy = st.pop(), cx = st.pop(); if (cx < 0 || cy < 0 || cx >= f.w || cy >= f.h) continue
    const o = (cy * f.w + cx) * 4; if (buf[o] !== t[0] || buf[o + 1] !== t[1] || buf[o + 2] !== t[2] || buf[o + 3] !== t[3]) continue
    buf.set(c, o); st.push(cx + 1, cy, cx - 1, cy, cx, cy + 1, cx, cy - 1)
  }
}
const palette = () => {
  const m = new Map(SWEETIE.map((c, i) => [i.toString(16), color(c)]))
  if (typeof opt.pal === 'string') { m.clear(); for (const p of opt.pal.split(',')) { const [k, v] = p.split('='); if (!k || k.length !== 1 || !v) fail(`--pal espera "letra=#cor", recebi "${p}"`); m.set(k, color(v)) } }
  return m
}

// ------------------------------------------------------------------ PNG
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c })
const crc32 = b => { let c = -1; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0 }
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1)
  const chunk = (t, data) => { const len = Buffer.alloc(4), body = Buffer.concat([Buffer.from(t), data]), crc = Buffer.alloc(4); len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(body)); return Buffer.concat([len, body, crc]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
const scaled = (w, h, px, s) => {
  if (s === 1) return px
  const out = new Uint8Array(w * s * h * s * 4)
  for (let y = 0; y < h * s; y++) for (let x = 0; x < w * s; x++) out.set(px.subarray(((y / s | 0) * w + (x / s | 0)) * 4, ((y / s | 0) * w + (x / s | 0)) * 4 + 4), (y * w * s + x) * 4)
  return out
}

// ------------------------------------------------------------------ comandos
const [cmd, file] = pos
if (!cmd || cmd === 'help' || opt.help) { console.log(HELP); process.exit(0) }
if (!file) fail('falta o arquivo do projeto. Veja: kixel help')
const scale = opt.scale ? int(opt.scale, '--scale') : 1
if (scale < 1 || scale > 64) fail('--scale vai de 1 a 64')

switch (cmd) {
  case 'new': {
    if (existsSync(file) && !opt.force) fail(`${file} já existe (use --force para trocar)`)
    const d = empty(); addFrame(d, opt.name ?? 'Quadro 1', int(opt.w ?? 16, '--w'), int(opt.h ?? 16, '--h'), 0, 0)
    save(file, d); console.log(`criado ${file}`); break
  }
  case 'info': {
    const d = load(file)
    for (const f of d.frames) { let n = 0; for (let i = 3; i < f._px.length; i += 4) if (f._px[i]) n++; console.log(`quadro ${f.id} "${f.name ?? ''}" ${f.w}x${f.h} em ${f.x},${f.y}, ${n} pixels pintados${f.layers ? `, ${f.layers.length} camadas` : ''}`) }
    for (const c of d.conts) console.log(`${c.anim ? 'animação' : 'contêiner'} ${c.id} "${c.name}"${c.anim ? ` ${c.fps ?? 8} fps` : ''}: ${d.frames.filter(f => f.parent === c.id).map(f => f.name ?? f.id).join(', ')}`)
    break
  }
  case 'add': {
    const d = load(file), name = pos[2] ?? fail('falta o nome do quadro novo')
    const src = opt.from ? findFrame(d, opt.from) : null
    const f = addFrame(d, name, src?.w ?? int(opt.w ?? 16, '--w'), src?.h ?? int(opt.h ?? 16, '--h'), opt.x !== undefined ? int(opt.x, '--x') : undefined, opt.y !== undefined ? int(opt.y, '--y') : undefined)
    if (src) { composite(src); f._px.set(src._px) }
    save(file, d); console.log(`quadro "${name}" ${f.w}x${f.h}`); break
  }
  case 'draw': {
    const d = load(file), f = findFrame(d, pos[2] ?? fail('falta o quadro')), buf = target(f), pal = palette()
    const text = !pos[3] || pos[3] === '-' ? readFileSync(0, 'utf8') : readFileSync(pos[3], 'utf8')
    const ox = int(opt.x ?? 0, '--x'), oy = int(opt.y ?? 0, '--y')
    if (opt.clear) buf.fill(0)
    const rows = text.replace(/\r/g, '').split('\n'); while (rows.length && !rows[rows.length - 1].trim()) rows.pop()
    let n = 0
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.' || ch === ' ') return
      const c = ch === '_' ? [0, 0, 0, 0] : pal.get(ch) ?? pal.get(ch.toLowerCase())
      if (!c) fail(`a letra "${ch}" (linha ${y + 1}) não está na paleta`)
      put(f, buf, ox + x, oy + y, c); n++
    }))
    save(file, d); console.log(`${n} pixels em "${f.name ?? f.id}"`); break
  }
  case 'show': {
    const d = load(file), f = findFrame(d, pos[2] ?? fail('falta o quadro')); composite(f)
    const extra = [...'ghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'], used = new Map(), sw = SWEETIE.map(c => hex(color(c)))
    const rows = []
    for (let y = 0; y < f.h; y++) {
      let r = ''
      for (let x = 0; x < f.w; x++) {
        const o = (y * f.w + x) * 4; if (!f._px[o + 3]) { r += '.'; continue }
        const h = hex([...f._px.slice(o, o + 4)])
        if (!used.has(h)) { const i = sw.indexOf(h); used.set(h, i >= 0 ? i.toString(16) : extra.shift() ?? '?') }
        r += used.get(h)
      }
      rows.push(r)
    }
    console.log(rows.join('\n')); console.log('\n' + [...used].map(([h, k]) => `${k}=${h}`).join(',')); break
  }
  case 'pixel': {
    const d = load(file), f = findFrame(d, pos[2] ?? fail('falta o quadro')), buf = target(f), a = pos.slice(3)
    if (!a.length || a.length % 3) fail('use: pixel <proj> <quadro> x y #cor [x y #cor ...]')
    for (let i = 0; i < a.length; i += 3) put(f, buf, int(a[i], 'x'), int(a[i + 1], 'y'), color(a[i + 2]))
    save(file, d); break
  }
  case 'line': {
    const d = load(file), f = findFrame(d, pos[2] ?? fail('falta o quadro')), [x0, y0, x1, y1] = pos.slice(3, 7).map(v => int(v, 'coordenada'))
    line(f, target(f), x0, y0, x1, y1, color(pos[7] ?? fail('falta a cor'))); save(file, d); break
  }
  case 'rect': {
    const d = load(file), f = findFrame(d, pos[2] ?? fail('falta o quadro')), [x, y, w, h] = pos.slice(3, 7).map(v => int(v, 'coordenada')), c = color(pos[7] ?? fail('falta a cor')), buf = target(f)
    if (opt.fill) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(f, buf, i, j, c)
    else { line(f, buf, x, y, x + w - 1, y, c); line(f, buf, x, y + h - 1, x + w - 1, y + h - 1, c); line(f, buf, x, y, x, y + h - 1, c); line(f, buf, x + w - 1, y, x + w - 1, y + h - 1, c) }
    save(file, d); break
  }
  case 'fill': {
    const d = load(file), f = findFrame(d, pos[2] ?? fail('falta o quadro'))
    fill(f, target(f), int(pos[3], 'x'), int(pos[4], 'y'), color(pos[5] ?? fail('falta a cor'))); save(file, d); break
  }
  case 'anim': {
    const d = load(file), name = pos[2] ?? fail('falta o nome da animação'), list = (pos[3] ?? fail('falta a lista de quadros')).split(',').map(r => findFrame(d, r))
    const pad = 4, gap = 4, y0 = Math.max(0, ...d.frames.map(f => f.y + f.h)) + 16
    let x = pad
    for (const f of list) { f.x = x; f.y = y0 + pad; x += f.w + gap }
    const c = { id: d.nextId++, name, x: 0, y: y0, w: x - gap + pad, h: Math.max(...list.map(f => f.h)) + pad * 2, anim: true, fps: int(opt.fps ?? 8, '--fps'), order: list.map(f => f.id) }
    for (const f of list) f.parent = c.id
    d.conts.push(c); d.zorder.push('c:' + c.id)
    save(file, d); console.log(`animação "${name}" com ${list.length} quadros`); break
  }
  case 'png': {
    const d = load(file), f = findFrame(d, pos[2] ?? fail('falta o quadro')), out = pos[3] ?? fail('falta o arquivo de saída'); composite(f)
    writeFileSync(out, png(f.w * scale, f.h * scale, scaled(f.w, f.h, f._px, scale))); console.log(`salvo ${out} (${f.w * scale}x${f.h * scale})`); break
  }
  case 'sheet': {
    const d = load(file), ref = pos[2] ?? fail('falta a animação ou a lista de quadros'), out = pos[3] ?? fail('falta o arquivo de saída')
    const c = d.conts.find(c => c.name === ref || String(c.id) === ref)
    const list = c ? (c.order ?? []).map(id => d.frames.find(f => f.id === id)).filter(Boolean).concat(d.frames.filter(f => f.parent === c.id && !(c.order ?? []).includes(f.id))) : ref.split(',').map(r => findFrame(d, r))
    if (!list.length) fail('nenhum quadro para a folha')
    const w = list.reduce((s, f) => s + f.w, 0), h = Math.max(...list.map(f => f.h)), sheet = new Uint8Array(w * h * 4)
    let x = 0
    for (const f of list) { composite(f); for (let y = 0; y < f.h; y++) sheet.set(f._px.subarray(y * f.w * 4, (y + 1) * f.w * 4), (y * w + x) * 4); x += f.w }
    writeFileSync(out, png(w * scale, h * scale, scaled(w, h, sheet, scale))); console.log(`salvo ${out} (${list.length} quadros, ${w * scale}x${h * scale})`); break
  }
  default: fail(`comando desconhecido "${cmd}". Veja: kixel help`)
}
