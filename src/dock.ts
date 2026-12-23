// Docas (só no computador): cada parte do editor é um painel que vai para qualquer lado, vira aba de outro
// ou fica solto. As três barras da tela (ferramentas, opções e zoom) também se movem. O arranjo fica salvo.
// No celular os elementos voltam para os lugares originais do HTML.
import { icon } from './icons'
import { topBar, panelExtras } from './desk'
import { cfg, setStrip, setFloat, onCfg } from './settings'

type Zone = 'left' | 'right' | 'top' | 'bottom'
type Group = { tabs: string[]; on: string; s: number; min?: boolean }
type GBox = HTMLElement & { gr: Group }
type Float = Group & { x: number; y: number; w: number; h: number }
type BarPos = { x: number; y: number; v: boolean }
type Layout = { v: 2; zones: Record<Zone, Group[]>; float: Float[]; closed: string[]; size: Record<Zone, number>; off: Record<Zone, boolean>; bars: Record<string, BarPos> }

const ZONES: Zone[] = ['left', 'right', 'top', 'bottom']
/** Painel: título e os elementos do HTML que vão para dentro dele. */
const PANELS: Record<string, { title: string; nodes: string[] }> = {
  objetos: { title: 'Objetos', nodes: ['#left .lhead', '#tree'] },
  cor: { title: 'Cor', nodes: ['#s-color'] },
  usadas: { title: 'No quadro', nodes: ['#s-sel'] },
  camadas: { title: 'Camadas', nodes: ['#s-layers'] },
  quadro: { title: 'Quadro', nodes: ['#presets', '#s-none', '#s-frame', '#s-bg', '#s-align', '#s-adjust', '#s-cont', '#s-note', '#s-ref', '#s-refadd'] },
  animacao: { title: 'Animação', nodes: ['#s-anim'] },
  exportar: { title: 'Exportar', nodes: ['#s-animexp', '#s-export', '#s-expempty', '#perf'] },
  tempo: { title: 'Linha do tempo', nodes: ['#strip'] },
  previa: { title: 'Prévia', nodes: ['#fprev'] }
}
const BARS: Record<string, { title: string; vertical: boolean }> = { tools: { title: 'Ferramentas', vertical: true } }
/** Painéis que ficam fechados até serem pedidos e abrem flutuando. */
const ON_DEMAND = ['quadro', 'animacao', 'exportar']

const g = (tabs: string[], s = 1): Group => ({ tabs, on: tabs[0], s })
const DEFAULT = (): Layout => ({
  v: 2,
  zones: { left: [g(['objetos'])], right: [g(['cor'], 0), g(['usadas'], 0), g(['camadas'])], top: [], bottom: [g(['tempo'])] },
  float: [{ ...g(['previa']), x: -304, y: 56, w: 148, h: 0 }],
  closed: [...ON_DEMAND], size: { left: 216, right: 292, top: 200, bottom: 190 }, off: { left: false, right: false, top: false, bottom: false }, bars: {}
})

/** Lê o arranjo salvo, descartando o que não existe mais e devolvendo ao padrão o que sumiu. */
function load(): Layout {
  const d = DEFAULT()
  try {
    const l = JSON.parse(localStorage.getItem('kixel-docks2') || 'null') as Layout | null
    if (!l || l.v !== 2) return d
    const seen = new Set<string>()
    const clean = <T extends Group>(list: T[]) => list.filter(x => { x.tabs = x.tabs.filter(t => PANELS[t] && !seen.has(t) && !!seen.add(t)); if (!x.tabs.includes(x.on)) x.on = x.tabs[0]; return x.tabs.length })
    for (const z of ZONES) l.zones[z] = clean(l.zones[z] ?? [])
    l.float = clean(l.float ?? [])
    l.closed = (l.closed ?? []).filter(t => PANELS[t] && !seen.has(t) && !!seen.add(t))
    for (const id of Object.keys(PANELS)) if (!seen.has(id)) l.closed.push(id)
    l.size = { ...d.size, ...l.size }; l.off = { ...d.off, ...l.off }; l.bars = l.bars ?? {}
    return l
  } catch { return d }
}

