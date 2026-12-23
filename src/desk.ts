// Peças do visual de computador: a barra de cima, o seletor de cor aberto, a busca de objetos e os botões
// dos títulos dos painéis. Só entram junto com as docas; no celular tudo volta ao HTML original.
import { icon } from './icons'
import type { DockCtx } from './dock'

type Origin = [Node, Comment][]
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const make = (tag: string, cls: string, html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e }
/** Leva um elemento para outro lugar, anotando de onde saiu. */
function move(origin: Origin, node: Element, to: Element) { const mark = document.createComment(node.id); node.before(mark); origin.push([node, mark]); to.append(node) }
/** Escreve num campo do app como se a pessoa tivesse digitado. */
function send(id: string, v: string, ...events: string[]) { const i = byId<HTMLInputElement>(id); i.value = v; for (const e of events) i.dispatchEvent(new Event(e)) }
const sync = (i: HTMLInputElement, v: string) => { if (document.activeElement !== i) i.value = v }

const MARK = '<svg class="mark" viewBox="0 0 22 22" fill="currentColor" aria-hidden="true"><path d="M2 1h5v2H4v3H2zM15 1h5v5h-2V3h-3zM2 16h2v3h3v2H2zM18 16h2v5h-5v-2h3zM7 6h2v4h2V8h2V6h2v3h-2v4h2v3h-2v-2h-2v-2H9v4H7z"/></svg>'

export function topBar(c: DockCtx) {
  const bar = make('header', '', ''); bar.id = 'topbar'
  const size = make('div', 'tbframe', `<label class="nf"><em>L</em><input type="number" min="1" max="2048" aria-label="Largura do quadro" /></label><label class="nf"><em>A</em><input type="number" min="1" max="2048" aria-label="Altura do quadro" /></label><button class="tbg" aria-haspopup="menu" title="Fundo do quadro"><i></i><span></span></button>`)
  const [w, h] = [...size.querySelectorAll('input')], bg = size.querySelector('button')!
  w.onchange = () => send('pw', w.value, 'change'); h.onchange = () => send('ph', h.value, 'change')
  for (const i of [w, h]) i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') i.blur() }
  bg.onclick = () => {
    const r = bg.getBoundingClientRect()
    c.showMenu(r.left, r.bottom + 6, [{ label: 'Transparente', fn: () => byId('fbgnone').click() }, { label: 'Escolher a cor de fundo', fn: () => byId('fbg').click() }], bg)
  }
  const read = () => {
    const off = byId<HTMLInputElement>('pw').disabled
    size.hidden = byId('s-frame').hidden
    sync(w, off ? '' : byId<HTMLInputElement>('pw').value); sync(h, off ? '' : byId<HTMLInputElement>('ph').value)
    const clear = byId('fbgnone').classList.contains('on')
    bg.querySelector('i')!.style.background = byId('fbg').style.background; bg.querySelector('i')!.hidden = clear
    bg.querySelector('span')!.textContent = clear ? 'Transparente' : 'Cor'
  }
  addEventListener('kx-panels', () => { if (bar.isConnected) read() })
  return {
    mount(app: HTMLElement, origin: Origin) {
      app.prepend(bar)
      byId('homebtn').insertAdjacentHTML('afterbegin', MARK)
      move(origin, byId('homebtn'), bar); move(origin, byId('wsname'), bar)
      bar.append(make('span', 'tsp'))
      move(origin, byId('ctx'), bar)
      bar.append(make('span', 'tsp'), size, make('span', 'grow'))
      move(origin, byId('zoombox'), bar)
    },
    unmount() { byId('homebtn').querySelector('.mark')?.remove(); bar.remove(); bar.replaceChildren() }
  }
}

