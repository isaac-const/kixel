import { initTimeline } from './timeline'
import { initDropdowns } from './dropdown'
import { initStrip } from './strip'
import { initDock } from './dock'
import { brotoFrames } from './broto'
import { cfg, onCfg, applyCfg, accentAlpha, translateKey } from './settings'
import { Doc, readPatch, writePatch, type Tag, type Blend, type Frame, type Ref, type Cont, type Note, type Patch, type Cmd, type Layer } from './doc'
import { Renderer, type Cam } from './gl'
import { PALETTES } from './data'
import { initUI, type MenuItem } from './ui'
import { encodeGif } from './gif'
import { initHome } from './home'
import { tr, initI18n, onLang, locale } from './i18n'
import { initPlayers } from './player'
import * as W from './workspaces'
import * as shp from './shapes'
import { type AseTag, buildAseprite, buildSvg, buildSheet, buildGpl, buildGodotTres, buildGodotTresMulti, serializeProject, parseProject, parseAseprite, unb64 } from './exporters'
import '@fontsource-variable/geist'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const doc = new Doc()
const glc = $<HTMLCanvasElement>('gl'), ov = $<HTMLCanvasElement>('ov'), octx = ov.getContext('2d')!
let R: Renderer
try { R = new Renderer(glc) } catch (e) { document.body.innerHTML = `<p style="padding:24px;color:#fff;font:16px system-ui">O Kixel precisa de WebGL2 e não conseguiu usar a placa de vídeo.</p>`; throw e }

// ================================================================ estado
const PALETTE = ['#1a1c2c', '#5d275d', '#b13e53', '#ef7d57', '#ffcd75', '#a7f070', '#38b764', '#257179', '#29366f', '#3b5dc9', '#41a6f6', '#73eff7', '#f4f4f4', '#94b0c2', '#566c86', '#333c57']
const hex2rgba = (h: string): number[] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255]
const hexOf = (c: number[]) => '#' + c.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('')
const store = { get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* sem armazenamento */ } } }
const S = {
  color: hex2rgba(PALETTE[3]), tool: 'pencil', brush: 1,
  sel: null as Frame | null, selRef: null as Ref | null, selCont: null as Cont | null, selNote: null as Note | null,
  lastSel: null as Frame | null, hover: null as { wx: number; wy: number } | null, spaceDown: false,
  opacity: 100, onionN: 1, brushImg: null as { w: number; h: number; data: Uint8Array } | null, shade: 'light' as 'light' | 'dark', dither: 0, tol: 0, color2: [26, 28, 44, 255] as number[], gradMode: 'dither' as 'dither' | 'bands', gradKind: 'linear' as 'linear' | 'radial', selMode: 'rect' as 'rect' | 'lasso' | 'wand', opt: { onionNext: false, tile: false, mirror: false, mirrorY: false, round: false, fillAll: false, pp: true, snap: true, fill: false, onion: false, iso: false, real: false, shadeRamp: false } as Record<string, boolean>, isoSize: Number(store.get('kixel-iso')) || 32, defaultPal: store.get('kixel-pal') || 'sweetie',
  mine: (() => { try { const v = JSON.parse(store.get('kixel-mine') || 'null'); return Array.isArray(v) ? v as string[] : PALETTE.slice(0, 8) } catch { return PALETTE.slice(0, 8) } })(),
  recent: (() => { try { const v = JSON.parse(store.get('kixel-recent') || '[]'); return Array.isArray(v) ? (v as string[]).slice(0, 8) : [] } catch { return [] as string[] } })()
}
/** Guarda a cor usada no topo da lista de cores recentes (até 8). */
function noteRecent() {
  const h = hexOf(S.color); if (S.recent[0] === h) return
  S.recent = [h, ...S.recent.filter(x => x !== h)].slice(0, 8); store.set('kixel-recent', JSON.stringify(S.recent)); ui.recentChanged()
}
const selSet = new Set<Frame>()
let cam: Cam = { x: 0, y: 0, zoom: 12 }
let cssW = 1, cssH = 1

function syncSel() {
  for (const f of [...selSet]) if (doc.frames.get(f.id) !== f) selSet.delete(f)
  if (S.sel && doc.frames.get(S.sel.id) !== S.sel) S.sel = null
  if (!S.sel && selSet.size) S.sel = [...selSet].pop()!
  if (S.sel && !selSet.has(S.sel)) { selSet.clear(); selSet.add(S.sel) }
  if (S.selRef && !doc.refs.includes(S.selRef)) S.selRef = null
  if (S.selCont && doc.conts.get(S.selCont.id) !== S.selCont) S.selCont = null
  if (S.selNote && !doc.notes.includes(S.selNote)) S.selNote = null
  if (S.sel) S.lastSel = S.sel
}
const selFrames = (): Frame[] => { syncSel(); return [...selSet] }
function selectFrame(f: Frame, add = false) {
  syncSel()
  if (add) { if (selSet.has(f)) { selSet.delete(f); S.sel = [...selSet].pop() ?? null } else { selSet.add(f); S.sel = f } }
  else { selSet.clear(); selSet.add(f); S.sel = f }
  S.selRef = null; S.selCont = null; S.selNote = null; if (S.sel) S.lastSel = S.sel
  invalidate()
}
function selectFrames(list: Frame[]) { selSet.clear(); for (const f of list) selSet.add(f); S.sel = list[list.length - 1] ?? null; S.selRef = null; S.selCont = null; S.selNote = null; if (S.sel) S.lastSel = S.sel; invalidate() }
function selectRef(r: Ref) { selSet.clear(); S.sel = null; S.selCont = null; S.selNote = null; S.selRef = r; invalidate() }
function selectNote(n: Note) { selSet.clear(); S.sel = null; S.selCont = null; S.selRef = null; S.selNote = n; invalidate() }
function selectCont(c: Cont) { selSet.clear(); S.sel = null; S.selRef = null; S.selNote = null; S.selCont = c; invalidate() }
function clearSel() { selSet.clear(); S.sel = null; S.selRef = null; S.selCont = null; S.selNote = null; invalidate() }

// ================================================================ laço de desenho
let dirty = true, continuous = false
const invalidate = () => { dirty = true }
const touch = () => { doc.version++; dirty = true }
const renderTimes: number[] = []
let cpuMs = 0, lastT = 0, lastPanels = 0
let anim: { from: Cam; to: Cam; t0: number; ms: number } | null = null
const benchDt: number[] = [], benchCost: number[] = []
let benchOn = false

function tick(t: number) {
  requestAnimationFrame(tick)
  players.sync(t)   // os players de animação rodam por conta própria, mesmo com a tela parada
  if (anim) {
    const k = Math.min(1, (t - anim.t0) / anim.ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
    cam.x = anim.from.x + (anim.to.x - anim.from.x) * e; cam.y = anim.from.y + (anim.to.y - anim.from.y) * e
    cam.zoom = Math.exp(Math.log(anim.from.zoom) + (Math.log(anim.to.zoom) - Math.log(anim.from.zoom)) * e)
    if (k >= 1) anim = null
    dirty = true
  }
  if (t - lastPanels > 120) { lastPanels = t; ui.panels() }
  if (!dirty && !continuous) return
  dirty = false
  if (benchOn && lastT) benchDt.push(t - lastT)
  lastT = t
  const t0 = performance.now()
  R.dim = neighbours()
  R.render(doc, cam)
  drawOverlay()
  if (benchOn) { R.sync(); benchCost.push(performance.now() - t0) }
  cpuMs = cpuMs * 0.9 + (performance.now() - t0) * 0.1
  renderTimes.push(t)
  while (renderTimes.length && t - renderTimes[0] > 1000) renderTimes.shift()
}
const docked = () => document.body.classList.contains('docked')
/** No computador, os outros quadros da animação em edição ficam apagados e com metade do tamanho, encostados no lado do escolhido. */
function neighbours(): Map<Frame, Box> | null {
  syncSel()
  const s = S.sel
  if (!docked() || s?.parent === undefined || !doc.conts.get(s.parent)?.anim) return null
  const side = (a: number, al: number, b: number, bl: number) => a + al <= b ? 1 : a >= b + bl ? 0 : .5
  return new Map(doc.members(s.parent).frames.filter(f => !selSet.has(f)).map(f => {
    const w = f.w / 2, h = f.h / 2
    return [f, { x: f.x + w * side(f.x, f.w, s.x, s.w), y: f.y + h * side(f.y, f.h, s.y, s.h), w, h }]
  }))
}
/** Passa para outro quadro da mesma animação; no computador a tela acompanha, e o escolhido fica no lugar do anterior. */
function goSibling(f: Frame) {
  const s = S.sel
  selectFrame(f)
  if (docked() && s && s !== f && s.parent !== undefined && s.parent === f.parent) { cam.x += f.x - s.x; cam.y += f.y - s.y; invalidate() }
}
/** Quadro sob o ponto, contando que um vizinho apagado ocupa só o retângulo menor que aparece. */
function hitShown(wx: number, wy: number) {
  const f = doc.hit(wx, wy), d = f && R.dim?.get(f)
  return d && !(wx >= d.x && wx < d.x + d.w && wy >= d.y && wy < d.y + d.h) ? null : f
}
function resize() {
  const st = $('stage'); cssW = Math.max(1, st.clientWidth); cssH = Math.max(1, st.clientHeight)
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  R.resize(cssW, cssH, dpr)
  ov.width = Math.round(cssW * dpr); ov.height = Math.round(cssH * dpr)
  glc.style.width = ov.style.width = cssW + 'px'; glc.style.height = ov.style.height = cssH + 'px'
  invalidate()
}
window.addEventListener('resize', resize)
new ResizeObserver(() => resize()).observe($('stage'))

const w2s = (wx: number, wy: number) => ({ x: (wx - cam.x) * cam.zoom + cssW / 2, y: (wy - cam.y) * cam.zoom + cssH / 2 })
const s2w = (sx: number, sy: number) => ({ x: (sx - cssW / 2) / cam.zoom + cam.x, y: (sy - cssH / 2) / cam.zoom + cam.y })
const LEVELS = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128]
const clampZoom = (z: number) => Math.min(128, Math.max(0.004, z))
function zoomAt(sx: number, sy: number, nz: number) {
  anim = null; const w = s2w(sx, sy); cam.zoom = clampZoom(nz)
  cam.x = w.x - (sx - cssW / 2) / cam.zoom; cam.y = w.y - (sy - cssH / 2) / cam.zoom; invalidate()
}
function stepZoom(sx: number, sy: number, dir: 1 | -1) {
  let nz: number
  if (!S.opt.snap) nz = cam.zoom * (dir > 0 ? 1.25 : 0.8)
  else if (dir > 0) nz = cam.zoom < 1 ? Math.min(1, cam.zoom * 1.25) : (LEVELS.find(l => l > cam.zoom + 0.01) ?? 128)
  else nz = cam.zoom <= 1 ? cam.zoom * 0.8 : ([...LEVELS].reverse().find(l => l < cam.zoom - 0.01) ?? 1)
  zoomAt(sx, sy, nz)
}
const snapZoom = () => { if (S.opt.snap && cam.zoom >= 1) zoomAt(cssW / 2, cssH / 2, Math.max(1, Math.round(cam.zoom))) }
function flyTo(x: number, y: number, zoom: number, ms = 350) { anim = { from: { ...cam }, to: { x, y, zoom: clampZoom(zoom) }, t0: performance.now(), ms } }
// área livre da tela: desconta as barras flutuantes de cima e de baixo, para o desenho não ficar escondido atrás delas
function safeArea() {
  const st = $('stage').getBoundingClientRect(); let t = 0, b = 0
  for (const id of ['ctx', 'mtop']) { const e = document.getElementById(id); if (e && e.offsetParent) { const r = e.getBoundingClientRect(); if (r.height) t = Math.max(t, r.bottom - st.top) } }
  for (const id of ['tools', 'palette2']) { const e = document.getElementById(id); if (e && e.offsetParent) { const r = e.getBoundingClientRect(); if (r.height) b = Math.max(b, st.bottom - r.top) } }
  { const z = document.getElementById('zoombox'); if (z && z.offsetParent) { const r = z.getBoundingClientRect(); if (r.top > st.top + st.height / 2) b = Math.max(b, st.bottom - r.top) } } // zoom no canto de baixo
  t = Math.min(t, cssH * 0.3); b = Math.min(b, cssH * 0.3)
  return { t, b }
}
function fitRect(b: { x: number; y: number; w: number; h: number }, pad = 0.9, animate = true) {
  const sa = safeArea(), h = Math.max(1, cssH - sa.t - sa.b)
  const z = Math.min(cssW / b.w, h / b.h) * pad
  const nz = clampZoom(S.opt.snap && z >= 1 ? Math.max(1, Math.floor(z)) : z)
  const cy = b.y + b.h / 2 - (sa.t - sa.b) / 2 / nz
  if (animate) flyTo(b.x + b.w / 2, cy, nz); else { anim = null; cam = { x: b.x + b.w / 2, y: cy, zoom: nz }; invalidate() }
}
const fitAll = (animate = true) => { const b = doc.bounds(); if (b) fitRect(boundsOf([b, ...doc.conts.values()]), 0.85, animate) }
const focusFrame = (f: { x: number; y: number; w: number; h: number }) => flyTo(f.x + f.w / 2, f.y + f.h / 2, Math.max(8, Math.min(32, (Math.min(cssW, cssH) * 0.7) / Math.max(f.w, f.h))))   // no máximo 32×: um quadro de 8 px não ocupa a tela toda

// ================================================================ histórico por "fotos" das propriedades
const FK = ['x', 'y', 'name', 'bg', 'palId', 'parent', 'hidden', 'trace', 'activeLayer', 'dur'] as const
const RK = ['x', 'y', 'w', 'h', 'opacity', 'locked', 'above', 'hidden', 'name', 'parent'] as const
const CK = ['x', 'y', 'w', 'h', 'name', 'parent', 'collapsed', 'anim', 'group', 'order', 'pmode', 'loop', 'tags', 'tag', 'fps'] as const
const NK = ['x', 'y', 'w', 'h', 'text', 'color', 'size'] as const
type Snap = { f: Map<number, any>; r: Map<number, any>; c: Map<number, any>; n: Map<number, any>; z?: string[] }
const pickKeys = (o: any, keys: readonly string[]) => { const out: any = {}; for (const k of keys) out[k] = o[k]; return out }
function snap(fr: Frame[], rf: Ref[], cs: Cont[], z = false, ns: Note[] = []): Snap {
  const s: Snap = { f: new Map(), r: new Map(), c: new Map(), n: new Map() }
  for (const n of ns) s.n.set(n.id, pickKeys(n, NK))
  for (const f of fr) s.f.set(f.id, pickKeys(f, FK)); for (const r of rf) s.r.set(r.id, pickKeys(r, RK)); for (const c of cs) s.c.set(c.id, pickKeys(c, CK))
  if (z) s.z = [...doc.zorder]
  return s
}
function applySnap(s: Snap) {
  for (const [id, st] of s.f) { const f = doc.frames.get(id); if (!f) continue; const mv = st.x !== f.x || st.y !== f.y; for (const k of FK) if (k !== 'x' && k !== 'y') (f as any)[k] = st[k]; if (mv) doc.moveFrame(f, st.x, st.y) }
  for (const [id, st] of s.r) { const r = doc.refs.find(q => q.id === id); if (r) Object.assign(r, st) }
  for (const [id, st] of s.c) { const c = doc.conts.get(id); if (c) Object.assign(c, st) }
  for (const [id, st] of s.n) { const n = doc.notes.find(q => q.id === id); if (n) Object.assign(n, st) }
  if (s.z) doc.zorder = [...s.z]
  touch()
}
function commitSnap(before: Snap, after: Snap) { doc.push({ undo: () => applySnap(before), redo: () => applySnap(after) }) }
/** Roda uma mudança e registra no histórico, fotografando antes e depois. */
function change(fr: Frame[], rf: Ref[], cs: Cont[], fn: () => void, z = false, ns: Note[] = []) { const before = snap(fr, rf, cs, z, ns); fn(); commitSnap(before, snap(fr, rf, cs, z, ns)); touch() }

// ================================================================ edição de pixels (na camada ativa)
type Stroke = { f: Frame; lid: number; buf: Uint8Array; before: Uint8Array; minx: number; miny: number; maxx: number; maxy: number; last: { x: number; y: number } | null; path: { x: number; y: number }[]; erase: boolean; shade?: number; lock?: boolean }
let stroke: Stroke | null = null
function setPx(s: Stroke, x: number, y: number, c: number[]) {
  const f = s.f
  if (S.opt.tile) { x = ((x % f.w) + f.w) % f.w; y = ((y % f.h) + f.h) % f.h }   // modo tile: o desenho dá a volta pelas bordas
  if (x < 0 || y < 0 || x >= f.w || y >= f.h) return
  const o = (y * f.w + x) * 4, op = S.opacity / 100
  if (s.lock && (s.erase || s.before[o + 3] === 0)) return   // transparência travada: só muda a cor do que já existe
  if (op >= 1 && !s.erase) { s.buf[o] = c[0]; s.buf[o + 1] = c[1]; s.buf[o + 2] = c[2]; s.buf[o + 3] = c[3] }
  else if (s.erase) {   // borracha com opacidade: tira só uma parte da opacidade do que já existe
    const a = Math.round(s.before[o + 3] * (1 - op))
    if (a <= 0) { s.buf[o] = s.buf[o + 1] = s.buf[o + 2] = s.buf[o + 3] = 0 } else { s.buf[o] = s.before[o]; s.buf[o + 1] = s.before[o + 1]; s.buf[o + 2] = s.before[o + 2]; s.buf[o + 3] = a }
  } else {   // lápis com opacidade: mistura a cor com o que já estava (sempre a partir do original, então passar duas vezes no mesmo pixel não acumula)
    const sa = (c[3] / 255) * op, da = s.before[o + 3] / 255, oa = sa + da * (1 - sa)
    for (let q = 0; q < 3; q++) s.buf[o + q] = Math.round((c[q] * sa + s.before[o + q] * da * (1 - sa)) / oa)
    s.buf[o + 3] = Math.round(oa * 255)
  }
  if (s.lock) s.buf[o + 3] = s.before[o + 3]
  if (x < s.minx) s.minx = x; if (y < s.miny) s.miny = y; if (x > s.maxx) s.maxx = x; if (y > s.maxy) s.maxy = y
}
/** Posições do pixel e dos seus espelhos (horizontal e/ou vertical, em volta do centro do quadro). */
function mirrored(f: Frame, x: number, y: number): { x: number; y: number }[] {
  const out = [{ x, y }]
  if (S.opt.mirror) out.push({ x: f.w - 1 - x, y })
  if (S.opt.mirrorY) { out.push({ x, y: f.h - 1 - y }); if (S.opt.mirror) out.push({ x: f.w - 1 - x, y: f.h - 1 - y }) }
  return out
}
// ---- cor: conversões e ajustes
function rgb2hsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn
  if (d === 0) return [0, 0, l]
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn)
  const h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}
function hsl2rgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
}
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
/** Rampa de 7 tons: sombras puxam para o azul, luzes para o amarelo (como se faz em pixel art). */
function colorRamp(c: number[]): string[] {
  const [h, s, l] = rgb2hsl(c[0], c[1], c[2]), out: string[] = []
  const toward = (from: number, to: number) => { let d = ((to - from + 540) % 360) - 180; return d }
  for (let i = -3; i <= 3; i++) {
    const hh = h + toward(h, i < 0 ? 240 : 55) * 0.07 * Math.abs(i), ss = clamp01(s * (1 - 0.07 * Math.abs(i))), ll = Math.max(0.08, Math.min(0.94, l + i * 0.09))
    out.push(hexOf([...hsl2rgb(hh, ss, ll), 255]))
  }
  return out
}
/** Troca a cor dos pixels da seleção (ou do quadro) por uma função; um passo de desfazer. */
function mapColors(fn: (r: number, g: number, b: number) => [number, number, number], label: string) {
  const p = pxLive(), f = p?.f ?? targetFrame(); if (!f) { toast('Selecione um quadro primeiro.'); return }
  const s = newStroke(f, false); if (!s) return
  const x0 = p ? p.x : 0, y0 = p ? p.y : 0, w = p ? p.w : f.w, h = p ? p.h : f.h
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (p && p.mask && !p.mask[j * w + i]) continue
    const o = ((y0 + j) * f.w + x0 + i) * 4; if (s.buf[o + 3] === 0) continue
    const [r, g, b] = fn(s.buf[o], s.buf[o + 1], s.buf[o + 2]); s.buf[o] = r; s.buf[o + 1] = g; s.buf[o + 2] = b
  }
  s.minx = x0; s.miny = y0; s.maxx = x0 + w - 1; s.maxy = y0 + h - 1
  stroke = s; commitStroke(); edited(s); toast(label)
}
function adjustColors(dh: number, ds: number, dl: number) {
  mapColors((r, g, b) => { const [h, s, l] = rgb2hsl(r, g, b); return hsl2rgb(h + dh, clamp01(s + ds / 100), clamp01(l + dl / 100)) }, 'Cores ajustadas.')
}
const invertColors = () => mapColors((r, g, b) => [255 - r, 255 - g, 255 - b], 'Cores invertidas.')
const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b
const hueGap = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d }
/** Próximo tom da paleta do quadro na mesma família de cor (matiz parecido, ou cinzas), na direção pedida. */
function rampStep(f: Frame, r: number, g: number, b: number, dir: number): number[] | null {
  const [h, s] = rgb2hsl(r, g, b), gray = s < 0.12, L = lum(r, g, b)
  const fam = paletteById(f.palId ?? S.defaultPal).map(hex2rgba).filter(c => { const [h2, s2] = rgb2hsl(c[0], c[1], c[2]); return gray ? s2 < 0.18 : s2 >= 0.08 && hueGap(h, h2) <= 50 })
  const next = fam.filter(c => (dir > 0 ? lum(c[0], c[1], c[2]) > L + 2 : lum(c[0], c[1], c[2]) < L - 2)).sort((a, c) => (dir > 0 ? 1 : -1) * (lum(a[0], a[1], a[2]) - lum(c[0], c[1], c[2])))
  return next[0] ?? null
}
/** Contorno de 1 pixel na cor atual: por fora do desenho ou na borda de dentro dele. */
function outlineInner() {
  const p = pxLive(), f = p?.f ?? targetFrame(); if (!f) { toast('Selecione um quadro primeiro.'); return }
  const s = newStroke(f, false); if (!s) return
  const src = s.before, W = f.w, H = f.h
  const empty = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || src[(y * W + x) * 4 + 3] === 0
  let n = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (empty(x, y) || (p && !inPsel(p, x, y))) continue
    if (empty(x - 1, y) || empty(x + 1, y) || empty(x, y - 1) || empty(x, y + 1)) { setPx(s, x, y, S.color); n++ }
  }
  if (!n) { toast('Nada pintado para contornar.'); return }
  stroke = s; commitStroke(); edited(s); toast('Contorno por dentro desenhado.')
}
/** Contorno de 1 pixel, na cor atual, em volta do que está pintado (dentro do quadro). */
function outlineAuto(diag = false) {
  const p = pxLive(), f = p?.f ?? targetFrame(); if (!f) { toast('Selecione um quadro primeiro.'); return }
  const s = newStroke(f, false); if (!s) return
  const src = s.before, c = S.color, W = f.w, H = f.h
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && src[(y * W + x) * 4 + 3] > 0 && (!p || (inPsel(p, x, y)))
  let n = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (src[(y * W + x) * 4 + 3] > 0) continue
    if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1) || (diag && (solid(x - 1, y - 1) || solid(x + 1, y - 1) || solid(x - 1, y + 1) || solid(x + 1, y + 1)))) { setPx(s, x, y, c); n++ }
  }
  if (!n) { toast('Sem espaço para o contorno.'); return }
  stroke = s; commitStroke(); edited(s); toast('Contorno desenhado.')
}
/** Escurece ou clareia um pixel do traço (sempre a partir do original, então passar duas vezes não acumula). */
function shadePx(s: Stroke, x: number, y: number) {
  const f = s.f; if (x < 0 || y < 0 || x >= f.w || y >= f.h) return
  const o = (y * f.w + x) * 4; if (s.before[o + 3] === 0) return
  if (S.opt.shadeRamp) {   // pela paleta: troca pelo tom vizinho, mais claro ou mais escuro, da mesma família de cor
    const c = rampStep(s.f, s.before[o], s.before[o + 1], s.before[o + 2], s.shade ?? 1); if (!c) return
    s.buf[o] = c[0]; s.buf[o + 1] = c[1]; s.buf[o + 2] = c[2]
    if (x < s.minx) s.minx = x; if (y < s.miny) s.miny = y; if (x > s.maxx) s.maxx = x; if (y > s.maxy) s.maxy = y
    return
  }
  const [h, sa, l] = rgb2hsl(s.before[o], s.before[o + 1], s.before[o + 2]), d = (s.shade ?? 1) * 0.12 * (S.opacity / 100)
  const hh = h + (s.shade! > 0 ? (((55 - h + 540) % 360) - 180) * 0.05 : (((240 - h + 540) % 360) - 180) * 0.05)
  const [r, g, b] = hsl2rgb(hh, clamp01(sa), clamp01(l + d)); s.buf[o] = r; s.buf[o + 1] = g; s.buf[o + 2] = b
  if (x < s.minx) s.minx = x; if (y < s.miny) s.miny = y; if (x > s.maxx) s.maxx = x; if (y > s.maxy) s.maxy = y
}
const BAYER = [[0, 2], [3, 1]]
/** Pontilhado: densidade 1 a 3 de 4 (25%, 50%, 75%), em padrão fixo no quadro. */
const ditherOk = (x: number, y: number) => !S.dither || BAYER[y & 1][x & 1] < S.dither
function stamp(s: Stroke, x: number, y: number) {
  const c = s.erase ? [0, 0, 0, 0] : S.color, half = Math.floor((S.brush - 1) / 2)
  const bi = S.brushImg
  if (bi) {   // pincel feito de uma seleção: carimba a imagem inteira, com as cores dela
    const ox = x - Math.floor(bi.w / 2), oy = y - Math.floor(bi.h / 2)
    for (let j = 0; j < bi.h; j++) for (let i = 0; i < bi.w; i++) {
      const o = (j * bi.w + i) * 4; if (!bi.data[o + 3]) continue
      const px = ox + i, py = oy + j; if (!ditherOk(px, py)) continue
      const col = s.erase ? c : [bi.data[o], bi.data[o + 1], bi.data[o + 2], bi.data[o + 3]]
      for (const q of mirrored(s.f, px, py)) { if (s.shade) shadePx(s, q.x, q.y); else setPx(s, q.x, q.y, col) }
    }
    return
  }
  const n = S.brush, r2 = (n / 2) ** 2 + 0.01
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (S.opt.round && n > 2 && (i + 0.5 - n / 2) ** 2 + (j + 0.5 - n / 2) ** 2 > r2) continue   // pincel redondo: tira os cantos
    const px = x - half + i, py = y - half + j
    if (!ditherOk(px, py)) continue
    for (const q of mirrored(s.f, px, py)) { if (s.shade) shadePx(s, q.x, q.y); else setPx(s, q.x, q.y, c) }
  }
}
function restorePx(s: Stroke, x: number, y: number) {
  const f = s.f, put = (px: number, py: number) => { if (px < 0 || py < 0 || px >= f.w || py >= f.h) return; const o = (py * f.w + px) * 4; s.buf.set(s.before.subarray(o, o + 4), o) }
  for (const q of mirrored(f, x, y)) put(q.x, q.y)
}
function bresenham(x0: number, y0: number, x1: number, y1: number, cb: (x: number, y: number) => void) {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1
  let err = dx + dy, x = x0, y = y0
  for (;;) { cb(x, y); if (x === x1 && y === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x += sx } if (e2 <= dx) { err += dx; y += sy } }
}
function edited(s: Stroke) { if (s.maxx < 0) return; doc.composite(s.f, s.minx, s.miny, s.maxx + 1, s.maxy + 1); R.upload(doc, s.f); invalidate() }
function strokeTo(s: Stroke, x: number, y: number) {
  const from = s.last ?? { x, y }
  bresenham(from.x, from.y, x, y, (px, py) => {
    const L = s.path[s.path.length - 1]
    if (L && L.x === px && L.y === py) return
    stamp(s, px, py); s.path.push({ x: px, y: py })
    if (S.opt.pp && S.brush === 1 && !S.brushImg && !s.erase && s.path.length >= 3) { // tira os "cantos em L" para um traço mais limpo
      const n = s.path.length, a = s.path[n - 3], b = s.path[n - 2], c = s.path[n - 1]
      if (Math.abs(a.x - c.x) === 1 && Math.abs(a.y - c.y) === 1 && ((b.x === a.x && b.y === c.y) || (b.y === a.y && b.x === c.x))) { restorePx(s, b.x, b.y); s.path.splice(n - 2, 1) }
    }
  })
  s.last = { x, y }
  edited(s)
}
const activeLayerVisible = (f: Frame) => !f.layers || !!f.layers.find(l => l.id === f.activeLayer)?.vis
function newStroke(f: Frame, erase: boolean): Stroke | null {
  if (!activeLayerVisible(f)) { toast('A camada ativa está oculta.'); return null }
  const buf = doc.activeBuf(f)
  return { f, lock: !!f.layers?.find(l => l.id === f.activeLayer)?.lock, lid: f.layers ? f.activeLayer : 1, buf, before: buf.slice(), minx: 1e9, miny: 1e9, maxx: -1, maxy: -1, last: null, path: [], erase }
}
function beginStroke(f: Frame, x: number, y: number, erase: boolean, shade = 0) {
  stroke = newStroke(f, erase)
  if (!stroke) { mode = 'ignore'; return }
  if (!erase && !shade) noteRecent()
  if (shade) stroke.shade = shade
  strokeTo(stroke, x, y)
}
function patchCmd(fid: number, lid: number, before: Patch, after: Patch): Cmd {
  const apply = (p: Patch) => { const f = doc.frames.get(fid); if (!f) return; const buf = doc.layerBuf(f, lid); if (!buf) return; writePatch(buf, f.w, p); doc.composite(f, p.x, p.y, p.x + p.w, p.y + p.h); R.upload(doc, f); invalidate() }
  return { undo: () => apply(before), redo: () => apply(after) }
}
function commitStroke() {
  const s = stroke; stroke = null
  if (!s || s.maxx < 0) return
  const w = s.maxx - s.minx + 1, h = s.maxy - s.miny + 1
  doc.push(patchCmd(s.f.id, s.lid, readPatch(s.before, s.f.w, s.minx, s.miny, w, h), readPatch(s.buf, s.f.w, s.minx, s.miny, w, h)))
}
function floodFill(f: Frame, x: number, y: number) {
  const s = newStroke(f, false); if (!s) return
  const buf = s.buf, o0 = (y * f.w + x) * 4, t = [buf[o0], buf[o0 + 1], buf[o0 + 2], buf[o0 + 3]], c = S.color
  if (t[0] === c[0] && t[1] === c[1] && t[2] === c[2] && t[3] === 255 && S.tol === 0) return
  noteRecent()
  const same = (i: number) => near(buf, i, t, S.tol)
  if (S.opt.fillAll) {   // mesma cor em todo o quadro, mesmo sem encostar
    for (let yy = 0; yy < f.h; yy++) for (let xx = 0; xx < f.w; xx++) if (same((yy * f.w + xx) * 4)) setPx(s, xx, yy, c)
    stroke = s; commitStroke(); edited(s); return
  }
  const st = [x, y]
  while (st.length) {
    const cy = st.pop()!, cx = st.pop()!
    if (cx < 0 || cy < 0 || cx >= f.w || cy >= f.h || !same((cy * f.w + cx) * 4)) continue
    setPx(s, cx, cy, c); st.push(cx + 1, cy, cx - 1, cy, cx, cy + 1, cx, cy - 1)
  }
  stroke = s; commitStroke(); edited(s)
}
const pick = (f: Frame, x: number, y: number) => { const o = (y * f.w + x) * 4; if (f.px[o + 3] > 0) setColor([f.px[o], f.px[o + 1], f.px[o + 2], 255]) }
function pickRef(r: Ref, wx: number, wy: number) {
  const u = Math.floor(((wx - r.x) / r.w) * r.nw), v = Math.floor(((wy - r.y) / r.h) * r.nh)
  if (u < 0 || v < 0 || u >= r.nw || v >= r.nh) return
  const d = r.src.getContext('2d')!.getImageData(u, v, 1, 1).data
  setColor([d[0], d[1], d[2], 255])
}