export type DockCtx = {
  showMenu(x: number, y: number, items: { label: string; key?: string; sep?: boolean; fn?: () => void }[], anchor?: HTMLElement): void; refresh(): void
  color(): string; setColor(hex: string): void; newFrame(): void; newGroup(): void; refImage(): void
}

let api: { show(id: string): void; frame(on: boolean): void } | null = null
/** Traz um painel para a frente (usado por "Exportar…"). */
export const showPanel = (id: string) => api?.show(id)
/** A ferramenta Quadro abre os tamanhos prontos e fecha quando troca de ferramenta. */
export const framePanel = (on: boolean) => api?.frame(on)

// ---- lista de objetos agrupada por tipo, com busca
let query = ''
const shut = new Set<string>()
export const searching = () => !!query
export function treeExtras(keys: string[], name: (k: string) => string) {
  if (!document.body.classList.contains('docked')) return null
  const found = keys.filter(k => !query || name(k).toLowerCase().includes(query))
  return ([['Sprites', 'fc'], ['Referências', 'r'], ['Notas', 'n']] as const).map(([title, kinds]) => {
    const list = found.filter(k => kinds.includes(k[0])), head = document.createElement('button')
    head.className = 'tgr'; head.hidden = !list.length; head.setAttribute('aria-expanded', String(!shut.has(title)))
    head.innerHTML = icon(shut.has(title) ? 'chevr' : 'chevd') + '<span></span>'; head.lastElementChild!.textContent = title
    head.onclick = () => { shut.has(title) ? shut.delete(title) : shut.add(title); dispatchEvent(new Event('kx-tree')) }
    return { head, open: !shut.has(title), keys: list }
  })
}