// ---------------------------------------------------------------- cor aberta no painel
const hsv2hex = (h: number, s: number, v: number) => '#' + [5, 3, 1].map(n => { const k = (n + h / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0') }).join('')
function hex2hsv(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), d = mx - Math.min(r, g, b)
  const h = !d ? 0 : mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, mx ? d / mx : 0, mx]
}
function colorArea(c: DockCtx) {
  const el = make('div', 'cin', `<div class="csv"><i></i></div><div class="chue"><i></i></div><div class="crowin"><button class="csw" title="Seletor de cor" aria-label="Seletor de cor"></button><label class="chx"><i>#</i><input maxlength="7" spellcheck="false" aria-label="Cor em hexadecimal" /></label><span class="grow"></span><label class="cop" title="Opacidade"><input type="number" min="1" max="100" aria-label="Opacidade do pincel em porcentagem" /><em>%</em></label></div>`)
  const q = (s: string) => el.querySelector(s) as HTMLElement
  const sv = q('.csv'), hue = q('.chue'), hex = q('.chx input') as HTMLInputElement, op = q('.cop input') as HTMLInputElement
  let h = 0, s = 0, v = 0
  const draw = () => {
    const col = c.color(), pure = hsv2hex(h, 1, 1)
    sv.style.background = `linear-gradient(transparent,#000),linear-gradient(90deg,#fff,${pure})`
    Object.assign((sv.firstElementChild as HTMLElement).style, { left: s * 100 + '%', top: (1 - v) * 100 + '%', background: col })
    Object.assign((hue.firstElementChild as HTMLElement).style, { left: h / 3.6 + '%', background: pure })
    q('.csw').style.background = col; sync(hex, col.slice(1).toUpperCase()); sync(op, byId<HTMLInputElement>('copin').value)
  }
  const read = () => { const col = c.color(); if (col !== hsv2hex(h, s, v)) { const [nh, ns, nv] = hex2hsv(col); if (ns && nv) h = nh; s = ns; v = nv } draw() }
  const drag = (node: HTMLElement, fn: (x: number, y: number) => void) => {
    node.onpointerdown = e => {
      e.preventDefault(); node.setPointerCapture(e.pointerId)
      const at = (m: PointerEvent) => { const r = node.getBoundingClientRect(); fn(Math.max(0, Math.min(1, (m.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (m.clientY - r.top) / r.height))); c.setColor(hsv2hex(h, s, v)); draw() }
      at(e); node.onpointermove = at
      node.onlostpointercapture = () => { node.onpointermove = null }
    }
  }
  drag(sv, (x, y) => { s = x; v = 1 - y }); drag(hue, x => { h = x * 359.9 })
  hex.onchange = () => { const t = '#' + hex.value.replace('#', '').trim().toLowerCase(); if (/^#[0-9a-f]{6}$/.test(t)) c.setColor(t); else read() }
  op.onchange = () => send('copin', op.value, 'change')
  for (const i of [hex, op]) i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') i.blur() }
  q('.csw').onclick = () => byId('cpick').click()
  addEventListener('kx-color', () => { if (el.isConnected) read() })
  return { el, read }
}

// ---------------------------------------------------------------- ações nos títulos, busca e extras
export function panelExtras(c: DockCtx) {
  const color = colorArea(c)
  const search = make('label', 'osearch', `${icon('search')}<input placeholder="Buscar" spellcheck="false" aria-label="Buscar objetos" />`)
  const sinput = search.querySelector('input')!
  const count = make('small', 'ncount'); count.translate = false
  const opacity = make('label', 'nf lopn', `<span>${icon('droplet')}</span><input type="number" min="0" max="100" aria-label="Opacidade da camada" /><em>%</em>`)
  const lop = opacity.querySelector('input')!
  lop.onchange = () => send('lop', lop.value, 'input', 'change')
  lop.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') lop.blur() }
  let made: HTMLElement[] = []
  addEventListener('kx-panels', () => {
    if (!opacity.isConnected) return
    sync(lop, byId<HTMLInputElement>('lop').value)
    const n = byId('selcols').querySelectorAll('.cq').length
    count.textContent = n ? (n === 1 ? '1 cor' : `${n} cores`) : ''
    color.read()
  })
  return {
    search: sinput,
    mount(bodies: Record<string, HTMLElement>, tools: Record<string, HTMLElement>, origin: Origin) {
      byId('s-color').prepend(color.el)
      bodies.objetos.prepend(search)
      const add = make('button', 'hbtn', icon('plus')); add.title = 'Novo'; add.setAttribute('aria-label', 'Novo')
      add.onclick = () => {
        const r = add.getBoundingClientRect()
        c.showMenu(r.right, r.bottom + 4, [
          { label: 'Novo quadro', fn: c.newFrame }, { label: 'Nova animação', fn: () => byId('addanim').click() },
          { label: 'Novo grupo', fn: c.newGroup }, { label: 'Novo contêiner', fn: () => byId('addcont').click() }, { label: 'Nova nota', fn: () => byId('addnote').click() },
          { label: 'Imagem de referência', fn: c.refImage }
        ], add)
      }
      tools.objetos = make('div', 'htools'); tools.objetos.append(add)
      tools.usadas = make('div', 'htools'); tools.usadas.append(count)
      tools.camadas = make('div', 'htools')
      for (const id of ['ladd', 'ldup', 'lmerge', 'llock', 'ldel']) move(origin, byId(id), tools.camadas)
      byId('lblend').closest('.row')!.append(opacity)
      made = [color.el, search, opacity, add, ...Object.values(tools)]
      color.read()
    },
    unmount() { for (const n of made) n.remove() }
  }
}