// ================================================================ quadros: criar, apagar, duplicar, redimensionar
const fname = (f: Frame) => f.name || tr('Quadro') + ' ' + f.id
const cname = (c: Cont) => c.name || tr('Contêiner') + ' ' + c.id
/** Menor número livre: se o Quadro 1 for apagado, o próximo quadro novo volta a ser Quadro 1. */
const freeName = (base: string, used: Set<string>) => { let n = 1; while (used.has(`${base} ${n}`)) n++; return `${base} ${n}` }
const nextFrameName = () => freeName(tr('Quadro'), new Set([...doc.frames.values()].map(fname)))
const nextContName = () => freeName(tr('Contêiner'), new Set([...doc.conts.values()].map(cname)))
type FrameRec = { dur?: number; id: number; x: number; y: number; w: number; h: number; name?: string; bg?: string; palId?: string; parent?: number; hidden?: boolean; trace: boolean; activeLayer: number; px: Uint8Array; layers?: Layer[]; z: number }
const frameRec = (f: Frame): FrameRec => ({ dur: f.dur, id: f.id, x: f.x, y: f.y, w: f.w, h: f.h, name: f.name, bg: f.bg, palId: f.palId, parent: f.parent, hidden: f.hidden, trace: f.trace, activeLayer: f.activeLayer, px: f.px.slice(), layers: f.layers?.map(l => ({ ...l, px: l.px.slice() })), z: doc.zorder.indexOf('f:' + f.id) })
function restoreFrame(r: FrameRec): Frame {
  const g = doc.addFrame(r.x, r.y, r.w, r.h, r.id)
  Object.assign(g, { name: r.name, dur: r.dur, bg: r.bg, palId: r.palId, parent: r.parent, hidden: r.hidden, trace: r.trace, activeLayer: r.activeLayer })
  if (r.layers) g.layers = r.layers.map(l => ({ ...l, px: l.px.slice() }))
  g.px.set(r.px)
  doc.dropKey('f:' + g.id); doc.zorder.splice(r.z < 0 ? doc.zorder.length : Math.min(r.z, doc.zorder.length), 0, 'f:' + g.id)
  R.upload(doc, g); return g
}
function killFrame(f: Frame) { doc.removeFrame(f); R.freeFrame(doc, f) }
const dropAll = (recs: FrameRec[]) => { for (let i = 0; i < recs.length; i++) { const f = doc.frames.get(recs[i].id); if (f) { recs[i] = frameRec(f); killFrame(f) } } touch() }
const bringAll = (recs: FrameRec[]) => { for (const r of recs) restoreFrame(r); touch() }
const addCmd = (recs: FrameRec[]): Cmd => ({ undo: () => dropAll(recs), redo: () => bringAll(recs) })
const delCmd = (recs: FrameRec[]): Cmd => ({ undo: () => bringAll(recs), redo: () => dropAll(recs) })
function newFrame(x: number, y: number, w: number, h: number = w, select = true, name?: string): Frame {
  const nm = name ?? nextFrameName()
  const f = doc.addFrame(Math.floor(x), Math.floor(y), w, h)
  f.palId = S.defaultPal; f.name = nm
  R.upload(doc, f)
  doc.push(addCmd([frameRec(f)]))
  if (select) selectFrame(f)
  touch(); return f
}
function deleteSelection() {
  syncSel()
  if (S.selCont && !selSet.size) { ungroup(S.selCont); return }
  if (S.selRef && !selSet.size) { removeRef(S.selRef); return }
  if (S.selNote && !selSet.size) { removeNote(S.selNote); return }
  const list = selFrames(); if (!list.length) return
  const recs = list.map(frameRec)
  for (const f of list) killFrame(f)
  doc.push(delCmd(recs)); clearSel(); touch()
}
function duplicateSelection() {
  const list = selFrames(); if (!list.length) return
  let right = -Infinity, left = Infinity; for (const f of list) { right = Math.max(right, f.x + f.w); left = Math.min(left, f.x) }
  const dx = right - left + gapFor(Math.max(...list.map(f => f.w))), out: Frame[] = [], recs: FrameRec[] = []
  for (const src of list) {
    const g = doc.addFrame(src.x + dx, src.y, src.w, src.h)
    Object.assign(g, { name: src.name ? src.name + tr(' cópia') : nextFrameName(), dur: src.dur, bg: src.bg, palId: src.palId, trace: src.trace, activeLayer: src.activeLayer, parent: src.parent })
    if (src.layers) g.layers = src.layers.map(l => ({ ...l, px: l.px.slice() }))
    g.px.set(src.px); R.upload(doc, g); out.push(g); recs.push(frameRec(g))
  }
  doc.push(addCmd(recs)); selectFrames(out); touch()
}
/** Muda posição e tamanho de um quadro, mantendo os pixels (de todas as camadas). */
/** Caixa dos pixels visíveis do quadro (todas as camadas), em coordenadas locais. */
function contentBox(f: Frame) {
  let x0 = f.w, y0 = f.h, x1 = -1, y1 = -1
  for (const b of f.layers ? f.layers.map(l => l.px) : [f.px])
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (b[(y * f.w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}
/** Corta a sobra transparente em volta do desenho. Quadros do mesmo tamanho usam a mesma caixa, para a animação não pular. */
function trimFrames() {
  const fr = [...selSet]; if (!fr.length) return
  const same = fr.every(f => f.w === fr[0].w && f.h === fr[0].h)
  const boxes = fr.map(contentBox)
  let u: { x: number; y: number; w: number; h: number } | null = null
  if (same) for (const b of boxes) if (b) {
    if (!u) { u = b; continue }
    const x = Math.min(u.x, b.x), y = Math.min(u.y, b.y)
    u = { x, y, w: Math.max(u.x + u.w, b.x + b.w) - x, h: Math.max(u.y + u.h, b.y + b.h) - y }
  }
  let n = 0
  fr.forEach((f, i) => {
    const b = same ? u : boxes[i]
    if (!b || (b.w === f.w && b.h === f.h)) return
    reshapeFrame(f, f.x + b.x, f.y + b.y, b.w, b.h); n++
  })
  if (!boxes.some(Boolean)) toast(fr.length > 1 ? 'Quadros vazios' : 'Quadro vazio')
  else if (!n) toast('Nada para aparar')
  else { toast(n > 1 ? `${n} quadros aparados` : 'Quadro aparado'); invalidate(); ui.panels(true) }
}
function reshapeFrame(f: Frame, nx: number, ny: number, nw: number, nh: number) {
  nw = Math.max(1, Math.min(2048, Math.round(nw))); nh = Math.max(1, Math.min(2048, Math.round(nh)))
  if (nx === f.x && ny === f.y && nw === f.w && nh === f.h) return
  const bufs = () => (f.layers ? f.layers.map(l => l.px.slice()) : [f.px.slice()])
  const id = f.id, before = { x: f.x, y: f.y, w: f.w, h: f.h, bufs: bufs() }
  R.freeFrame(doc, f); doc.setShape(f, nx, ny, nw, nh); R.upload(doc, f)
  const after = { x: f.x, y: f.y, w: f.w, h: f.h, bufs: bufs() }
  const apply = (s: typeof before) => { const g = doc.frames.get(id); if (!g) return; R.freeFrame(doc, g); doc.setShape(g, s.x, s.y, s.w, s.h, s.bufs.map(b => b.slice())); R.upload(doc, g); invalidate() }
  doc.push({ undo: () => apply(before), redo: () => apply(after) }); touch()
}

// ---------------------------------------------------------------- camadas dentro do quadro
type LState = { arr: Layer[] | undefined; active: number }
const lstate = (f: Frame): LState => ({ arr: f.layers ? [...f.layers] : undefined, active: f.activeLayer })
function layerOp(f: Frame, fn: () => void) {
  const id = f.id, before = lstate(f)
  fn(); doc.composite(f); R.upload(doc, f)
  const after = lstate(f)
  const apply = (s: LState) => { const g = doc.frames.get(id); if (!g) return; g.layers = s.arr ? [...s.arr] : undefined; g.activeLayer = s.active; doc.composite(g); R.upload(doc, g); invalidate() }
  doc.push({ undo: () => apply(before), redo: () => apply(after) }); touch()
}
function layerAdd(f: Frame) {
  layerOp(f, () => {
    const L = doc.ensureLayers(f), i = L.findIndex(l => l.id === f.activeLayer)
    const nl: Layer = { id: doc.nextLayer++, name: tr('Camada') + ' ' + (L.length + 1), vis: true, px: new Uint8Array(f.w * f.h * 4) }
    L.splice(i + 1, 0, nl); f.activeLayer = nl.id
  })
}
function layerDup(f: Frame) {
  layerOp(f, () => {
    const L = doc.ensureLayers(f), i = L.findIndex(l => l.id === f.activeLayer), src = L[i]
    const nl: Layer = { id: doc.nextLayer++, name: src.name + tr(' cópia'), vis: true, px: src.px.slice() }
    L.splice(i + 1, 0, nl); f.activeLayer = nl.id
  })
}
function layerDel(f: Frame) {
  if (!f.layers || f.layers.length < 2) { toast('Um quadro precisa ter ao menos uma camada.'); return }
  layerOp(f, () => { const L = f.layers!, i = L.findIndex(l => l.id === f.activeLayer); L.splice(i, 1); f.activeLayer = L[Math.max(0, i - 1)].id })
}
function layerMove(f: Frame, dir: 1 | -1) {
  if (!f.layers) return
  const i = f.layers.findIndex(l => l.id === f.activeLayer), j = i + dir
  if (j < 0 || j >= f.layers.length) return
  layerOp(f, () => { const L = f.layers!;[L[i], L[j]] = [L[j], L[i]] })
}
function layerToggle(f: Frame, id: number) {
  const L = f.layers?.find(l => l.id === id); if (!L) return
  const fid = f.id, v = L.vis
  const set = (val: boolean) => { const g = doc.frames.get(fid); const l = g?.layers?.find(q => q.id === id); if (!g || !l) return; l.vis = val; doc.composite(g); R.upload(doc, g); invalidate() }
  set(!v); doc.push({ undo: () => set(v), redo: () => set(!v) }); touch()
}
function layerSetProp(f: Frame, key: 'blend' | 'lock', value: Blend | boolean) {
  const L = f.layers; if (!L) { toast('Precisa de uma segunda camada.'); return }
  layerOp(f, () => { const i = L.findIndex(l => l.id === f.activeLayer); if (i >= 0) L[i] = { ...L[i], [key]: key === 'blend' && value === 'normal' ? undefined : value } })
}
function layerRename(f: Frame, id: number, name: string) {
  const L = f.layers?.find(l => l.id === id); name = name.trim(); if (!L || !name || L.name === name) return
  const fid = f.id, old = L.name
  const set = (n: string) => { const l = doc.frames.get(fid)?.layers?.find(q => q.id === id); if (l) l.name = n; touch() }
  set(name); doc.push({ undo: () => set(old), redo: () => set(name) })
}
const layerSetActive = (f: Frame, id: number) => { f.activeLayer = id; touch() }

// ================================================================ contêineres
function boundsOf(list: { x: number; y: number; w: number; h: number }[]) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity
  for (const o of list) { a = Math.min(a, o.x); b = Math.min(b, o.y); c = Math.max(c, o.x + o.w); d = Math.max(d, o.y + o.h) }
  return { x: a, y: b, w: c - a, h: d - b }
}
const center = (o: { x: number; y: number; w: number; h: number }) => ({ x: o.x + o.w / 2, y: o.y + o.h / 2 })
function createContainer(x: number, y: number, w: number, h: number, fr: Frame[], rf: Ref[], name?: string): Cont {
  const before = snap(fr, rf, [])
  const c = doc.addCont(Math.round(x), Math.round(y), Math.max(16, Math.round(w)), Math.max(16, Math.round(h)), name ?? nextContName())
  for (const f of fr) f.parent = c.id
  for (const r of rf) r.parent = c.id
  const after = snap(fr, rf, [c]), data = { ...pickKeys(c, CK), id: c.id }
  doc.push({
    undo() { applySnap(before); const k = doc.conts.get(data.id); if (k) doc.removeCont(k); touch() },
    redo() { if (!doc.conts.has(data.id)) doc.addCont(data.x, data.y, data.w, data.h, data.name, data.id); applySnap(after) }
  })
  selectCont(c); touch(); return c
}
function groupSelection(name?: string): Cont | null {
  const list = selFrames(); if (!list.length) { toast('Selecione os quadros para agrupar (Shift + clique).'); return null }
  const b = boundsOf(list), pad = contPad(list)
  const k = createContainer(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2, list, [], name)
  toast('Contêiner criado.')
  return k
}
/** Animação = contêiner com o player ligado: os quadros de dentro tocam em loop ao lado dele. */
function setAnim(k: Cont, on: boolean) { change([], [], [k], () => { k.anim = on || undefined }); toast(on ? 'Prévia ligada.' : 'Player desligado.') }
function newAnimation() {
  if (selFrames().length) createAnimation()
  else { setTool('anim'); toast('Arraste sobre os quadros da animação.') }
}
function createAnimation() {
  if (!selFrames().length) { toast('Selecione os quadros da animação (Shift + clique).'); return }
  const k = groupSelection(freeName(tr('Animação'), new Set([...doc.conts.values()].map(cname)))); if (k) setAnim(k, true)
}
// ---------------------------------------------------------------- grupos: pastas na lista de objetos, aninháveis
type Item = Frame | Ref | Cont
const itemOf = (k: string): Item | undefined => { const id = Number(k.slice(2)); return k[0] === 'f' ? doc.frames.get(id) : k[0] === 'r' ? doc.refs.find(r => r.id === id) : k[0] === 'c' ? doc.conts.get(id) : undefined }
/** O que entra num grupo: um quadro de sprite leva o sprite inteiro, para a animação não se desmontar. */
function unitOf(k: string): string {
  for (let p = itemOf(k)?.parent; p !== undefined; p = doc.conts.get(p)?.parent) { const c = doc.conts.get(p); if (!c || c.group) break; k = 'c:' + c.id }
  return k
}
/** O que está selecionado, em chaves da lista de objetos. */
const selectionKeys = () => S.selCont ? ['c:' + S.selCont.id] : S.selRef ? ['r:' + S.selRef.id] : selFrames().map(f => 'f:' + f.id)
/** Põe os itens num grupo novo (ou cria um vazio, abaixo de tudo). */
function makeGroup(keys: string[] = selectionKeys()) {
  const units = [...new Set(keys.filter(k => itemOf(k)).map(unitOf))]
  const fr: Frame[] = [], rf: Ref[] = [], cs: Cont[] = []
  for (const k of units) { const o = itemOf(k)!; if (k[0] === 'f') fr.push(o as Frame); else if (k[0] === 'r') rf.push(o as Ref); else cs.push(o as Cont) }
  const items: Item[] = [...fr, ...rf, ...cs]
  const parents = new Set(items.map(o => o.parent)), parent = parents.size === 1 ? [...parents][0] : undefined
  const all = doc.bounds(), pad = items.length ? 8 : 0
  const box = items.length ? boundsOf(items) : { x: Math.floor(cam.x) - 8, y: all ? Math.ceil(all.y + all.h) + 16 : Math.floor(cam.y) - 8, w: 16, h: 16 }
  const before = snap(fr, rf, cs, true)
  const g = doc.addCont(Math.round(box.x - pad), Math.round(box.y - pad), Math.round(box.w + pad * 2), Math.round(box.h + pad * 2), freeName(tr('Grupo'), new Set([...doc.conts.values()].map(cname))))
  g.group = true; g.parent = parent
  for (const o of items) o.parent = g.id
  // o grupo ocupa na lista o lugar do item que estava mais em cima
  const top = Math.max(-1, ...units.map(k => doc.zorder.indexOf(k)))
  if (top >= 0) { doc.zorder.pop(); doc.zorder.splice(top + 1, 0, 'c:' + g.id) }
  const after = snap(fr, rf, [g, ...cs], true), data = { ...pickKeys(g, CK), id: g.id }
  doc.push({
    undo() { applySnap(before); const k = doc.conts.get(data.id); if (k) doc.removeCont(k); clearSel(); touch() },
    redo() { if (!doc.conts.has(data.id)) doc.addCont(data.x, data.y, data.w, data.h, data.name, data.id); applySnap(after) }
  })
  selectCont(g); touch(); toast('Grupo criado.')
  return g
}
/** Faz a caixa de cada grupo (e dos grupos acima dele) voltar a envolver o que está dentro. Chamar dentro de `change`. */
function fitGroups(ids: (number | undefined)[]) {
  for (const id of ids) for (let g = id === undefined ? undefined : doc.conts.get(id); g?.group; g = g.parent === undefined ? undefined : doc.conts.get(g.parent)) {
    const m = doc.members(g.id), items = [...m.frames, ...m.refs, ...[...doc.conts.values()].filter(k => k.parent === g!.id)]
    if (!items.length) continue
    const b = boundsOf(items); g.x = Math.round(b.x - 8); g.y = Math.round(b.y - 8); g.w = Math.round(b.w + 16); g.h = Math.round(b.h + 16)
  }
}
/** Desfaz o contêiner ou grupo: o que estava dentro sobe para onde ele estava. */
function ungroup(c: Cont) {
  const m = doc.members(c.id), kids = [...doc.conts.values()].filter(k => k.parent === c.id), inside: Item[] = [...m.frames, ...m.refs, ...kids]
  const before = snap(m.frames, m.refs, [c, ...kids], true), data = { ...pickKeys(c, CK), id: c.id }
  for (const o of inside) o.parent = c.parent
  doc.removeCont(c)
  const after = snap(m.frames, m.refs, kids, true)
  doc.push({
    undo() { if (!doc.conts.has(data.id)) doc.addCont(data.x, data.y, data.w, data.h, data.name, data.id); applySnap(before) },
    redo() { applySnap(after); const k = doc.conts.get(data.id); if (k) doc.removeCont(k); touch() }
  })
  clearSel(); touch(); toast(data.group ? 'Grupo desfeito.' : 'Contêiner desfeito.')
}
function fitContainer(c: Cont) {
  const m = doc.members(c.id), items = [...m.frames, ...m.refs]; if (!items.length) return
  const b = boundsOf(items), pad = contPad(items)
  change([], [], [c], () => { c.x = Math.round(b.x - pad); c.y = Math.round(b.y - pad); c.w = Math.round(b.w + pad * 2); c.h = Math.round(b.h + pad * 2) })
}
/** Depois de mover ou redimensionar: o quadro com o centro dentro de um contêiner passa a fazer parte dele. */
function reparent(list: Frame[]) { for (const f of list) f.parent = doc.contAt(f.x + f.w / 2, f.y + f.h / 2)?.id }
function recomputeMembers(c: Cont) {
  for (const f of doc.frames.values()) {
    const cx = f.x + f.w / 2, cy = f.y + f.h / 2, inside = cx >= c.x && cx <= c.x + c.w && cy >= c.y && cy <= c.y + c.h
    if (inside && f.parent === undefined) f.parent = c.id; else if (!inside && f.parent === c.id) f.parent = undefined
  }
}

// ================================================================ notas (texto solto)
const NOTE_COLORS = ['#ffd479', '#8ef0c8', '#ff9ec0', '#8cc8ff', '#c9a8ff', '#e4e4ea']
function createNote(wx: number, wy: number): Note {
  const w = Math.max(8, Math.round((cssW * 0.26) / cam.zoom)), h = Math.max(5, Math.round(w * 0.55)), size = Math.max(0.5, Math.round((15 / cam.zoom) * 10) / 10)
  const n = doc.addNote(Math.round(wx), Math.round(wy), '', NOTE_COLORS[doc.notes.length % NOTE_COLORS.length], undefined, w, h, size)
  doc.push({ undo: () => { doc.removeNote(n); touch() }, redo: () => { doc.insertNote(n); touch() } })
  selectNote(n); touch(); return n
}
function removeNote(n: Note) {
  const z = doc.zorder.indexOf('n:' + n.id)
  doc.removeNote(n)
  doc.push({ undo: () => { doc.insertNote(n, z); touch() }, redo: () => { doc.removeNote(n); touch() } })
  clearSel(); touch()
}
function noteHitW(wx: number, wy: number): Note | null { for (let i = doc.notes.length - 1; i >= 0; i--) { const n = doc.notes[i]; if (wx >= n.x && wx <= n.x + n.w && wy >= n.y && wy <= n.y + n.h) return n } return null }
let noteDrag: { n: Note; ox: number; oy: number; snap0: Snap; moved: boolean } | null = null

// ================================================================ referências
function addImage(canvas: HTMLCanvasElement, name: string) {
  const aspect = canvas.width / canvas.height, bb = doc.bounds()
  let h = bb ? Math.max(32, Math.min(128, Math.max(bb.w, bb.h) * 0.8)) : (cssH * 0.42) / cam.zoom, w = h * aspect  // do tamanho dos quadros, não da tela
  if (w > 192) { w = 192; h = w / aspect }
  let rx = cam.x - w / 2, ry = cam.y - h / 2
  if (bb) { rx = bb.x + bb.w + 12; ry = bb.y + bb.h / 2 - h / 2 } // ao lado do que já existe
  const r = doc.addRef(canvas, name, rx, ry, w, h)
  doc.push({ undo: () => { doc.removeRef(r); R.dropRef(r); touch() }, redo: () => { doc.insertRef(r); touch() } })
  selectRef(r); fitRect(boundsOf([r]), 0.8); touch()
  toast(`Imagem "${name}" adicionada.`)
}
function removeRef(r: Ref) {
  const z = doc.zorder.indexOf('r:' + r.id)
  doc.removeRef(r); R.dropRef(r)
  doc.push({ undo: () => { doc.insertRef(r, z); touch() }, redo: () => { doc.removeRef(r); R.dropRef(r); touch() } })
  clearSel(); touch()
}
async function loadImage(blob: Blob, name: string) {
  const bmp = await createImageBitmap(blob)
  const k = Math.min(1, 4096 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height)
  addImage(c, name)
}
function demoImage() {
  const c = document.createElement('canvas'); c.width = c.height = 512
  const x = c.getContext('2d', { willReadFrequently: true })!
  const sky = x.createLinearGradient(0, 0, 0, 512); sky.addColorStop(0, '#2b2d6e'); sky.addColorStop(0.55, '#e0627b'); sky.addColorStop(1, '#ffd29a')
  x.fillStyle = sky; x.fillRect(0, 0, 512, 512)
  x.fillStyle = '#fff4d6'; x.beginPath(); x.arc(360, 250, 62, 0, 7); x.fill()
  for (const [col, y0, amp, ph] of [['#4a3f8f', 330, 40, 0], ['#2d2860', 380, 50, 2], ['#1a1740', 430, 35, 4]] as const) {
    x.fillStyle = col; x.beginPath(); x.moveTo(0, 512)
    for (let i = 0; i <= 512; i += 8) x.lineTo(i, y0 + Math.sin(i / 70 + ph) * amp)
    x.lineTo(512, 512); x.fill()
  }
  x.fillStyle = '#0e0d20'; x.fillRect(140, 330, 14, 150); x.beginPath(); x.moveTo(147, 250); x.lineTo(95, 350); x.lineTo(199, 350); x.fill()
  x.beginPath(); x.moveTo(147, 300); x.lineTo(80, 410); x.lineTo(214, 410); x.fill()
  x.fillStyle = '#fff'; for (let i = 0; i < 40; i++) x.fillRect((i * 97) % 512, (i * 53) % 200, 2, 2)
  addImage(c, 'exemplo 512×512')
}
const targetFrame = (): Frame | null => { syncSel(); return S.sel ?? (S.lastSel && doc.frames.get(S.lastSel.id) === S.lastSel ? S.lastSel : null) }
function pixelateRef(r: Ref) {
  const f = targetFrame()
  if (!f) { toast('Escolha um quadro primeiro.'); return }
  if (!activeLayerVisible(f)) { toast('A camada ativa está oculta.'); return }
  const t = document.createElement('canvas'); t.width = f.w; t.height = f.h
  const x = t.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'
  const k = Math.min(f.w / r.nw, f.h / r.nh), dw = r.nw * k, dh = r.nh * k
  x.drawImage(r.src, (f.w - dw) / 2, (f.h - dh) / 2, dw, dh)
  const pal = paletteOf(f).map(hex2rgba), d = x.getImageData(0, 0, f.w, f.h).data
  const buf = doc.activeBuf(f), lid = f.layers ? f.activeLayer : 1
  const before = readPatch(buf, f.w, 0, 0, f.w, f.h), out = new Uint8Array(f.w * f.h * 4)
  for (let i = 0; i < f.w * f.h; i++) {
    if (d[i * 4 + 3] < 128) continue
    let best = pal[0], bd = Infinity
    for (const p of pal) { const dd = (d[i * 4] - p[0]) ** 2 + (d[i * 4 + 1] - p[1]) ** 2 + (d[i * 4 + 2] - p[2]) ** 2; if (dd < bd) { bd = dd; best = p } }
    out.set(best, i * 4)
  }
  buf.set(out); doc.composite(f); R.upload(doc, f)
  doc.push(patchCmd(f.id, lid, before, readPatch(buf, f.w, 0, 0, f.w, f.h))); selectFrame(f); invalidate()
  toast(`Imagem reduzida para ${f.w}×${f.h}, ${pal.length} cores.`)
}
function traceFit(r: Ref) {
  const f = targetFrame()
  if (!f) { toast('Escolha um quadro primeiro.'); return }
  change([f], [r], [], () => {
    const k = Math.min(f.w / r.nw, f.h / r.nh)
    r.w = r.nw * k; r.h = r.nh * k; r.x = f.x + (f.w - r.w) / 2; r.y = f.y + (f.h - r.h) / 2
    f.trace = true; f.bg = undefined; r.above = false
  })
  focusFrame(f)
  toast('Imagem encaixada atrás do quadro.')
}
function pinRef(r: Ref) { $<HTMLImageElement>('pinimg').src = r.src.toDataURL('image/png'); r.pinned = true; $('pin').hidden = false }

// ================================================================ exportar
const exportScale = (f: Frame, v: string) => (v === 'auto' ? Math.max(1, Math.floor(512 / Math.max(f.w, f.h))) : Number(v))
function renderFramePng(f: Frame, k: number, withBg: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = f.w; c.height = f.h
  const img = new ImageData(f.w, f.h); img.data.set(f.px); c.getContext('2d')!.putImageData(img, 0, 0)
  const o = document.createElement('canvas'); o.width = f.w * k; o.height = f.h * k
  const ox = o.getContext('2d')!; ox.imageSmoothingEnabled = false
  if (withBg && f.bg) { ox.fillStyle = f.bg; ox.fillRect(0, 0, o.width, o.height) }
  ox.drawImage(c, 0, 0, o.width, o.height)
  return o
}
function exportPng(scaleVal: string, withBg: boolean) {
  const list = selFrames(); if (!list.length) { toast('Selecione um quadro para exportar.'); return }
  list.forEach((f, i) => setTimeout(() => {
    const k = exportScale(f, scaleVal), o = renderFramePng(f, k, withBg)
    o.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b!); a.download = `${fname(f).replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().replace(/\s+/g, '-') || 'quadro'}-${f.w}x${f.h}${k > 1 ? `-x${k}` : ''}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000) }, 'image/png')
  }, i * 250))
  const f0 = list[0], k0 = exportScale(f0, scaleVal)
  toast(list.length > 1 ? `Baixando ${list.length} imagens PNG.` : `PNG de ${f0.w * k0} × ${f0.h * k0} px baixado.`)
}
async function copyPng(scaleVal: string, withBg: boolean) {
  const f = selFrames()[0]; if (!f) { toast('Selecione um quadro para copiar.'); return }
  const o = renderFramePng(f, exportScale(f, scaleVal), withBg)
  try { const blob: Blob = await new Promise(res => o.toBlob(b => res(b!), 'image/png')); await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Imagem copiada.') } catch { toast('Não deu para copiar. Baixe o PNG.') }
}

// ---------------------------------------------------------------- outros formatos e projeto
function download(blob: Blob, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }
const slug = (f: Frame) => fname(f).replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().replace(/\s+/g, '-') || 'quadro'
async function exportAs(fmt: string, scaleVal: string, withBg: boolean, anim: boolean, sheetO: { pad: number; cols: number; trim: boolean } = { pad: 0, cols: 0, trim: false }) {
  const list = selFrames()
  if (fmt === 'gpl') {
    const f = targetFrame(), id = f?.palId ?? S.defaultPal, name = id === 'mine' ? 'Minha paleta' : (PALETTES.find(p => p.id === id)?.name ?? id)
    download(new Blob([buildGpl(name, paletteById(id))], { type: 'text/plain' }), `${name.replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().replace(/\s+/g, '-') || 'paleta'}.gpl`); toast(`Paleta "${name}" exportada em .gpl (abre no Aseprite, GIMP e Krita).`); return
  }
  if (!list.length) { toast('Selecione um quadro para exportar.'); return }
  if (fmt === 'png') { exportPng(scaleVal, withBg); return }
  if (fmt === 'svg') { list.forEach((f, i) => setTimeout(() => download(new Blob([buildSvg(f, exportScale(f, scaleVal), withBg)], { type: 'image/svg+xml' }), `${slug(f)}-${f.w}x${f.h}.svg`), i * 250)); toast(list.length > 1 ? `Baixando ${list.length} arquivos SVG.` : 'SVG baixado.'); return }
  if (fmt === 'godot') { exportGodot(null); return }
  if (fmt === 'sheet') {
    const names = list.map(f => slug(f)), sh = buildSheet(list, names, 'spritesheet.png', withBg, sheetO)
    sh.canvas.toBlob(b => { download(b!, 'spritesheet.png'); setTimeout(() => download(new Blob([sh.json], { type: 'application/json' }), 'spritesheet.json'), 300) }, 'image/png')
    toast('Sprite sheet baixada.'); return
  }
  if (fmt === 'ase') {
    if (anim && list.length > 1) {
      if (list.some(f => f.w !== list[0].w || f.h !== list[0].h)) { toast('Para animar, os quadros precisam ter o mesmo tamanho.'); return }
      download(await buildAseprite(list, true), `animacao-${list[0].w}x${list[0].h}.aseprite`); toast(`.aseprite com ${list.length} quadros.`); return
    }
    for (let i = 0; i < list.length; i++) { download(await buildAseprite([list[i]], false), `${slug(list[i])}-${list[i].w}x${list[i].h}.aseprite`); await new Promise(r => setTimeout(r, 250)) }
    toast(list.length > 1 ? `${list.length} arquivos .aseprite baixados.` : '.aseprite baixado.')
  }
}
async function saveProject() {
  const blob = await serializeProject(doc, { mine: S.mine, defaultPal: S.defaultPal })
  download(blob, `${(wsMeta?.name ?? 'projeto').replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().replace(/\s+/g, '-') || 'projeto'}.kixel`); toast('Projeto salvo.')
}
const loadCanvas = (url: string) => new Promise<HTMLCanvasElement>((res, rej) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d', { willReadFrequently: true })!.drawImage(im, 0, 0); res(c) }; im.onerror = () => rej(new Error('imagem inválida')); im.src = url })
function resetDoc() {
  for (const f of doc.frames.values()) R.freeFrame(doc, f)
  doc.clearFrames(); for (const r of doc.refs) R.dropRef(r)
  doc.refs = []; doc.conts.clear(); doc.notes = []; doc.zorder = []; doc.nextId = 1; clearSel()
}
async function openProject(file: Blob, quiet = false) {
  let d
  try { d = await parseProject(file) } catch (e) { toast('Não consegui abrir: ' + (e as Error).message); return }
  resetDoc()
  for (const c of d.conts) { const k = doc.addCont(c.x, c.y, c.w, c.h, c.name, c.id); Object.assign(k, { parent: c.parent, collapsed: c.collapsed, group: c.group, anim: c.anim, fps: c.fps, speed: c.speed, paused: c.paused, order: c.order, pmode: c.pmode, loop: c.loop, tags: c.tags, tag: c.tag }) }
  for (const fr of d.frames) {
    const g = doc.addFrame(fr.x, fr.y, fr.w, fr.h, fr.id)
    Object.assign(g, { name: fr.name, dur: fr.dur, bg: fr.bg, palId: fr.palId, parent: fr.parent, hidden: fr.hidden, trace: !!fr.trace, activeLayer: fr.activeLayer ?? 1 })
    g.px.set(unb64(fr.px))
    if (fr.layers) g.layers = fr.layers.map((l: any) => ({ id: l.id, name: l.name, vis: l.vis, op: l.op, blend: l.blend, lock: l.lock, px: unb64(l.px) }))
    R.upload(doc, g)
  }
  for (const n of d.notes ?? []) doc.addNote(n.x, n.y, n.text, n.color, n.id, n.w, n.h)
  const map = new Map<number, number>()
  for (const rr of d.refs) { const r = doc.addRef(await loadCanvas(rr.image), rr.name, rr.x, rr.y, rr.w, rr.h); map.set(rr.id, r.id); Object.assign(r, { opacity: rr.opacity, locked: rr.locked, above: rr.above, hidden: rr.hidden, parent: rr.parent }) }
  doc.nextId = Math.max(doc.nextId, d.nextId); doc.nextLayer = Math.max(doc.nextLayer, d.nextLayer)
  const order: string[] = []
  for (const k of d.zorder) { const kk = k[0] === 'r' ? 'r:' + (map.get(Number(k.slice(2))) ?? -1) : k; if (!order.includes(kk)) order.push(kk) }
  const have = (k: string) => { const id = Number(k.slice(2)); return k[0] === 'f' ? doc.frames.has(id) : k[0] === 'r' ? doc.refs.some(r => r.id === id) : k[0] === 'n' ? doc.notes.some(n => n.id === id) : doc.conts.has(id) }
  doc.zorder = order.filter(have)
  for (const f of doc.frames.values()) if (!doc.zorder.includes('f:' + f.id)) doc.zorder.push('f:' + f.id)
  for (const c of doc.conts.keys()) if (!doc.zorder.includes('c:' + c)) doc.zorder.push('c:' + c)
  for (const n of doc.notes) if (!doc.zorder.includes('n:' + n.id)) doc.zorder.push('n:' + n.id)
  for (const r of doc.refs) if (!doc.zorder.includes('r:' + r.id)) doc.zorder.push('r:' + r.id)
  if (Array.isArray(d.mine)) { S.mine = d.mine; store.set('kixel-mine', JSON.stringify(S.mine)) }
  if (d.defaultPal) S.defaultPal = d.defaultPal
  doc.clearHistory(); touch(); fitAll(false)
  if (!quiet) toast('Projeto aberto.')
}

// ================================================================ paleta por quadro
const paletteById = (id: string | undefined): string[] => (id === 'mine' ? S.mine : (PALETTES.find(p => p.id === id) ?? PALETTES[0]).colors)
const paletteOf = (f: Frame | null) => paletteById(f?.palId ?? S.defaultPal)

// ================================================================ entrada (mouse, toque e caneta)
type Mode = 'none' | 'shape' | 'pxsel' | 'pxlasso' | 'pxmove' | 'pxscale' | 'notemove' | 'framedrag' | 'contdrag' | 'marquee' | 'pending' | 'tap' | 'stroke' | 'pan' | 'drag' | 'dragcont' | 'refmove' | 'resize' | 'gesture' | 'ignore'
let mode: Mode = 'none'
const ptrs = new Map<number, { x: number; y: number }>()
let start = { sx: 0, sy: 0, cx: 0, cy: 0, wx: 0, wy: 0 }
let gest = { d: 0, cx: 0, cy: 0, t0: 0, moved: 0 }
let fdrag: { x0: number; y0: number; x1: number; y1: number; kind: 'f' | 'c' } | null = null
let mq: { x0: number; y0: number; x1: number; y1: number; add: boolean } | null = null
let lastPreset = { w: 16, h: 16 }
let pendingFn: (() => void) | null = null, pendingTimer = 0
let dragStart: { f: Frame; x: number; y: number }[] = [], dragSnap: Snap | null = null, dragMoved = false
let contDrag: { c: Cont; frames: Frame[]; refs: Ref[]; conts: Cont[]; cx: number; cy: number; fpos: [number, number][]; rpos: [number, number][]; cpos: [number, number][]; snap0: Snap } | null = null
let refDrag: { r: Ref; ox: number; oy: number; snap0: Snap } | null = null
type Box = { x: number; y: number; w: number; h: number }
let rs: { kind: 'f' | 'c' | 'r' | 'n'; dir: string; o: Box; n: Box; obj: any; snap0?: Snap } | null = null
const cancelPending = () => { clearTimeout(pendingTimer); pendingFn = null }
function runPending(newMode: Mode = 'stroke') { const fn = pendingFn; cancelPending(); mode = newMode; fn?.() }

type LabelRect = { k: 'f' | 'c' | 'r' | 'n'; id: number; x: number; y: number; w: number; h: number }
let labelRects: LabelRect[] = []
function labelHit(sx: number, sy: number): LabelRect | null { for (let i = labelRects.length - 1; i >= 0; i--) { const l = labelRects[i]; if (sx >= l.x && sx <= l.x + l.w && sy >= l.y && sy <= l.y + l.h) return l } return null }
const HDIRS = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
function handleTarget(): { kind: 'f' | 'c' | 'r' | 'n'; obj: any } | null {
  syncSel()
  if (S.selCont) return { kind: 'c', obj: S.selCont }
  if (selSet.size === 1 && S.sel) return { kind: 'f', obj: S.sel }
  if (S.selRef && !S.selRef.locked) return { kind: 'r', obj: S.selRef }
  if (S.selNote) return { kind: 'n', obj: S.selNote }
  return null
}
function handlePoints(o: Box, corners: boolean) {
  const a = w2s(o.x, o.y), b = w2s(o.x + o.w, o.y + o.h), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, small = b.x - a.x < 44 || b.y - a.y < 44
  const pts: Record<string, [number, number]> = { nw: [a.x, a.y], ne: [b.x, a.y], se: [b.x, b.y], sw: [a.x, b.y] }
  if (!corners && !small) Object.assign(pts, { n: [mx, a.y], s: [mx, b.y], e: [b.x, my], w: [a.x, my] })
  return pts
}
const DRAW_TOOLS = ['pencil', 'eraser', 'shade', 'fill', 'line', 'rect', 'ellipse', 'poly', 'curve', 'gradient']
/** Ferramenta de desenho sobre um quadro: o pixel da borda é desenhado, não vira alça de redimensionar. */
const drawsInside = (wx: number, wy: number) => DRAW_TOOLS.includes(S.tool) && !!hitShown(wx, wy)
function handleHit(sx: number, sy: number): { kind: 'f' | 'c' | 'r' | 'n'; obj: any; dir: string } | null {
  const t = handleTarget(); if (!t) return null
  const pts = handlePoints(t.obj, t.kind === 'r')
  for (const d of HDIRS) { const p = pts[d]; if (p && Math.abs(sx - p[0]) <= 9 && Math.abs(sy - p[1]) <= 9) return { ...t, dir: d } }
  return null
}
const CURSORS: Record<string, string> = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' }

function placeFrame(w: number, h: number, name?: string, at?: { x: number; y: number }, pal?: string): Frame {
  w = Math.max(1, Math.min(2048, Math.round(w))); h = Math.max(1, Math.min(2048, Math.round(h)))
  if (pal) { S.defaultPal = pal; store.set('kixel-pal', pal) }
  let x: number, y: number
  if (at) { x = at.x; y = at.y }
  else {
    syncSel()
    let right = -Infinity, top = 0; for (const f of doc.frames.values()) if (f.x + f.w > right) { right = f.x + f.w; top = f.y }
    const last = S.lastSel && doc.frames.get(S.lastSel.id) === S.lastSel ? S.lastSel : null
    x = S.sel ? S.sel.x + S.sel.w + 8 : last ? last.x + last.w + 8 : isFinite(right) ? right + 8 : Math.round(cam.x - w / 2)
    y = S.sel ? S.sel.y : last ? last.y : isFinite(right) ? top : Math.round(cam.y - h / 2)
    for (let i = 0; i < 300 && doc.query(x, y, x + w, y + h).length; i++) x += w + 8
  }
  const f = newFrame(x, y, w, h, true, name)
  const k = doc.contAt(f.x + w / 2, f.y + h / 2); if (k) f.parent = k.id
  setTool('pencil'); ui.sheet(null)
  if (!at) fitRect({ x: f.x, y: f.y, w: f.w, h: f.h }, 0.7)
  toast(`${name ?? tr('Quadro')} · ${w} × ${h}${pal ? ` · paleta ${PALETTES.find(p => p.id === pal)?.name}` : ''}`)
  return f
}
function finishFrameDrag() {
  const d = fdrag; fdrag = null; if (!d) return
  const x = Math.min(d.x0, d.x1), y = Math.min(d.y0, d.y1), fw = Math.abs(d.x1 - d.x0), fh = Math.abs(d.y1 - d.y0)
  if (d.kind === 'c') {
    if (fw < 8 || fh < 8) { toast('Arraste na tela para desenhar o contêiner.'); return }
    const inside = doc.query(x, y, x + fw, y + fh).filter(f => { const c = center(f); return c.x >= x && c.x <= x + fw && c.y >= y && c.y <= y + fh })
    const refs = doc.refs.filter(r => { const c = center(r); return !r.hidden && c.x >= x && c.x <= x + fw && c.y >= y && c.y <= y + fh })
    const isAnim = S.tool === 'anim'
    const k = createContainer(x, y, fw, fh, inside, refs, isAnim ? freeName(tr('Animação'), new Set([...doc.conts.values()].map(cname))) : undefined)
    if (isAnim) setAnim(k, true)
    setTool('select')
    toast(inside.length ? `Contêiner com ${inside.length} quadro${inside.length > 1 ? 's' : ''}.` : 'Contêiner vazio.')
    return
  }
  if (fw >= 2 && fh >= 2) { lastPreset = { w: fw, h: fh }; placeFrame(fw, fh, undefined, { x, y }) }
  else placeFrame(lastPreset.w, lastPreset.h, undefined, { x: d.x0 - Math.floor(lastPreset.w / 2), y: d.y0 - Math.floor(lastPreset.h / 2) })
}
const localPx = (f: Frame, wx: number, wy: number) => ({ x: Math.floor(wx - f.x), y: Math.floor(wy - f.y) })

function beginFrameDrag() { const list = selFrames(); dragStart = list.map(f => ({ f, x: f.x, y: f.y })); dragSnap = snap(list, [], []); dragMoved = false }
function beginContDrag(c: Cont) {
  const cs: Cont[] = [], visit = (id: number) => { for (const child of doc.conts.values()) if (child.parent === id) { cs.push(child); visit(child.id) } }; visit(c.id)
  const all = [c, ...cs], ids = new Set(all.map(x => x.id)), fs = [...doc.frames.values()].filter(f => f.parent != null && ids.has(f.parent)), rs = doc.refs.filter(r => r.parent != null && ids.has(r.parent))
  contDrag = { c, frames: fs, refs: rs, conts: cs, cx: c.x, cy: c.y, fpos: fs.map(f => [f.x, f.y]), rpos: rs.map(r => [r.x, r.y]), cpos: cs.map(q => [q.x, q.y]), snap0: snap(fs, rs, all) }
  dragMoved = false
}
function beginRefDrag(r: Ref) { refDrag = { r, ox: r.x, oy: r.y, snap0: snap([], [r], []) }; dragMoved = false }
function beginResize(h: { kind: 'f' | 'c' | 'r' | 'n'; obj: any; dir: string }) {
  const o = { x: h.obj.x, y: h.obj.y, w: h.obj.w, h: h.obj.h }
  rs = { kind: h.kind, dir: h.dir, o, n: { ...o }, obj: h.obj, snap0: h.kind === 'c' ? snap([], [], [h.obj]) : h.kind === 'r' ? snap([], [h.obj], []) : h.kind === 'n' ? snap([], [], [], false, [h.obj]) : undefined }
  mode = 'resize'
}
function updateResize(w: { x: number; y: number }) {
  if (!rs) return
  const dx = Math.round(w.x - start.wx), dy = Math.round(w.y - start.wy), o = rs.o, d = rs.dir, min = rs.kind === 'c' ? 16 : rs.kind === 'n' ? 4 : 1
  if (rs.kind === 'r') { // imagem: mantém a proporção
    const aspect = o.w / o.h, sx = d.includes('e') ? 1 : -1
    const nw = Math.max(4, o.w + sx * (w.x - start.wx)), nh = nw / aspect
    rs.n = { w: nw, h: nh, x: d.includes('w') ? o.x + o.w - nw : o.x, y: d.includes('n') ? o.y + o.h - nh : o.y }
    return
  }
  let x = o.x, y = o.y, ww = o.w, hh = o.h
  if (d.includes('e')) ww = Math.max(min, o.w + dx)
  if (d.includes('s')) hh = Math.max(min, o.h + dy)
  if (d.includes('w')) { x = Math.min(o.x + dx, o.x + o.w - min); ww = o.x + o.w - x }
  if (d.includes('n')) { y = Math.min(o.y + dy, o.y + o.h - min); hh = o.y + o.h - y }
  rs.n = { x, y, w: Math.min(ww, 2048), h: Math.min(hh, 2048) }
}
function finishResize() {
  const r = rs; rs = null; if (!r) return
  const n = r.n
  if (r.kind === 'f') { reshapeFrame(r.obj, n.x, n.y, n.w, n.h); reparent([r.obj]); touch() }
  else if (r.kind === 'c') { Object.assign(r.obj, { x: Math.round(n.x), y: Math.round(n.y), w: Math.round(n.w), h: Math.round(n.h) }); commitSnap(r.snap0!, snap([], [], [r.obj])); touch() }
  else if (r.kind === 'n') { Object.assign(r.obj, { x: Math.round(n.x), y: Math.round(n.y), w: Math.round(n.w), h: Math.round(n.h) }); commitSnap(r.snap0!, snap([], [], [], false, [r.obj])); touch() }
  else { Object.assign(r.obj, n); commitSnap(r.snap0!, snap([], [r.obj], [])); touch() }
}

// ================================================================ v4: cores do quadro, alinhar, camadas, importar, salvar sozinho
// ---- cores do quadro (como "Selection colors" do Figma): troca uma cor em todos os pixels
type ColorRow = { rgba: number; n: number }
const packRGBA = (r: number, g: number, b: number, a: number) => ((r << 24) | (g << 16) | (b << 8) | a) >>> 0
const bufsOf = (f: Frame) => (f.layers ? f.layers.map(l => l.px) : [f.px])
function frameColors(frames: Frame[]): ColorRow[] | null {
  let total = 0; for (const f of frames) total += f.w * f.h
  if (total > 1_500_000) return null
  const m = new Map<number, number>()
  for (const f of frames) { const p = f.px; for (let o = 0; o < p.length; o += 4) { const a = p[o + 3]; if (!a) continue; const k = packRGBA(p[o], p[o + 1], p[o + 2], a); m.set(k, (m.get(k) ?? 0) + 1) } }
  return [...m].map(([rgba, n]) => ({ rgba, n })).sort((a, b) => b.n - a.n)
}
function recolorFrames(frames: Frame[], from: number, to: number): number {
  const fr = (from >>> 24) & 255, fg = (from >>> 16) & 255, fb = (from >>> 8) & 255, fa = from & 255
  const tr = (to >>> 24) & 255, tg = (to >>> 16) & 255, tb = (to >>> 8) & 255, ta = to & 255
  let n = 0
  for (const f of frames) {
    let hit = false
    for (const b of bufsOf(f)) for (let o = 0; o < b.length; o += 4) if (b[o] === fr && b[o + 1] === fg && b[o + 2] === fb && b[o + 3] === fa) { b[o] = tr; b[o + 1] = tg; b[o + 2] = tb; b[o + 3] = ta; n++; hit = true }
    if (hit) { if (f.layers) doc.composite(f); R.upload(doc, f) }
  }
  if (n) invalidate()
  return n
}
type BufState = { id: number; bufs: Uint8Array[] }[]
const recolorBegin = (frames: Frame[]): BufState => frames.map(f => ({ id: f.id, bufs: bufsOf(f).map(b => b.slice()) }))
function recolorEnd(before: BufState) {
  const after: BufState = before.flatMap(b => { const f = doc.frames.get(b.id); return f ? [{ id: b.id, bufs: bufsOf(f).map(x => x.slice()) }] : [] })
  const apply = (st: BufState) => { for (const q of st) { const f = doc.frames.get(q.id); if (!f) continue; bufsOf(f).forEach((b, i) => b.set(q.bufs[i])); if (f.layers) doc.composite(f); R.upload(doc, f) } invalidate() }
  doc.push({ undo: () => apply(before), redo: () => apply(after) })
}

// ---- alinhar e distribuir
function alignFrames(kind: 'l' | 'ch' | 'r' | 't' | 'cv' | 'b') {
  const list = selFrames(); if (list.length < 2) { toast('Selecione 2 ou mais quadros (Shift + clique).'); return }
  const b = boundsOf(list)
  change(list, [], [], () => { for (const f of list) {
    const x = kind === 'l' ? b.x : kind === 'r' ? b.x + b.w - f.w : kind === 'ch' ? Math.round(b.x + (b.w - f.w) / 2) : f.x
    const y = kind === 't' ? b.y : kind === 'b' ? b.y + b.h - f.h : kind === 'cv' ? Math.round(b.y + (b.h - f.h) / 2) : f.y
    doc.moveFrame(f, x, y) } })
}
function distributeFrames(axis: 'h' | 'v') {
  const list = selFrames(); if (list.length < 3) { toast('Selecione 3 ou mais quadros para distribuir.'); return }
  const key = axis === 'h' ? (f: Frame) => f.x : (f: Frame) => f.y, size = axis === 'h' ? (f: Frame) => f.w : (f: Frame) => f.h
  const sorted = [...list].sort((a, c) => key(a) - key(c)), first = key(sorted[0]), last = key(sorted[sorted.length - 1]) + size(sorted[sorted.length - 1])
  const gap = (last - first - sorted.reduce((a, f) => a + size(f), 0)) / (sorted.length - 1)
  change(list, [], [], () => { let pos = first; for (const f of sorted) { if (axis === 'h') doc.moveFrame(f, Math.round(pos), f.y); else doc.moveFrame(f, f.x, Math.round(pos)); pos += size(f) + gap } })
}
// linhas-guia que grudam ao arrastar (segure Ctrl para desligar)
let guides: { v: { x: number; a: number; b: number }[]; h: { y: number; a: number; b: number }[] } = { v: [], h: [] }
function snapDrag(dx: number, dy: number, off: boolean) {
  guides = { v: [], h: [] }
  if (off || !dragStart.length) return { dx, dy }
  const box = (ddx: number, ddy: number) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const d of dragStart) { x0 = Math.min(x0, d.x + ddx); y0 = Math.min(y0, d.y + ddy); x1 = Math.max(x1, d.x + ddx + d.f.w); y1 = Math.max(y1, d.y + ddy + d.f.h) } return { x0, y0, x1, y1 } }
  const b = box(dx, dy), thr = 6 / cam.zoom, m = 120
  const others = doc.query(b.x0 - m, b.y0 - m, b.x1 + m, b.y1 + m).filter(f => !selSet.has(f)).slice(0, 400)
  let bx = Infinity, by = Infinity
  const mx = [b.x0, (b.x0 + b.x1) / 2, b.x1], my = [b.y0, (b.y0 + b.y1) / 2, b.y1]
  for (const o of others) {
    for (const a of mx) for (const c of [o.x, o.x + o.w / 2, o.x + o.w]) if (Math.abs(c - a) < Math.abs(bx)) bx = c - a
    for (const a of my) for (const c of [o.y, o.y + o.h / 2, o.y + o.h]) if (Math.abs(c - a) < Math.abs(by)) by = c - a
  }
  const ndx = Math.abs(bx) <= thr ? Math.round(dx + bx) : dx, ndy = Math.abs(by) <= thr ? Math.round(dy + by) : dy
  const f = box(ndx, ndy), fx = [f.x0, (f.x0 + f.x1) / 2, f.x1], fy = [f.y0, (f.y0 + f.y1) / 2, f.y1]
  for (const o of others) {
    for (const a of fx) for (const c of [o.x, o.x + o.w / 2, o.x + o.w]) if (Math.abs(c - a) < 0.51) guides.v.push({ x: c, a: Math.min(f.y0, o.y), b: Math.max(f.y1, o.y + o.h) })
    for (const a of fy) for (const c of [o.y, o.y + o.h / 2, o.y + o.h]) if (Math.abs(c - a) < 0.51) guides.h.push({ y: c, a: Math.min(f.x0, o.x), b: Math.max(f.x1, o.x + o.w) })
  }
  return { dx: ndx, dy: ndy }
}

// ---- camadas do quadro: opacidade, mesclar, reordenar
const layersState = (f: Frame) => lstate(f)
function layerOpacityLive(f: Frame, id: number, op: number) {
  const L = f.layers; if (!L) return; const i = L.findIndex(l => l.id === id); if (i < 0) return
  L[i] = { ...L[i], op }; doc.composite(f); R.upload(doc, f); invalidate()
}
function layerCommit(f: Frame, before: LState) {
  const id = f.id, after = lstate(f)
  const apply = (st: LState) => { const g = doc.frames.get(id); if (!g) return; g.layers = st.arr ? [...st.arr] : undefined; g.activeLayer = st.active; doc.composite(g); R.upload(doc, g); invalidate() }
  doc.push({ undo: () => apply(before), redo: () => apply(after) }); touch()
}
function layerMergeDown(f: Frame) {
  const L = f.layers; if (!L) { toast('Só há uma camada.'); return }
  const i = L.findIndex(l => l.id === f.activeLayer); if (i <= 0) { toast('Não há camada abaixo para mesclar.'); return }
  layerOp(f, () => {
    const up = L[i], lo = L[i - 1], out = lo.px.slice(), k = up.op ?? 1
    for (let o = 0; o < out.length; o += 4) {
      const sa = (up.px[o + 3] / 255) * k; if (!sa) continue
      const da = out[o + 3] / 255, oa = sa + da * (1 - sa)
      for (let c = 0; c < 3; c++) out[o + c] = Math.round((up.px[o + c] * sa + out[o + c] * da * (1 - sa)) / oa)
      out[o + 3] = Math.round(oa * 255)
    }
    L.splice(i - 1, 2, { ...lo, px: out }); f.activeLayer = lo.id
  })
}
function layerReorder(f: Frame, id: number, toIndex: number) {
  const L = f.layers; if (!L) return; const from = L.findIndex(l => l.id === id); if (from < 0 || from === toIndex) return
  layerOp(f, () => { const [m] = L.splice(from, 1); L.splice(Math.max(0, Math.min(L.length, toIndex)), 0, m) })
}

// ---- importar: .aseprite, sprite sheet, paleta
function freeSpot() { const b = doc.bounds(); return b ? { x: Math.round(b.x + b.w + 24), y: Math.round(b.y) } : { x: Math.round(cam.x - 8), y: Math.round(cam.y - 8) } }
/** Corta uma imagem em células do mesmo tamanho; cada célula com algo vira um quadro, e todos entram num contêiner de animação. */
async function importSheet(file: File) {
  let bmp: ImageBitmap
  try { bmp = await createImageBitmap(file) } catch { toast('Não consegui abrir essa imagem.'); return }
  const v = prompt(tr('Tamanho de cada quadro (largura x altura)'), '16x16'); if (v === null) return
  const m = v.toLowerCase().replace(/\s+/g, '').match(/^(\d+)[x×,](\d+)$/) ?? v.match(/^(\d+)$/)
  const cw = m ? Number(m[1]) : 0, ch = m ? Number(m[2] ?? m[1]) : 0
  if (!cw || !ch || cw > bmp.width || ch > bmp.height || cw > 2048 || ch > 2048) { toast('Tamanho inválido. Use algo como 16x16.'); return }
  const cols = Math.floor(bmp.width / cw), rows = Math.floor(bmp.height / ch)
  const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height
  const cx = cv.getContext('2d', { willReadFrequently: true })!; cx.drawImage(bmp, 0, 0)
  const base = file.name.replace(/\.[^.]+$/, ''), at = freeSpot(), recs: FrameRec[] = [], made: Frame[] = []
  if (cols * rows > 400) { toast('Folha grande demais (máximo de 400 quadros).'); return }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const d = cx.getImageData(c * cw, r * ch, cw, ch).data
    let any = false; for (let i = 3; i < d.length; i += 4) if (d[i]) { any = true; break }
    if (!any) continue
    const g = doc.addFrame(at.x + c * (cw + 8), at.y + r * (ch + 8), cw, ch)
    g.name = `${base} ${made.length + 1}`; g.palId = S.defaultPal; g.px.set(d)
    R.upload(doc, g); made.push(g); recs.push(frameRec(g))
  }
  if (!made.length) { toast('A folha está vazia.'); return }
  doc.push(addCmd(recs))
  if (made.length > 1) { const b = boundsOf(made); const pd = contPad(made); setAnim(createContainer(b.x - pd, b.y - pd, b.w + pd * 2, b.h + pd * 2, made, [], base), true) } else selectFrame(made[0])
  fitRect(boundsOf(made), 0.7); touch()
  toast(`${made.length} quadro${made.length > 1 ? 's' : ''} de ${cw} × ${ch} px.`)
}
async function importAseprite(file: File) {
  let a
  try { a = await parseAseprite(await file.arrayBuffer()) } catch (e) { toast('Não consegui abrir o .aseprite: ' + (e as Error).message); return }
  const base = file.name.replace(/\.[^.]+$/, ''), at = freeSpot(), recs: FrameRec[] = [], made: Frame[] = []
  a.frames.forEach((fr, i) => {
    const g = doc.addFrame(at.x + i * (a.w + 8), at.y, a.w, a.h)
    g.name = a.frames.length > 1 ? `${base} ${i + 1}` : base; g.palId = S.defaultPal; if (a.frames.length > 1) g.dur = fr.dur
    if (fr.layers.length <= 1) g.px.set(fr.layers[0]?.px ?? new Uint8Array(a.w * a.h * 4))
    else { g.layers = fr.layers.map(l => ({ id: doc.nextLayer++, name: l.name, vis: l.vis, op: l.op < 1 ? l.op : undefined, blend: (l as any).blend, px: l.px })); g.activeLayer = g.layers[g.layers.length - 1].id; doc.composite(g) }
    R.upload(doc, g); made.push(g); recs.push(frameRec(g))
  })
  doc.push(addCmd(recs))
  if (made.length > 1) { const b = boundsOf(made); { const pd = contPad(made); const k = createContainer(b.x - pd, b.y - pd, b.w + pd * 2, b.h + pd * 2, made, [], base); setAnim(k, true)
    if (a.tags.length) k.tags = a.tags.filter(t => t.from <= t.to && t.from < made.length).map((t, i) => ({ id: i + 1, name: t.name, ids: made.slice(t.from, t.to + 1).map(g => g.id), loop: t.dir }))
  } } else selectFrame(made[0])
  fitRect(boundsOf(made), 0.7); touch()
  toast(`${file.name}: ${a.frames.length} quadro${a.frames.length > 1 ? 's' : ''}, ${a.frames[0].layers.length} camada${a.frames[0].layers.length > 1 ? 's' : ''}.`)
}
function sliceSheet(r: Ref, cw: number, ch: number, trim: boolean) {
  cw = Math.round(cw); ch = Math.round(ch)
  if (cw < 1 || ch < 1 || cw > r.nw || ch > r.nh) { toast('Tamanho da célula inválido para esta imagem.'); return }
  const cols = Math.floor(r.nw / cw), rows = Math.floor(r.nh / ch), g2 = r.src.getContext('2d', { willReadFrequently: true })!
  const at = freeSpot(), made: Frame[] = [], recs: FrameRec[] = []
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const d = g2.getImageData(i * cw, j * ch, cw, ch).data
    if (trim) { let any = false; for (let o = 3; o < d.length; o += 4) if (d[o]) { any = true; break } if (!any) continue }
    const g = doc.addFrame(at.x + i * (cw + 4), at.y + j * (ch + 4), cw, ch)
    g.name = `${r.name.replace(/\.[^.]+$/, '')} ${j * cols + i + 1}`; g.palId = S.defaultPal; g.px.set(d); R.upload(doc, g); made.push(g); recs.push(frameRec(g))
  }
  if (!made.length) { toast('Nenhuma célula com pixels nessa grade.'); return }
  doc.push(addCmd(recs))
  const b = boundsOf(made); const pd = contPad(made); createContainer(b.x - pd, b.y - pd, b.w + pd * 2, b.h + pd * 2, made, [], r.name.replace(/\.[^.]+$/, '') + ' (fatiado)')
  fitRect(b, 0.8); touch(); toast(`${made.length} quadros de ${cw} × ${ch} criados.`)
}
function parsePalette(text: string): string[] {
  const out: string[] = [], hx = (n: number) => n.toString(16).padStart(2, '0')
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim(); if (!t || /^(GIMP|JASC|Name:|Columns:|#\s|0100$)/i.test(t)) continue
    const rgb = t.match(/^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s|$)/); if (rgb && +rgb[1] < 256 && +rgb[2] < 256 && +rgb[3] < 256) { out.push('#' + hx(+rgb[1]) + hx(+rgb[2]) + hx(+rgb[3])); continue }
    const h = t.match(/^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/i); if (h) out.push('#' + h[1].toLowerCase())
  }
  return [...new Set(out)].slice(0, 256)
}
function useCustomPalette(colors: string[], why: string) {
  S.mine = colors; store.set('kixel-mine', JSON.stringify(S.mine)); S.defaultPal = 'mine'; store.set('kixel-pal', 'mine')
  const t = selFrames(); const fr = t.length ? t : (targetFrame() ? [targetFrame()!] : [])
  if (fr.length) change(fr, [], [], () => { for (const f of fr) f.palId = 'mine' })
  ui.panels(true); toast(`${why}: ${colors.length} cores em "Minha paleta".`)
}
async function importPaletteFile(file: File) {
  const cols = parsePalette(await file.text())
  if (!cols.length) { toast('Nenhuma cor nesse arquivo. Use .gpl, .hex, .pal ou .txt.'); return }
  useCustomPalette(cols, 'Paleta importada')
}
function extractPalette(r: Ref, n: number) {
  const g = r.src.getContext('2d', { willReadFrequently: true })!
  quantizePalette(g.getImageData(0, 0, r.nw, r.nh).data, r.nw, r.nh, n, 'Paleta extraída da imagem')
}
/** Paleta do desenho: as cores mais usadas do quadro selecionado. */
function extractFramePalette(n: number) {
  const f = targetFrame(); if (!f) { toast('Selecione um quadro primeiro.'); return }
  quantizePalette(f.px, f.w, f.h, n, 'Paleta do desenho')
}
function quantizePalette(d: Uint8Array | Uint8ClampedArray, nw: number, nh: number, n: number, why: string) {
  const step = Math.max(1, Math.floor(Math.sqrt((nw * nh) / 40000)))
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>()
  for (let y = 0; y < nh; y += step) for (let x = 0; x < nw; x += step) {
    const o = (y * nw + x) * 4; if (d[o + 3] < 128) continue
    const k = ((d[o] >> 4) << 8) | ((d[o + 1] >> 4) << 4) | (d[o + 2] >> 4), q = buckets.get(k) ?? { n: 0, r: 0, g: 0, b: 0 }
    q.n++; q.r += d[o]; q.g += d[o + 1]; q.b += d[o + 2]; buckets.set(k, q)
  }
  const top = [...buckets.values()].sort((a, b) => b.n - a.n).slice(0, Math.max(2, Math.min(64, n)))
  const hx = (v: number) => Math.round(v).toString(16).padStart(2, '0')
  useCustomPalette(top.map(q => '#' + hx(q.r / q.n) + hx(q.g / q.n) + hx(q.b / q.n)), why)
}

// ================================================================ área de transferência, ordem, espelhar e girar
let frameClip: FrameRec[] | null = null, pxClip: { w: number; h: number; data: Uint8Array } | null = null, lastCopied: 'frames' | 'px' = 'frames'
function copyFrames() {
  const list = selFrames(); if (!list.length) return false
  frameClip = list.map(frameRec); lastCopied = 'frames'
  toast(`${list.length} quadro${list.length > 1 ? 's copiados' : ' copiado'}. Use Ctrl+V ou "Colar aqui".`); return true
}
function pasteFrames(at?: { x: number; y: number }) {
  if (!frameClip?.length) return
  const mx = Math.min(...frameClip.map(r => r.x)), my = Math.min(...frameClip.map(r => r.y))
  const p = at ?? (S.hover ? { x: Math.round(S.hover.wx), y: Math.round(S.hover.wy) } : { x: Math.round(cam.x), y: Math.round(cam.y) })
  const out: Frame[] = [], recs: FrameRec[] = []
  for (const r of frameClip) {
    const g = doc.addFrame(p.x + (r.x - mx), p.y + (r.y - my), r.w, r.h)
    Object.assign(g, { name: r.name ? r.name + tr(' cópia') : nextFrameName(), dur: r.dur, bg: r.bg, palId: r.palId, trace: r.trace, activeLayer: r.activeLayer, hidden: r.hidden })
    if (r.layers) g.layers = r.layers.map(l => ({ ...l, px: l.px.slice() }))
    g.px.set(r.px); R.upload(doc, g); const k = doc.contAt(g.x + g.w / 2, g.y + g.h / 2); if (k) g.parent = k.id
    out.push(g); recs.push(frameRec(g))
  }
  doc.push(addCmd(recs)); selectFrames(out); touch(); toast(`${out.length} quadro${out.length > 1 ? 's colados' : ' colado'}.`)
}
function selKeys(): string[] {
  syncSel(); const k = [...selSet].map(f => 'f:' + f.id)
  if (S.selCont) k.push('c:' + S.selCont.id); if (S.selRef) k.push('r:' + S.selRef.id); if (S.selNote) k.push('n:' + S.selNote.id)
  return k
}
function reorder(front: boolean) {
  const keys = selKeys(); if (!keys.length) return
  const set = new Set(keys)
  change(selFrames(), S.selRef ? [S.selRef] : [], S.selCont ? [S.selCont] : [], () => {
    const rest = doc.zorder.filter(k => !set.has(k)), moved = doc.zorder.filter(k => set.has(k))
    doc.zorder = front ? [...rest, ...moved] : [...moved, ...rest]
  }, true, S.selNote ? [S.selNote] : [])
  toast(front ? 'Trazido para frente na lista de objetos.' : 'Enviado para trás na lista de objetos.')
}
type ShapeState = { x: number; y: number; w: number; h: number; bufs: Uint8Array[] }
const shapeState = (f: Frame): ShapeState => ({ x: f.x, y: f.y, w: f.w, h: f.h, bufs: (f.layers ? f.layers.map(l => l.px) : [f.px]).map(b => b.slice()) })
function applyShapeState(id: number, st: ShapeState) { const g = doc.frames.get(id); if (!g) return; R.freeFrame(doc, g); doc.setShape(g, st.x, st.y, st.w, st.h, st.bufs.map(b => b.slice())); R.upload(doc, g); invalidate() }
function xform(buf: Uint8Array, w: number, h: number, kind: 'h' | 'v' | 'r'): Uint8Array {
  const out = new Uint8Array(buf.length)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4
    const d = kind === 'h' ? (y * w + (w - 1 - x)) * 4 : kind === 'v' ? ((h - 1 - y) * w + x) * 4 : (x * h + (h - 1 - y)) * 4
    out[d] = buf[o]; out[d + 1] = buf[o + 1]; out[d + 2] = buf[o + 2]; out[d + 3] = buf[o + 3]
  }
  return out
}
function transformFrames(kind: 'h' | 'v' | 'r') {
  const list = selFrames(); if (!list.length) return
  const steps = list.map(f => {
    const before = shapeState(f), rot = kind === 'r', nw = rot ? f.h : f.w, nh = rot ? f.w : f.h
    const after: ShapeState = { x: rot ? f.x + Math.floor((f.w - nw) / 2) : f.x, y: rot ? f.y + Math.floor((f.h - nh) / 2) : f.y, w: nw, h: nh, bufs: before.bufs.map(b => xform(b, f.w, f.h, kind)) }
    return { id: f.id, before, after }
  })
  for (const st of steps) applyShapeState(st.id, st.after)
  doc.push({ undo: () => { for (const st of steps) applyShapeState(st.id, st.before) }, redo: () => { for (const st of steps) applyShapeState(st.id, st.after) } }); touch()
  toast(kind === 'h' ? 'Espelhado na horizontal.' : kind === 'v' ? 'Espelhado na vertical.' : 'Girado 90°.')
}
function toggleHidden() {
  const fr = selFrames(), rf = S.selRef ? [S.selRef] : []
  if (!fr.length && !rf.length) return
  const hide = fr.length ? !fr.every(f => f.hidden) : !S.selRef!.hidden
  change(fr, rf, [], () => { for (const f of fr) f.hidden = hide || undefined; for (const r of rf) r.hidden = hide })
}
function toggleLock() { const r = S.selRef; if (r) change([], [r], [], () => { r.locked = !r.locked }) }
function removeFromContainer() {
  const fr = selFrames().filter(f => f.parent !== undefined); if (!fr.length) return
  change(fr, [], [], () => { for (const f of fr) f.parent = undefined })
}
function duplicateNote(n: Note) {
  const c = doc.addNote(n.x + n.w + 2, n.y, n.text, n.color, undefined, n.w, n.h, n.size)
  doc.push({ undo: () => { doc.removeNote(c); touch() }, redo: () => { doc.insertNote(c); touch() } }); selectNote(c); touch()
}

// ---------------------------------------------------------------- formas (linha, retângulo, elipse)
let shape: { kind: 'line' | 'rect' | 'ellipse' | 'gradient' | 'cube'; x0: number; y0: number; x1: number; y1: number; shift: boolean } | null = null
function drawShape() {
  const s = stroke, sh = shape; if (!s || !sh) return
  s.buf.set(s.before)
  let { x0, y0, x1, y1 } = sh
  if (sh.shift) {
    const dx = x1 - x0, dy = y1 - y0, ax = Math.abs(dx), ay = Math.abs(dy), sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1
    if (sh.kind === 'line') {   // 0°, 2:1 (isométrico), 45°, 1:2 e 90°
      const r = ax ? ay / ax : 99
      if (r < 0.25) y1 = y0
      else if (r < 0.75) { const m = Math.max(ax, 2 * ay); x1 = x0 + sx * m; y1 = y0 + sy * Math.floor(m / 2) }
      else if (r < 1.5) { const m = Math.max(ax, ay); x1 = x0 + sx * m; y1 = y0 + sy * m }
      else if (r < 4) { const m = Math.max(ay, 2 * ax); y1 = y0 + sy * m; x1 = x0 + sx * Math.floor(m / 2) }
      else x1 = x0
    } else if (sh.kind === 'gradient') { if (ax > 2 * ay) y1 = y0; else if (ay > 2 * ax) x1 = x0; else { const m = Math.max(ax, ay); x1 = x0 + sx * m; y1 = y0 + sy * m } }
    else if (sh.kind !== 'cube') { const m = Math.max(ax, ay); x1 = x0 + sx * m; y1 = y0 + sy * m }
  }
  const put = (x: number, y: number) => stamp(s, x, y)
  if (sh.kind === 'gradient') { gradientFill(s, x0, y0, x1, y1); edited(s); return }
  if (sh.kind === 'cube') { drawCube(s, x0, y0, x1, y1, sh.shift); edited(s); return }
  if (sh.kind === 'line') isoLine(x0, y0, x1, y1, put); else if (sh.kind === 'rect') shp.rect(x0, y0, x1, y1, S.opt.fill, put); else shp.ellipse(x0, y0, x1, y1, S.opt.fill, put)
  edited(s)
}
/** Linha: em 2:1 e 1:2 os degraus saem sempre de 2 em 2 pixels (o jeito limpo do isométrico). */
function isoLine(x0: number, y0: number, x1: number, y1: number, put: (x: number, y: number) => void) {
  const ax = Math.abs(x1 - x0), ay = Math.abs(y1 - y0), sx = x1 < x0 ? -1 : 1, sy = y1 < y0 ? -1 : 1
  if (ay && ax === 2 * ay || ay && ax === 2 * ay - 1) { for (let i = 0; i <= ax; i++) put(x0 + sx * i, y0 + sy * Math.floor(i / 2)); return }
  if (ax && ay === 2 * ax || ax && ay === 2 * ax - 1) { for (let i = 0; i <= ay; i++) put(x0 + sx * Math.floor(i / 2), y0 + sy * i); return }
  shp.line(x0, y0, x1, y1, put)
}
/** Tom da cor: d > 0 clareia puxando para o amarelo, d < 0 escurece puxando para o azul (como na Sombra). */
function tone(c: number[], d: number) {
  const [h, s, l] = rgb2hsl(c[0], c[1], c[2]), hh = h + (d > 0 ? (((55 - h + 540) % 360) - 180) * 0.08 : (((240 - h + 540) % 360) - 180) * 0.08)
  return [...hsl2rgb(hh, clamp01(s), clamp01(l + d)), 255]
}
/** Cubo isométrico 2:1 no retângulo arrastado: topo claro, lado esquerdo na cor atual, lado direito escuro. Shift: lados da altura do topo. */
function drawCube(s: Stroke, x0: number, y0: number, x1: number, y1: number, cube: boolean) {
  let W = Math.max(4, Math.floor((Math.abs(x1 - x0) + 1) / 4) * 4), q = W / 4
  let a = x1 < x0 ? x0 - W + 1 : x0, side = cube ? W / 2 : Math.max(0, Math.abs(y1 - y0) + 1 - W / 2)
  let b = y1 < y0 ? y0 - (W / 2 + side) + 1 : y0
  if (S.opt.iso) {   // com a grade: o ponto inicial é o vértice da ponta do topo e a largura anda de célula em célula
    const G = S.isoSize; W = Math.max(G, Math.round(Math.abs(x1 - x0) / G) * G); q = W / 4
    a = x1 < x0 ? x0 - W + 1 : x0; b = y0 - q
    side = cube ? W / 2 : Math.max(0, Math.round((y1 - (y0 + q - 1)) / 2) * 2)
  }
  const top = tone(S.color, 0.14), left = S.color, right = tone(S.color, -0.14)
  for (let x = a; x < a + W; x++) {
    const i = x - a < 2 * q ? x - a : W - 1 - (x - a), yTop = b + q - 1 - Math.floor(i / 2), yMid = b + q + Math.floor(i / 2)
    for (let y = yTop; y <= yMid; y++) setPx(s, x, y, top)
    for (let y = yMid + 1; y <= yMid + side; y++) setPx(s, x, y, x - a < 2 * q ? left : right)
  }
}
/** Com a grade isométrica ligada, o ponto gruda no vértice mais próximo (até 1/4 da célula). */
function isoSnap(p: { x: number; y: number }) {
  if (!S.opt.iso) return p
  const hw = S.isoSize / 2, hh = S.isoSize / 4
  let best = p, bd = Infinity
  const k0 = Math.round(p.x / hw), m0 = Math.round(p.y / hh)
  for (let k = k0 - 1; k <= k0 + 1; k++) for (let m = m0 - 1; m <= m0 + 1; m++) {
    if ((k + m) & 1) continue
    const vx = k * hw, vy = m * hh, d = Math.hypot(vx - p.x, (vy - p.y) * 2)
    if (d < bd) { bd = d; best = { x: vx, y: vy } }
  }
  return bd <= S.isoSize / 4 ? best : p
}
const BAYER4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
/** Gradiente da cor principal para a cor final: pontilhado ordenado (Bayer 4x4) ou faixas de 5 tons. Vale só dentro da seleção, se houver. */
function gradientFill(s: Stroke, x0: number, y0: number, x1: number, y1: number) {
  const f = s.f, p = psel && psel.f === f ? psel : null
  const ax = p ? p.x : 0, ay = p ? p.y : 0, bx = p ? p.x + p.w : f.w, by = p ? p.y + p.h : f.h
  const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy, len = Math.sqrt(len2), c1 = S.color, c2 = S.color2
  const lerp = (t: number) => [0, 1, 2, 3].map(i => Math.round(c1[i] + (c2[i] - c1[i]) * t))
  for (let y = ay; y < by; y++) for (let x = ax; x < bx; x++) {
    if (p?.mask && !p.mask[(y - ay) * p.w + (x - ax)]) continue
    let t = S.gradKind === 'radial' ? (len ? Math.hypot(x - x0, y - y0) / len : 1) : (len2 ? ((x - x0) * dx + (y - y0) * dy) / len2 : 0)
    t = clamp01(t)
    if (S.gradMode === 'bands') setPx(s, x, y, lerp(Math.round(t * 4) / 4))
    else setPx(s, x, y, t > (BAYER4[y & 3][x & 3] + 0.5) / 16 ? c2 : c1)
    if (x < s.minx) s.minx = x; if (y < s.miny) s.miny = y; if (x > s.maxx) s.maxx = x; if (y > s.maxy) s.maxy = y
  }
}

// ---------------------------------------------------------------- polígono e curva (vários cliques)
type PathT = { kind: 'poly' | 'curve'; f: Frame; pts: { x: number; y: number }[]; cur: { x: number; y: number } }
let pathT: PathT | null = null
function pathPreview(fin?: 'open' | 'closed') {
  const t = pathT, s = stroke; if (!t || !s) return
  s.buf.set(s.before)
  const put = (x: number, y: number) => stamp(s, x, y), pts = t.pts, cur = t.cur
  if (t.kind === 'poly') { if (fin === 'closed') shp.polygon(pts, true, S.opt.fill, put); else if (fin === 'open') shp.polygon(pts, false, false, put); else shp.polygon([...pts, cur], pts.length >= 2, S.opt.fill, put) }
  else if (pts.length === 1) shp.line(pts[0].x, pts[0].y, cur.x, cur.y, put)
  else shp.curve(pts[0].x, pts[0].y, cur.x, cur.y, pts[1].x, pts[1].y, put)
  edited(s)
}
function pathFinish(closeIt: boolean) {
  const t = pathT; if (!t) return
  if (t.kind === 'poly' && t.pts.length < 2) { pathCancel(); return }
  if (t.kind === 'curve' && t.pts.length < 2) { pathCancel(); return }
  pathPreview(t.kind === 'poly' ? (closeIt || S.opt.fill ? 'closed' : 'open') : undefined); pathT = null; commitStroke()
}
function pathCancel() { const s = stroke; pathT = null; if (s) { s.buf.set(s.before); s.minx = 0; s.miny = 0; s.maxx = s.f.w - 1; s.maxy = s.f.h - 1; edited(s); stroke = null; invalidate() } }
function pathClick(f: Frame, p: { x: number; y: number }) {
  if (pathT && pathT.f !== f) { pathFinish(false) }
  if (!pathT) {
    const s = newStroke(f, false); if (!s) return false
    stroke = s; pathT = { kind: S.tool as 'poly' | 'curve', f, pts: [p], cur: p }; pathPreview(); { const touch = matchMedia('(pointer: coarse)').matches; toast(S.tool === 'poly' ? (touch ? 'Toque nos pontos. O primeiro fecha, o último termina.' : 'Clique nos pontos. No primeiro fecha, Enter termina, Esc cancela.') : (touch ? 'Toque no fim e depois onde a curva entorta.' : 'Clique no fim e depois onde a curva entorta.')) } return true
  }
  const t = pathT, first = t.pts[0], last = t.pts[t.pts.length - 1]
  if (t.kind === 'poly') {
    if (t.pts.length >= 3 && p.x === first.x && p.y === first.y) { pathFinish(true); return true }
    if (p.x === last.x && p.y === last.y) { pathFinish(false); return true }
    t.pts.push(p); t.cur = p; pathPreview(); return true
  }
  if (t.pts.length === 1) { if (p.x === first.x && p.y === first.y) return true; t.pts.push(p); t.cur = p; pathPreview(); return true }
  t.cur = p; pathFinish(true); return true
}
const clampPx = (f: Frame, p: { x: number; y: number }) => ({ x: Math.max(0, Math.min(f.w - 1, p.x)), y: Math.max(0, Math.min(f.h - 1, p.y)) })

// ---------------------------------------------------------------- seleção de pixels (retângulo, mover, copiar, colar)
type PSel = { f: Frame; x: number; y: number; w: number; h: number; mask?: Uint8Array }
let psel: PSel | null = null
{ const u = doc.undo.bind(doc), r = doc.redo.bind(doc); doc.undo = () => { psel = null; if (pathT) { pathCancel(); return true } return u() }; doc.redo = () => { psel = null; return r() } }   // a seleção não sobrevive a desfazer/refazer (o tamanho dela ficaria desatualizado)
let pxDrag: { x0: number; y0: number; moved: boolean } | null = null
let lassoPts: { x: number; y: number }[] = [], lassoAdd = false
let pxMove: { float: Uint8Array; base: Uint8Array; ox: number; oy: number; sx: number; sy: number; moved: boolean } | null = null
const inPsel = (p: PSel, x: number, y: number) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h && (!p.mask || p.mask[(y - p.y) * p.w + (x - p.x)] === 1)
function pxRegion(buf: Uint8Array, f: Frame, r: PSel) {
  const out = new Uint8Array(r.w * r.h * 4)
  for (let j = 0; j < r.h; j++) out.set(buf.subarray(((r.y + j) * f.w + r.x) * 4, ((r.y + j) * f.w + r.x + r.w) * 4), j * r.w * 4)
  if (r.mask) for (let i = 0; i < r.mask.length; i++) if (!r.mask[i]) out.fill(0, i * 4, i * 4 + 4)   // fora da máscara não é da seleção
  return out
}
/** Apaga os pixels da seleção (só os da máscara, se houver). */
function pxClearIn(buf: Uint8Array, f: Frame, p: PSel) {
  for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) if (!p.mask || p.mask[j * p.w + i]) buf.fill(0, ((p.y + j) * f.w + p.x + i) * 4, ((p.y + j) * f.w + p.x + i) * 4 + 4)
}
const maskOfData = (d: Uint8Array) => { const m = new Uint8Array(d.length / 4); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 0 ? 1 : 0; return m }
function pxPut(buf: Uint8Array, f: Frame, data: Uint8Array, w: number, h: number, nx: number, ny: number) {
  for (let j = 0; j < h; j++) { const ty = ny + j; if (ty < 0 || ty >= f.h) continue; for (let i = 0; i < w; i++) { const tx = nx + i; if (tx < 0 || tx >= f.w) continue; const o = (j * w + i) * 4; if (data[o + 3] === 0) continue; buf.set(data.subarray(o, o + 4), (ty * f.w + tx) * 4) } }
}
function pxCopy(cut: boolean) {
  const p = psel; if (!p || doc.frames.get(p.f.id) !== p.f) return false
  const buf = doc.activeBuf(p.f); pxClip = { w: p.w, h: p.h, data: pxRegion(buf, p.f, p) }; lastCopied = 'px'
  if (cut) pxClear()
  toast(cut ? 'Pixels recortados.' : 'Pixels copiados.'); return true
}
function pxClear() {
  const p = psel; if (!p) return
  const s = newStroke(p.f, false); if (!s) return
  pxClearIn(s.buf, p.f, p)
  s.minx = p.x; s.miny = p.y; s.maxx = p.x + p.w - 1; s.maxy = p.y + p.h - 1
  stroke = s; commitStroke(); edited(s)
}
function pxPaste() {
  if (!pxClip) return
  const f = psel?.f ?? targetFrame(); if (!f) { toast('Selecione um quadro para colar os pixels.'); return }
  const s = newStroke(f, false); if (!s) return
  let nx = 0, ny = 0
  if (S.hover) { const l = localPx(f, S.hover.wx, S.hover.wy); if (l.x >= 0 && l.y >= 0 && l.x < f.w && l.y < f.h) { nx = l.x; ny = l.y } }
  pxPut(s.buf, f, pxClip.data, pxClip.w, pxClip.h, nx, ny)
  s.minx = Math.max(0, nx); s.miny = Math.max(0, ny); s.maxx = Math.min(f.w - 1, nx + pxClip.w - 1); s.maxy = Math.min(f.h - 1, ny + pxClip.h - 1)
  stroke = s; commitStroke(); edited(s); psel = { f, x: nx, y: ny, w: Math.min(pxClip.w, f.w - nx), h: Math.min(pxClip.h, f.h - ny) }; selectFrame(f)
  toast('Pixels colados.')
}

// ---- transformar a seleção de pixels: esticar pelas alças, girar, espelhar, mover com as setas
type PxHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
let pxScale: { dir: PxHandle; float: Uint8Array; base: Uint8Array; sw: number; sh: number; L: number; T: number; R: number; B: number; changed: boolean; masked: boolean } | null = null
const pxLive = () => (psel && doc.frames.get(psel.f.id) === psel.f ? psel : null)
/** Alças da seleção em coordenadas de tela. */
function pxHandles(p: PSel): { dir: PxHandle; x: number; y: number }[] {
  const a = rectPx({ x: p.f.x + p.x, y: p.f.y + p.y, w: p.w, h: p.h }), mx = a.x + a.w / 2, my = a.y + a.h / 2, r = a.x + a.w, b = a.y + a.h
  return [{ dir: 'nw', x: a.x, y: a.y }, { dir: 'n', x: mx, y: a.y }, { dir: 'ne', x: r, y: a.y }, { dir: 'e', x: r, y: my }, { dir: 'se', x: r, y: b }, { dir: 's', x: mx, y: b }, { dir: 'sw', x: a.x, y: b }, { dir: 'w', x: a.x, y: my }]
}
function pxHandleAt(sx: number, sy: number, rad = 8): PxHandle | null {
  const p = pxLive(); if (!p || S.tool !== 'marquee') return null
  const a = rectPx({ x: p.f.x + p.x, y: p.f.y + p.y, w: p.w, h: p.h })
  if (a.w < 6 || a.h < 6) { if (a.w < 3 && a.h < 3) return null }
  let best: PxHandle | null = null, bd = rad
  for (const h of pxHandles(p)) { const d = Math.hypot(h.x - sx, h.y - sy); if (d <= bd) { bd = d; best = h.dir } }
  return best
}
/** Reamostra por vizinho mais próximo (mantém os pixels nítidos). fx e fy invertem. */
function pxResample(src: Uint8Array, sw: number, sh: number, dw: number, dh: number, fx = false, fy = false) {
  const out = new Uint8Array(dw * dh * 4)
  for (let j = 0; j < dh; j++) {
    let v = Math.min(sh - 1, Math.floor(((j + 0.5) * sh) / dh)); if (fy) v = sh - 1 - v
    for (let i = 0; i < dw; i++) {
      let u = Math.min(sw - 1, Math.floor(((i + 0.5) * sw) / dw)); if (fx) u = sw - 1 - u
      out.set(src.subarray((v * sw + u) * 4, (v * sw + u) * 4 + 4), (j * dw + i) * 4)
    }
  }
  return out
}
/** Tira a seleção de onde está e coloca `data` (nw × nh) na nova posição, num único passo de desfazer. */
function pxReplace(p: PSel, data: Uint8Array, nx: number, ny: number, nw: number, nh: number): boolean {
  const s = newStroke(p.f, false); if (!s) return false
  const f = p.f
  pxClearIn(s.buf, f, p)
  pxPut(s.buf, f, data, nw, nh, nx, ny)
  s.minx = Math.max(0, Math.min(p.x, nx)); s.miny = Math.max(0, Math.min(p.y, ny)); s.maxx = Math.min(f.w - 1, Math.max(p.x + p.w - 1, nx + nw - 1)); s.maxy = Math.min(f.h - 1, Math.max(p.y + p.h - 1, ny + nh - 1))
  stroke = s; commitStroke(); edited(s)
  psel = { f, x: nx, y: ny, w: nw, h: nh, mask: p.mask ? maskOfData(data) : undefined }
  return true
}
function useAsBrush() {
  const p = pxLive(); if (!p) return
  S.brushImg = { w: p.w, h: p.h, data: pxRegion(doc.activeBuf(p.f), p.f, p) }
  psel = null; setTool('pencil'); ui.ctxSync(); toast('A seleção virou pincel. Para voltar, use Mais na barra de cima.')
}
function pxFlip(axis: 'h' | 'v') {
  const p = pxLive(); if (!p) return
  const src = pxRegion(doc.activeBuf(p.f), p.f, p)
  pxReplace(p, pxResample(src, p.w, p.h, p.w, p.h, axis === 'h', axis === 'v'), p.x, p.y, p.w, p.h)
}
function pxRotate(dir: 1 | -1 | 2) {
  const p = pxLive(); if (!p) return
  const src = pxRegion(doc.activeBuf(p.f), p.f, p), w = p.w, h = p.h
  if (dir === 2) { pxReplace(p, pxResample(src, w, h, w, h, true, true), p.x, p.y, w, h); return }
  const nw = h, nh = w
  if (nw > p.f.w || nh > p.f.h) { toast('Não cabe girada neste quadro.'); return }
  const out = new Uint8Array(nw * nh * 4)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = dir === 1 ? h - 1 - j : j, y = dir === 1 ? i : w - 1 - i   // dir 1: horário, -1: anti-horário
    out.set(src.subarray((j * w + i) * 4, (j * w + i) * 4 + 4), (y * nw + x) * 4)
  }
  const cx = p.x + w / 2, cy = p.y + h / 2
  const nx = Math.max(0, Math.min(p.f.w - nw, Math.round(cx - nw / 2))), ny = Math.max(0, Math.min(p.f.h - nh, Math.round(cy - nh / 2)))
  pxReplace(p, out, nx, ny, nw, nh)
}
function pxRotateFree(deg: number) {
  const p = pxLive(); if (!p || !isFinite(deg) || deg % 360 === 0) return
  const src = pxRegion(doc.activeBuf(p.f), p.f, p), w = p.w, h = p.h, a = (deg * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a)
  const nw = Math.min(p.f.w, Math.max(1, Math.ceil(Math.abs(w * cs) + Math.abs(h * sn) - 1e-6))), nh = Math.min(p.f.h, Math.max(1, Math.ceil(Math.abs(w * sn) + Math.abs(h * cs) - 1e-6)))
  const out = new Uint8Array(nw * nh * 4), cx = w / 2, cy = h / 2, ncx = nw / 2, ncy = nh / 2
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {   // mapeamento inverso, vizinho mais próximo (pixels continuam nítidos)
    const dx = i + 0.5 - ncx, dy = j + 0.5 - ncy
    const sx = Math.floor(cx + dx * cs + dy * sn), sy = Math.floor(cy - dx * sn + dy * cs)
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue
    out.set(src.subarray((sy * w + sx) * 4, (sy * w + sx) * 4 + 4), (j * nw + i) * 4)
  }
  const nx = Math.max(0, Math.min(p.f.w - nw, Math.round(p.x + w / 2 - nw / 2))), ny = Math.max(0, Math.min(p.f.h - nh, Math.round(p.y + h / 2 - nh / 2)))
  pxReplace(p, out, nx, ny, nw, nh)
}
function askRotate() {
  const v = prompt(tr('Ângulo em graus (positivo gira para a direita)'), '45'); if (v === null) return
  const d = Number(v.replace(',', '.')); if (!isFinite(d)) { toast('Digite um número, por exemplo 45.'); return }
  pxRotateFree(d)
}
function pxNudge(dx: number, dy: number) {
  const p = pxLive(); if (!p) return
  const nx = Math.max(-(p.w - 1), Math.min(p.f.w - 1, p.x + dx)), ny = Math.max(-(p.h - 1), Math.min(p.f.h - 1, p.y + dy))
  if (nx === p.x && ny === p.y) return
  const src = pxRegion(doc.activeBuf(p.f), p.f, p)
  // a seleção continua inteira dentro do quadro: fica encostada na borda
  const cx = Math.max(0, Math.min(p.f.w - p.w, nx)), cy = Math.max(0, Math.min(p.f.h - p.h, ny))
  if (cx === p.x && cy === p.y) return
  pxReplace(p, src, cx, cy, p.w, p.h)
}
function pxSelectAll() {
  const f = psel?.f ?? targetFrame(); if (!f) { toast('Selecione um quadro primeiro.'); return }
  selectFrame(f); psel = { f, x: 0, y: 0, w: f.w, h: f.h }; if (S.tool !== 'marquee') setTool('marquee'); psel = { f, x: 0, y: 0, w: f.w, h: f.h }; invalidate()
}
// ---- varinha mágica, laço e inverter seleção (a seleção passa a ter máscara)
const near = (buf: Uint8Array, i: number, t: number[], tol: number) => {
  if (tol <= 0) return buf[i] === t[0] && buf[i + 1] === t[1] && buf[i + 2] === t[2] && buf[i + 3] === t[3]
  const lim = Math.round(tol * 2.55)
  return Math.abs(buf[i] - t[0]) <= lim && Math.abs(buf[i + 1] - t[1]) <= lim && Math.abs(buf[i + 2] - t[2]) <= lim && Math.abs(buf[i + 3] - t[3]) <= lim
}
/** Cria (ou soma a) uma seleção a partir de uma grade de pixels marcados no quadro inteiro. */
function setMaskSel(f: Frame, marked: Uint8Array, add: boolean) {
  let x0 = f.w, y0 = f.h, x1 = -1, y1 = -1
  const prev = add && psel && psel.f === f ? psel : null
  if (prev) for (let j = 0; j < prev.h; j++) for (let i = 0; i < prev.w; i++) if (inPsel(prev, prev.x + i, prev.y + j)) marked[(prev.y + j) * f.w + prev.x + i] = 1
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (marked[y * f.w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  if (x1 < 0) { psel = null; return }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, mask = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask[y * w + x] = marked[(y0 + y) * f.w + x0 + x]
  psel = { f, x: x0, y: y0, w, h, mask: mask.every(v => v === 1) ? undefined : mask }
}
function wandSelect(f: Frame, x: number, y: number, add: boolean, global: boolean) {
  if (x < 0 || y < 0 || x >= f.w || y >= f.h) return
  const buf = doc.activeBuf(f), o0 = (y * f.w + x) * 4, t = [buf[o0], buf[o0 + 1], buf[o0 + 2], buf[o0 + 3]], tol = S.tol
  const marked = new Uint8Array(f.w * f.h)
  if (global) { for (let i = 0; i < f.w * f.h; i++) if (near(buf, i * 4, t, tol)) marked[i] = 1 }
  else {
    const st = [x, y]
    while (st.length) {
      const cy = st.pop()!, cx = st.pop()!
      if (cx < 0 || cy < 0 || cx >= f.w || cy >= f.h || marked[cy * f.w + cx] || !near(buf, (cy * f.w + cx) * 4, t, tol)) continue
      marked[cy * f.w + cx] = 1; st.push(cx + 1, cy, cx - 1, cy, cx, cy + 1, cx, cy - 1)
    }
  }
  setMaskSel(f, marked, add); selectFrame(f)
}
/** Preenche o polígono do laço (par-ímpar, pelo centro de cada pixel). */
function lassoSelect(f: Frame, pts: { x: number; y: number }[], add: boolean) {
  if (pts.length < 3) { if (!add) psel = null; return }
  const marked = new Uint8Array(f.w * f.h)
  for (let y = 0; y < f.h; y++) {
    const cy = y + 0.5, xs: number[] = []
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length]
      if ((a.y <= cy) !== (b.y <= cy)) xs.push(a.x + ((cy - a.y) / (b.y - a.y)) * (b.x - a.x))
    }
    xs.sort((m, n) => m - n)
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(f.w - 1, Math.floor(xs[k + 1] - 0.5)); x++) marked[y * f.w + x] = 1
  }
  setMaskSel(f, marked, add); selectFrame(f)
}
function pxInvert() {
  const p = pxLive(); if (!p) return
  const f = p.f, marked = new Uint8Array(f.w * f.h)
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (!inPsel(p, x, y)) marked[y * f.w + x] = 1
  setMaskSel(f, marked, false)
  if (!psel) toast('Nada selecionado.')
}
/** Esticar: puxa uma alça; Shift mantém a proporção; passar da borda oposta espelha. */
function pxScaleMove(wx: number, wy: number, keep: boolean) {
  const sc = pxScale, p = pxLive(), s2 = stroke; if (!sc || !p || !s2) return
  const f = p.f, lx = Math.max(0, Math.min(f.w, Math.round(wx - f.x))), ly = Math.max(0, Math.min(f.h, Math.round(wy - f.y)))
  let { L, T, R, B } = sc
  if (sc.dir.includes('w')) L = lx; if (sc.dir.includes('e')) R = lx
  if (sc.dir.includes('n')) T = ly; if (sc.dir.includes('s')) B = ly
  if (keep && sc.dir.length === 2) {   // canto com proporção travada
    const fixX = sc.dir.includes('w') ? sc.R : sc.L, fixY = sc.dir.includes('n') ? sc.B : sc.T
    const dw = Math.max(1, Math.abs((sc.dir.includes('w') ? L : R) - fixX)), dh = Math.max(1, Math.abs((sc.dir.includes('n') ? T : B) - fixY))
    const k = Math.max(dw / sc.sw, dh / sc.sh), tw = Math.max(1, Math.round(sc.sw * k)), th = Math.max(1, Math.round(sc.sh * k))
    const sx = (sc.dir.includes('w') ? L : R) >= fixX ? 1 : -1, sy = (sc.dir.includes('n') ? T : B) >= fixY ? 1 : -1
    const ex = Math.max(0, Math.min(f.w, fixX + sx * tw)), ey = Math.max(0, Math.min(f.h, fixY + sy * th))
    if (sc.dir.includes('w')) L = ex; else R = ex
    if (sc.dir.includes('n')) T = ey; else B = ey
  }
  const flipX = R < L, flipY = B < T
  let x0 = Math.min(L, R), x1 = Math.max(L, R), y0 = Math.min(T, B), y1 = Math.max(T, B)
  if (x1 === x0) { if (x1 < f.w) x1++; else x0-- }
  if (y1 === y0) { if (y1 < f.h) y1++; else y0-- }
  const nw = x1 - x0, nh = y1 - y0
  s2.buf.set(sc.base)
  pxPut(s2.buf, f, pxResample(sc.float, sc.sw, sc.sh, nw, nh, flipX, flipY), nw, nh, x0, y0)
  s2.minx = Math.min(s2.minx, x0); s2.miny = Math.min(s2.miny, y0); s2.maxx = Math.max(s2.maxx, x1 - 1); s2.maxy = Math.max(s2.maxy, y1 - 1)
  if (nw !== p.w || nh !== p.h || x0 !== p.x || y0 !== p.y) sc.changed = true
  const nd = pxResample(sc.float, sc.sw, sc.sh, nw, nh, flipX, flipY)
  p.mask = sc.masked ? maskOfData(nd) : undefined
  p.x = x0; p.y = y0; p.w = nw; p.h = nh; edited(s2)
}

// ---------------------------------------------------------------- animação (um contêiner vira uma sequência, da esquerda para a direita)
const rowOf = (f: Frame) => Math.floor((f.y + f.h / 2) / Math.max(1, f.h))
const byPos = (a: Frame, b: Frame) => rowOf(a) - rowOf(b) || a.x - b.x || a.y - b.y   // linhas de cima para baixo, cada linha da esquerda para a direita
/** Ordem da animação: a que o usuário montou nas miniaturas do player; sem ela, pela posição na tela. */
const animFrames = (c: Cont): Frame[] => {
  const fr = doc.members(c.id).frames.filter(f => !f.hidden).sort(byPos)
  if (!c.order?.length) return fr
  const rank = new Map(c.order.map((id, i) => [id, i]))
  return fr.sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9) || byPos(a, b))
}
// ---- tags de animação (ações): cada tag é um grupo de quadros do contêiner; a tag ativa é a que o player e as exportações usam
const tagOf = (c: Cont) => c.tags?.find(t => t.id === c.tag)
/** Quadros que tocam agora: a tag ativa (na ordem do contêiner) ou todos. */
const playFrames = (c: Cont): Frame[] => { const all = animFrames(c), t = tagOf(c); if (!t) return all; const f = all.filter(x => t.ids.includes(x.id)); return f.length ? f : all }
const effLoop = (c: Cont) => tagOf(c)?.loop ?? c.loop
function setTag(c: Cont, id: number | undefined) { c.tag = id; touch(); invalidate() }
function tagAdd(c: Cont, ids: number[], name?: string): Tag {
  const t: Tag = { id: Math.max(0, ...(c.tags ?? []).map(x => x.id)) + 1, name: name ?? freeName(tr('Ação'), new Set((c.tags ?? []).map(x => x.name))), ids: [...ids] }
  change([], [], [c], () => { c.tags = [...(c.tags ?? []), t]; c.tag = t.id }); return t
}
function tagEdit(c: Cont, id: number, fn: (t: Tag) => Tag) { change([], [], [c], () => { c.tags = (c.tags ?? []).map(t => (t.id === id ? fn({ ...t, ids: [...t.ids] }) : t)) }) }
function tagDelete(c: Cont, id: number) { change([], [], [c], () => { c.tags = (c.tags ?? []).filter(t => t.id !== id); if (!c.tags.length) c.tags = undefined; if (c.tag === id) c.tag = undefined }) }
function setLoop(c: Cont, mode: 'pingpong' | 'reverse' | undefined) { const t = tagOf(c); if (t) tagEdit(c, t.id, x => ({ ...x, loop: mode })); else change([], [], [c], () => { c.loop = mode }) }
function setAnimOrder(k: Cont, ids: number[] | undefined) {
  if (ids) {   // uma lista menor (ex.: só os quadros de uma tag) reocupa as posições deles dentro da ordem completa
    const full = animFrames(k).map(f => f.id)
    if (ids.length < full.length) { const set = new Set(ids); let j = 0; ids = full.map(id => (set.has(id) ? ids![j++] : id)) }
  }
  change([], [], [k], () => { k.order = ids }); toast(ids ? 'Ordem atualizada.' : 'Ordem pela posição na tela.') }
/** Margem do contêiner e espaço entre quadros proporcionais ao tamanho dos quadros. */
const contPad = (items: { w: number; h: number }[]) => Math.max(3, Math.min(8, Math.round(Math.max(...items.map(i => Math.max(i.w, i.h))) * 0.2)))
const gapFor = (size: number) => Math.max(3, Math.min(8, Math.round(size * 0.25)))
const delaysOf = (list: Frame[], fps: number) => list.map(f => f.dur ?? Math.round(1000 / Math.max(1, fps)))
function composedPx(f: Frame, withBg: boolean): Uint8Array {
  if (!withBg || !f.bg) return f.px
  const out = f.px.slice(), bg = hex2rgba(f.bg)
  for (let o = 0; o < out.length; o += 4) if (out[o + 3] < 128) out.set(bg, o)
  return out
}
function animSame(list: Frame[]) { return list.length > 0 && list.every(f => f.w === list[0].w && f.h === list[0].h) }
/** Ordem de reprodução conforme o modo do contêiner (em sequência, vai e volta, ao contrário). */
function loopOrder(list: Frame[], mode?: 'pingpong' | 'reverse'): Frame[] {
  if (mode === 'reverse') return [...list].reverse()
  if (mode === 'pingpong' && list.length > 2) return [...list, ...list.slice(1, -1).reverse()]
  return list
}
function exportGif(c: Cont, fps: number, scaleVal: string, withBg: boolean) {
  const list = loopOrder(playFrames(c), effLoop(c))
  if (list.length < 2) { toast('A animação precisa de 2 quadros ou mais.'); return }
  if (!animSame(list)) { toast('Para o GIF, os quadros precisam ter o mesmo tamanho.'); return }
  const k = exportScale(list[0], scaleVal)
  const bytes = encodeGif(list.map(f => ({ w: f.w, h: f.h, px: composedPx(f, withBg) })), k, delaysOf(list, fps))
  download(new Blob([bytes as BlobPart], { type: 'image/gif' }), `${cname(c).replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().replace(/\s+/g, '-') || 'animacao'}-${list[0].w * k}x${list[0].h * k}.gif`)
  toast(`GIF de ${list.length} quadros, ${fps} fps, ${list[0].w * k} × ${list[0].h * k} px.`)
}
function exportGodot(c: Cont | null) {
  const list = c ? animFrames(c) : selFrames().sort((a, b) => rowOf(a) - rowOf(b) || a.x - b.x || a.y - b.y)
  if (!list.length) { toast('Selecione um quadro ou uma animação.'); return }
  const fps = c?.fps ?? 8, label = c ? cname(c) : fname(list[0])
  const base = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'animacao'
  const names = list.map((_, i) => String(i + 1)), sh = buildSheet(list, names, base + '.png', false)
  const frames = JSON.parse(sh.json).frames, regions = names.map(n => frames[n].frame as { x: number; y: number; w: number; h: number })
  // com tags, cada uma vira uma animação do Godot (mais "default" com todos os quadros)
  const tres = c?.tags?.length
    ? buildGodotTresMulti(base + '.png', regions, delaysOf(list, fps), fps, [{ name: 'default', idx: list.map((_, i) => i) }, ...c.tags.map(t => {
        const idx = list.map((f, i) => (t.ids.includes(f.id) ? i : -1)).filter(i => i >= 0), ord = t.loop === 'reverse' ? [...idx].reverse() : t.loop === 'pingpong' && idx.length > 2 ? [...idx, ...idx.slice(1, -1).reverse()] : idx
        return { name: t.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'tag', idx: ord }
      }).filter(a => a.idx.length)])
    : buildGodotTres(base + '.png', regions, delaysOf(list, fps), fps)
  sh.canvas.toBlob(b => { download(b!, base + '.png'); setTimeout(() => download(new Blob([tres], { type: 'text/plain' }), base + '.tres'), 300) }, 'image/png')
  toast(`${base}.png e ${base}.tres baixados. Use o .tres num AnimatedSprite2D.`)
}
async function exportAseAnim(c: Cont, fps: number) {
  const list = animFrames(c)   // todos os frames, na ordem do contêiner; as tags viram tags do Aseprite
  if (list.length < 2 || !animSame(list)) { toast('Precisa de 2 quadros ou mais, do mesmo tamanho.'); return }
  const tags: AseTag[] = []   // uma tag do Aseprite por trecho seguido de frames da tag
  for (const t of c.tags ?? []) {
    let from = -1, n = 0
    for (let i = 0; i <= list.length; i++) {
      const inside = i < list.length && t.ids.includes(list[i].id)
      if (inside && from < 0) from = i
      if (!inside && from >= 0) { n++; tags.push({ name: n > 1 ? `${t.name} ${n}` : t.name, from, to: i - 1, dir: t.loop }); from = -1 }
    }
  }
  download(await buildAseprite(list, true, delaysOf(list, fps), tags), `${cname(c).replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().replace(/\s+/g, '-') || 'animacao'}-${list[0].w}x${list[0].h}.aseprite`)
  toast(`.aseprite com ${list.length} quadros${tags.length ? ` e ${tags.length} tag${tags.length > 1 ? 's' : ''}` : ''}.`)
}
function animAddFrame(c: Cont) {
  const list = animFrames(c), src = list[list.length - 1]
  if (!src) { toast('O contêiner está vazio.'); return }
  const animName = nextFrameName()
  const g = doc.addFrame(src.x + src.w + gapFor(src.w), src.y, src.w, src.h)
  if (c.order) c.order = [...c.order, g.id]
  { const t = tagOf(c); if (t) c.tags = c.tags!.map(x => (x.id === t.id ? { ...x, ids: [...x.ids, g.id] } : x)) }   // o frame novo entra na tag ativa
  Object.assign(g, { name: animName, bg: src.bg, palId: src.palId, trace: src.trace, activeLayer: src.activeLayer, parent: c.id })
  if (src.layers) g.layers = src.layers.map(l => ({ ...l, px: l.px.slice() }))
  g.px.set(src.px); R.upload(doc, g); doc.push(addCmd([frameRec(g)])); fitContainer(c); selectFrame(g); touch()
  toast(`Quadro ${list.length + 1} criado.`)
}

// ---------------------------------------------------------------- menu de botão direito
function menuItems(wx: number, wy: number): MenuItem[] {
  syncSel()
  const fr = selFrames(), n = fr.length, r = S.selRef, k = S.selCont, note = S.selNote, it: MenuItem[] = []
  const sep = () => { if (it.length && !it[it.length - 1].sep) it.push({ sep: true, label: '' }) }
  const add = (label: string, fn: () => void, key?: string, disabled = false) => it.push({ label, fn, key, disabled })
  if (S.tool === 'marquee' && pxLive()) {
    add('Copiar pixels', () => pxCopy(false), 'Ctrl+C'); add('Recortar pixels', () => pxCopy(true), 'Ctrl+X'); add('Colar pixels', () => pxPaste(), 'Ctrl+V', !pxClip); add('Apagar pixels', pxClear, 'Delete'); sep()
    add('Espelhar na horizontal', () => pxFlip('h'), 'Shift+H'); add('Espelhar na vertical', () => pxFlip('v'), 'Shift+V'); add('Girar 90° para a direita', () => pxRotate(1), 'Shift+R'); add('Girar 90° para a esquerda', () => pxRotate(-1)); add('Girar 180°', () => pxRotate(2)); add('Girar em ângulo…', askRotate); sep()
    add('Usar a seleção como pincel', useAsBrush); add('Contorno na cor atual', () => outlineAuto()); sep(); add('Selecionar tudo', pxSelectAll, 'Ctrl+A'); add('Inverter seleção', () => { pxInvert(); invalidate() }, 'Ctrl+Shift+I'); add('Desmarcar', () => { psel = null; invalidate() }, 'Ctrl+D')
    return it
  }
  if (n) {
    add('Copiar', () => copyFrames(), 'Ctrl+C'); add('Colar aqui', () => pasteFrames({ x: Math.round(wx), y: Math.round(wy) }), 'Ctrl+V', !frameClip)
    add('Duplicar', duplicateSelection, 'Ctrl+D'); add('Aparar bordas vazias', trimFrames); sep()
    add('Trazer para frente', () => reorder(true), 'Ctrl+]'); add('Enviar para trás', () => reorder(false), 'Ctrl+['); sep()
    add('Agrupar', () => void makeGroup(), 'Ctrl+G'); add('Criar animação com estes quadros', createAnimation)
    if (fr.some(f => f.parent !== undefined)) add('Tirar do contêiner', removeFromContainer); sep()
    add('Espelhar na horizontal', () => transformFrames('h'), 'Shift+H'); add('Espelhar na vertical', () => transformFrames('v'), 'Shift+V'); add('Girar 90°', () => transformFrames('r'), 'Shift+R'); sep()
    if (n === 1) add('Renomear', () => ui.renameSelected(), 'F2')
    add(fr.every(f => f.hidden) ? 'Mostrar' : 'Ocultar', toggleHidden, 'Ctrl+Shift+H')
    if (n === 1) add('Ir até o quadro', () => focusFrame(fr[0]), 'Shift+2')
    add('Exportar…', () => ui.openExport()); sep()
    add('Excluir', deleteSelection, 'Delete')
  } else if (k) {
    add('Renomear', () => ui.renameSelected(), 'F2'); add('Ajustar ao conteúdo', () => fitContainer(k))
    add(k.anim ? 'Esconder o player de animação' : 'Mostrar o player de animação', () => setAnim(k, !k.anim)); add('Adicionar quadro à animação', () => animAddFrame(k)); add('Exportar GIF', () => exportGif(k, k.fps ?? 8, 'auto', false)); add('Exportar para Godot', () => exportGodot(k)); sep()
    add('Trazer para frente', () => reorder(true), 'Ctrl+]'); add('Enviar para trás', () => reorder(false), 'Ctrl+['); sep()
    add('Ordem e tags…', () => timeline.open(k)); add('Desagrupar', () => ungroup(k), 'Ctrl+Shift+G'); add('Excluir contêiner', deleteSelection, 'Delete')
  } else if (r) {
    add(r.locked ? 'Desbloquear' : 'Bloquear', toggleLock, 'Ctrl+Shift+L'); add(r.hidden ? 'Mostrar' : 'Ocultar', toggleHidden, 'Ctrl+Shift+H')
    add(r.above ? 'Mostrar atrás dos quadros' : 'Mostrar na frente dos quadros', () => change([], [r], [], () => { r.above = !r.above })); sep()
    add('Calcar no quadro', () => traceFit(r)); add('Reduzir para pixels', () => pixelateRef(r)); add('Fixar na tela', () => pinRef(r)); sep()
    add('Trazer para frente', () => reorder(true), 'Ctrl+]'); add('Enviar para trás', () => reorder(false), 'Ctrl+['); sep()
    add('Excluir imagem', deleteSelection, 'Delete')
  } else if (note) {
    add('Editar texto', () => ui.editNote(note.id)); add('Duplicar', () => duplicateNote(note)); sep()
    add('Trazer para frente', () => reorder(true), 'Ctrl+]'); add('Enviar para trás', () => reorder(false), 'Ctrl+['); sep()
    add('Excluir nota', deleteSelection, 'Delete')
  } else {
    add('Colar aqui', () => (lastCopied === 'px' && pxClip ? pxPaste() : pasteFrames({ x: Math.round(wx), y: Math.round(wy) })), 'Ctrl+V', !frameClip && !pxClip)
    add('Novo quadro aqui', () => placeFrame(lastPreset.w, lastPreset.h, undefined, { x: Math.round(wx) - Math.floor(lastPreset.w / 2), y: Math.round(wy) - Math.floor(lastPreset.h / 2) }))
    add('Nova nota aqui', () => { const nn = createNote(wx, wy); ui.editNote(nn.id) }); sep()
    add('Voltar à tela inicial', goHome); add('Atalhos de teclado', () => ui.toggleHelp(), '?'); sep()
    add('Selecionar tudo', () => selectFrames([...doc.frames.values()].filter(f => !f.hidden)), 'Ctrl+A'); add('Ver tudo', () => fitAll(), 'Shift+1')
  }
  return it
}
function openContext(cx: number, cy: number, wx: number, wy: number, touch = false) { ui.showMenu(cx, cy, menuItems(wx, wy), undefined, touch) }

// ---- eventos
ov.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault() })
ov.addEventListener('mouseup', e => { if (e.button === 1) e.preventDefault() })
ov.addEventListener('auxclick', e => { if (e.button === 1) e.preventDefault() })

ov.addEventListener('pointerdown', e => {
  ui.closeRename()
  ov.setPointerCapture(e.pointerId)
  const rc = ov.getBoundingClientRect(), sx = e.clientX - rc.left, sy = e.clientY - rc.top
  ptrs.set(e.pointerId, { x: sx, y: sy })
  if (ptrs.size === 2) {
    if (mode === 'pending' || mode === 'tap') cancelPending()
    if (mode === 'stroke' || mode === 'shape') commitStroke()
    shape = null; pxDrag = null; pxMove = null; pxScale = null; fdrag = null; mq = null; rs = null; mode = 'gesture'
    const [a, b] = [...ptrs.values()]
    gest = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, t0: performance.now(), moved: 0 }
    return
  }
  if (ptrs.size > 1) return
  if (e.pointerType === 'touch') armLongPress(sx, sy, e.clientX, e.clientY)
  const w = s2w(sx, sy); start = { sx, sy, cx: cam.x, cy: cam.y, wx: w.x, wy: w.y }
  dragMoved = false; anim = null
  if (e.button === 1) { e.preventDefault(); mode = 'pan'; return }
  if (e.button === 2 && !((S.tool === 'pencil' || S.tool === 'eraser') && hitShown(w.x, w.y))) { mode = 'ignore'; return }   // botão direito abre o menu (nos pincéis, sobre um quadro, apaga)
  if (S.spaceDown || S.tool === 'hand') { mode = 'pan'; return }
  syncSel()
  const free = S.tool !== 'frame' && S.tool !== 'container' && S.tool !== 'anim'
  if (S.tool === 'note') {
    const hitN = noteHitW(w.x, w.y)
    if (hitN) { selectNote(hitN); ui.editNote(hitN.id) } else { const n = createNote(w.x, w.y); setTool('select'); ui.editNote(n.id) }
    mode = 'ignore'; invalidate(); ui.panels(true); return
  }
  const hd = free && !drawsInside(w.x, w.y) ? handleHit(sx, sy) : null   // 1) alças de redimensionar do que está selecionado (com ferramenta de desenho, tocar dentro do quadro desenha)
  if (hd) { beginResize(hd); invalidate(); return }
  const lb = free ? labelHit(sx, sy) : null            // 2) nomes clicáveis
  if (lb) {
    if (lb.k === 'f') { const f = doc.frames.get(lb.id)!; if (e.shiftKey) selectFrame(f, true); else if (!selSet.has(f)) selectFrame(f); mode = 'drag'; beginFrameDrag() }
    else if (lb.k === 'c') { const c = doc.conts.get(lb.id)!; selectCont(c); mode = 'dragcont'; beginContDrag(c) }
    else if (lb.k === 'n') { const n = doc.notes.find(q => q.id === lb.id)!; selectNote(n); noteDrag = { n, ox: n.x, oy: n.y, snap0: snap([], [], [], false, [n]), moved: false }; mode = 'notemove' }
    else { const r = doc.refs.find(q => q.id === lb.id)!; selectRef(r); if (!r.locked) { mode = 'refmove'; beginRefDrag(r) } else mode = 'ignore' }
    invalidate(); ui.panels(true); return
  }
  const nh = free ? noteHitW(w.x, w.y) : null
  if (nh && !hitShown(w.x, w.y)) { selectNote(nh); noteDrag = { n: nh, ox: nh.x, oy: nh.y, snap0: snap([], [], [], false, [nh]), moved: false }; mode = 'notemove'; invalidate(); ui.panels(true); return }
  const f = hitShown(w.x, w.y)
  if (f && R.dim?.has(f) && !['select', 'frame', 'container', 'anim'].includes(S.tool)) { goSibling(f); mode = 'ignore'; invalidate(); ui.panels(true); return }   // no vizinho apagado, o primeiro clique só o escolhe
  if (e.altKey && e.button === 0 && ALT_PICK.has(S.tool)) {   // Alt + clique: conta-gotas rápido, sem trocar de ferramenta
    if (f) { const p = localPx(f, w.x, w.y); pick(f, p.x, p.y) } else { const r = doc.hitRef(w.x, w.y); if (r) pickRef(r, w.x, w.y) }
    mode = 'ignore'; invalidate(); return
  }
  switch (S.tool) {
    case 'pencil': case 'eraser': case 'shade':
      if (f) {
        selectFrame(f)
        const begin = () => { const p = localPx(f, w.x, w.y); beginStroke(f, p.x, p.y, S.tool === 'eraser' || (S.tool !== 'shade' && e.button === 2), S.tool === 'shade' ? ((S.shade === 'light') !== e.altKey ? 1 : -1) : 0) }
        if (e.pointerType === 'touch') { mode = 'pending'; pendingFn = begin; pendingTimer = window.setTimeout(() => { if (mode === 'pending' && ptrs.size === 1) runPending() }, 70) } // espera: pode ser o início de um gesto de 2 dedos
        else { mode = 'stroke'; begin() }
      } else mode = 'pan'
      break
    case 'poly': case 'curve': {
      const f0 = pathT?.f ?? f
      if (f0) { selectFrame(f0); if (!pathClick(f0, clampPx(f0, localPx(f0, w.x, w.y)))) mode = 'ignore'; else mode = 'ignore' } else mode = 'pan'
      break
    }
    case 'line': case 'rect': case 'ellipse': case 'gradient': case 'cube':
      if (f) {
        selectFrame(f); const p = clampPx(f, S.tool === 'line' || S.tool === 'cube' ? isoSnap(localPx(f, w.x, w.y)) : localPx(f, w.x, w.y))
        stroke = newStroke(f, false)
        if (!stroke) { mode = 'ignore'; break }
        noteRecent(); shape = { kind: S.tool as 'line' | 'rect' | 'ellipse' | 'gradient' | 'cube', x0: p.x, y0: p.y, x1: p.x, y1: p.y, shift: e.shiftKey }; drawShape(); mode = 'shape'
      } else mode = 'pan'
      break
    case 'marquee':
      if (f) {
        const p = localPx(f, w.x, w.y)
        const ph = pxHandleAt(sx, sy, e.pointerType === 'touch' ? 16 : 8)
        if (ph && psel) {   // alça: esticar
          const s2 = newStroke(f, false)
          if (!s2) { mode = 'ignore'; break }
          const float = pxRegion(s2.buf, f, psel), base = s2.before.slice()
          pxClearIn(base, f, psel)
          s2.minx = psel.x; s2.miny = psel.y; s2.maxx = psel.x + psel.w - 1; s2.maxy = psel.y + psel.h - 1
          stroke = s2; pxScale = { dir: ph, float, base, sw: psel.w, sh: psel.h, L: psel.x, T: psel.y, R: psel.x + psel.w, B: psel.y + psel.h, changed: false, masked: !!psel.mask }; mode = 'pxscale'
        } else if (psel && psel.f === f && inPsel(psel, p.x, p.y)) {
          const s2 = newStroke(f, false)
          if (!s2) { mode = 'ignore'; break }
          const float = pxRegion(s2.buf, f, psel), base = s2.before.slice()
          if (!e.altKey) pxClearIn(base, f, psel)   // Alt: arrasta uma cópia
          s2.minx = psel.x; s2.miny = psel.y; s2.maxx = psel.x + psel.w - 1; s2.maxy = psel.y + psel.h - 1
          stroke = s2; pxMove = { float, base, ox: psel.x, oy: psel.y, sx: p.x, sy: p.y, moved: false }; mode = 'pxmove'
        } else if (S.selMode === 'wand') { wandSelect(f, p.x, p.y, e.shiftKey, e.altKey); mode = 'ignore' }
        else if (S.selMode === 'lasso') { selectFrame(f); lassoPts = [{ x: w.x - f.x, y: w.y - f.y }]; lassoAdd = e.shiftKey; mode = 'pxlasso' }
        else { selectFrame(f); const c = clampPx(f, p); pxDrag = { x0: c.x, y0: c.y, moved: false }; psel = { f, x: c.x, y: c.y, w: 1, h: 1 }; mode = 'pxsel' }
      } else { psel = null; mode = 'pan' }
      break
    case 'frame': { const gx = Math.round(w.x), gy = Math.round(w.y); fdrag = { x0: gx, y0: gy, x1: gx, y1: gy, kind: 'f' }; mode = 'framedrag'; break }
    case 'container': case 'anim': { const gx = Math.round(w.x), gy = Math.round(w.y); fdrag = { x0: gx, y0: gy, x1: gx, y1: gy, kind: 'c' }; mode = 'contdrag'; break }
    case 'fill': case 'picker': {
      const act = () => {
        if (S.tool === 'fill') { if (f) { selectFrame(f); const p = localPx(f, w.x, w.y); floodFill(f, p.x, p.y) } }
        else if (f) { const p = localPx(f, w.x, w.y); pick(f, p.x, p.y) } else { const r = doc.hitRef(w.x, w.y); if (r) pickRef(r, w.x, w.y) }
      }
      if (e.pointerType === 'touch') { mode = 'tap'; pendingFn = act } else { act(); mode = 'ignore' }
      break
    }
    default: { // selecionar
      const r = doc.hitRef(w.x, w.y)
      if (f) {
        if (e.shiftKey) { selectFrame(f, true); mode = selSet.has(f) ? 'drag' : 'ignore'; if (mode === 'drag') beginFrameDrag() }
        else { if (!selSet.has(f)) selectFrame(f); mode = 'drag'; beginFrameDrag() }
      } else if (r) { selectRef(r); if (!r.locked) { mode = 'refmove'; beginRefDrag(r) } else mode = 'ignore' }
      else if (e.pointerType === 'touch') { clearSel(); mode = 'pan' }
      else { if (!e.shiftKey) clearSel(); mq = { x0: w.x, y0: w.y, x1: w.x, y1: w.y, add: e.shiftKey }; mode = 'marquee' }
    }
  }
  invalidate(); ui.syncZoom(); ui.panels(true)
})

ov.addEventListener('pointermove', e => {
  const rc = ov.getBoundingClientRect(), sx = e.clientX - rc.left, sy = e.clientY - rc.top
  const wpos = s2w(sx, sy); S.hover = { wx: wpos.x, wy: wpos.y }
  showCoord(wpos.x, wpos.y)
  if (pathT) { const p = clampPx(pathT.f, localPx(pathT.f, wpos.x, wpos.y)); if (p.x !== pathT.cur.x || p.y !== pathT.cur.y) { pathT.cur = p; pathPreview() } }
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: sx, y: sy })
  if (mode === 'gesture' && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2
    cam.x -= (cx - gest.cx) / cam.zoom; cam.y -= (cy - gest.cy) / cam.zoom
    if (gest.d > 0) zoomAt(cx, cy, cam.zoom * (d / gest.d))
    gest.moved += Math.abs(cx - gest.cx) + Math.abs(cy - gest.cy) + Math.abs(d - gest.d); gest.d = d; gest.cx = cx; gest.cy = cy
    invalidate(); return
  }
  if (!ptrs.has(e.pointerId) || ptrs.size !== 1) { // sem botão: só o cursor
    if (e.pointerType !== 'touch' && !S.spaceDown && S.tool !== 'hand') {
      const tools = S.tool !== 'frame' && S.tool !== 'container' && S.tool !== 'anim', hd = tools && !drawsInside(wpos.x, wpos.y) ? handleHit(sx, sy) : null
      const ph = pxHandleAt(sx, sy)
      const pickTarget = e.altKey && (doc.hit(wpos.x, wpos.y) || doc.hitRef(wpos.x, wpos.y))
      ov.style.cursor = pickTarget ? 'copy' : ph ? CURSORS[ph] : hd ? CURSORS[hd.dir] : tools && labelHit(sx, sy) ? 'pointer' : ui.toolCursor(S.tool)
    }
    invalidate(); return
  }
  const w = s2w(sx, sy)
  if (mode === 'pending' && Math.hypot(sx - start.sx, sy - start.sy) > 4) runPending()
  if (mode === 'tap' && Math.hypot(sx - start.sx, sy - start.sy) > 10) { cancelPending(); mode = 'ignore' }
  switch (mode) {
    case 'shape': if (shape && stroke) { const lp = localPx(stroke.f, w.x, w.y), p = clampPx(stroke.f, shape.kind === 'line' || shape.kind === 'cube' ? isoSnap(lp) : lp); shape.x1 = p.x; shape.y1 = p.y; shape.shift = e.shiftKey; drawShape() } break
    case 'pxsel': if (pxDrag && psel) {
      const c = clampPx(psel.f, localPx(psel.f, w.x, w.y)); pxDrag.moved = true
      psel.x = Math.min(pxDrag.x0, c.x); psel.y = Math.min(pxDrag.y0, c.y); psel.w = Math.abs(c.x - pxDrag.x0) + 1; psel.h = Math.abs(c.y - pxDrag.y0) + 1
    } break
    case 'pxlasso': { const f2 = S.sel; if (f2) { const q = { x: Math.max(0, Math.min(f2.w, w.x - f2.x)), y: Math.max(0, Math.min(f2.h, w.y - f2.y)) }, L = lassoPts[lassoPts.length - 1]; if (!L || Math.hypot(L.x - q.x, L.y - q.y) > 0.25) lassoPts.push(q) } break }
    case 'pxscale': pxScaleMove(w.x, w.y, e.shiftKey); break
    case 'pxmove': if (pxMove && stroke && psel) {
      const l = localPx(psel.f, w.x, w.y), nx = pxMove.ox + (l.x - pxMove.sx), ny = pxMove.oy + (l.y - pxMove.sy), s2 = stroke, f = psel.f
      if (nx !== psel.x || ny !== psel.y) pxMove.moved = true
      s2.buf.set(pxMove.base); pxPut(s2.buf, f, pxMove.float, psel.w, psel.h, nx, ny)
      s2.minx = Math.max(0, Math.min(s2.minx, nx)); s2.miny = Math.max(0, Math.min(s2.miny, ny)); s2.maxx = Math.min(f.w - 1, Math.max(s2.maxx, nx + psel.w - 1)); s2.maxy = Math.min(f.h - 1, Math.max(s2.maxy, ny + psel.h - 1))
      psel.x = nx; psel.y = ny; edited(s2)
    } break
    case 'notemove': if (noteDrag) { noteDrag.n.x = noteDrag.ox + (w.x - start.wx); noteDrag.n.y = noteDrag.oy + (w.y - start.wy); noteDrag.moved = true } break
    case 'framedrag': case 'contdrag': if (fdrag) { fdrag.x1 = Math.round(w.x); fdrag.y1 = Math.round(w.y) } break
    case 'marquee': if (mq) { mq.x1 = w.x; mq.y1 = w.y } break
    case 'resize': updateResize(w); break
    case 'pan': cam.x = start.cx - (sx - start.sx) / cam.zoom; cam.y = start.cy - (sy - start.sy) / cam.zoom; break
    case 'stroke': {
      const evs = (e as PointerEvent).getCoalescedEvents?.() ?? []
      for (const ce of evs.length ? evs : [e]) { const q = s2w(ce.clientX - rc.left, ce.clientY - rc.top), p = localPx(stroke!.f, q.x, q.y); strokeTo(stroke!, Math.max(-1, Math.min(stroke!.f.w, p.x)), Math.max(-1, Math.min(stroke!.f.h, p.y))) }
      break
    }
    case 'drag': {
      const rdx = Math.round(w.x - start.wx), rdy = Math.round(w.y - start.wy)
      if (rdx || rdy || dragMoved) { const sn = snapDrag(rdx, rdy, e.ctrlKey || e.metaKey); for (const d of dragStart) if (doc.frames.get(d.f.id) === d.f) doc.moveFrame(d.f, d.x + sn.dx, d.y + sn.dy); dragMoved = true }
      break
    }
    case 'dragcont': if (contDrag) {
      const dx = Math.round(w.x - start.wx), dy = Math.round(w.y - start.wy), cd = contDrag
      cd.c.x = cd.cx + dx; cd.c.y = cd.cy + dy
      cd.conts.forEach((q, i) => { q.x = cd.cpos[i][0] + dx; q.y = cd.cpos[i][1] + dy })
      cd.frames.forEach((f, i) => doc.moveFrame(f, cd.fpos[i][0] + dx, cd.fpos[i][1] + dy))
      cd.refs.forEach((r, i) => { r.x = cd.rpos[i][0] + dx; r.y = cd.rpos[i][1] + dy })
      dragMoved = dx !== 0 || dy !== 0
    } break
    case 'refmove': if (refDrag) { refDrag.r.x = refDrag.ox + (w.x - start.wx); refDrag.r.y = refDrag.oy + (w.y - start.wy); dragMoved = true } break
  }
  invalidate()
})

function finishDrag() {
  if (mode === 'drag' && dragMoved && dragSnap) {
    const moved = dragStart.map(d => d.f).filter(f => doc.frames.get(f.id) === f)
    reparent(moved); commitSnap(dragSnap, snap(moved, [], [])); touch()
  }
  if (mode === 'dragcont' && contDrag && dragMoved) { commitSnap(contDrag.snap0, snap(contDrag.frames, contDrag.refs, [contDrag.c, ...contDrag.conts])); touch() }
  if (mode === 'refmove' && refDrag && dragMoved) { commitSnap(refDrag.snap0, snap([], [refDrag.r], [])); touch() }
  dragSnap = null; contDrag = null; refDrag = null; dragStart = []; guides = { v: [], h: [] }
}
function finishMarquee() {
  const m = mq; mq = null; if (!m) return
  const x0 = Math.min(m.x0, m.x1), y0 = Math.min(m.y0, m.y1), x1 = Math.max(m.x0, m.x1), y1 = Math.max(m.y0, m.y1)
  if ((x1 - x0) * cam.zoom < 4 && (y1 - y0) * cam.zoom < 4) return
  const hits = doc.query(x0, y0, x1, y1)
  selectFrames(m.add ? [...new Set([...selFrames(), ...hits])] : hits)
}
const up = (e: PointerEvent) => {
  clearTimeout(lpTimer)
  const wasGesture = mode === 'gesture'
  ptrs.delete(e.pointerId)
  if (wasGesture) {
    if (ptrs.size < 2) {
      if (performance.now() - gest.t0 < 320 && gest.moved < 14) { doc.undo(); invalidate(); toast('Desfeito (toque com 2 dedos)') }
      snapZoom(); mode = ptrs.size ? 'ignore' : 'none'
    }
    return
  }
  if (mode === 'framedrag' || mode === 'contdrag') finishFrameDrag()
  else if (mode === 'notemove') { if (noteDrag?.moved) { noteDrag.n.x = Math.round(noteDrag.n.x); noteDrag.n.y = Math.round(noteDrag.n.y); commitSnap(noteDrag.snap0, snap([], [], [], false, [noteDrag.n])); touch() } noteDrag = null }
  else if (mode === 'marquee') finishMarquee()
  else if (mode === 'resize') finishResize()
  else if (mode === 'pending') { runPending(); commitStroke() }
  else if (mode === 'tap') runPending('ignore')
  else if (mode === 'stroke') commitStroke()
  else if (mode === 'shape') { commitStroke(); shape = null }
  else if (mode === 'pxsel') { if (pxDrag && !pxDrag.moved) psel = null; pxDrag = null }
  else if (mode === 'pxmove') { if (pxMove?.moved) commitStroke(); else stroke = null; pxMove = null }
  else if (mode === 'pxlasso') { const f2 = S.sel; if (f2) lassoSelect(f2, lassoPts, lassoAdd); lassoPts = [] }
  else if (mode === 'pxscale') { if (pxScale?.changed) commitStroke(); else stroke = null; pxScale = null }
  else if (mode === 'drag' || mode === 'dragcont' || mode === 'refmove') finishDrag()
  mode = ptrs.size ? 'ignore' : 'none'
  invalidate(); ui.syncZoom(); ui.panels(true)
}
ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', up)
ov.addEventListener('pointerleave', () => { showCoord(NaN, NaN); if (!ptrs.size) { S.hover = null; invalidate() } })
/** Menu do que está sob o ponto (clique direito no mouse, toque longo no celular). */
function contextAt(clientX: number, clientY: number, touch = false) {
  const rc = ov.getBoundingClientRect(), sx = clientX - rc.left, sy = clientY - rc.top, w = s2w(sx, sy)
  if (mode === 'gesture' || mode === 'stroke') return
  const f = hitShown(w.x, w.y)
  if (f && (S.tool === 'pencil' || S.tool === 'eraser')) return   // nos pincéis, o botão direito apaga
  const lb = labelHit(sx, sy)
  if (lb) { if (lb.k === 'f') { const q = doc.frames.get(lb.id)!; if (!selSet.has(q)) selectFrame(q) } else if (lb.k === 'c') selectCont(doc.conts.get(lb.id)!); else if (lb.k === 'n') selectNote(doc.notes.find(q => q.id === lb.id)!); else selectRef(doc.refs.find(q => q.id === lb.id)!) }
  else if (f) { if (!selSet.has(f)) selectFrame(f) }
  else { const nn = noteHitW(w.x, w.y), rr = doc.hitRef(w.x, w.y); if (nn) selectNote(nn); else if (rr) selectRef(rr); else clearSel() }
  ui.panels(true); openContext(clientX, clientY, w.x, w.y, touch)
}
ov.addEventListener('contextmenu', e => { e.preventDefault(); contextAt(e.clientX, e.clientY) })
// toque longo (550 ms parado) abre o mesmo menu; vale também onde o navegador não manda o evento de menu (iPhone)
let lpTimer = 0, lpStart = { sx: 0, sy: 0, cx: 0, cy: 0 }
function armLongPress(sx: number, sy: number, cx: number, cy: number) {
  clearTimeout(lpTimer); lpStart = { sx, sy, cx, cy }
  lpTimer = window.setTimeout(() => {
    if (ptrs.size !== 1) return
    const cur = [...ptrs.values()][0]; if (Math.hypot(cur.x - lpStart.sx, cur.y - lpStart.sy) > 8) return
    if (['stroke', 'shape', 'pending', 'tap', 'pxmove', 'pxscale', 'pxlasso', 'pxsel', 'framedrag', 'contdrag', 'resize', 'gesture', 'marquee'].includes(mode)) return
    mode = 'ignore'; noteDrag = null; refDrag = null; contDrag = null; dragSnap = null; dragStart = []
    contextAt(lpStart.cx, lpStart.cy, true)
  }, 550)
}
ov.addEventListener('dblclick', e => {
  const rc = ov.getBoundingClientRect(), sx = e.clientX - rc.left, sy = e.clientY - rc.top
  const nd = labelHit(sx, sy)?.k === 'n' ? null : noteHitW(s2w(sx, sy).x, s2w(sx, sy).y)
  if (nd) { selectNote(nd); ui.editNote(nd.id); return }
  const lb = labelHit(sx, sy)
  if (lb?.k === 'n') { ui.editNote(lb.id); return }
  if (lb) { ui.renameOnStage(lb.k, lb.id, lb.x, lb.y + 2, Math.max(130, lb.w)); return }
  const w = s2w(sx, sy), f = hitShown(w.x, w.y)
  if (f && S.tool === 'select') focusFrame(f)
})
let wheelAcc = 0, snapT = 0
const snapDeb = () => { clearTimeout(snapT); snapT = window.setTimeout(snapZoom, 160) }
ov.addEventListener('wheel', e => {
  e.preventDefault()
  const rc = ov.getBoundingClientRect(), sx = e.clientX - rc.left, sy = e.clientY - rc.top
  if (e.ctrlKey) { zoomAt(sx, sy, cam.zoom * Math.exp(-e.deltaY * 0.01)); snapDeb(); return }
  if (e.shiftKey || e.deltaX) { cam.x += (e.shiftKey ? e.deltaY : e.deltaX) / cam.zoom; invalidate(); return }
  wheelAcc += e.deltaY
  if (Math.abs(wheelAcc) >= 50) { stepZoom(sx, sy, wheelAcc < 0 ? 1 : -1); wheelAcc = 0 }
}, { passive: false })

// colar imagem: só vale com Ctrl+V de verdade (no Linux o botão do meio também dispara "paste")
let lastPasteKey = 0
let nudgeBefore: Snap | null = null, nudgeTimer = 0, nudgeList: Frame[] = []
const atHome = () => document.body.dataset.view === 'home'
window.addEventListener('keydown', e => {
  if (atHome()) return   // na tela inicial o editor está escondido: tecla nenhuma pode mexer no desenho
  if (e.key === 'Alt' && S.hover && ['pencil','eraser','shade','fill'].includes(S.tool) && (doc.hit(S.hover.wx,S.hover.wy) || doc.hitRef(S.hover.wx,S.hover.wy))) ov.style.cursor = 'copy'
  const tg = e.target as HTMLInputElement
  const typing = tg?.tagName === 'TEXTAREA' || (tg?.tagName === 'INPUT' && !['checkbox', 'range', 'color', 'button', 'file'].includes(tg.type))
  if (typing) { if (e.key === 'Escape' || (e.key === 'Enter' && tg.tagName === 'INPUT')) tg.blur(); return }  // Enter confirma e devolve o foco: Ctrl+Z volta a desfazer o desenho
  if (tg?.tagName === 'SELECT' && !(e.ctrlKey || e.metaKey)) return
  if (tg && (tg.tagName === 'SELECT' || tg.tagName === 'INPUT') && e.key === 'Escape') tg.blur()
  if (e.code === 'Space') { S.spaceDown = true; ov.style.cursor = 'grab'; e.preventDefault(); return }
  const mod = e.ctrlKey || e.metaKey, k = mod || e.shiftKey ? e.key.toLowerCase() : translateKey(e.key.toLowerCase())
  if (mod && k === 'v') { lastPasteKey = performance.now(); return }
  if (mod && k === 's') { e.preventDefault(); void saveProject(); return }
  if (mod && k === 'o') { e.preventDefault(); $<HTMLInputElement>('projfile').click(); return }
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? doc.redo() : doc.undo(); invalidate(); return }
  if (mod && k === 'y') { e.preventDefault(); doc.redo(); invalidate(); return }
  if (S.tool === 'marquee' && pxLive()) {
    if (mod && k === 'd') { e.preventDefault(); psel = null; invalidate(); return }
    if (!mod && e.shiftKey && k === 'h') { e.preventDefault(); pxFlip('h'); return }
    if (!mod && e.shiftKey && k === 'v') { e.preventDefault(); pxFlip('v'); return }
    if (!mod && e.shiftKey && k === 'r') { e.preventDefault(); pxRotate(1); return }
    if (e.key.startsWith('Arrow')) { e.preventDefault(); const n = e.shiftKey ? 8 : 1; pxNudge(e.key === 'ArrowLeft' ? -n : e.key === 'ArrowRight' ? n : 0, e.key === 'ArrowUp' ? -n : e.key === 'ArrowDown' ? n : 0); return }
  }
  if (mod && e.shiftKey && k === 'i' && S.tool === 'marquee') { e.preventDefault(); pxInvert(); invalidate(); return }
  if (mod && k === 'a' && S.tool === 'marquee') { e.preventDefault(); pxSelectAll(); return }
  if (mod && k === 'd') { e.preventDefault(); duplicateSelection(); return }
  if (mod && k === 'a') { e.preventDefault(); selectFrames([...doc.frames.values()].filter(f => !f.hidden)); return }
  if (mod && k === 'g') { e.preventDefault(); if (e.shiftKey) { syncSel(); if (S.selCont) ungroup(S.selCont) } else { syncSel(); if (selectionKeys().length) makeGroup(); else toast('Selecione algo para agrupar.') } return }
  if (e.key === 'F2') { e.preventDefault(); ui.renameSelected(); return }
  if (pathT && e.key === 'Escape') { e.preventDefault(); pathCancel(); return }
  if (pathT && e.key === 'Enter') { e.preventDefault(); pathFinish(false); return }
  if (pathT && e.key === 'Backspace') { e.preventDefault(); if (pathT.pts.length > 1) { pathT.pts.pop(); pathT.cur = pathT.pts[pathT.pts.length - 1]; pathPreview() } else pathCancel(); return }
  if (e.key === 'Escape' && psel) { psel = null; invalidate(); return }
  if (e.key === 'Escape') { if (S.tool === 'frame' || S.tool === 'container' || S.tool === 'anim') setTool('select'); else clearSel(); return }
  if ((e.key === 'Delete' || e.key === 'Backspace') && S.tool === 'marquee' && psel) { e.preventDefault(); pxClear(); return }
  if (e.key === 'Delete' || e.key === 'Backspace') { deleteSelection(); return }
  if (e.shiftKey && (e.key === '!' || e.code === 'Digit1')) { fitAll(); return }
  if (e.shiftKey && (e.key === '@' || e.code === 'Digit2')) { if (S.sel) focusFrame(S.sel); return }
  if (mod && e.shiftKey && k === 'h') { e.preventDefault(); toggleHidden(); return }
  if (mod && e.shiftKey && k === 'l') { e.preventDefault(); toggleLock(); return }
  if (mod && (e.key === ']' || e.key === '[')) { e.preventDefault(); reorder(e.key === ']'); return }
  if (mod && k === 'c') { if (S.tool === 'marquee' && psel) { e.preventDefault(); pxCopy(false) } else if (copyFrames()) e.preventDefault(); return }
  if (mod && k === 'x') { if (S.tool === 'marquee' && psel) { e.preventDefault(); pxCopy(true) } return }
  if (!mod && e.shiftKey && k === 'h') { transformFrames('h'); return }
  if (!mod && e.shiftKey && k === 'v') { transformFrames('v'); return }
  if (!mod && e.shiftKey && k === 'r') { transformFrames('r'); return }
  if ((e.key === 'Delete' || e.key === 'Backspace') && S.tool === 'marquee' && psel) { e.preventDefault(); pxClear(); return }
  if (e.key === '?' || e.key === 'F1') { e.preventDefault(); ui.toggleHelp(); return }
  const map: Record<string, string> = { l: 'line', k: 'cube', u: 'rect', o: 'ellipse', m: 'marquee', v: 'select', b: 'pencil', e: 'eraser', g: 'fill', i: 'picker', p: 'poly', c: 'curve', r: 'gradient', h: 'hand', f: 'frame', s: 'container', a: 'anim', t: 'note' }
  if (!mod && k === 'd') { setTool('shade'); return }
  if (!mod && (k === 'w' || k === 'q')) { S.selMode = k === 'w' ? 'wand' : 'lasso'; setTool('marquee'); ui.ctxSync(); return }
  if (!mod && k === 'm') { S.selMode = 'rect'; setTool('marquee'); ui.ctxSync(); return }
  if (!mod && map[k]) { setTool(map[k]); return }
  if (k === 'x') { S.opt.mirror = !S.opt.mirror; ui.ctxSync(); toast('Espelho ' + (S.opt.mirror ? 'ligado' : 'desligado')); return }
  if (k === 'y') { S.opt.mirrorY = !S.opt.mirrorY; ui.ctxSync(); toast('Espelho vertical ' + (S.opt.mirrorY ? 'ligado' : 'desligado')); return }
  if (k === '[') { S.brush = Math.max(1, S.brush - 1); ui.ctxSync(); toast('Pincel ' + S.brush + '×' + S.brush); return }
  if (k === ']') { S.brush = Math.min(32, S.brush + 1); ui.ctxSync(); toast('Pincel ' + S.brush + '×' + S.brush); return }
  if (/^[0-9]$/.test(e.key)) { const i = e.key === '0' ? 9 : Number(e.key) - 1, pal = paletteOf(S.sel ?? S.lastSel); if (pal[i]) setColor(hex2rgba(pal[i])); return }
  if (e.key.startsWith('Arrow') && selFrames().length) {
    e.preventDefault(); const d = e.key === 'ArrowLeft' ? [-1, 0] : e.key === 'ArrowRight' ? [1, 0] : e.key === 'ArrowUp' ? [0, -1] : [0, 1]
    const list = selFrames(); if (!nudgeBefore) { nudgeBefore = snap(list, [], []); nudgeList = list }
    for (const f of list) doc.moveFrame(f, f.x + d[0], f.y + d[1])
    clearTimeout(nudgeTimer); nudgeTimer = window.setTimeout(() => { if (nudgeBefore) commitSnap(nudgeBefore, snap(nudgeList.filter(f => doc.frames.get(f.id) === f), [], [])); nudgeBefore = null }, 500) // várias setas = um passo no histórico
    invalidate()
  }
})
window.addEventListener('keyup', e => { if (e.code === 'Space') { S.spaceDown = false; ui.toolChanged(S.tool) } })
window.addEventListener('dragover', e => e.preventDefault())
window.addEventListener('drop', e => { e.preventDefault(); if (atHome()) return; const f = [...(e.dataTransfer?.files ?? [])].find(x => x.type.startsWith('image/')); if (f) void loadImage(f, f.name) })
window.addEventListener('paste', e => {
  if (atHome()) return
  
  if (performance.now() - lastPasteKey > 1500) return   // ignora colagens que não vieram do teclado (ex.: botão do meio)
  const it = [...(e.clipboardData?.items ?? [])].find(x => x.type.startsWith('image/')); const f = it?.getAsFile()
  if (f) { void loadImage(f, 'colado'); return }
  if (lastCopied === 'px' && pxClip) pxPaste(); else pasteFrames()
})

// ================================================================ sobreposição 2D (grade, seleção, nomes, alças)
let ACC = cfg.accent
const ACC_INK = '#07201a', REFC = '#ffb454', MUT = '#8d93a5'
function label(text: string, x: number, y: number, fg: string, bg: string | null, reg?: { k: 'f' | 'c' | 'r' | 'n'; id: number }, maxW = 9999) {
  octx.font = '600 12px "Geist Variable", system-ui, sans-serif'; octx.textBaseline = 'middle'
  let t = text; while (t.length > 3 && octx.measureText(t).width > maxW - 14) t = t.slice(0, -2)
  if (t !== text) t = t.trimEnd() + '…'
  const w = Math.ceil(octx.measureText(t).width) + 14, h = 20, X = Math.round(x), Y = Math.round(y - h)
  if (bg) { octx.fillStyle = bg; octx.beginPath(); octx.roundRect(X, Y, w, h, 6); octx.fill() }
  octx.fillStyle = fg; octx.fillText(t, X + 7, Y + h / 2 + 0.5)
  if (reg) labelRects.push({ k: reg.k, id: reg.id, x: X - 2, y: Y - 2, w: w + 4, h: h + 6 })
}
function handle(cx: number, cy: number) { octx.fillStyle = '#fff'; octx.strokeStyle = ACC; octx.lineWidth = 1.5; octx.beginPath(); octx.rect(Math.round(cx) - 4, Math.round(cy) - 4, 8, 8); octx.fill(); octx.stroke() }
function rectPx(o: Box) { const a = w2s(o.x, o.y); return { x: Math.round(a.x), y: Math.round(a.y), w: Math.round(o.w * cam.zoom), h: Math.round(o.h * cam.zoom) } }
function drawNote(n: Note) {
  const r = rectPx(n), on = S.selNote === n
  if (r.x > cssW || r.y > cssH || r.x + r.w < 0 || r.y + r.h < 0) return
  octx.save(); octx.shadowColor = 'rgba(0,0,0,0.35)'; octx.shadowBlur = Math.min(14, 3 + cam.zoom); octx.shadowOffsetY = 2
  octx.fillStyle = n.color; octx.beginPath(); octx.roundRect(r.x, r.y, r.w, r.h, Math.min(10, cam.zoom * 0.6)); octx.fill(); octx.restore()
  if (ui.editingNote() !== n.id) {
    const fs = Math.max(1, n.size * cam.zoom), pad = fs * 0.6
    if (fs >= 4) {
      octx.save(); octx.beginPath(); octx.rect(r.x, r.y, r.w, r.h); octx.clip()
      octx.font = `500 ${fs}px "Geist Variable", system-ui, sans-serif`; octx.textBaseline = 'top'; octx.fillStyle = n.text ? '#1b1d24' : 'rgba(27,29,36,0.45)'
      let y = r.y + pad; const maxW = r.w - pad * 2
      for (const para of (n.text || tr('Nota vazia')).split('\n')) {
        let line = ''
        for (const word of para.split(' ')) { const t = line ? line + ' ' + word : word; if (octx.measureText(t).width > maxW && line) { octx.fillText(line, r.x + pad, y); y += fs * 1.4; line = word } else line = t }
        octx.fillText(line, r.x + pad, y); y += fs * 1.4
      }
      octx.restore()
    }
  }
  if (on) { octx.strokeStyle = ACC; octx.lineWidth = 2; octx.strokeRect(r.x, r.y, r.w, r.h); for (const p of Object.values(handlePoints(n, false))) handle(p[0], p[1]) }
  label((n.text.split('\n')[0] || tr('Nota')).slice(0, 30), r.x, r.y - 4, on ? ACC : MUT, null, { k: 'n', id: n.id }, Math.max(90, r.w))
}
let tileCv: { id: number; up: number; cv: HTMLCanvasElement } | null = null
const onionCache = new Map<string, HTMLCanvasElement>()
function drawOverlay() {
  syncSel()
  const dpr = R.dpr
  octx.setTransform(dpr, 0, 0, dpr, 0, 0); octx.clearRect(0, 0, cssW, cssH)
  labelRects = []
  const z = cam.zoom, vr = R.viewRect(cam)
  if (!docked()) { let step = 16; while (step * z < 28) step *= 2   // grade de "+" no fundo, discreta
    const x0 = Math.floor(vr.minx / step) * step, y0 = Math.floor(vr.miny / step) * step
    octx.fillStyle = 'rgba(141,147,165,0.2)'
    for (let wx = x0; wx <= vr.maxx; wx += step) for (let wy = y0; wy <= vr.maxy; wy += step) { if (R.visible < 300 && (doc.hit(wx + 0.01, wy + 0.01) || doc.hitRef(wx + 0.01, wy + 0.01))) continue; const p = w2s(wx, wy), X = Math.round(p.x), Y = Math.round(p.y); octx.fillRect(X - 3, Y, 7, 1); octx.fillRect(X, Y - 3, 1, 7) } }
  for (const c of doc.conts.values()) { // contêineres
    if (c.x > vr.maxx || c.x + c.w < vr.minx || c.y > vr.maxy || c.y + c.h < vr.miny) continue
    const r = rectPx(c), on = S.selCont === c
    if (docked() && (c.anim || c.group) && !on) continue   // no computador, animação e grupo só ganham contorno quando escolhidos
    octx.strokeStyle = on ? ACC : 'rgba(141,147,165,0.55)'; octx.lineWidth = on ? 2 : 1; octx.setLineDash(on ? [] : [6, 4]); octx.strokeRect(r.x + 0.5, r.y + 0.5, r.w, r.h); octx.setLineDash([])
    label(cname(c), r.x, r.y - 4, on ? ACC_INK : '#cfd3de', on ? ACC : '#2a2c37', { k: 'c', id: c.id }, Math.max(80, r.w))
    if (on) for (const p of Object.values(handlePoints(c, false))) handle(p[0], p[1])
  }
  const under = S.hover ? doc.hit(S.hover.wx, S.hover.wy) : null, hf = under && R.dim?.has(under) ? null : under
  const gridFrames = new Set<Frame>(selSet); if (hf) gridFrames.add(hf)
  if (z >= 10) for (const f of gridFrames) {
    if (f.w * f.h > 40000) continue
    const a = w2s(f.x, f.y); octx.strokeStyle = 'rgba(255,255,255,0.10)'; octx.lineWidth = 1; octx.beginPath()
    for (let i = 1; i < f.w; i++) { const x = Math.round(a.x + i * z) + 0.5; octx.moveTo(x, a.y); octx.lineTo(x, a.y + f.h * z) }
    for (let j = 1; j < f.h; j++) { const y = Math.round(a.y + j * z) + 0.5; octx.moveTo(a.x, y); octx.lineTo(a.x + f.w * z, y) }
    octx.stroke()
  }
  const near = doc.query(vr.minx, vr.miny, vr.maxx, vr.maxy)   // nomes dos quadros (clicáveis)
  if (z >= 1 && near.length <= 150) for (const f of near) {
    const a = rectPx(R.dim?.get(f) ?? f), sel = selSet.has(f)
    if (sel || a.w >= 44) label(fname(f), a.x, a.y - 4, sel ? ACC : MUT, null, { k: 'f', id: f.id }, sel ? Math.max(70, a.w) : a.w)   // nome que não cabe não aparece, para não encavalar
  }
  else for (const f of selSet) { const a = rectPx(f); label(fname(f), a.x, a.y - 4, ACC, null, { k: 'f', id: f.id }, Math.max(70, a.w)) }
  for (const f of selSet) { const a = rectPx(f); octx.strokeStyle = ACC; octx.lineWidth = 2; octx.strokeRect(a.x - 1, a.y - 1, a.w + 2, a.h + 2) }
  if (selSet.size === 1 && S.sel && !(rs && rs.kind === 'f')) {
    const f = S.sel, a = rectPx(f)
    for (const p of Object.values(handlePoints(f, false))) handle(p[0], p[1])
    label(`${f.w} × ${f.h}`, a.x + a.w / 2 - 28, a.y + a.h + 30, ACC_INK, ACC)
  } else if (selSet.size > 1) {
    const a = rectPx(boundsOf([...selSet]))
    octx.strokeStyle = ACC; octx.lineWidth = 1; octx.setLineDash([5, 4]); octx.strokeRect(a.x - 4.5, a.y - 4.5, a.w + 9, a.h + 9); octx.setLineDash([])
    label(tr(`${selSet.size} quadros`), a.x + a.w / 2 - 30, a.y + a.h + 30, ACC_INK, ACC)
  }
  if (rs) { const a = rectPx(rs.n), c = rs.kind === 'r' ? REFC : ACC; octx.strokeStyle = c; octx.lineWidth = 2; octx.setLineDash([6, 4]); octx.strokeRect(a.x, a.y, a.w, a.h); octx.setLineDash([]); label(`${Math.round(rs.n.w)} × ${Math.round(rs.n.h)}`, a.x + a.w / 2 - 28, a.y + a.h + 30, ACC_INK, c) }
  if (fdrag) {
    const o = { x: Math.min(fdrag.x0, fdrag.x1), y: Math.min(fdrag.y0, fdrag.y1), w: Math.abs(fdrag.x1 - fdrag.x0), h: Math.abs(fdrag.y1 - fdrag.y0) }, a = rectPx(o)
    octx.fillStyle = accentAlpha(0.10); octx.fillRect(a.x, a.y, a.w, a.h)
    octx.strokeStyle = ACC; octx.lineWidth = 2; octx.strokeRect(a.x, a.y, a.w, a.h)
    label(`${o.w} × ${o.h}`, a.x + a.w / 2 - 28, a.y + a.h + 30, ACC_INK, ACC)
  }
  if (mq) { const a = rectPx({ x: Math.min(mq.x0, mq.x1), y: Math.min(mq.y0, mq.y1), w: Math.abs(mq.x1 - mq.x0), h: Math.abs(mq.y1 - mq.y0) }); octx.fillStyle = accentAlpha(0.08); octx.fillRect(a.x, a.y, a.w, a.h); octx.strokeStyle = ACC; octx.lineWidth = 1; octx.strokeRect(a.x + 0.5, a.y + 0.5, a.w, a.h) }
  for (const r of doc.refs) { // imagens de referência
    if (r.hidden || r.x > vr.maxx || r.x + r.w < vr.minx || r.y > vr.maxy || r.y + r.h < vr.miny) continue
    const a = rectPx(r), on = S.selRef === r
    if (on) { octx.strokeStyle = REFC; octx.lineWidth = 2; octx.setLineDash([6, 4]); octx.strokeRect(a.x, a.y, a.w, a.h); octx.setLineDash([]); if (!r.locked) for (const p of Object.values(handlePoints(r, true))) handle(p[0], p[1]) }
    label(r.name + (r.locked ? tr(' · bloqueada') : ''), a.x, a.y - 4, on ? REFC : MUT, null, { k: 'r', id: r.id }, Math.max(90, a.w))
  }
  if (S.opt.onion && S.sel && S.sel.parent !== undefined && selSet.size === 1) {
    // onion skin: os vizinhos na ordem da animação, os de antes em vermelho e os de depois em azul, mais fracos quanto mais longe
    const c = doc.conts.get(S.sel.parent), list = c ? animFrames(c) : [], i = list.indexOf(S.sel), a = rectPx(S.sel)
    const ghost = (g: Frame | undefined, tint: string, alpha: number) => {
      if (!g || g.w !== S.sel!.w || g.h !== S.sel!.h || g.w * g.h > 262144) return
      const key = `${g.id}|${R.uploadCount}|${tint}`; let cv = onionCache.get(key)
      if (!cv) {
        cv = document.createElement('canvas'); cv.width = g.w; cv.height = g.h; const x = cv.getContext('2d')!, id = new ImageData(g.w, g.h); id.data.set(g.px); x.putImageData(id, 0, 0)
        x.globalCompositeOperation = 'source-atop'; x.fillStyle = tint; x.globalAlpha = 0.55; x.fillRect(0, 0, g.w, g.h)   // tinge só onde há pixel
        if (onionCache.size > 24) onionCache.clear(); onionCache.set(key, cv)
      }
      octx.save(); octx.imageSmoothingEnabled = false; octx.globalAlpha = alpha; octx.drawImage(cv, a.x, a.y, a.w, a.h); octx.restore()
    }
    for (let d = 1; d <= S.onionN; d++) { const al = 0.38 / d; ghost(list[i - d], '#ff4d6d', al); if (S.opt.onionNext) ghost(list[i + d], '#4d8dff', al) }
  }
  if (S.opt.tile && S.sel && doc.frames.get(S.sel.id) === S.sel && S.sel.w * S.sel.h <= 262144) {   // modo tile: mostra as repetições em volta do quadro
    const f = S.sel
    if (!tileCv || tileCv.id !== f.id || tileCv.up !== R.uploadCount) { const cv = document.createElement('canvas'); cv.width = f.w; cv.height = f.h; const id = new ImageData(f.w, f.h); id.data.set(f.px); cv.getContext('2d')!.putImageData(id, 0, 0); tileCv = { id: f.id, up: R.uploadCount, cv } }
    octx.save(); octx.imageSmoothingEnabled = false; octx.globalAlpha = 0.5
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const a = rectPx({ x: f.x + dx * f.w, y: f.y + dy * f.h, w: f.w, h: f.h }); octx.drawImage(tileCv.cv, a.x, a.y, a.w, a.h) }
    octx.restore()
  }
  if (S.opt.iso) {   // grade isométrica 2:1: só guia, não vai para o desenho nem para a exportação
    const fs = new Set<Frame>(); if (S.sel && doc.frames.get(S.sel.id) === S.sel) fs.add(S.sel)
    const hv = S.hover && doc.hit(S.hover.wx, S.hover.wy); if (hv && !R.dim?.has(hv)) fs.add(hv)
    for (const f of fs) {
      const a = rectPx(f), z = cam.zoom, ch = S.isoSize / 2
      if (S.isoSize * z < 6) continue
      octx.save(); octx.beginPath(); octx.rect(a.x, a.y, a.w, a.h); octx.clip()
      octx.lineWidth = 1; octx.beginPath()
      const X = (x: number) => a.x + (x + 0.5) * z, Y = (y: number) => a.y + (y + 0.5) * z   // pelo centro dos pixels, como as linhas desenhadas
      for (let n = -Math.ceil(f.w / 2 / ch) - 1; n <= Math.ceil((f.h + f.w / 2) / ch) + 1; n++) {
        const c = n * ch   // y = x/2 + c e y = -x/2 + c: as duas famílias se cruzam nos vértices da grade
        octx.moveTo(X(-1), Y(c - 0.5)); octx.lineTo(X(f.w), Y(c + f.w / 2))
        octx.moveTo(X(-1), Y(c + 0.5)); octx.lineTo(X(f.w), Y(c - f.w / 2))
      }
      octx.strokeStyle = 'rgba(0,0,0,0.35)'; octx.lineWidth = 2; octx.stroke(); octx.strokeStyle = accentAlpha(0.9); octx.lineWidth = 1; octx.stroke(); octx.restore()   // contorno escuro: aparece no fundo claro e no escuro
    }
  }
  drawRealView()
  octx.save(); octx.lineWidth = 1; octx.strokeStyle = '#ff4d8d'
  for (const g of guides.v) { const a = w2s(g.x, g.a), b = w2s(g.x, g.b), x = Math.round(a.x) + 0.5; octx.beginPath(); octx.moveTo(x, a.y); octx.lineTo(x, b.y); octx.stroke() }
  for (const g of guides.h) { const a = w2s(g.a, g.y), b = w2s(g.b, g.y), y = Math.round(a.y) + 0.5; octx.beginPath(); octx.moveTo(a.x, y); octx.lineTo(b.x, y); octx.stroke() }
  octx.restore()
  if (psel && doc.frames.get(psel.f.id) === psel.f) {
    const a = rectPx({ x: psel.f.x + psel.x, y: psel.f.y + psel.y, w: psel.w, h: psel.h })
    octx.lineWidth = 1
    if (psel.mask && psel.w * psel.h <= 250000) {   // contorno de seleção com forma livre: só as bordas das células
      const m = psel.mask, W = psel.w, H = psel.h, z0 = cam.zoom, o = w2s(psel.f.x + psel.x, psel.f.y + psel.y)
      const path = new Path2D(), on = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x] === 1
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) {
        const X = Math.round(o.x + x * z0) + 0.5, Y = Math.round(o.y + y * z0) + 0.5, X2 = Math.round(o.x + (x + 1) * z0) + 0.5, Y2 = Math.round(o.y + (y + 1) * z0) + 0.5
        if (!on(x, y - 1)) { path.moveTo(X, Y); path.lineTo(X2, Y) }
        if (!on(x, y + 1)) { path.moveTo(X, Y2); path.lineTo(X2, Y2) }
        if (!on(x - 1, y)) { path.moveTo(X, Y); path.lineTo(X, Y2) }
        if (!on(x + 1, y)) { path.moveTo(X2, Y); path.lineTo(X2, Y2) }
      }
      octx.setLineDash([4, 3]); octx.strokeStyle = '#000'; octx.stroke(path); octx.lineDashOffset = 3.5; octx.strokeStyle = '#fff'; octx.stroke(path); octx.setLineDash([]); octx.lineDashOffset = 0
    } else { octx.setLineDash([5, 4]); octx.strokeStyle = '#000'; octx.strokeRect(a.x + 0.5, a.y + 0.5, a.w, a.h); octx.lineDashOffset = 4.5; octx.strokeStyle = '#fff'; octx.strokeRect(a.x + 0.5, a.y + 0.5, a.w, a.h); octx.setLineDash([]); octx.lineDashOffset = 0 }
    label(`${psel.w} × ${psel.h}`, a.x, a.y + a.h + 24, ACC_INK, ACC)
    if (S.tool === 'marquee') for (const h of pxHandles(psel)) { octx.fillStyle = '#fff'; octx.strokeStyle = '#000'; octx.lineWidth = 1; octx.fillRect(Math.round(h.x) - 4, Math.round(h.y) - 4, 8, 8); octx.strokeRect(Math.round(h.x) - 3.5, Math.round(h.y) - 3.5, 7, 7) }
  }
  if (mode === 'pxlasso' && S.sel && lassoPts.length > 1) {   // laço em andamento
    octx.beginPath(); lassoPts.forEach((q, i) => { const a = w2s(S.sel!.x + q.x, S.sel!.y + q.y); i ? octx.lineTo(a.x, a.y) : octx.moveTo(a.x, a.y) })
    octx.lineWidth = 1.5; octx.setLineDash([5, 4]); octx.strokeStyle = '#000'; octx.stroke(); octx.lineDashOffset = 4.5; octx.strokeStyle = '#fff'; octx.stroke(); octx.setLineDash([]); octx.lineDashOffset = 0
  }
  for (const n of doc.notes) drawNote(n)
  if (S.hover && hf && ['pencil', 'eraser', 'line', 'rect', 'ellipse', 'poly', 'curve'].includes(S.tool) && !S.spaceDown) {
    const p = localPx(hf, S.hover.wx, S.hover.wy), half = Math.floor((S.brush - 1) / 2), a = w2s(hf.x + p.x - half, hf.y + p.y - half)
    octx.strokeStyle = '#fff'; octx.lineWidth = 1; octx.strokeRect(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5, S.brush * z - 1, S.brush * z - 1)
    if (S.tool === 'pencil') { octx.fillStyle = `rgba(${S.color[0]},${S.color[1]},${S.color[2]},${cfg.preview / 100})`; octx.fillRect(a.x, a.y, S.brush * z, S.brush * z) }
  }
}

// ================================================================ ferramentas, cor e interface (ui.ts)
function toast(msg: string) { ui.toast(msg) }
const ALT_PICK = new Set(['pencil', 'eraser', 'fill', 'line', 'rect', 'ellipse', 'gradient', 'poly', 'curve', 'cube'])
let coordTxt = ''
/** Mostra a posição do pixel sob o cursor no quadro (como no Aseprite). */
function showCoord(wx: number, wy: number) {
  const g = doc.hit(wx, wy), f = g && !R.dim?.has(g) ? g : null, p = f ? localPx(f, wx, wy) : null, t = p ? `${p.x}, ${p.y}` : ''
  if (t === coordTxt) return
  coordTxt = t; const el = document.getElementById('zcoord')!; el.textContent = t; el.hidden = !t
}
let rvKey = ''
/** Prévia em tamanho real (1× e 2×) do quadro selecionado, num cantinho da tela. */
function drawRealView() {
  const box = document.getElementById('realview')!, f = S.opt.real && S.sel && doc.frames.get(S.sel.id) === S.sel ? S.sel : null
  box.hidden = !f; if (!f) { rvKey = ''; return }
  const key = `${f.id}|${f.w}|${f.h}|${R.uploadCount}|${doc.version}`; if (key === rvKey) return; rvKey = key
  const big = f.w > 256 || f.h > 256, src = document.createElement('canvas'); src.width = f.w; src.height = f.h
  const id = new ImageData(f.w, f.h); id.data.set(composedPx(f, true)); src.getContext('2d')!.putImageData(id, 0, 0)
  for (const [cid, k] of [['rv1', 1], ['rv2', 2]] as const) {   // quadro grande: metade, para caber
    const cv = document.getElementById(cid) as HTMLCanvasElement, s = big ? k / 2 : k
    cv.width = Math.round(f.w * s); cv.height = Math.round(f.h * s); const g = cv.getContext('2d')!; g.imageSmoothingEnabled = false; g.drawImage(src, 0, 0, cv.width, cv.height)
  }
}
function setColor(c: number[]) { S.color = c; ui.colorChanged() }
function setTool(t: string) { if (pathT && t !== S.tool) pathFinish(false); if (t !== 'marquee' && t !== 'gradient') psel = null; S.tool = t; ui.toolChanged(t) }

// ================================================================ estresse e medição
const rnd = (() => { let s = 123456789; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) })()
function spawn(n: number) {
  const t0 = performance.now()
  doc.clearFrames(); clearSel()
  const cols = Math.ceil(Math.sqrt(n)), step = 20
  const touched = new Set<string>()
  for (let i = 0; i < n; i++) {
    const f = doc.addFrame((i % cols) * step, Math.floor(i / cols) * step, 16, 16)
    const a = hex2rgba(PALETTE[1 + Math.floor(rnd() * 14)]), b = hex2rgba(PALETTE[1 + Math.floor(rnd() * 14)])
    for (let y = 1; y < 15; y++) for (let x = 1; x < 8; x++) {
      const r = rnd(); if (r < 0.45) continue
      const c = r < 0.75 ? a : b, o = (y * 16 + x) * 4, o2 = (y * 16 + 15 - x) * 4
      f.px.set(c, o); f.px.set(c, o2)
    }
    touched.add(f.cls + ':' + f.page)
  }
  for (const k of touched) { const [c, p] = k.split(':').map(Number); R.uploadPage(doc, c as 16, p, doc.pages[c as 16][p].used) }
  fitAll(false); invalidate()
  toast(`${n.toLocaleString(locale())} quadros criados em ${Math.round(performance.now() - t0)} ms`)
}
function pct(a: number[], p: number) { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] ?? 0 }
async function runBench(seconds = 10) {
  if (benchOn) return
  if (!doc.frames.size) spawn(5000)
  const b = doc.bounds()!, saved = { ...cam }, N = doc.frames.size
  const zFit = Math.min(cssW / b.w, cssH / b.h) * 0.9
  continuous = true; benchOn = true; benchDt.length = 0; benchCost.length = 0; anim = null
  const t0 = performance.now(); let visSum = 0, visN = 0
  await new Promise<void>(res => {
    const step = () => {
      const u = (performance.now() - t0) / (seconds * 1000)
      if (u >= 1) return res()
      const zoomK = (1 - Math.cos(u * Math.PI * 4)) / 2
      cam.zoom = Math.exp(Math.log(zFit) + (Math.log(16) - Math.log(zFit)) * zoomK)
      cam.x = b.x + b.w / 2 + b.w * 0.33 * Math.sin(u * Math.PI * 2.6)
      cam.y = b.y + b.h / 2 + b.h * 0.33 * Math.cos(u * Math.PI * 2.0)
      visSum += R.visible; visN++
      invalidate(); requestAnimationFrame(step)
    }
    step()
  })
  benchOn = false; continuous = false
  const costs = benchCost.slice(2), dts = benchDt.slice(2), avg = dts.reduce((a, c) => a + c, 0) / Math.max(1, dts.length)
  const result = {
    quando: new Date().toISOString(), quadros: N, segundos: seconds, amostras: dts.length,
    fps_medio: +(1000 / avg).toFixed(1), ms_medio: +avg.toFixed(2), ms_p50: +pct(dts, 50).toFixed(2), ms_p95: +pct(dts, 95).toFixed(2), ms_p99: +pct(dts, 99).toFixed(2), ms_max: +Math.max(...dts).toFixed(1),
    quadros_acima_de_20ms: dts.filter(d => d > 20).length, quadros_acima_de_33ms: dts.filter(d => d > 33).length,
    custo_ms_medio: +(costs.reduce((a, c) => a + c, 0) / Math.max(1, costs.length)).toFixed(2), custo_ms_p95: +pct(costs, 95).toFixed(2), custo_ms_p99: +pct(costs, 99).toFixed(2), custo_ms_max: +Math.max(...costs).toFixed(1),
    capacidade_fps: +(1000 / (costs.reduce((a, c) => a + c, 0) / Math.max(1, costs.length))).toFixed(0),
    visiveis_medio: Math.round(visSum / Math.max(1, visN)), chamadas_de_desenho: R.drawCalls, cpu_ms_por_render: +cpuMs.toFixed(2),
    dpr: R.dpr, tela: `${cssW}x${cssH}`, gpu: R.rendererName, ua: navigator.userAgent
  }
  cam = saved; invalidate(); ui.syncZoom()
  $('benchout').innerHTML = `<b>${result.fps_medio} fps</b> na tela · custo por quadro: médio ${result.custo_ms_medio} ms, p95 ${result.custo_ms_p95} ms, pior ${result.custo_ms_max} ms (cabe ${result.capacidade_fps} fps) · ${result.quadros_acima_de_20ms} quadros acima de 20 ms · ${N.toLocaleString(locale())} quadros`
  try { navigator.sendBeacon('/__bench', JSON.stringify(result)) } catch { /* sem servidor */ }
  ;(window as any).__benchResult = result
  return result
}
const perfInfo = () => ({ fps: renderTimes.length > 1 ? renderTimes.length : 0, idle: !dirty && !continuous && renderTimes.length <= 1, cpuMs, visible: R.visible, calls: R.drawCalls, gpu: R.rendererName, zoom: cam.zoom })

// ================================================================ início
initDropdowns()
let strip: ReturnType<typeof initStrip> | undefined
const ui = initUI({
  doc, S, selSet, store, hex2rgba, hexOf, PALETTE,
  core: {
    syncStrip: () => strip?.sync(), invalidate, touch, syncSel, selFrames, selectFrame, selectFrames, selectRef, selectCont, clearSel, selectNote, snap, commitSnap, change,
    adjustColors, invertColors, outlineAuto, colorRamp, fname, cname, flyTo, focusFrame, fitRect, fitAll, stepZoom, snapZoom, getCam: () => cam, stageSize: () => ({ w: cssW, h: cssH }),
    placeFrame, setLastPreset: (w: number, h: number) => { lastPreset = { w, h } }, deleteSelection, duplicateSelection, trimFrames, outlineInner, groupSelection, makeGroup, fitGroups, ungroup, fitContainer, reshapeFrame,
    openTimeline: (k: Cont) => timeline.open(k), setTag, tagAdd, layerSetProp, importSheet, layerAdd, layerDup, layerDel, layerMove, layerToggle, layerRename, layerSetActive, loadImage, demoImage, removeRef, traceFit, pixelateRef, pinRef,
    openContext, uploadCount: () => R.uploadCount, frameColors, recolorFrames, recolorBegin, recolorEnd, alignFrames, distributeFrames, layersState, layerOpacityLive, layerCommit, layerMergeDown, layerReorder, importAseprite, sliceSheet, importPaletteFile, extractPalette, extractFramePalette, newAnimation, setAnimOrder, setAnim, exportGodot, importProjectFile, newWorkspace: () => void createWorkspace(), goHome, renameWs, exportPng, exportAs, animFrames, exportGif, exportAseAnim, animAddFrame, animSame, saveProject, openProject, copyPng, exportScale, removeNote, NOTE_COLORS, setTool, setColor, toast, paletteById, paletteOf, boundsOf, spawn, runBench, perfInfo, w2s, hit: () => labelRects
  }
})

// ================================================================ espaços de trabalho (tela inicial), salvamento e colaboração
const noAuto = /[?&](auto|fresh)=/.test(location.search)   // modo de teste: abre direto o editor, sem salvar
let wsMeta: W.WsMeta | null = null, saving = false, lastSaveKey = ''
const setView = (v: 'home' | 'editor') => { document.body.dataset.view = v; $('home').hidden = v !== 'home'; if (v === 'editor') requestAnimationFrame(() => { resize(); invalidate() }) }
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

function buildThumb(): string | undefined {
  const b = doc.bounds(); if (!b) return undefined
  const tw = 320, th = 200, k = Math.min(tw / b.w, th / b.h) * 0.9, cv = document.createElement('canvas'); cv.width = tw; cv.height = th
  const g = cv.getContext('2d')!; g.imageSmoothingEnabled = false
  const ox = (tw - b.w * k) / 2 - b.x * k, oy = (th - b.h * k) / 2 - b.y * k
  const list = [...doc.frames.values()].filter(f => !f.hidden)
  for (const f of list) {
    g.fillStyle = f.bg ?? '#2a2c37'; g.fillRect(ox + f.x * k, oy + f.y * k, f.w * k, f.h * k)
    if (list.length > 300 || f.w * f.h > 262144) continue
    const t = document.createElement('canvas'); t.width = f.w; t.height = f.h; const id = new ImageData(f.w, f.h); id.data.set(f.px); t.getContext('2d')!.putImageData(id, 0, 0)
    g.drawImage(t, ox + f.x * k, oy + f.y * k, f.w * k, f.h * k)
  }
  return cv.toDataURL('image/png')
}
async function autosave(force = false) {
  if (noAuto || saving || !wsMeta) return
  const key = doc.version + ':' + R.uploadCount + ':' + doc.frames.size
  if (!force && key === lastSaveKey) return
  if (!force && mode !== 'none' && mode !== 'ignore') return
  saving = true; lastSaveKey = key
  try {
    const blob = await serializeProject(doc, { mine: S.mine, defaultPal: S.defaultPal })
    wsMeta = { ...wsMeta, updated: Date.now(), frames: doc.frames.size, thumb: buildThumb() }
    await W.putWs(wsMeta, blob); ui.saved(new Date())
  } catch { /* sem armazenamento */ }
  saving = false
}
setInterval(() => void autosave(), 2000)
window.addEventListener('pagehide', () => void autosave(true))
/** Onde a pessoa estava no espaço (tela e quadro escolhido), para reabrir no mesmo lugar. */
function saveView() {
  if (noAuto || !wsMeta || atHome()) return
  store.set('kixel-view-' + wsMeta.id, JSON.stringify([cam.x, cam.y, cam.zoom, S.sel?.id ?? null]))
}
function restoreView(id: string) {
  try {
    const [x, y, zoom, sel] = JSON.parse(store.get('kixel-view-' + id) || 'null') ?? []
    if (!(zoom > 0)) return
    const f = sel === null ? undefined : doc.frames.get(sel); if (f) selectFrame(f)
    anim = null; cam = { x, y, zoom: clampZoom(zoom) }; invalidate()
  } catch { /* sem posição guardada */ }
}
setInterval(saveView, 2000)
window.addEventListener('pagehide', saveView)
async function leaveCurrent() { if (!wsMeta) return; saveView(); while (saving) await sleep(40); await autosave(true); while (saving) await sleep(40); void 0 }

function makeStarterWorkspace() { makeStarter(); frameStarter() }
async function enterWorkspace(id: string) {
  const meta = await W.getMeta(id)
  if (!meta) { toast('Espaço de trabalho não encontrado.'); location.hash = '#/'; return }
  await leaveCurrent()
  resetDoc(); doc.clearHistory()
  const blob = await W.getBlob(id)
  wsMeta = meta; lastSaveKey = ''
  setView('editor'); resize()
  if (blob) { await openProject(blob, true); restoreView(id); lastSaveKey = doc.version + ':' + R.uploadCount + ':' + doc.frames.size } else makeStarterWorkspace()
  ui.setWsName(meta.name); invalidate()
}
async function showHome() {
  await leaveCurrent(); wsMeta = null; setView('home')
  const old = await W.legacyAutosave().catch(() => undefined)   // projeto salvo antes da tela inicial existir
  if (old && !(await W.listWs()).length) { const now = Date.now(); await W.putWs({ id: W.newId(), name: tr('Projeto recuperado'), created: now, updated: now, frames: 0 }, old); await W.dropLegacy() }
  await home.refresh()
}
async function createWorkspace() {
  const list = await W.listWs(), now = Date.now(), id = W.newId()
  let n = 1; const names = new Set(list.map(m => m.name)); let name = tr('Sem título'); while (names.has(name)) name = `${tr('Sem título')} ${++n}`
  await W.putWs({ id, name, created: now, updated: now, frames: 0 }); location.hash = '#/w/' + id
}
function goHome() { location.hash = '#/' }
function renameWs(name: string) {
  name = name.trim() || tr('Sem título'); ui.setWsName(name)
  if (wsMeta) { wsMeta = { ...wsMeta, name }; void W.putMeta(wsMeta) }
}
/** O app de computador chama isto ao abrir um .kixel com duplo clique. */
;(window as any).kixelOpenFile = (f: File) => importProjectFile(f)
async function importProjectFile(f: File) {
  let n = 0
  try { n = (await parseProject(f)).frames.length } catch (e) { toast('Não consegui abrir: ' + (e as Error).message); return }
  const now = Date.now(), id = W.newId()
  await W.putWs({ id, name: f.name.replace(/\.[^.]+$/, ''), created: now, updated: now, frames: n }, f); location.hash = '#/w/' + id
}
const players = initPlayers({ gif: (k: Cont) => exportGif(k, k.fps ?? 8, $<HTMLSelectElement>('gifscale').value, $<HTMLInputElement>('gifbg').checked), doc, stage: $('stage'), animFrames: playFrames, effLoop, tagOf, setTag, setLoop, openTimeline: (k: Cont) => timeline.open(k), cname, w2s, stageSize: () => ({ w: cssW, h: cssH }), zoom: () => cam.zoom, uploads: () => R.uploadCount, touch, hex2rgba, reorder: setAnimOrder, pick: f => selectFrame(f), setDur: (f, ms) => change([f], [], [], () => { f.dur = ms }) })
const timeline = initTimeline({
  doc, cname, animFrames, tagOf, setTag, tagAdd, tagEdit, tagDelete, setLoop, effLoop, reorder: setAnimOrder, pick: (f: Frame) => selectFrame(f), uploads: () => R.uploadCount, setDur: (ids: number[], ms: number | undefined) => { const fr = ids.map(id => doc.frames.get(id)).filter((f): f is Frame => !!f); change(fr, [], [], () => { for (const f of fr) f.dur = ms }) }, undo: () => { doc.undo(); invalidate() }, redo: () => { doc.redo(); invalidate() }, toast,
})
const home = initHome({
  list: W.listWs, open: id => { location.hash = '#/w/' + id }, create: () => void createWorkspace(),
  rename: async (id, name) => { const m = await W.getMeta(id); if (m) { await W.putMeta({ ...m, name }); await home.refresh() } },
  duplicate: async id => { const m = await W.getMeta(id), b = await W.getBlob(id); if (!m) return; const now = Date.now(); await W.putWs({ ...m, id: W.newId(), name: m.name + ' (cópia)', created: now, updated: now }, b); await home.refresh() },
  remove: async id => { await W.delWs(id); await home.refresh() },
  download: async id => { const m = await W.getMeta(id), b = await W.getBlob(id); if (m && b) download(b, `${m.name.replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().replace(/\s+/g, '-') || 'projeto'}.kixel`); else toast('Esse espaço ainda não tem nada salvo.') },
  importFile: f => void importProjectFile(f),
  menu: (x, y, items) => ui.showMenu(x, y, items)
})
let stripSel: number | undefined
strip = initStrip({
  current: () => {
    const sel = S.sel && doc.frames.get(S.sel.id) === S.sel ? S.sel : null, id = sel?.parent ?? S.selCont?.id
    const k = id === undefined ? undefined : doc.conts.get(id)
    if (!k || k.group) return null
    // ao escolher um quadro de outra animação, ela passa a ser a ativa (trocar a tag em outro lugar não é desfeito)
    const t = tagOf(k), fresh = sel?.id !== stripSel; stripSel = sel?.id
    if (fresh && t && sel && !t.ids.includes(sel.id)) { const other = k.tags!.find(x => x.ids.includes(sel.id)); if (other) k.tag = other.id }
    const frames = playFrames(k)
    return frames.length ? { k, frames, sel } : null
  },
  playList: k => loopOrder(playFrames(k), effLoop(k)), pixels: f => composedPx(f, true), uploads: () => R.uploadCount,
  pick: f => { goSibling(f); ui.panels(true) }, add: k => { animAddFrame(k); ui.panels(true) },
  reorder: (k, ids) => {
    // com tags, só os quadros da animação ativa trocam de lugar entre si
    const moved = new Set(ids); let n = 0
    setAnimOrder(k, animFrames(k).map(f => (moved.has(f.id) ? ids[n++] : f.id))); ui.panels(true)
  },
  setFps: (k, v) => { k.fps = v; touch(); ui.panels(true) }, openTags: k => timeline.open(k),
  anims: () => [...doc.conts.values()].filter(k => !k.group && (k.anim || k === S.selCont || k.id === S.sel?.parent)).flatMap(k => {
    const all = animFrames(k)
    if (!k.tags?.length) return all.length ? [{ k, frames: all, name: cname(k), on: true, pick: () => goSibling(all[0]) }] : []
    return k.tags.map(t => { const frames = all.filter(f => t.ids.includes(f.id)); return { k, frames, name: t.name, on: k.tag === t.id, pick: () => { setTag(k, t.id); goSibling(frames[0]) } } }).filter(a => a.frames.length)
  }),
  shown: () => (S.sel && doc.frames.get(S.sel.id) === S.sel ? S.sel : null),
  newAnim: () => { newAnimation(); ui.panels(true) },
  loop: k => effLoop(k), setLoop: (k, m) => { setLoop(k, m); ui.panels(true) },
  onion: () => !!S.opt.onion, toggleOnion: () => { $('onionrow').click(); invalidate() },
  dup: (k, f) => {
    const ids = animFrames(k).map(g => g.id), t = tagOf(k)
    selectFrame(f); duplicateSelection()
    const g = S.sel; if (!g || g === f) return
    ids.splice(ids.indexOf(f.id) + 1, 0, g.id); setAnimOrder(k, ids)
    if (t) tagEdit(k, t.id, x => ({ ...x, ids: [...x.ids, g.id] }))
    fitContainer(k); selectFrame(g); ui.panels(true)
  },
  del: (k, f) => {
    const list = playFrames(k), i = list.indexOf(f), next = list[i + 1] ?? list[i - 1]
    selectFrame(f); deleteSelection(); if (next) selectFrame(next); ui.panels(true)
  }
})
onCfg(() => { ACC = cfg.accent; invalidate(); strip?.sync() })
applyCfg()
initDock({
  showMenu: (x, y, items, anchor) => ui.showMenu(x, y, items as any, anchor), refresh: () => { ui.panels(true); resize(); invalidate() },
  color: () => hexOf(S.color), setColor: h => setColor(hex2rgba(h)), newFrame: () => setTool('frame'), newGroup: () => void makeGroup([]), refImage: () => $('reffile').click()
})
async function route() {
  const w = location.hash.match(/^#\/w\/([\w]+)/)
  if (w) await enterWorkspace(w[1]); else await showHome()
}
onLang(() => { invalidate(); ui.panels(true); if (document.body.dataset.view === 'home') void home.refresh() })
if (noAuto) setView('editor'); else { window.addEventListener('hashchange', () => void route()); void route() }
resize()
void document.fonts.load('600 12px "Geist Variable"').then(() => invalidate())
function makeStarter() {
  if (/[?&]fresh=1/.test(location.search)) return testStarter()
  starterExtras()
  // o broto: mascote de exemplo, com as animações "Parado" e "Pulo" e cinco camadas
  const made = brotoFrames().map((layers, i) => {
    const f = newFrame(i * 33, 0, 32, 32, false, `broto_${i + 1}`)
    f.layers = layers.map((l, n) => {
      const px = new Uint8Array(32 * 32 * 4)
      for (const [x, y, c] of l.dots) { px.set(hex2rgba(c), (y * 32 + x) * 4); f.px.set(hex2rgba(c), (y * 32 + x) * 4) }
      return { id: n + 1, name: tr(l.name), vis: true, lock: l.name === 'Contorno', px }
    })
    f.activeLayer = f.layers.length; R.upload(doc, f); return f
  })
  made.forEach((f, i) => { if (i > 1) f.dur = [125, 250, 125, 188][i - 2] })
  selectFrames(made); const k = groupSelection('broto')
  if (k) {
    k.anim = true; k.collapsed = true; k.fps = 8
    k.tags = [{ id: 1, name: tr('Parado'), ids: made.slice(0, 2).map(f => f.id) }, { id: 2, name: tr('Pulo'), ids: made.slice(2).map(f => f.id), loop: 'pingpong' }]
    k.tag = 2
  }
  selectFrame(made[2]); doc.clearHistory(); $('toast').classList.remove('show')
  if (!S.recent.length) {   // só preenche as cores recentes de quem ainda não tem nenhuma
    S.recent = ['#ef7d57', '#38b764', '#1a1c2c', '#a7f070', '#257179', '#f4f4f4', '#ffcd75', '#41a6f6']
    store.set('kixel-recent', JSON.stringify(S.recent)); ui.recentChanged()
  }
}
/** O que acompanha o broto num espaço novo: moeda, coração, pedra, esboço e nota, abaixo da área de trabalho. */
function starterExtras() {
  const art = (name: string, x: number, rows: string[], colors: Record<string, string>) => {
    const f = newFrame(x, 88, 8, 8, false, name)
    rows.forEach((row, y) => [...row].forEach((ch, i) => { if (colors[ch]) f.px.set(hex2rgba(colors[ch]), (y * 8 + i) * 4) }))
    R.upload(doc, f); return f
  }
  const ink = '#1a1c2c'
  art(tr('pedra'), 80, ['........', '........', '..kkk...', '.kllgkk.', 'klgggggk', 'kgggggdk', 'kggdddgk', '.kkkkkk.'], { k: ink, l: '#94b0c2', g: '#566c86', d: '#333c57' })
  art(tr('coração'), 64, ['........', '.kk..kk.', 'krwkkrrk', 'krrrrrrk', 'krrrrrrk', '.krrrrk.', '..krrk..', '...kk...'], { k: ink, r: '#b13e53', w: '#f4f4f4' })
  const gold = { k: ink, y: '#ffcd75', o: '#ef7d57' }
  const turns = [   // a moeda girando
    ['..kkkk..', '.kyyyyk.', 'kyyooyyk', 'kyoyyoyk', 'kyoyyoyk', 'kyyooyyk', '.kyyyyk.', '..kkkk..'],
    ['...kk...', '..kyyk..', '.kyooyk.', '.kyoyyk.', '.kyoyyk.', '.kyooyk.', '..kyyk..', '...kk...'],
    ['...kk...', '...yo...', '...yo...', '...yo...', '...yo...', '...yo...', '...yo...', '...kk...'],
    ['...kk...', '..kyyk..', '.kyooyk.', '.kyyoyk.', '.kyyoyk.', '.kyooyk.', '..kyyk..', '...kk...']]
  selectFrames(turns.map((rows, i) => art(`${tr('moeda')}_${i + 1}`, i * 12, rows, gold)))
  const coin = groupSelection(tr('moeda'))
  if (coin) { coin.collapsed = true; coin.fps = 8 }   // sem prévia ligada: a lista de animações fica só com as do sprite aberto
  doc.addRef(sketch(), 'esboco.png', 0, 108, 40, 34)
  doc.addNote(48, 108, tr('Ideias de cor'), NOTE_COLORS[0], undefined, 32, 18)
}
/** Esboço de exemplo (arte própria), desenhado na hora para servir de referência. */
function sketch() {
  const cv = document.createElement('canvas'); cv.width = 200; cv.height = 170
  const x = cv.getContext('2d')!
  const path = (d: string, fill: string | null, line: string, w: number) => {
    const p = new Path2D(d); if (fill) { x.fillStyle = fill; x.fill(p) }
    x.strokeStyle = line; x.lineWidth = w; x.lineCap = 'round'; x.stroke(p)
  }
  path('M30 130c-8-45 22-86 70-86s78 41 70 86c-2 14-24 20-70 20s-68-6-70-20z', '#86c98f', '#2f4a3a', 3)
  path('M100 44c0-12 3-18 8-24m-6 12c10-16 30-16 36-10-8 12-24 16-36 10zm-6 4c-8-12-24-13-30-8 6 10 20 13 30 8z', '#b7dd7a', '#2f4a3a', 3)
  for (const cx of [78, 122]) { x.fillStyle = '#22303a'; x.beginPath(); x.ellipse(cx, 95, 7, 11, 0, 0, Math.PI * 2); x.fill() }
  path('M88 116q12 11 24 0', null, '#22303a', 3)
  path('M52 112h14M134 112h14', null, '#e0806a', 6)
  path('M46 80q8-22 34-28', null, '#eef7e8', 7)
  return cv
}
/** Nos testes automáticos (?fresh=1) o exemplo é um quadrinho perto da origem, que não atrapalha as medidas. */
function testStarter() {
  const f = newFrame(-8, -8, 16, 16, false); selectFrame(f)
  const rows = ['................', '.....bbbbbb.....', '....bffffffb....', '...bffeffeffb...', '...bffeffeffb...', '...bffffffffb...', '...bfrrffrrfb...', '....bfrrrrfb....', '.....bbbbbb.....']
  const cmap: Record<string, string> = { b: PALETTE[0], f: PALETTE[4], e: PALETTE[0], r: PALETTE[2] }
  rows.forEach((row, y) => [...row].forEach((ch, x) => { const c = cmap[ch]; if (c) f.px.set(hex2rgba(c), ((y + 3) * 16 + x) * 4) }))
  R.upload(doc, f); doc.clearHistory()
}
/** Deixa o quadro de exemplo grande no meio da tela. */
function frameStarter() {
  const f = S.sel; if (!f) return
  if (f.w !== 32) { cam = { x: 0, y: 0, zoom: Math.max(1, Math.floor(Math.min(cssW, cssH) / 24)) }; return }
  // no computador, a área livre é a janela menos a barra de cima e a linha do tempo
  const free = matchMedia('(min-width:901px)').matches ? innerHeight - 234 : Math.min(cssW, cssH), zoom = Math.max(1, Math.floor(free * .78 / f.h))
  cam = { x: f.x + f.w / 2, y: f.y + f.h / 2 + 32 / zoom, zoom }
}
makeStarter()
if (location.protocol === 'app:') $('savestat').textContent = 'salvo neste computador'   // app de computador (desktop/)
setTool('pencil'); ui.init(); initI18n()
frameStarter()
;(window as any).__app = { get psel() { return psel }, R, doc, get cam() { return cam }, spawn, fitAll, newFrame, setTool, demoImage, selSet, S, ui, createContainer, groupSelection, reshapeFrame, layerAdd, selectFrame, selectFrames, selectRef, selectNote, selectCont, loadImage, addImage, runBench }
;(window as any).__runBench = runBench
requestAnimationFrame(tick)
{
  const q = new URLSearchParams(location.search), n = Number(q.get('auto'))
  // medir desempenho é ferramenta de desenvolvimento: só aparece com ?perf na URL
  if (!q.has('perf') && !n) $('perf').hidden = true
  if (n > 0) { spawn(n); setTimeout(async () => { await runBench(Number(q.get('s')) || 10); document.title = 'bench-pronto' }, 1500) }
  else if (matchMedia('(pointer:coarse)').matches) toast('2 dedos movem e dão zoom · toque com 2 dedos desfaz')
}