export function initDock(c: DockCtx) {
  const wide = matchMedia('(min-width:901px)')
  const app = document.getElementById('app')!, stage = document.getElementById('stage')!
  // quem tinha escolhido o painel de cores à esquerda começa com os lados trocados
  let L = load()
  if (cfg.side === 'left' && !localStorage.getItem('kixel-docks2')) {[L.zones.left, L.zones.right] = [L.zones.right, L.zones.left];[L.size.left, L.size.right] = [L.size.right, L.size.left] }
  const save = () => { try { localStorage.setItem('kixel-docks2', JSON.stringify(L)) } catch { /* sem armazenamento */ } }
  const el = (cls: string, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d }

  const bodies: Record<string, HTMLElement> = {}, tools: Record<string, HTMLElement> = {}
  const top = topBar(c), extras = panelExtras(c)
  extras.search.oninput = () => { query = extras.search.value.trim().toLowerCase(); dispatchEvent(new Event('kx-tree')) }
  extras.search.onkeydown = e => e.stopPropagation()
  const zones = Object.fromEntries(ZONES.map(z => { const d = el('dzone'); d.dataset.zone = z; return [z, d] })) as unknown as Record<Zone, HTMLElement>
  const floats = el('dfloats'), hint = el('dhint'), park = el('dpark')
  park.hidden = true; hint.hidden = true
  let origin: [Node, Comment][] = []

  const isClosed = (id: string) => (id === 'tempo' ? !cfg.strip : id === 'previa' ? !cfg.float : L.closed.includes(id))
  /** Painel que se esconde sozinho quando não tem o que mostrar. */
  const isEmpty = (id: string) => (id === 'tempo' && document.getElementById('strip')!.hidden) || (id === 'previa' && document.getElementById('fprev')!.hidden)

  // ------------------------------------------------------------ montar e desmontar
  function enable() {
    if (document.body.classList.contains('docked')) return
    origin = []
    for (const [id, p] of Object.entries(PANELS)) {
      const body = el('dk'); body.dataset.p = id; bodies[id] = body
      for (const sel of p.nodes) {
        const n = document.querySelector(sel); if (!n) continue
        const mark = document.createComment(sel); n.before(mark); origin.push([n, mark]); body.append(n)
      }
      if (id !== 'tempo' && id !== 'previa') { const none = document.createElement('p'); none.className = 'dempty'; none.textContent = 'Nada para mostrar com essa seleção.'; body.append(none) }
      park.append(body)
    }
    app.append(...Object.values(zones)); document.body.append(floats, hint, park)
    top.mount(app, origin); extras.mount(bodies, tools, origin)
    document.body.classList.add('docked'); render(); c.refresh()
  }
  function disable() {
    if (!document.body.classList.contains('docked')) return
    for (const [n, mark] of [...origin].reverse()) mark.replaceWith(n)
    origin = []; top.unmount(); extras.unmount(); for (const n of [...Object.values(zones), floats, hint, park]) n.remove()
    for (const id of Object.keys(BARS)) document.getElementById(id)!.removeAttribute('style')
    app.removeAttribute('style'); document.body.classList.remove('docked'); c.refresh()
  }

  // ------------------------------------------------------------ desenhar o arranjo
  function group(gr: Group, where: Zone | 'float') {
    const open = gr.tabs.filter(t => !isClosed(t)), shown = open.filter(t => !isEmpty(t))
    const on = shown.includes(gr.on) ? gr.on : shown[0]
    const box = el('dgroup' + (gr.min ? ' min' : ''), `<div class="dhead"><div class="dtabs" role="tablist"></div><button class="dmin"></button><button class="dclose" title="Fechar painel" aria-label="Fechar painel">${icon('close')}</button></div>`)
    box.hidden = !shown.length
    const tabs = box.querySelector('.dtabs')!
    for (const id of shown) {
      const b = document.createElement('button'); b.className = 'dtab'; b.dataset.dtab = id; b.textContent = PANELS[id].title; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(id === on))
      drag(b, id, () => { gr.on = id; gr.min = false; render(); c.refresh() })
      tabs.append(b)
    }
    drag(box.querySelector('.dhead') as HTMLElement, on, () => { /* clique no vazio: nada */ })
    const min = box.querySelector('.dmin') as HTMLButtonElement
    min.innerHTML = icon(gr.min ? 'chevr' : 'chevd'); min.title = gr.min ? 'Abrir painel' : 'Recolher painel'; min.setAttribute('aria-label', min.title)
    min.onclick = () => { gr.min = !gr.min; render() }
    ;(box.querySelector('.dclose') as HTMLElement).onclick = () => close(on)
    if (on && tools[on]) box.querySelector('.dmin')!.before(tools[on])
    box.dataset.on = on ?? ''; box.classList.toggle('single', shown.length === 1)
    for (const id of gr.tabs) { const body = bodies[id]; body.hidden = id !== on; box.append(body) }
    box.dataset.where = where
    return Object.assign(box, { gr })
  }

  function render() {
    if (!document.body.classList.contains('docked')) return
    const scroll = Object.fromEntries(Object.entries(bodies).map(([id, b]) => [id, b.scrollTop]))
    for (const b of Object.values(bodies)) park.append(b)
    for (const z of ZONES) {
      const col = z === 'left' || z === 'right', zone = zones[z]
      zone.replaceChildren()
      const boxes = L.zones[z].map(gr => group(gr, z))
      const vis = boxes.filter(b => !b.hidden)
      // um grupo de tamanho automático não pode ficar sozinho deixando a zona vazia
      const stretch = vis.some(b => b.gr.s > 0 && !b.gr.min)
      boxes.forEach(b => {
        const gr = b.gr
        b.style.flex = gr.min || (gr.s === 0 && (stretch || vis.length > 1)) ? '0 0 auto' : `${gr.s || 1} 1 0`
        if (vis.indexOf(b) > 0) { const sp = el('dsp'); splitter(sp, z, vis[vis.indexOf(b) - 1], b); zone.append(sp) }
        zone.append(b)
      })
      const gone = !vis.length || L.off[z]
      zone.hidden = gone
      app.style.setProperty('--d' + z[0], gone ? '0px' : `${!col && vis.every(b => b.gr.min) ? 32 : L.size[z]}px`)
      if (!gone) { const h = el('dsize'); sizer(h, z); zone.append(h) }
    }
    floats.replaceChildren()
    L.float.forEach(f => {
      const box = group(f, 'float'); box.classList.add('float'); floats.append(box)
      place(box, f)
      const h = el('dgrow'); box.append(h)
      h.onpointerdown = e => {
        e.preventDefault(); const r = box.getBoundingClientRect(), x = e.clientX, y = e.clientY
        track(h, e, m => { f.w = Math.max(150, r.width + m.clientX - x); f.h = Math.max(90, r.height + m.clientY - y); place(box, f) }, save)
      }
      box.addEventListener('pointerdown', () => { if (floats.lastElementChild !== box) floats.append(box) }, true)
    })
    for (const [id, top] of Object.entries(scroll)) bodies[id].scrollTop = top
    placeBars(); panelButtons(); save()
  }
  function place(box: HTMLElement, f: Float) {
    box.style.width = f.w + 'px'; box.style.height = !f.min && f.h ? f.h + 'px' : ''
    const w = box.offsetWidth || f.w, h = box.offsetHeight || 60
    box.style.left = Math.max(0, Math.min(innerWidth - w, f.x < 0 ? innerWidth - w + f.x : f.x)) + 'px'
    box.style.top = Math.max(0, Math.min(innerHeight - Math.min(h, 80), f.y)) + 'px'
  }
  function track(t: HTMLElement, e: PointerEvent, move: (m: PointerEvent) => void, end: () => void) {
    t.setPointerCapture(e.pointerId); t.onpointermove = move
    t.onlostpointercapture = () => { t.onpointermove = null; t.onlostpointercapture = null; end() }
  }
  function sizer(h: HTMLElement, z: Zone) {
    const col = z === 'left' || z === 'right', sign = z === 'left' || z === 'top' ? 1 : -1
    h.onpointerdown = e => {
      e.preventDefault(); const from = col ? e.clientX : e.clientY, size = L.size[z]
      track(h, e, m => {
        L.size[z] = Math.round(Math.max(col ? 180 : 120, Math.min(size + sign * ((col ? m.clientX : m.clientY) - from), (col ? innerWidth : innerHeight) * .45)))
        app.style.setProperty('--d' + z[0], L.size[z] + 'px')
      }, save)
    }
    h.ondblclick = () => { L.size[z] = DEFAULT().size[z]; render() }
  }
  function splitter(sp: HTMLElement, z: Zone, a: HTMLElement, b: HTMLElement) {
    const col = z === 'left' || z === 'right', len = (x: Element) => (col ? x.getBoundingClientRect().height : x.getBoundingClientRect().width)
    sp.onpointerdown = e => {
      e.preventDefault(); const from = col ? e.clientY : e.clientX
      const all = [...zones[z].querySelectorAll<GBox>(':scope > .dgroup:not([hidden])')], px = all.map(len)
      all.forEach((x, i) => { if (!x.gr.min) { x.gr.s = px[i]; x.style.flex = `${px[i]} 1 0` } })
      const ga = (a as GBox).gr, gb = (b as GBox).gr, sa = len(a), sb = len(b)
      track(sp, e, m => {
        const d = Math.max(60 - sa, Math.min(sb - 60, (col ? m.clientY : m.clientX) - from))
        ga.s = sa + d; gb.s = sb - d; a.style.flex = `${ga.s} 1 0`; b.style.flex = `${gb.s} 1 0`
      }, save)
    }
  }

  // ------------------------------------------------------------ arrastar painéis
  function remove(id: string) {
    let found: Group | undefined
    for (const list of [...ZONES.map(z => L.zones[z]), L.float as Group[]]) {
      const i = list.findIndex(x => x.tabs.includes(id)); if (i < 0) continue
      found = list[i]; found.tabs = found.tabs.filter(t => t !== id)
      if (found.on === id) found.on = found.tabs[0]
      if (!found.tabs.length) list.splice(i, 1)
    }
    return found
  }
  type Drop = { kind: 'tab'; to: Group; rect: DOMRect } | { kind: 'split'; zone: Zone; at: number; rect: DOMRect } | { kind: 'zone'; zone: Zone; rect: DOMRect } | null
  function dropAt(x: number, y: number, id: string): Drop {
    for (const box of [...document.querySelectorAll<GBox>('.dgroup:not([hidden])')].reverse()) {
      const r = box.getBoundingClientRect()
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue
      const alone = box.gr.tabs.length === 1 && box.gr.tabs[0] === id
      if (alone) return null
      const where = box.dataset.where as Zone | 'float', head = y - r.top < 32
      if (where !== 'float' && !head) {
        const col = where === 'left' || where === 'right', p = col ? (y - r.top) / r.height : (x - r.left) / r.width, i = L.zones[where].indexOf(box.gr)
        if (p < .3) return { kind: 'split', zone: where, at: i, rect: col ? new DOMRect(r.left, r.top, r.width, r.height / 2) : new DOMRect(r.left, r.top, r.width / 2, r.height) }
        if (p > .7) return { kind: 'split', zone: where, at: i + 1, rect: col ? new DOMRect(r.left, r.top + r.height / 2, r.width, r.height / 2) : new DOMRect(r.left + r.width / 2, r.top, r.width / 2, r.height) }
      }
      return { kind: 'tab', to: box.gr, rect: r }
    }
    // perto da borda da janela: cria a coluna ou a faixa daquele lado
    const s = stage.getBoundingClientRect(), E = 56
    const zone: Zone | null = x < E ? 'left' : x > innerWidth - E ? 'right' : y > innerHeight - E ? 'bottom' : y < E ? 'top' : null
    if (!zone) return null
    const rect = zone === 'left' ? new DOMRect(0, 0, L.size.left, innerHeight) : zone === 'right' ? new DOMRect(innerWidth - L.size.right, 0, L.size.right, innerHeight)
      : zone === 'top' ? new DOMRect(s.left, 0, s.width, L.size.top) : new DOMRect(s.left, innerHeight - L.size.bottom, s.width, L.size.bottom)
    return { kind: 'zone', zone, rect }
  }
  function drag(handle: HTMLElement, id: string, click: () => void) {
    handle.onpointerdown = e => {
      if (e.button !== 0 || (handle.classList.contains('dhead') && (e.target as HTMLElement).closest('button,input,label'))) return
      e.stopPropagation(); e.preventDefault()
      const x0 = e.clientX, y0 = e.clientY
      const box = handle.closest('.dgroup') as GBox, r = box.getBoundingClientRect()
      const floatAlone = box.classList.contains('float') && (handle.classList.contains('dhead') || box.gr.tabs.length === 1)
      let moving = false, drop: Drop = null
      const move = (m: PointerEvent) => {
        if (!moving && Math.hypot(m.clientX - x0, m.clientY - y0) < 6) return
        moving = true; document.body.classList.add('dragging')
        if (floatAlone) { box.style.left = r.left + m.clientX - x0 + 'px'; box.style.top = r.top + m.clientY - y0 + 'px' }
        drop = dropAt(m.clientX, m.clientY, id)
        if (floatAlone && drop && drop.kind === 'tab' && drop.to === box.gr) drop = null
        hint.hidden = false
        const h = drop?.rect ?? (floatAlone ? null : new DOMRect(m.clientX - 40, m.clientY - 12, Math.min(r.width, 260), Math.min(r.height, 180)))
        hint.classList.toggle('free', !drop)
        if (h) Object.assign(hint.style, { left: h.x + 'px', top: h.y + 'px', width: h.width + 'px', height: h.height + 'px' }); else hint.hidden = true
      }
      const up = (m: PointerEvent) => {
        removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up)
        hint.hidden = true; document.body.classList.remove('dragging')
        if (!moving) return click()
        if (m.type === 'pointercancel') return render()
        const toFloat = (x: number, y: number, w: number, h: number) => (x + w / 2 > innerWidth / 2 ? { x: -Math.max(1, innerWidth - x - w), y, w, h } : { x: Math.max(0, x), y, w, h })
        if (floatAlone && !drop) { Object.assign(box.gr as Float, toFloat(parseFloat(box.style.left), parseFloat(box.style.top), r.width, (box.gr as Float).h)) }
        else if (drop?.kind === 'tab') { const to = drop.to; if (!to.tabs.includes(id)) { remove(id); to.tabs.push(id); to.on = id; to.min = false } }
        else if (drop) {
          const list = L.zones[drop.zone], before = drop.kind === 'split' ? list[drop.at] : undefined
          const old = remove(id), s = drop.kind === 'split' ? (list.reduce((a, x) => a + x.s, 0) / (list.length || 1) || 1) : 1
          void old
          const at = before ? list.indexOf(before) : -1
          list.splice(at < 0 ? list.length : at, 0, g([id], s)); L.off[drop.zone] = false
        } else {
          remove(id)
          const w = id === 'tempo' ? 620 : id === 'previa' ? 160 : 280, h = id === 'tempo' ? 230 : id === 'previa' || id === 'projeto' ? 0 : Math.min(360, Math.max(200, r.height))
          L.float.push({ ...g([id]), ...toFloat(m.clientX - 40, m.clientY - 14, w, h) })
        }
        render(); c.refresh()
      }
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up)
    }
  }

  // ------------------------------------------------------------ barras da tela (ferramentas, opções, zoom)
  function placeBars() {
    for (const [id, b] of Object.entries(BARS)) {
      const bar = document.getElementById(id)!, p = L.bars[id]
      if (!bar.querySelector(':scope > .dgrip')) barGrip(bar, id, b)
      bar.classList.toggle('vert', !!p?.v)
      if (!p) { bar.removeAttribute('style'); continue }
      const s = stage.getBoundingClientRect()
      Object.assign(bar.style, { right: 'auto', bottom: 'auto', transform: 'none', left: '0px', top: '0px' })
      // x e y são frações do espaço livre: a barra acompanha quando a tela muda de tamanho
      bar.style.left = Math.round(p.x * Math.max(0, s.width - bar.offsetWidth)) + 'px'
      bar.style.top = Math.round(p.y * Math.max(0, s.height - bar.offsetHeight)) + 'px'
    }
  }
  function barGrip(bar: HTMLElement, id: string, b: { title: string; vertical: boolean }) {
    const grip = document.createElement('i'); grip.className = 'dgrip'; grip.title = 'Arrastar barra (duplo clique volta ao lugar)'
    bar.prepend(grip)
    grip.ondblclick = () => { delete L.bars[id]; placeBars(); save() }
    grip.onpointerdown = e => {
      e.preventDefault(); e.stopPropagation()
      const r = bar.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top
      track(grip, e, m => {
        const s = stage.getBoundingClientRect()
        // encostada num dos lados, a barra fica em pé
        const v = b.vertical && (m.clientX - s.left < 48 || s.right - m.clientX < 48)
        bar.classList.toggle('vert', v)
        const w = bar.offsetWidth, h = bar.offsetHeight
        const x = v ? (m.clientX < s.left + s.width / 2 ? 8 : s.width - w - 8) : m.clientX - s.left - Math.min(dx, w - 8)
        const y = m.clientY - s.top - (v ? Math.min(dy, h / 2) : dy)
        L.bars[id] = { v, x: Math.max(0, Math.min(1, x / Math.max(1, s.width - w))), y: Math.max(0, Math.min(1, y / Math.max(1, s.height - h))) }
        placeBars()
      }, save)
    }
  }

  // ------------------------------------------------------------ fechar, abrir, esconder, redefinir
  function close(id: string) {
    if (id === 'tempo') return setStrip(false)
    if (id === 'previa') return setFloat(false)
    L.closed.push(id); remove(id); render()
  }
  function open(id: string) {
    if (id === 'tempo') setStrip(true)
    if (id === 'previa') setFloat(true)
    if (L.closed.includes(id)) {
      L.closed = L.closed.filter(t => t !== id)
      if (ON_DEMAND.includes(id)) {
        const near = L.float.find(x => x.tabs.some(t => ON_DEMAND.includes(t)))
        if (near) near.tabs.push(id); else L.float.push({ ...g([id]), x: -304, y: 56, w: 292, h: Math.min(560, innerHeight - 260) })
        return
      }
      const d = DEFAULT(), z = ZONES.find(z => d.zones[z].some(x => x.tabs.includes(id)))
      const mates = z ? d.zones[z].find(x => x.tabs.includes(id))!.tabs : []
      const near = [...ZONES.flatMap(z => L.zones[z]), ...L.float].find(x => x.tabs.some(t => mates.includes(t)))
      if (near) near.tabs.push(id); else L.zones[z ?? 'right'].push(g([id]))
    }
  }
  function show(id: string) {
    if (!document.body.classList.contains('docked')) return
    open(id)
    for (const z of ZONES) for (const x of L.zones[z]) if (x.tabs.includes(id)) { x.on = id; x.min = false; L.off[z] = false }
    for (const x of L.float) if (x.tabs.includes(id)) { x.on = id; x.min = false }
    render()
  }
  let auto = false
  function frame(on: boolean) {
    if (on) { auto = isClosed('quadro'); show('quadro') } else if (auto) { auto = false; close('quadro') }
  }
  function reset() { L = DEFAULT(); setStrip(true); setFloat(true); render(); c.refresh() }
  function swap() {
    ;[L.zones.left, L.zones.right] = [L.zones.right, L.zones.left];[L.size.left, L.size.right] = [L.size.right, L.size.left];[L.off.left, L.off.right] = [L.off.right, L.off.left]
    render()
  }
  function menu(anchor: HTMLElement) {
    const r = anchor.getBoundingClientRect()
    c.showMenu(r.left, r.top, [
      ...Object.entries(PANELS).map(([id, p]) => ({ label: p.title, key: isClosed(id) ? '' : '✓', fn: () => { if (isClosed(id)) show(id); else { close(id); render() } } })),
      { sep: true, label: '' },
      { label: 'Trocar os lados', fn: swap },
      { label: 'Redefinir para o padrão', fn: reset }
    ], anchor)
  }

  const SIDE: [string, Zone, string, string][] = [['pobj', 'left', 'panell', 'Mostrar ou esconder o lado esquerdo'], ['pstrip', 'bottom', 'panelb', 'Mostrar ou esconder a parte de baixo'], ['pside', 'right', 'panelr', 'Mostrar ou esconder o lado direito']]
  function panelButtons() {
    for (const [id, z, ic, title] of SIDE) {
      const b = document.getElementById(id)!
      b.innerHTML = icon(ic); b.title = title; b.setAttribute('aria-label', title); b.setAttribute('aria-pressed', String(!L.off[z]))
      b.onclick = () => { L.off[z] = !L.off[z]; render() }
    }
  }
  addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.target !== document.body || !document.body.classList.contains('docked') || document.body.dataset.view !== 'editor' || document.getElementById('setwin')) return
    e.preventDefault()
    const all = ZONES.every(z => L.off[z] || zones[z].hidden)
    for (const z of ZONES) L.off[z] = !all
    render()
  })
  addEventListener('kx-panelmenu', () => queueMicrotask(() => menu(document.getElementById('homebtn')!)))
  addEventListener('kx-show', e => show((e as CustomEvent<string>).detail))
  for (const b of document.querySelectorAll<HTMLElement>('[data-show]')) b.onclick = () => { document.getElementById('cmorepop')!.hidden = true; show(b.dataset.show!) }
  addEventListener('dock-reset', reset)
  addEventListener('dock-swap', swap)

  api = { show, frame }
  // a linha do tempo e a prévia aparecem e somem sozinhas: redesenha quando isso muda
  // (o observador avisa até quando o mesmo valor é gravado de novo: sem comparar, os painéis eram remontados sem parar)
  const selfHiding = ['strip', 'fprev'].map(id => document.getElementById(id)!), shownKey = () => selfHiding.map(n => +n.hidden).join()
  let was = shownKey()
  const seen = new MutationObserver(() => { const k = shownKey(); if (k !== was) { was = k; queueMicrotask(render) } })
  for (const n of selfHiding) seen.observe(n, { attributes: true, attributeFilter: ['hidden'] })
  onCfg(() => render())
  new ResizeObserver(() => { if (document.body.classList.contains('docked')) { placeBars(); [...floats.children].forEach(b => place(b as HTMLElement, (b as GBox).gr as Float)) } }).observe(stage)
  wide.addEventListener('change', () => (wide.matches ? enable() : disable()))
  if (wide.matches) enable()
}
