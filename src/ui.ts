import { showPanel, framePanel, treeExtras, searching } from './dock'
import { keyOf, openSettings, onCfg } from './settings'
import { hydrateIcons, icon } from './icons'
import { LANGS, getLang, setLang, locale, tr } from './i18n'
import { openPicker, closePicker } from './picker'
import { PALETTES, PRESETS } from './data'
import type { Frame, Ref, Cont } from './doc'

export type MenuItem = { label: string; key?: string; fn?: () => void; disabled?: boolean; sep?: boolean }
export type UI = {
  setWsName(n: string): void
  saved(d: Date): void; toggleHelp(): void
  showMenu(x: number, y: number, items: MenuItem[], anchor?: HTMLElement, touch?: boolean): void; openExport(): void
  init(): void; panels(force?: boolean): void; sheet(n: 'left' | 'right' | null): void; closeRename(): void; syncZoom(): void
  toolCursor(t: string): string; renameOnStage(k: 'f' | 'c' | 'r', id: number, x: number, y: number, w: number): void; renameSelected(): void; editNote(id: number): void; editingNote(): number
  ctxSync(): void; toast(m: string): void; colorChanged(): void; recentChanged(): void; toolChanged(t: string): void
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const TOOLS: [string, string, string, string][] = [
  ['select', 'Selecionar', 'V', 'Selecionar e mover'], ['hand', 'Mão', 'H', 'Mão (ou segure Espaço)'], ['-', '', '', ''],
  ['pencil', 'Lápis', 'B', 'Lápis'], ['eraser', 'Borracha', 'E', 'Borracha'], ['shade', 'Sombra', 'D', 'Sombra: clareia, Alt escurece'], ['fill', 'Balde', 'G', 'Balde'], ['gradient', 'Degradê', 'R', 'Degradê'], ['picker', 'Conta-gotas', 'I', 'Conta-gotas'], ['-', '', '', ''],
  ['line', 'Linha', 'L', 'Linha: Shift trava o ângulo'], ['rect', 'Retângulo', 'U', 'Retângulo: Shift faz quadrado'], ['ellipse', 'Elipse', 'O', 'Elipse: Shift faz círculo'], ['poly', 'Polígono', 'P', 'Polígono'], ['curve', 'Curva', 'C', 'Curva'], ['cube', 'Cubo', 'K', 'Cubo isométrico: Shift deixa os lados iguais'], ['marquee', 'Seleção', 'M', 'Seleção de pixels'], ['-', '', '', ''],
  ['frame', 'Quadro', 'F', 'Quadro'], ['container', 'Contêiner', 'S', 'Contêiner'], ['anim', 'Animação', 'A', 'Animação: arraste sobre os quadros'], ['note', 'Nota', 'T', 'Nota']
]
const TOOL_DEF = TOOLS.map(t => t[2])
const DRAW = ['pencil', 'eraser', 'shade', 'fill', 'picker', 'line', 'rect', 'ellipse', 'poly', 'curve', 'gradient', 'cube']
const HELP: [string, [string, string][]][] = [
  ['Ferramentas', [['Selecionar', 'V'], ['Mão (ou segure Espaço)', 'H'], ['Lápis', 'B'], ['Borracha', 'E'], ['Balde', 'G'], ['Conta-gotas', 'I'], ['Linha', 'L'], ['Retângulo', 'U'], ['Elipse', 'O'], ['Polígono', 'P'], ['Curva', 'C'], ['Cubo isométrico', 'K'], ['Degradê', 'R'], ['Seleção de pixels', 'M'], ['Laço', 'Q'], ['Varinha mágica', 'W'], ['Quadro', 'F'], ['Contêiner', 'S'], ['Animação', 'A'], ['Nota', 'T']]],
  ['Desenho', [['Pincel menor / maior', '[  ]'], ['Espelho horizontal', 'X'], ['Espelho vertical', 'Y'], ['Cor da paleta', '1 a 0'], ['Pegar cor sem trocar de ferramenta', 'Alt + clique'], ['Travar ângulo, quadrado, círculo', 'Shift'], ['Apagar com o botão direito', 'Lápis / Borracha']]],
  ['Quadros e seleção', [['Selecionar vários', 'Shift + clique'], ['Selecionar tudo', 'Ctrl+A'], ['Agrupar', 'Ctrl+G'], ['Desagrupar', 'Ctrl+Shift+G'], ['Duplicar', 'Ctrl+D'], ['Copiar / Colar', 'Ctrl+C / V'], ['Renomear', 'F2'], ['Excluir', 'Delete'], ['Mover 1 pixel', 'Setas'], ['Sem grudar nas guias', 'Ctrl ao arrastar']]],
  ['Cores',[['Sombra: clarear / escurecer','D / Alt'],['Pontilhado','Barra de cima'],['Contorno, ajustar cores','Aba Quadro']]],
  ['Seleção de pixels (M)', [['Esticar ou amassar', 'Arraste as alças'], ['Manter a proporção', 'Shift + alça'], ['Mover a seleção', 'Arrastar / setas'], ['Arrastar uma cópia', 'Alt + arrastar'], ['Espelhar horizontal / vertical', 'Shift+H / V'], ['Girar 90°', 'Shift+R'], ['Selecionar tudo / desmarcar', 'Ctrl+A / Ctrl+D'], ['Inverter a seleção', 'Ctrl+Shift+I'], ['Laço, varinha mágica', 'Q, W'], ['Girar em ângulo', 'Menu do botão direito'], ['Somar à seleção', 'Shift + clique']]],
  ['Ordem e forma', [['Trazer para frente', 'Ctrl+]'], ['Enviar para trás', 'Ctrl+['], ['Espelhar horizontal / vertical', 'Shift+H / V'], ['Girar 90°', 'Shift+R'], ['Ocultar', 'Ctrl+Shift+H'], ['Bloquear imagem', 'Ctrl+Shift+L']]],
  ['Tela', [['Ver tudo', 'Shift+1'], ['Ir até o quadro', 'Shift+2'], ['Zoom', 'Roda do mouse'], ['Mover a tela', 'Botão do meio / Espaço'], ['Menu do que está sob o cursor', 'Botão direito']]],
  ['Arquivo', [['Desfazer / Refazer', 'Ctrl+Z / Ctrl+Shift+Z'], ['Salvar projeto', 'Ctrl+S'], ['Abrir projeto', 'Ctrl+O'], [location.protocol === 'app:' ? 'Salva sozinho no computador' : 'Salva sozinho no navegador', 'a cada poucos segundos'], ['Esta ajuda', '?']]]
]
const MAXROWS = 250

export function initUI(c: any): UI {
  const { doc, S, selSet, core, store, hex2rgba, hexOf } = c
  const show = (id: string, on: boolean) => { $(id).hidden = !on }
  const val = (id: string) => $<HTMLInputElement>(id)
  const setVal = (id: string, v: string) => { const e = val(id); if (document.activeElement !== e) e.value = v }
  const frameList = (): Frame[] => core.selFrames()
  let toastT = 0
  const toast = (msg: string) => { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = window.setTimeout(() => t.classList.remove('show'), 3200) }

  // ------------------------------------------------------------ ferramentas
  const tb = $('tools')
  // ferramentas parecidas reunidas num botão só: mostra a última usada e uma seta abre a lista (como no Figma)
  const EXTRA: Record<string, [string, string, string, string]> = {
    lasso: ['lasso', 'Laço', 'Q', 'Laço'], wand: ['wandsp', 'Varinha mágica', 'W', 'Varinha mágica']
  }
  const GROUPS: { key: string; label: string; members: string[] }[] = [
    { key: 'shapes', label: 'Formas', members: ['rect', 'line', 'ellipse', 'poly', 'curve', 'cube'] },
    { key: 'sel', label: 'Seleção', members: ['marquee', 'lasso', 'wand'] },
    { key: 'paint', label: 'Preenchimento', members: ['fill', 'gradient'] },
    { key: 'frames', label: 'Quadros', members: ['frame', 'container', 'anim'] }
  ]
  const info = (id: string) => { const x = EXTRA[id]; if (x) return { icon: x[0], label: x[1], key: x[2], title: x[3] }; const d = TOOLS.find(q => q[0] === id)!; return { icon: id, label: d[1], key: d[2], title: d[3] } }
  const realTool = (id: string) => (EXTRA[id] ? 'marquee' : id)
  const groupOf = (id: string) => GROUPS.find(g => g.members.includes(id))
  const last: Record<string, string> = {}, gbtn: Record<string, HTMLButtonElement> = {}
  for (const g of GROUPS) { const v = store.get('kixel-grp-' + g.key); last[g.key] = g.members.includes(v || '') && g.key !== 'sel' ? v as string : g.members[0] }
  const activate = (id: string) => { if (EXTRA[id] || id === 'marquee') { S.selMode = id === 'lasso' ? 'lasso' : id === 'wand' ? 'wand' : 'rect' } core.setTool(realTool(id)); if (id === 'marquee' || EXTRA[id]) ctxSync() }
  const paintGroup = (g: (typeof GROUPS)[number]) => { const b = gbtn[g.key], i = info(last[g.key]); if (!b) return; b.dataset.tool = realTool(last[g.key]); b.innerHTML = icon(i.icon) + `<kbd translate="no">${i.key}</kbd>`; b.title = `${i.title} (${i.key})`; b.setAttribute('aria-label', i.label) }
  let gMenu: HTMLDivElement | null = null
  const gClose = () => { gMenu?.remove(); gMenu = null; document.removeEventListener('pointerdown', gOutside, true) }
  function gOutside(e: Event) { if (!(e.target as HTMLElement).closest('.toolmenu, .tcaret')) gClose() }
  function gShow(g: (typeof GROUPS)[number], caret: HTMLElement) {
    const was = gMenu?.dataset.g; gClose(); if (was === g.key) return
    const m = document.createElement('div'); m.className = 'toolmenu'; m.dataset.g = g.key; m.setAttribute('role', 'menu')
    for (const id of g.members) {
      const i = info(id), b = document.createElement('button'); b.setAttribute('role', 'menuitem')
      b.innerHTML = `<span class="ck">${id === last[g.key] ? icon('check') : ''}</span>${icon(i.icon)}<span class="lb">${i.label}</span><kbd translate="no">${i.key}</kbd>`
      b.onclick = () => { gClose(); activate(id) }; m.appendChild(b)
    }
    document.body.appendChild(m)
    const r = caret.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight
    m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; m.style.top = Math.max(8, r.top - h - 10) + 'px'
    gMenu = m; document.addEventListener('pointerdown', gOutside, true)
  }
  const groupsSync = (t: string) => {
    for (const g of GROUPS) {
      const m = g.key === 'sel' ? (t === 'marquee' ? (S.selMode === 'lasso' ? 'lasso' : S.selMode === 'wand' ? 'wand' : 'marquee') : null) : g.members.includes(t) ? t : null
      if (m && m !== last[g.key]) { last[g.key] = m; if (g.key !== 'sel') store.set('kixel-grp-' + g.key, m); paintGroup(g) }
    }
  }
  const relabel = () => {
    TOOLS.forEach((t, i) => { if (TOOL_DEF[i]) t[2] = keyOf(TOOL_DEF[i]) })
    for (const g of GROUPS) paintGroup(g)
    for (const [id, , key, title] of TOOLS) { if (id === '-' || groupOf(id)) continue; const b = tb.querySelector<HTMLElement>(`button[data-tool=${id}]`); if (b) { b.querySelector('kbd')!.textContent = key; b.title = `${title} (${key})` } }
  }
  for (const [id, , key, title] of TOOLS) {
    const grp = groupOf(id)
    if (grp) {
      if (gbtn[grp.key]) continue
      const el = document.createElement('div'); el.className = 'tgroup'
      const main = document.createElement('button'); gbtn[grp.key] = main; main.onclick = () => activate(last[grp.key]); paintGroup(grp)
      const car = document.createElement('button'); car.className = 'tcaret'; car.innerHTML = icon('chev'); const more = ({ shapes: 'Outras formas', sel: 'Outras seleções', paint: 'Outros preenchimentos', frames: 'Contêiner e animação' } as Record<string, string>)[grp.key] ?? grp.label; car.title = more; car.setAttribute('aria-label', more); car.setAttribute('aria-haspopup', 'menu'); car.onclick = () => gShow(grp, car)
      el.append(main, car); tb.appendChild(el); continue
    }
    if (id === '-') { const sp = document.createElement('span'); sp.className = 'tsep'; tb.appendChild(sp); continue } const b = document.createElement('button'); b.dataset.tool = id; b.innerHTML = icon(id) + `<kbd translate="no">${key}</kbd>`; b.title = `${title} (${key})`; b.setAttribute('aria-label', title); b.onclick = () => core.setTool(id); tb.appendChild(b) }
  relabel(); onCfg(relabel)
  const settings = () => openSettings(TOOLS.map((t, i) => [TOOL_DEF[i].toLowerCase(), t[1]] as [string, string]).filter(x => x[0]), toggleHelp)
  window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === ',') { e.preventDefault(); settings() } })
  const toolCursor = (t: string) => (t === 'hand' ? 'grab' : ['pencil', 'eraser', 'shade', 'fill', 'picker', 'frame', 'container', 'anim', 'note', 'line', 'rect', 'ellipse', 'poly', 'curve', 'gradient', 'marquee'].includes(t) ? 'crosshair' : 'default')
  function toolChanged(t: string) {
    groupsSync(t); gClose()
    moreClose(); ctxSync()
    for (const b of tb.querySelectorAll('button')) b.classList.toggle('on', (b as HTMLElement).dataset.tool === t)
    const d = TOOLS.find(x => x[0] === t); if (d) $('ctool').innerHTML = icon(t) + `<span>${d[1]}</span>`
    { const dk = document.body.classList.contains('docked'); show('presets', t === 'frame'); show('props', dk || t !== 'frame'); if (dk) framePanel(t === 'frame') }
    if (t === 'frame' && matchMedia('(max-width:900px)').matches) sheet('right')
    $('ov').style.cursor = toolCursor(t)
    panels(true)
  }
  const sheet = (name: 'left' | 'right' | null) => { document.body.classList.toggle('sheet-left', name === 'left'); document.body.classList.toggle('sheet-right', name === 'right') }
  for (const b of document.querySelectorAll<HTMLButtonElement>('#mtop [data-sheet]')) b.onclick = () => sheet(b.dataset.sheet as 'left' | 'right')
  $('scrim').onclick = () => sheet(null)
  for (const b of document.querySelectorAll<HTMLElement>('[data-close]')) b.onclick = () => sheet(null)

  // ------------------------------------------------------------ paleta (uma por quadro)
  const pals = [$('palette'), $('palette2')], palsel = $<HTMLSelectElement>('palsel')
  const curFrame = (): Frame | null => { core.syncSel(); return S.sel ?? (S.lastSel && doc.frames.get(S.lastSel.id) === S.lastSel ? S.lastSel : null) }
  let palKey = ''
  function renderPalette() {
    const f = curFrame(), id = f?.palId ?? S.defaultPal, colors: string[] = core.paletteById(id)
    const wide = document.body.classList.contains('docked')
    const key = `${id}|${colors.join(',')}|${S.mine.length}|${wide}`
    if (key === palKey) return
    palKey = key
    palsel.replaceChildren(); for (const p of PALETTES) { const o = new Option(wide ? p.name : `${p.name} · ${p.colors.length}`, p.id); o.translate = false; palsel.add(o) }; palsel.add(new Option(`Minha paleta · ${S.mine.length}`, 'mine')); palsel.value = id
    const info = PALETTES.find(p => p.id === id)
    $('palnote').textContent = (id === 'mine' ? '+ guarda a cor atual. Shift + clique tira uma cor. ' : info ? info.note + '. ' : '') + 'Cada quadro tem sua paleta.'
    palsel.title = $('palnote').textContent || ''
    for (const pal of pals) {
      pal.replaceChildren()
      colors.forEach((h, i) => {
        const b = document.createElement('button'); b.style.background = h; b.dataset.hex = h; b.title = `${h}${i < 10 ? ` (tecla ${(i + 1) % 10})` : ''}`; b.setAttribute('aria-label', 'Cor ' + h)
        b.onclick = e => { if (id === 'mine' && e.shiftKey) { S.mine.splice(i, 1); store.set('kixel-mine', JSON.stringify(S.mine)); palKey = ''; renderPalette(); return } core.setColor(hex2rgba(h)) }
        pal.appendChild(b)
      })
      if (id === 'mine') {   // em Minha paleta, o último círculo guarda a cor atual
        const add = document.createElement('button'); add.className = 'add'; add.innerHTML = icon('plus'); add.title = 'Guardar a cor atual'; add.setAttribute('aria-label', 'Guardar a cor atual'); add.onclick = () => $('paladd').click()
        pal.appendChild(add)
      }
    }
    colorChanged()
  }
  function colorChanged() {
    const h = hexOf(S.color), card = $('ccard'); card.style.background = h; card.style.color = inkOn(S.color); setVal('hex', h.slice(1).toUpperCase()); $('crgb').textContent = S.color.slice(0, 3).join(' ')
    dispatchEvent(new Event('kx-color'))
    for (const pal of [...pals, $('recent')]) for (const b of pal.querySelectorAll('button')) b.classList.toggle('on', (b as HTMLElement).dataset.hex === h)
  }
  /** Texto escuro ou claro, conforme a cor de fundo (pelo brilho percebido). */
  const inkOn = (c: number[]) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] > 150 ? '#07201a' : '#ffffff')
  /** Cores usadas por último, para voltar a elas sem procurar na paleta. */
  function recentChanged() {
    const box = $('recent'); box.replaceChildren(); $('recentrow').hidden = !S.recent.length
    for (const h of S.recent) { const b = document.createElement('button'); b.style.background = h; b.dataset.hex = h; b.title = h; b.setAttribute('aria-label', 'Cor ' + h); b.onclick = () => core.setColor(hex2rgba(h)); box.appendChild(b) }
    colorChanged()
  }
  palsel.onchange = () => {
    const id = palsel.value, targets: Frame[] = frameList().length ? frameList() : (curFrame() ? [curFrame()!] : [])
    S.defaultPal = id; store.set('kixel-pal', id)
    if (targets.length) core.change(targets, [], [], () => { for (const f of targets) f.palId = id })
    palKey = ''; renderPalette(); toast(id === 'mine' ? 'Minha paleta' : `Paleta ${PALETTES.find(p => p.id === id)?.name}`)
  }
  $('paladd').onclick = () => {
    const h = hexOf(S.color); if (!S.mine.includes(h)) S.mine.push(h); store.set('kixel-mine', JSON.stringify(S.mine))
    const f = curFrame(); if (f) core.change([f], [], [], () => { f.palId = 'mine' }); S.defaultPal = 'mine'; palKey = ''; renderPalette(); toast('Cor guardada em Minha paleta')
  }
  $('cpick').onclick = () => openPicker($('ccard'), { hex: hexOf(S.color), swatches: core.paletteOf(curFrame()), onInput: h => core.setColor(hex2rgba(h)), onCommit: h => core.setColor(hex2rgba(h)) })
  val('hex').onchange = () => { const v = '#' + val('hex').value.replace('#', '').trim(); if (/^#[0-9a-fA-F]{6}$/.test(v)) core.setColor(hex2rgba(v.toLowerCase())); else val('hex').value = hexOf(S.color).slice(1) }

  // ------------------------------------------------------------ novo quadro (presets)
  {
    const box = $('pgroups')
    for (const g of PRESETS) {
      const d = document.createElement('details'); d.className = 'pg'; d.open = !!g.open
      const sm = document.createElement('summary'); sm.textContent = g.name; d.append(sm)
      for (const it of g.items) {
        const b = document.createElement('button'); b.className = 'pr'; b.innerHTML = `<span>${it.name}</span><em>${it.w} × ${it.h}</em>`
        b.onclick = () => { core.setLastPreset(it.w, it.h); val('fw').value = String(it.w); val('fh').value = String(it.h); core.placeFrame(it.w, it.h, g.id === 'comum' ? undefined : it.name, undefined, it.pal) }
        d.append(b)
      }
      box.append(d)
    }
    const make = () => { const w = Number(val('fw').value), h = Number(val('fh').value); if (w >= 1 && h >= 1) { core.setLastPreset(w, h); core.placeFrame(w, h) } else toast('Informe largura e altura de 1 a 2048.') }
    $('fcreate').onclick = make
    for (const id of ['fw', 'fh']) $(id).addEventListener('keydown', e => { if ((e as KeyboardEvent).key === 'Enter') make() })
  }

  // ------------------------------------------------------------ barra de contexto e zoom
  $('undo').onclick = () => { doc.undo(); core.invalidate() }
  $('redo').onclick = () => { doc.redo(); core.invalidate() }
  const st = () => core.stageSize()
  $('zin').onclick = () => { core.stepZoom(st().w / 2, st().h / 2, 1); syncZoom() }
  $('zout').onclick = () => { core.stepZoom(st().w / 2, st().h / 2, -1); syncZoom() }
  $('fit').onclick = () => core.fitAll()
  $('emptygo').onclick = () => core.setTool('frame')
  $('addanim').onclick = () => core.newAnimation()
  $('mkanim').onclick = () => core.newAnimation()
  $('addcont').onclick = () => { const l = frameList(); if (l.length) core.groupSelection(); else core.setTool('container') }
  function syncZoom() { $('zlabel').textContent = Math.round(core.getCam().zoom * 100) + '%' }
  const lit = () => { for (const id of ['cmirror', 'dither']) { const s = $<HTMLSelectElement>(id); s.parentElement!.classList.toggle('on', s.selectedIndex > 0) } }
  for (const id of ['cmirror', 'dither']) $(id).addEventListener('change', () => queueMicrotask(lit))
  function ctxSync() {
    queueMicrotask(lit)
    setVal('cbrushin', String(S.brush)); setVal('copin', String(S.opacity))
    for (const b of document.querySelectorAll<HTMLElement>('.tgl[data-opt]')) b.setAttribute('aria-pressed', String(!!S.opt[b.dataset.opt as string]))
    $<HTMLSelectElement>('isosize').value = String(S.isoSize)
    for (const b of document.querySelectorAll<HTMLElement>('#selmode [data-selmode]')) b.classList.toggle('on', b.dataset.selmode === S.selMode)
    for (const r of document.querySelectorAll<HTMLInputElement>('input.tol')) r.value = String(S.tol)
    for (const v of document.querySelectorAll<HTMLElement>('.tolv')) v.textContent = S.tol + '%'
    $('selmode').title = S.selMode === 'wand' ? 'Clique numa cor. Shift soma, Alt pega a cor no quadro todo.' : S.selMode === 'lasso' ? 'Contorne à mão. Shift soma.' : 'Arraste para selecionar.'
    groupsSync(S.tool); ctxVis(); { const gm = $<HTMLSelectElement>('gradmode'), gk = $<HTMLSelectElement>('gradkind'); gm.value = S.gradMode; gk.value = S.gradKind; if (document.activeElement !== $('gradc')) val('gradc').value = hexOf(S.color2) }
    for (const b of document.querySelectorAll<HTMLElement>('#shademode [data-shade]')) b.classList.toggle('on', b.dataset.shade === S.shade)
    show('brushimgrow', !!S.brushImg); show('onionopts', !!S.opt.onion); { const on = $<HTMLSelectElement>('onionn'); if (on) on.value = String(S.onionN) }
    const dsel = $<HTMLSelectElement>('dither'); if (dsel) dsel.value = String(S.dither)
    $<HTMLSelectElement>('cmirror').value = (S.opt.mirror ? 'x' : '') + (S.opt.mirrorY ? 'y' : '')
    $('cmore').classList.toggle('on', !!(S.opt.round || S.opt.tile || S.brushImg))
  }
  // barra de cima: cada opção aparece só para as ferramentas em que faz efeito (data-t lista as ferramentas)
  function ctxVis() {
    const t = S.tool
    for (const el of document.querySelectorAll<HTMLElement>('#ctx [data-t], #cmorepop [data-t]')) el.hidden = !el.dataset.t!.split(' ').includes(t)
    if (t === 'marquee' && S.selMode !== 'wand') $('nftol').hidden = true
  }
  // menu "Mais": abre embaixo do botão; clicar de novo, fora ou Esc fecha
  const morePop = $('cmorepop')
  function moreClose() { morePop.hidden = true; $('cmore').setAttribute('aria-expanded', 'false') }
  $('cmore').onclick = e => {
    e.stopPropagation(); if (!morePop.hidden) { moreClose(); return }
    const r = $('cmore').getBoundingClientRect(), st = $('stage').getBoundingClientRect()
    morePop.hidden = false; $('cmore').setAttribute('aria-expanded', 'true')
    const w = morePop.offsetWidth; morePop.style.left = Math.max(8, Math.min(st.width - w - 8, r.right - st.left - w)) + 'px'; morePop.style.top = (r.bottom - st.top + 6) + 'px'
  }
  document.addEventListener('pointerdown', e => { if (!morePop.hidden && !morePop.contains(e.target as Node) && !$('cmore').contains(e.target as Node)) moreClose() })
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !morePop.hidden) moreClose() })
  $<HTMLSelectElement>('cmirror').onchange = e => { const v = (e.target as HTMLSelectElement).value; S.opt.mirror = v.includes('x'); S.opt.mirrorY = v.includes('y'); core.invalidate(); ctxSync() }
  for (const b of document.querySelectorAll<HTMLElement>('#shademode [data-shade]')) b.onclick = () => { S.shade = b.dataset.shade; ctxSync() }
  $<HTMLSelectElement>('onionn').onchange = e => { S.onionN = Number((e.target as HTMLSelectElement).value); core.invalidate() }
  $<HTMLSelectElement>('gradmode').onchange = e => { S.gradMode = (e.target as HTMLSelectElement).value }
  $<HTMLSelectElement>('gradkind').onchange = e => { S.gradKind = (e.target as HTMLSelectElement).value }
  val('gradc').oninput = e => { S.color2 = hex2rgba((e.target as HTMLInputElement).value) }
  $('palframe').onclick = () => { core.extractFramePalette(Number(val('xn').value) || 16); palKey = '' }
  $<HTMLSelectElement>('dither').onchange = e => { S.dither = Number((e.target as HTMLSelectElement).value) }
  $<HTMLSelectElement>('lblend').onchange = e => { const f = single(); if (f) core.layerSetProp(f, 'blend', (e.target as HTMLSelectElement).value); layKey = ''; panels(true) }
  $('llock').onclick = () => { const f = single(); const act = f?.layers?.find((q: any) => q.id === f.activeLayer); if (f) core.layerSetProp(f, 'lock', !act?.lock); layKey = ''; panels(true) }
  $('brushimgrow').onclick = () => { S.brushImg = null; ctxSync() }
  $('adjgo').onclick = () => { core.adjustColors(Number(val('adjh').value), Number(val('adjs').value), Number(val('adjl').value)); for (const id of ['adjh', 'adjs', 'adjl']) val(id).value = '0'; adjSync() }
  function adjSync() { $('adjhv').textContent = val('adjh').value + '°'; $('adjsv').textContent = val('adjs').value + '%'; $('adjlv').textContent = val('adjl').value + '%' }
  for (const id of ['adjh', 'adjs', 'adjl']) val(id).oninput = adjSync
  $('adjinv').onclick = () => core.invertColors()
  $('adjout').onclick = () => core.outlineAuto()
  $('adjin').onclick = () => core.outlineInner()
  $('rvclose').onclick = () => { S.opt.real = false; core.invalidate(); ctxSync() }
  { // a prévia em tamanho real se arrasta pelo título
    const rv = $('realview'), head = rv.querySelector('.rvh') as HTMLElement
    head.onpointerdown = e => {
      if ((e.target as HTMLElement).closest('button')) return
      const r = rv.getBoundingClientRect(), pr = rv.offsetParent!.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top
      head.setPointerCapture(e.pointerId)
      head.onpointermove = m => { rv.style.left = Math.max(0, Math.min(pr.width - r.width, m.clientX - pr.left - dx)) + 'px'; rv.style.top = Math.max(0, Math.min(pr.height - r.height, m.clientY - pr.top - dy)) + 'px' }
      head.onpointerup = () => { head.onpointermove = null }
    }
  }
  const isoSel = $('isosize') as HTMLSelectElement; isoSel.value = String(S.isoSize); isoSel.onchange = () => { S.isoSize = Number(isoSel.value); store.set('kixel-iso', isoSel.value); S.opt.iso = true; core.invalidate(); ctxSync() }
  $('palramp').onclick = () => {
    let n = 0; for (const h of core.colorRamp(S.color)) if (!S.mine.includes(h)) { S.mine.push(h); n++ }
    store.set('kixel-mine', JSON.stringify(S.mine)); const f = curFrame(); if (f) core.change([f], [], [], () => { f.palId = 'mine' }); S.defaultPal = 'mine'; palKey = ''; renderPalette(); toast(n ? 'Tons guardados em Minha paleta' : 'Esses tons já estão na paleta')
  }
  for (const b of document.querySelectorAll<HTMLElement>('#selmode [data-selmode]')) b.onclick = () => { S.selMode = b.dataset.selmode; ctxSync(); core.invalidate() }
  for (const r of document.querySelectorAll<HTMLInputElement>('input.tol')) r.oninput = () => { S.tol = Number(r.value); ctxSync() }
  // botões ligar/desligar (pixel perfect, espelho, zoom nítido, sombra do frame anterior, preencher formas)
  for (const b of document.querySelectorAll<HTMLButtonElement>('.tgl[data-opt]')) b.onclick = () => { const k = b.dataset.opt as string; S.opt[k] = !S.opt[k]; if (k === 'snap') core.snapZoom(); core.invalidate(); ctxSync() }
  // número editável: digitando, ou rolando o mouse com o ponteiro em cima
  function numberField(box: HTMLElement, input: HTMLInputElement, get: () => number, set: (v: number) => void, min: number, max: number, step: number) {
    const put = (v: number) => { set(Math.max(min, Math.min(max, Math.round(v)))); ctxSync() }
    input.onchange = () => put(Number(input.value) || min)
    box.addEventListener('wheel', e => { e.preventDefault(); const d = (e as WheelEvent).deltaY < 0 ? 1 : -1; put(get() + d * ((e as WheelEvent).shiftKey ? 1 : step)) }, { passive: false })
  }
  numberField($('nfbrush'), val('cbrushin'), () => S.brush, v => { S.brush = v }, 1, 32, 1)
  numberField($('nfop'), val('copin'), () => S.opacity, v => { S.opacity = v }, 1, 100, 5)
  numberField($('nftol'), val('ctol'), () => S.tol, v => { S.tol = v }, 0, 100, 5)

  // ------------------------------------------------------------ propriedades: quadro
  const single = (): Frame | null => (selSet.size === 1 ? S.sel : null)
  val('fname').onchange = () => { const f = single(); if (f) core.change([f], [], [], () => { f.name = val('fname').value.trim() || undefined }) }
  const moveFrameTo = () => { const f = single(); if (!f) return; const x = Math.round(Number(val('px').value)), y = Math.round(Number(val('py').value)); if (Number.isNaN(x) || Number.isNaN(y)) return; core.change([f], [], [], () => doc.moveFrame(f, x, y)) }
  val('px').onchange = moveFrameTo; val('py').onchange = moveFrameTo
  const sizeFrame = () => { const f = single(); if (!f) return; const w = Math.round(Number(val('pw').value)), h = Math.round(Number(val('ph').value)); if (w >= 1 && h >= 1) core.reshapeFrame(f, f.x, f.y, w, h) }
  val('pw').onchange = sizeFrame; val('ph').onchange = sizeFrame
  $('dup').onclick = () => core.duplicateSelection()
  $('trim').onclick = () => core.trimFrames()
  $('del').onclick = () => core.deleteSelection()
  $('group').onclick = () => void core.makeGroup()
  // fundo
  const setBg = (bg: string | undefined) => { const l = frameList(); core.change(l, [], [], () => { for (const f of l) { f.bg = bg; if (bg) f.trace = false } }) }
  $('fbg').onclick = () => {
    const l = frameList(); if (!l.length) return
    let before: any = null
    const cur = l[0].bg ?? '#ffffff'
    openPicker($('fbg'), { hex: cur, swatches: core.paletteOf(l[0]), onInput: h => { if (!before) before = core.snap(l, [], []); for (const f of l) { f.bg = h; f.trace = false } core.touch() },
      onCommit: h => { if (before) { for (const f of l) { f.bg = h; f.trace = false } core.commitSnap(before, core.snap(l, [], [])); before = null; core.touch() } else if (l.some(f => f.bg !== h)) setBg(h) } })
  }
  $('fbgnone').onclick = () => setBg(undefined)
  // camadas do quadro
  $('ladd').onclick = () => { const f = single(); if (f) core.layerAdd(f) }
  $('ldup').onclick = () => { const f = single(); if (f) core.layerDup(f) }
  $('ldel').onclick = () => { const f = single(); if (f) core.layerDel(f) }
  $('lup').onclick = () => { const f = single(); if (f) core.layerMove(f, 1) }
  $('ldown').onclick = () => { const f = single(); if (f) core.layerMove(f, -1) }

  // ------------------------------------------------------------ propriedades: contêiner e referência
  const cont = (): Cont | null => S.selCont
  val('cname').onchange = () => { const k = cont(); if (k) core.change([], [], [k], () => { k.name = val('cname').value.trim() }) }
  const moveCont = () => {
    const k = cont(); if (!k) return; const x = Math.round(Number(val('cx').value)), y = Math.round(Number(val('cy').value)); if (Number.isNaN(x) || Number.isNaN(y)) return
    const m = doc.members(k.id), dx = x - k.x, dy = y - k.y
    core.change(m.frames, m.refs, [k], () => { k.x = x; k.y = y; for (const f of m.frames) doc.moveFrame(f, f.x + dx, f.y + dy); for (const r of m.refs) { r.x += dx; r.y += dy } })
  }
  val('cx').onchange = moveCont; val('cy').onchange = moveCont
  const sizeCont = () => { const k = cont(); if (!k) return; const w = Math.round(Number(val('cw').value)), h = Math.round(Number(val('ch').value)); if (w >= 8 && h >= 8) core.change([], [], [k], () => { k.w = w; k.h = h }) }
  val('cw').onchange = sizeCont; val('ch').onchange = sizeCont
  $('cfit').onclick = () => { const k = cont(); if (k) core.fitContainer(k) }
  $('cungroup').onclick = () => { const k = cont(); if (k) core.ungroup(k) }

  const ref = (): Ref | null => S.selRef
  val('rname').onchange = () => { const r = ref(); if (r) core.change([], [r], [], () => { r.name = val('rname').value.trim() || r.name }) }
  let opBefore: any = null
  val('refop').oninput = () => { const r = ref(); if (!r) return; if (!opBefore) opBefore = core.snap([], [r], []); r.opacity = Number(val('refop').value) / 100; $('refopv').textContent = val('refop').value + '%'; core.invalidate() }
  val('refop').onchange = () => { const r = ref(); if (r && opBefore) core.commitSnap(opBefore, core.snap([], [r], [])); opBefore = null }
  $('reflock').onclick = () => { const r = ref(); if (r) core.change([], [r], [], () => { r.locked = !r.locked }) }
  $('refabove').onclick = () => { const r = ref(); if (r) core.change([], [r], [], () => { r.above = !r.above }) }
  let rtab = 'img'
  for (const b of document.querySelectorAll<HTMLButtonElement>('#rtabs [data-rtab]')) b.onclick = () => { rtab = b.dataset.rtab!; panels(true) }
  $('sltrim').onclick = () => $('sltrim').setAttribute('aria-pressed', String($('sltrim').getAttribute('aria-pressed') !== 'true'))
  $('reffit').onclick = () => { const r = ref(); if (r) core.traceFit(r) }
  $('refpix').onclick = () => { const r = ref(); if (r) core.pixelateRef(r) }
  $('refpin').onclick = () => { const r = ref(); if (r) core.pinRef(r) }
  $('refdel').onclick = () => { const r = ref(); if (r) core.removeRef(r) }
  $('refload').onclick = () => val('reffile').click()
  val('reffile').onchange = e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void core.loadImage(f, f.name); (e.target as HTMLInputElement).value = '' }
  $('refdemo').onclick = () => core.demoImage()
  $('pinclose').onclick = () => { $('pin').hidden = true }
  { // janela de referência fixa: arrastável
    const pin = $('pin'), bar = pin.querySelector('.pinbar') as HTMLElement
    let d: { x: number; y: number; l: number; t: number } | null = null
    bar.addEventListener('pointerdown', e => { if ((e.target as HTMLElement).closest('button')) return; bar.setPointerCapture(e.pointerId); const r = pin.getBoundingClientRect(); d = { x: e.clientX, y: e.clientY, l: r.left, t: r.top } })
    bar.addEventListener('pointermove', e => { if (!d) return; pin.style.left = d.l + e.clientX - d.x + 'px'; pin.style.top = d.t + e.clientY - d.y + 'px'; pin.style.right = 'auto'; pin.style.bottom = 'auto' })
    bar.addEventListener('pointerup', () => { d = null })
  }

  // ------------------------------------------------------------ exportar
  $('export').onclick = () => void core.exportAs(val('efmt').value, val('escale').value, val('ebg').checked, val('eanim').checked, { pad: Math.max(0, Math.min(64, Number(val('spad').value) || 0)), cols: Math.max(0, Math.min(64, Number(val('scols').value) || 0)), trim: val('strim').checked })
  $('ecopy').onclick = () => void core.copyPng(val('escale').value, val('ebg').checked)
  val('escale').onchange = () => panels(true); val('efmt').onchange = () => panels(true)
  // formatos como cartões: nome e para que serve, um clique escolhe (o select fica escondido e guarda o valor)
  const FMT: Record<string, [string, string]> = { png: ['image', 'Imagem'], ase: ['layers', '.aseprite com camadas'], sheet: ['sheet', 'PNG + JSON'], svg: ['code', 'Vetor'], godot: ['code', 'PNG + SpriteFrames'], gpl: ['droplet', '.gpl'] }
  for (const o of val('efmt').querySelectorAll('option')) {
    const b = document.createElement('button'), [ic, sub] = FMT[o.value] ?? ['download', '']
    b.className = 'fmt'; b.dataset.fmt = o.value; b.setAttribute('role', 'radio'); b.innerHTML = icon(ic) + '<span class="tx"><b></b><small></small></span>'
    b.querySelector('b')!.textContent = o.textContent; b.querySelector('small')!.textContent = sub
    b.onclick = () => { val('efmt').value = o.value; panels(true) }
    $('fmtlist').append(b)
  }

  // ------------------------------------------------------------ desempenho
  for (const b of document.querySelectorAll<HTMLButtonElement>('.stress [data-n]')) b.onclick = () => core.spawn(Number(b.dataset.n))
  $('clear').onclick = () => { doc.clearFrames(); core.clearSel(); core.invalidate() }
  $('bench').onclick = () => void core.runBench(10)

  // ------------------------------------------------------------ renomear (no canvas e na árvore)
  let renameEl: HTMLInputElement | null = null
  const nameOf = (k: 'f' | 'c' | 'r' | 'n', id: number): string => (k === 'n' ? ((noteOf(id)?.text || 'Nota vazia').split('\n')[0].slice(0, 40)) : k === 'f' ? core.fname(doc.frames.get(id)) : k === 'c' ? core.cname(doc.conts.get(id)) : (doc.refs.find((r: Ref) => r.id === id)?.name ?? ''))
  function commitName(k: 'f' | 'c' | 'r', id: number, v: string) {
    v = v.trim()
    if (k === 'f') { const f = doc.frames.get(id); if (f) core.change([f], [], [], () => { f.name = v || undefined }) }
    else if (k === 'c') { const q = doc.conts.get(id); if (q) core.change([], [], [q], () => { q.name = v }) }
    else { const r = doc.refs.find((q: Ref) => q.id === id); if (r && v) core.change([], [r], [], () => { r.name = v }) }
    panels(true)
  }
  function attachRename(inp: HTMLInputElement, k: 'f' | 'c' | 'r', id: number, onClose?: () => void) {
    let done = false
    const close = (ok: boolean) => { if (done) return; done = true; if (ok) commitName(k, id, inp.value); inp.remove(); if (renameEl === inp) renameEl = null; onClose?.() }
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') close(true); else if (e.key === 'Escape') close(false) })
    inp.addEventListener('blur', () => close(true))
    inp.addEventListener('pointerdown', e => e.stopPropagation())
    inp.addEventListener('dblclick', e => e.stopPropagation())
    inp.value = k === 'f' && !doc.frames.get(id)?.name ? core.fname(doc.frames.get(id)) : nameOf(k, id)
    let selected = false
    const grab = () => { if (!inp.isConnected || done) return; if (document.activeElement !== inp) inp.focus(); if (!selected) { inp.select(); selected = true } }
    grab(); setTimeout(grab, 0); requestAnimationFrame(grab); setTimeout(grab, 60)   // garante o foco mesmo se a lista for redesenhada logo depois do clique
  }
  function renameOnStage(k: 'f' | 'c' | 'r', id: number, x: number, y: number, w: number) {
    closeRename()
    const inp = document.createElement('input'); inp.className = 'rename-in'; inp.style.left = x + 'px'; inp.style.top = y + 'px'; inp.style.width = w + 'px'; inp.spellcheck = false
    $('stage').appendChild(inp); renameEl = inp; attachRename(inp, k, id)
  }
  function closeRename() { renameEl?.blur(); renameEl = null }
  function renameSelected() {
    core.syncSel()
    const id = S.selCont ? 'cname' : S.selRef ? 'rname' : 'fname'
    if (id === 'fname' && selSet.size !== 1) return
    const e = val(id); e.focus(); e.select()
  }

  // ------------------------------------------------------------ ajuda e estado de salvamento
  let helpEl: HTMLElement | null = null
  function toggleHelp() {
    if (helpEl) { helpEl.remove(); helpEl = null; return }
    const w = document.createElement('div'); w.id = 'helpwin'
    w.innerHTML = `<div class="card" role="dialog" aria-label="Atalhos de teclado"><h3>Atalhos de teclado</h3><p class="s">? ou Esc fecha. No celular: 2 dedos movem e dão zoom, toque com 2 dedos desfaz.</p><div class="cols">${HELP.map(([t, rows]) => `<div><h5>${t}</h5>${rows.map(([a, k]) => `<div class="k"><span>${a}</span><kbd translate="no">${t === 'Ferramentas' ? keyOf(k) : k}</kbd></div>`).join('')}</div>`).join('')}</div></div>`
    w.onclick = e => { if (e.target === w) toggleHelp() }
    document.body.append(w); helpEl = w
  }
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && helpEl) toggleHelp() }, true)
  { const b = document.createElement('button'); b.className = 'help'; b.innerHTML = icon('keyboard'); b.title = 'Atalhos de teclado (?)'; b.setAttribute('aria-label', 'Atalhos de teclado'); b.onclick = toggleHelp; $('zoombox').append(b) }
  const saved = (d: Date) => { $('savestat').textContent = 'salvo às ' + d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) }

  // ------------------------------------------------------------ alinhar, importar, fatiar
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-al]')) b.onclick = () => core.alignFrames(b.dataset.al)
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-di]')) b.onclick = () => core.distributeFrames(b.dataset.di)
  $('aseload').onclick = () => val('asefile').click()
  $('sheetload').onclick = () => val('sheetfile').click()
  val('sheetfile').onchange = e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void core.importSheet(f); (e.target as HTMLInputElement).value = '' }
  val('asefile').onchange = e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void core.importAseprite(f); (e.target as HTMLInputElement).value = '' }
  $('palimport').onclick = () => val('palfile').click()
  val('palfile').onchange = e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void core.importPaletteFile(f); (e.target as HTMLInputElement).value = ''; palKey = '' }
  $('slgo').onclick = () => { const r = S.selRef; if (r) core.sliceSheet(r, Number(val('slw').value), Number(val('slh').value), $('sltrim').getAttribute('aria-pressed') === 'true') }
  $('xgo').onclick = () => { const r = S.selRef; if (r) { core.extractPalette(r, Number(val('xn').value) || 16); palKey = '' } }
  val('fdur').onchange = () => { const f = single(); const v = Math.round(Number(val('fdur').value)); if (f) core.change([f], [], [], () => { f.dur = v >= 10 ? v : undefined }) }
  // opacidade da camada
  let lopBefore: any = null
  val('lop').oninput = () => { const f = single(); if (!f?.layers) return; if (!lopBefore) lopBefore = core.layersState(f); core.layerOpacityLive(f, f.activeLayer, Number(val('lop').value) / 100); $('lopv').textContent = val('lop').value + '%' }
  val('lop').onchange = () => { const f = single(); if (f && lopBefore) core.layerCommit(f, lopBefore); lopBefore = null; layKey = ''; panels(true) }
  $('lmerge').onclick = () => { const f = single(); if (f) core.layerMergeDown(f) }

  // ------------------------------------------------------------ cores do quadro (como "Selection colors" do Figma)
  let selKey = '', selToken: any = null
  const hex6 = (c: number) => '#' + [(c >>> 24) & 255, (c >>> 16) & 255, (c >>> 8) & 255].map(v => v.toString(16).padStart(2, '0')).join('')
  const rgbaOf = (hex: string, a: number) => (((parseInt(hex.slice(1, 3), 16) << 24) | (parseInt(hex.slice(3, 5), 16) << 16) | (parseInt(hex.slice(5, 7), 16) << 8) | a) >>> 0)
  function buildSelColors(frames: Frame[]) {
    const box = $('selcols'); box.replaceChildren()
    const rows: { rgba: number; n: number }[] | null = core.frameColors(frames)
    $('selcount').textContent = rows?.length ? String(rows.length) : ''
    if (!rows) { box.innerHTML = '<p class="hint">Quadro grande demais para listar as cores.</p>'; return }
    if (!rows.length) { box.innerHTML = '<p class="hint">Sem pixels pintados.</p>'; return }
    const max = Math.max(...rows.map(r => r.n))
    for (const row of rows.slice(0, 24)) {
      let cur = row.rgba
      const el = document.createElement('button'); el.className = 'cq'; el.title = 'Trocar esta cor em todo o quadro'
      const bar = document.createElement('i'); bar.className = 'bar'; bar.style.width = Math.max(6, Math.round((row.n / max) * 100)) + '%'
      const dot = document.createElement('i'); dot.className = 'dot'
      const hx = document.createElement('b'); hx.translate = false
      const al = document.createElement('em'); al.translate = false; al.title = 'Opacidade'
      const n = document.createElement('span'); n.textContent = row.n.toLocaleString(locale()) + ' px'; n.title = 'Quantidade de pixels com esta cor'
      const paint = () => {
        const c = hex6(cur), pct = Math.round(((cur & 255) / 255) * 100)
        el.style.setProperty('--c', c); el.style.setProperty('--n', String(row.n))
        dot.style.background = c; bar.style.background = c; hx.textContent = c.slice(1).toUpperCase(); al.textContent = pct + '%'; al.hidden = pct >= 100
      }
      paint()
      const apply = (to: number, live: boolean) => {
        if (to === cur) return
        if (!selToken) selToken = core.recolorBegin(frames)
        core.recolorFrames(frames, cur, to); cur = to
        paint()
        if (!live) { core.recolorEnd(selToken); selToken = null; selKey = ''; panels(true) }
      }
      el.onclick = () => openPicker(el, { hex: hex6(cur), alpha: cur & 255, withAlpha: true, swatches: core.paletteOf(frames[0]),
        onInput: (h, a) => apply(rgbaOf(h, a), true),
        onCommit: (h, a) => { apply(rgbaOf(h, a), true); if (selToken) { core.recolorEnd(selToken); selToken = null } selKey = ''; panels(true) } })
      el.append(bar, dot, hx, al, n); box.append(el)
    }
    if (rows.length > 24) { const m = document.createElement('p'); m.className = 'hint'; m.textContent = `+ ${rows.length - 24} cores menos usadas`; box.append(m) }
  }

  // ------------------------------------------------------------ espaço de trabalho: nome, início e compartilhar
  // menu principal (como o do Figma): o logo abre; o primeiro item volta para a tela inicial
  $('homebtn').onclick = () => {
    if (menuEl && menuAnchor === $('homebtn')) { closeMenu(); return }   // clicar de novo no logo fecha o menu
    const r = $('homebtn').getBoundingClientRect()
    showMenu(r.left, r.bottom + 6, [
      { label: 'Voltar para a tela inicial', fn: () => core.goHome() }, { sep: true, label: '' },
      { label: 'Novo espaço de trabalho', fn: () => core.newWorkspace() },
      { label: 'Abrir arquivo .kixel…', key: 'Ctrl+O', fn: () => val('projfile').click() },
      { label: 'Baixar arquivo .kixel', key: 'Ctrl+S', fn: () => void core.saveProject() },
      { label: 'Importar .aseprite…', fn: () => val('asefile').click() }, { label: 'Importar sprite sheet…', fn: () => val('sheetfile').click() }, { sep: true, label: '' },
      { label: 'Desfazer', key: 'Ctrl+Z', fn: () => { doc.undo(); core.invalidate() } }, { label: 'Refazer', key: 'Ctrl+Shift+Z', fn: () => { doc.redo(); core.invalidate() } },
      { label: 'Selecionar tudo', key: 'Ctrl+A', fn: () => core.selectFrames([...doc.frames.values()].filter((f: Frame) => !f.hidden)) }, { label: 'Ver tudo', key: 'Shift+1', fn: () => core.fitAll() }, { sep: true, label: '' },
      ...(document.body.classList.contains('docked') ? [{ label: 'Exportar…', fn: openExport }, { label: 'Painéis…', fn: () => dispatchEvent(new Event('kx-panelmenu')) }] : []),
      { label: 'Configurações…', key: 'Ctrl+,', fn: settings }, { label: 'Atalhos de teclado', key: '?', fn: () => toggleHelp() }
    ], $('homebtn'))
  }
  val('wsname').onchange = () => core.renameWs(val('wsname').value)
  val('wsname').addEventListener('keydown', e => { e.stopPropagation(); if ((e as KeyboardEvent).key === 'Enter') val('wsname').blur() })
  const setWsName = (n: string) => { val('wsname').value = n }

  // ------------------------------------------------------------ menu de botão direito
  let menuEl: HTMLElement | null = null, menuAnchor: HTMLElement | null = null
  const closeMenu = () => { menuEl?.remove(); menuEl = null; menuAnchor = null }
  function showMenu(x: number, y: number, items: MenuItem[], anchor?: HTMLElement, touch = false) {
    closeMenu(); closeRename(); menuAnchor = anchor ?? null
    let armed = !touch   // menu do toque longo: ignora o clique gerado ao levantar o dedo
    if (touch) window.addEventListener('pointerup', () => setTimeout(() => { armed = true }, 120), { once: true })
    const m = document.createElement('div'); m.className = 'cmenu'; m.setAttribute('role', 'menu')
    for (const it of items) {
      if (it.sep) { m.append(document.createElement('hr')); continue }
      const b = document.createElement('button'); b.disabled = !!it.disabled; b.setAttribute('role', 'menuitem')
      b.innerHTML = `<span>${it.label}</span>${it.key ? `<kbd translate="no">${it.key}</kbd>` : ''}`
      b.onclick = () => { if (!armed) return; closeMenu(); it.fn?.() }
      m.append(b)
    }
    document.body.append(m); menuEl = m
    const r = m.getBoundingClientRect()
    const ty = touch ? (y - r.height - 18 >= 6 ? y - r.height - 18 : y + 30) : y   // no toque, o menu aparece longe do dedo
    m.style.left = Math.max(6, Math.min(x, innerWidth - r.width - 6)) + 'px'; m.style.top = Math.max(6, Math.min(ty, innerHeight - r.height - 6)) + 'px'
  }
  window.addEventListener('pointerdown', e => { if (menuEl && !menuEl.contains(e.target as Node) && !(menuAnchor && menuAnchor.contains(e.target as Node))) closeMenu() }, true)
  window.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu() }, true)
  window.addEventListener('blur', closeMenu); window.addEventListener('resize', closeMenu)
  function openExport() { tab = 'exportar'; showPanel('exportar'); sheet(matchMedia('(max-width:900px)').matches ? 'right' : null); panels(true) }

  // ------------------------------------------------------------ animação (contêiner = sequência de quadros; o player fica na tela, em player.ts)
  const fpsOf = (k: Cont) => k.fps ?? 8
  // animação em foco: o contêiner selecionado ou o contêiner do quadro selecionado
  function animK(): Cont | null {
    if (S.selCont) return S.selCont as Cont
    const f = single() ?? frameList()[0]; if (!f || f.parent === undefined) return null
    return (doc.conts.get(f.parent) as Cont) ?? null
  }
  $('mkanim2').onclick = () => core.newAnimation()
  $('zundo').onclick = () => $('undo').click(); $('zredo').onclick = () => $('redo').click()
  $('nonenew').onclick = () => core.setTool('frame')
  function syncAnim() {
    const k = animK(), nF = frameList().length
    show('animempty', !k); show('animbox', !!k)
    for (const id of ['atitle', 'aetitle']) { $(id).textContent = k ? core.cname(k) : 'Animação'; $(id).translate = !k }
    if (!k) { $('animemptyt').textContent = nF >= 2 ? '' : nF === 1 ? 'Este quadro não está numa animação. Selecione 2 ou mais para criar uma.' : 'Selecione um quadro da animação, ou 2 ou mais para criar uma.'; show('mkanim2', nF >= 2); return }
    const list: Frame[] = core.animFrames(k), same = core.animSame(list)
    $('animnote').textContent = !k.anim ? '' : list.length < 2 ? 'Coloque 2 ou mais quadros do mesmo tamanho aqui dentro.' : same ? `${list.length} quadros.` : 'Os quadros têm tamanhos diferentes. Deixe todos iguais para exportar.'
    { // chips das ações (tags): trocam o que o player e as exportações usam
      const row = $('animtags'), tg: any[] = k.tags ?? [], key = JSON.stringify([k.id, tg.map(t => [t.id, t.name]), k.tag ?? 0])
      if (row.dataset.k !== key) {
        row.dataset.k = key; row.replaceChildren()
        const chip = (label: string, id: number | undefined, on: boolean) => { const b = document.createElement('button'); b.className = 'tg' + (on ? ' on' : ''); b.textContent = label; b.translate = id === undefined; b.onclick = () => core.setTag(k, id); row.append(b) }
        if (tg.length) { chip('Todos', undefined, !tg.some(t => t.id === k.tag)); for (const t of tg) chip(t.name, t.id, t.id === k.tag) }
      }
      row.hidden = !tg.length
    }
    $('animtoggle').setAttribute('aria-pressed', String(!!k.anim)); show('animopts', true); show('orderrow', !!k.order)
    if (document.activeElement !== val('fps')) val('fps').value = String(fpsOf(k))
    const can = list.length >= 2 && same
    for (const id of ['gifout', 'aseanim', 'godotout']) $(id).toggleAttribute('disabled', !can)
  }
  $('animtl').onclick = () => { const k = animK(); if (k) core.openTimeline(k) }
  $('animtoggle').onclick = () => { const k = animK(); if (k) core.setAnim(k, !k.anim) }
  val('fps').onchange = () => { const k = animK(); if (k) { k.fps = Math.max(1, Math.min(120, Number(val('fps').value) || 8)); core.touch() } }
  $('animorder').onclick = () => { const k = animK(); if (k) core.setAnimOrder(k, undefined) }
  $('animnew').onclick = () => { const k = animK(); if (k) core.animAddFrame(k) }
  $('gifout').onclick = () => { const k = animK(); if (k) core.exportGif(k, fpsOf(k), val('gifscale').value, ($('gifbg') as HTMLInputElement).checked) }
  $('aseanim').onclick = () => { const k = animK(); if (k) void core.exportAseAnim(k, fpsOf(k)) }
  $('godotout').onclick = () => { const k = animK(); if (k) core.exportGodot(k) }

  // ------------------------------------------------------------ notas
  let noteEd: HTMLTextAreaElement | null = null, noteEdId = 0
  const editingNote = () => (noteEd ? noteEdId : 0)
  function editNote(id: number) {
    closeRename(); noteEd?.blur()
    const n = noteOf(id); if (!n) return
    const a = core.w2s(n.x, n.y), z = core.getCam().zoom
    const ta = document.createElement('textarea'); ta.className = 'note-in'; ta.value = n.text; ta.spellcheck = false
    ta.style.cssText += `;left:${a.x}px;top:${a.y}px;width:${n.w * z}px;height:${n.h * z}px;background:${n.color};font-size:${Math.max(10, n.size * z)}px;padding:${Math.max(4, n.size * z * 0.6)}px`
    $('stage').appendChild(ta); noteEd = ta; noteEdId = id; core.invalidate()
    let done = false
    const close = (ok: boolean) => { if (done) return; done = true; const v = ta.value; ta.remove(); noteEd = null; if (ok && v !== n.text) core.change([], [], [], () => { n.text = v }, false, [n]); core.invalidate(); treeKeyReset() }
    ta.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') close(false) })
    ta.addEventListener('blur', () => close(true)); ta.addEventListener('pointerdown', e => e.stopPropagation()); ta.addEventListener('wheel', e => e.stopPropagation())
    setTimeout(() => { ta.focus(); ta.select() }, 0)
  }
  const treeKeyReset = () => { treeKey = '' }
  const nsel = () => S.selNote
  val('ntext').oninput = () => {}
  $('ntext').addEventListener('change', () => { const n = nsel(); const v = (val('ntext') as unknown as HTMLTextAreaElement).value; if (n && v !== n.text) core.change([], [], [], () => { n.text = v }, false, [n]) })
  val('nw').onchange = () => { const n = nsel(); const v = Number(val('nw').value); if (n && v >= 4) core.change([], [], [], () => { n.w = Math.round(v) }, false, [n]) }
  val('nh').onchange = () => { const n = nsel(); const v = Number(val('nh').value); if (n && v >= 4) core.change([], [], [], () => { n.h = Math.round(v) }, false, [n]) }
  val('nsize').onchange = () => { const n = nsel(); const v = Number(val('nsize').value); if (n && v > 0) core.change([], [], [], () => { n.size = v }, false, [n]) }
  $('ndel').onclick = () => { const n = nsel(); if (n) core.removeNote(n) }
  $('addnote').onclick = () => core.setTool('note')
  { const box = $('ncolors'); for (const col of core.NOTE_COLORS) { const b = document.createElement('button'); b.style.background = col; b.dataset.c = col; b.setAttribute('aria-label', 'Cor ' + col); b.onclick = () => { const n = nsel(); if (n) core.change([], [], [], () => { n.color = col }, false, [n]) }; box.append(b) } }
  // projeto
  val('projfile').onchange = e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void core.importProjectFile(f); (e.target as HTMLInputElement).value = '' }

  // ------------------------------------------------------------ árvore de camadas: quadros, referências e contêineres juntos
  let treeKey = '', thumbs = new Map<number, HTMLCanvasElement>()
  const noteOf = (id: number) => doc.notes.find((n: any) => n.id === id)
  const parentOf = (k: string): number | undefined => { const id = Number(k.slice(2)); return k[0] === 'f' ? doc.frames.get(id)?.parent : k[0] === 'r' ? doc.refs.find((r: Ref) => r.id === id)?.parent : k[0] === 'c' ? doc.conts.get(id)?.parent : undefined }
  const exists = (k: string) => { const id = Number(k.slice(2)); return k[0] === 'n' ? !!noteOf(id) : k[0] === 'f' ? doc.frames.has(id) : k[0] === 'r' ? doc.refs.some((r: Ref) => r.id === id) : doc.conts.has(id) }
  function drawThumb(cv: HTMLCanvasElement, f: Frame) {
    if (f.w * f.h > 262144) { if (!cv.width || cv.width === 24) { cv.width = 48; cv.height = Math.max(1, Math.round(48 * f.h / f.w)) } }
    else if (cv.width !== f.w || cv.height !== f.h) { cv.width = f.w; cv.height = f.h }
    if (f.w * f.h > 262144) return
    const img = new ImageData(f.w, f.h); img.data.set(f.px); cv.getContext('2d')!.putImageData(img, 0, 0)
  }
  const ab = (ic: string, title: string, on: boolean, fn: () => void) => { const b = document.createElement('button'); b.className = 'ab' + (on ? ' keep' : ''); b.innerHTML = icon(ic); b.title = title; b.setAttribute('aria-label', title); b.onclick = e => { e.stopPropagation(); fn() }; b.ondblclick = e => e.stopPropagation(); return b }
  function moveItem(key: string, target: string, pos: 'above' | 'below' | 'into') {
    if (key === target) return
    const kind = key[0], id = Number(key.slice(2)), tid = Number(target.slice(2))
    const f = kind === 'f' ? doc.frames.get(id) : undefined, r = kind === 'r' ? doc.refs.find((q: Ref) => q.id === id) : undefined
    const cn = kind === 'c' ? doc.conts.get(id) : undefined
    let destCont: Cont | undefined = pos === 'into' ? doc.conts.get(tid) : undefined
    if (!destCont) destCont = doc.conts.get(parentOf(target) ?? -1)   // antes ou depois de um item: fica no mesmo grupo dele
    if (cn && destCont) { let p: Cont | undefined = destCont; while (p) { if (p.id === cn.id) return; p = p.parent == null ? undefined : doc.conts.get(p.parent) } }
    const oldParent = (cn ?? f ?? r)?.parent
    const chain = (p: number | undefined): Cont[] => { const c = p === undefined ? undefined : doc.conts.get(p); return c ? [c, ...chain(c.parent)] : [] }
    const fr = f ? [f] : [], rf = r ? [r] : [], cs: Cont[] = [...new Set([...(cn ? [cn] : []), ...chain(destCont?.id), ...chain(oldParent)])]
    core.change(fr, rf, cs, () => {
      doc.dropKey(key)
      const t = doc.zorder.indexOf(target)
      doc.zorder.splice(t < 0 ? doc.zorder.length : pos === 'below' ? t : t + 1, 0, key)
      const item = f ?? r
      if (item) {
        item.parent = destCont?.id
        if (destCont && !destCont.group) { const pd = Math.max(3, Math.min(8, Math.round(Math.max(item.w, item.h) * 0.2))); const b = { x: Math.min(destCont.x, item.x - pd), y: Math.min(destCont.y, item.y - pd), x2: Math.max(destCont.x + destCont.w, item.x + item.w + pd), y2: Math.max(destCont.y + destCont.h, item.y + item.h + pd) }; destCont.x = Math.round(b.x); destCont.y = Math.round(b.y); destCont.w = Math.round(b.x2 - b.x); destCont.h = Math.round(b.y2 - b.y) }
      } else if (cn) {
        cn.parent = destCont?.id
        if (destCont && !destCont.group) { const pad = 8, x = Math.min(destCont.x, cn.x - pad), y = Math.min(destCont.y, cn.y - pad), x2 = Math.max(destCont.x + destCont.w, cn.x + cn.w + pad), y2 = Math.max(destCont.y + destCont.h, cn.y + cn.h + pad); destCont.x=x; destCont.y=y; destCont.w=x2-x; destCont.h=y2-y }
      }
      core.fitGroups([oldParent, destCont?.id])
    }, true)
  }
  let dragKey = ''
  function buildTree() {
    const tree = $('tree'); tree.replaceChildren(); thumbs = new Map()
    const order: string[] = [...doc.zorder].reverse().filter(exists)
    let rows = 0
    const add = (k: string, depth: number) => {
      if (rows >= MAXROWS) return
      rows++
      const kind = k[0] as 'f' | 'r' | 'c' | 'n', id = Number(k.slice(2))
      const el = document.createElement('div'); el.className = 'tr'; el.style.setProperty('--d', String(depth)); el.draggable = true; el.dataset.key = k; el.setAttribute('role', 'treeitem')
      let on = false, off = false, extra = ''
      const docked = document.body.classList.contains('docked')
      if (docked && kind !== 'c') { const sp = document.createElement('span'); sp.className = 'tw'; el.append(sp) }
      if (kind === 'f') {
        const f = doc.frames.get(id)!; on = selSet.has(f); off = !!f.hidden; extra = `${f.w}×${f.h}`
        const cv = document.createElement('canvas'); drawThumb(cv, f); thumbs.set(id, cv); el.append(cv)
      } else if (kind === 'n') {
        const n = noteOf(id)!; on = S.selNote === n
        const ic = document.createElement('span'); ic.className = 'ic'; ic.innerHTML = icon('note'); el.append(ic)
        if (document.body.classList.contains('docked')) { const th = document.createElement('span'); th.className = 'nth'; th.style.background = n.color; el.append(th); el.classList.add('hasnth') }
      } else if (kind === 'r') {
        const r = doc.refs.find((q: Ref) => q.id === id)!; on = S.selRef === r; off = !!r.hidden; extra = `${r.nw}×${r.nh}`
        const ic = document.createElement('span'); ic.className = 'ic'; ic.innerHTML = icon('image'); el.append(ic)
        if (document.body.classList.contains('docked')) {
          const cv = document.createElement('canvas'); cv.width = 72; cv.height = Math.max(1, Math.round(72 * r.src.height / r.src.width))
          cv.getContext('2d')!.drawImage(r.src, 0, 0, cv.width, cv.height); el.append(cv); el.classList.add('hasnth')
        }
      } else {
        const cn = doc.conts.get(id)!
        // fechado, o contêiner aparece escolhido quando o quadro em edição é um dos dele
        on = S.selCont === cn || (document.body.classList.contains('docked') && !!cn.collapsed && S.sel?.parent === id)
        const ch = document.createElement('span'); ch.className = 'ic tg-open'; ch.innerHTML = icon(cn.collapsed ? 'chevr' : 'chevd'); ch.style.cursor = 'pointer'
        ch.onclick = e => { e.stopPropagation(); core.change([], [], [cn], () => { cn.collapsed = !cn.collapsed }) }
        const ic = document.createElement('span'); ic.className = 'ic'; ic.innerHTML = icon(cn.anim ? 'film' : 'folder'); el.append(ch, ic); if (cn.group) el.classList.add('grp')
        const first = doc.members(id).frames[0]
        if (first && !cn.group && docked) { const cv = document.createElement('canvas'); drawThumb(cv, first); el.append(cv); el.classList.add('hasth') }
        const m = doc.members(id)
        extra = String(cn.group ? m.frames.length + m.refs.length + [...doc.conts.values()].filter(k => k.parent === id).length : m.frames.length)
      }
      if (on) el.classList.add('on'); if (off) el.classList.add('off')
      const t = document.createElement('span'); t.className = 't'; t.translate = false; t.textContent = nameOf(kind, id); el.append(t)
      const e = document.createElement('span'); e.className = 'e'; e.textContent = extra; el.append(e)
      if (kind === 'f') { const f = doc.frames.get(id)!; el.append(ab(f.hidden ? 'eyeoff' : 'eye', f.hidden ? 'Mostrar' : 'Ocultar', !!f.hidden, () => core.change([f], [], [], () => { f.hidden = !f.hidden || undefined }))) }
      if (kind === 'r') {
        const r = doc.refs.find((q: Ref) => q.id === id)!
        el.append(ab(r.locked ? 'lock' : 'unlock', r.locked ? 'Desbloquear' : 'Bloquear', r.locked, () => core.change([], [r], [], () => { r.locked = !r.locked })))
        el.append(ab(r.hidden ? 'eyeoff' : 'eye', r.hidden ? 'Mostrar' : 'Ocultar', r.hidden, () => core.change([], [r], [], () => { r.hidden = !r.hidden })))
      }
      el.oncontextmenu = ev => {
        ev.preventDefault()
        if (kind === 'f') { const q = doc.frames.get(id)!; if (!selSet.has(q)) core.selectFrame(q) } else if (kind === 'c') core.selectCont(doc.conts.get(id)!); else if (kind === 'n') core.selectNote(noteOf(id)!); else core.selectRef(doc.refs.find((q: Ref) => q.id === id)!)
        panels(true); const cm = core.getCam(); core.openContext(ev.clientX, ev.clientY, cm.x, cm.y)
      }
      el.onclick = ev => {
        if (kind === 'f') { const f = doc.frames.get(id)!; core.selectFrame(f, ev.shiftKey); if (!ev.shiftKey) core.focusFrame(f) }
        else if (kind === 'c') core.selectCont(doc.conts.get(id)!)
        else if (kind === 'n') { const n = noteOf(id)!; core.selectNote(n); core.fitRect(core.boundsOf([n]), 0.6) }
        else { const r = doc.refs.find((q: Ref) => q.id === id)!; core.selectRef(r); core.fitRect(core.boundsOf([r]), 0.7) }
        panels(true)
      }
      el.ondblclick = () => {
        if (kind === 'n') { editNote(id); return }
        const inp = document.createElement('input'); inp.className = 'ren'; inp.spellcheck = false
        el.draggable = false; t.replaceWith(inp); attachRename(inp, kind, id, () => { treeKey = ''; panels(true) })
      }
      el.ondragstart = ev => { dragKey = k; ev.dataTransfer!.setData('text/plain', k); ev.dataTransfer!.effectAllowed = 'move'; setTimeout(() => el.classList.add('dragging'), 0) }
      el.ondragend = () => { dragKey = ''; el.classList.remove('dragging'); clearDrop() }
      el.ondragover = ev => { if (!dragKey) return; ev.preventDefault(); const p = dropPos(ev, el, kind); clearDrop(); el.classList.add(p === 'above' ? 'dropb' : p === 'below' ? 'dropa' : 'dropi') }
      el.ondragleave = () => { el.classList.remove('dropb', 'dropa', 'dropi') }
      el.ondrop = ev => { ev.preventDefault(); const p = dropPos(ev, el, kind), key = dragKey; dragKey = ''; clearDrop(); if (key) { moveItem(key, k, p); treeKey = ''; panels(true) } }
      tree.append(el)
      if (kind === 'c' && (!doc.conts.get(id)!.collapsed || searching())) for (const ck of order) if (parentOf(ck) === id) add(ck, depth + 1)
    }
    const roots = order.filter(k => parentOf(k) === undefined || !doc.conts.has(parentOf(k)!))
    // a busca olha também o que está dentro dos grupos
    const names = (k: string): string => [nameOf(k[0] as 'f', Number(k.slice(2))), ...(k[0] === 'c' ? order.filter(q => parentOf(q) === Number(k.slice(2))).map(names) : [])].join('\n')
    const groups = treeExtras(roots, names)
    if (!groups) for (const k of roots) add(k, 0)
    else for (const g of groups) { tree.append(g.head); if (g.open) for (const k of g.keys) add(k, 0) }
    if (!order.length) { const m = document.createElement('div'); m.className = 'more'; m.textContent = 'Nenhum objeto'; tree.append(m) }
    else if (rows >= MAXROWS) { const m = document.createElement('div'); m.className = 'more'; m.textContent = `Mostrando ${MAXROWS} de ${order.length.toLocaleString(locale())} itens`; tree.append(m) }
    $('lcount').textContent = `· ${order.length.toLocaleString(locale())}`
  }
  addEventListener('kx-tree', () => { treeKey = ''; panels(true) })
  const dropPos = (ev: DragEvent, el: HTMLElement, kind: string): 'above' | 'below' | 'into' => {
    const r = el.getBoundingClientRect(), y = (ev.clientY - r.top) / r.height
    if (kind === 'c' && y > 0.28 && y < 0.72) return 'into'
    return y < 0.5 ? 'above' : 'below'
  }
  const clearDrop = () => { for (const e of $('tree').querySelectorAll('.dropb,.dropa,.dropi')) e.classList.remove('dropb', 'dropa', 'dropi') }

  // ------------------------------------------------------------ camadas do quadro selecionado
  let layKey = '', dragLayer = 0, layUp = -1
  function drawLayer(cv: HTMLCanvasElement, f: Frame, id: number) {
    const L = f.layers?.find((q: any) => q.id === id), id2 = new ImageData(f.w, f.h); id2.data.set(L ? L.px : f.px)
    cv.getContext('2d')!.putImageData(id2, 0, 0)
  }
  function buildLayers(f: Frame) {
    const box = $('llist'); box.replaceChildren()
    { const act = f.layers?.find((q: any) => q.id === f.activeLayer); $<HTMLSelectElement>('lblend').value = act?.blend ?? 'normal'; $('lblend').toggleAttribute('disabled', !f.layers); $('llock').setAttribute('aria-pressed', String(!!act?.lock)); $('llock').toggleAttribute('disabled', !f.layers); val('lop').disabled = !f.layers; if (document.activeElement !== val('lop')) { val('lop').value = String(Math.round((act?.op ?? 1) * 100)); $('lopv').textContent = val('lop').value + '%' } }
    const L = f.layers ?? [{ id: 1, name: tr('Camada') + ' 1', vis: true }]
    for (const l of [...L].reverse()) {
      const el = document.createElement('div'); el.className = 'ly' + (l.id === f.activeLayer ? ' on' : '') + (l.vis ? '' : ' off')
      const t = document.createElement('span'); t.className = 't'; t.translate = false; t.textContent = l.name
      const th = document.createElement('canvas'); th.className = 'lth'; th.dataset.layer = String(l.id); th.width = f.w; th.height = f.h; drawLayer(th, f, l.id)
      el.append(ab(l.vis ? 'eye' : 'eyeoff', l.vis ? 'Ocultar camada' : 'Mostrar camada', !l.vis, () => core.layerToggle(f, l.id)), th, t)
      if ((l as { lock?: boolean }).lock) { const lk = document.createElement('span'); lk.className = 'lk'; lk.innerHTML = icon('lock'); el.append(lk) }
      el.draggable = !!f.layers
      el.ondragstart = ev => { dragLayer = l.id; ev.dataTransfer!.setData('text/plain', 'layer'); ev.dataTransfer!.effectAllowed = 'move' }
      el.ondragend = () => { dragLayer = 0; for (const q of box.querySelectorAll('.dropi')) q.classList.remove('dropi') }
      el.ondragover = ev => { if (dragLayer) { ev.preventDefault(); el.classList.add('dropi') } }
      el.ondragleave = () => el.classList.remove('dropi')
      el.ondrop = ev => { ev.preventDefault(); el.classList.remove('dropi'); const id = dragLayer; dragLayer = 0; if (id && f.layers) { const to = f.layers.findIndex(q => q.id === l.id); core.layerReorder(f, id, to) } }
      el.onclick = () => { core.layerSetActive(f, l.id); panels(true) }
      el.ondblclick = () => {
        const inp = document.createElement('input'); inp.className = 'ren'; inp.value = l.name; inp.spellcheck = false; t.replaceWith(inp)
        let done = false; const end = (ok: boolean) => { if (done) return; done = true; if (ok) core.layerRename(f, l.id, inp.value); layKey = ''; panels(true) }
        inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false) }; inp.onblur = () => end(true); inp.onpointerdown = e => e.stopPropagation()
        setTimeout(() => { inp.focus(); inp.select() }, 0)
      }
      box.append(el)
    }
  }

  // ------------------------------------------------------------ aba Desenho: cores em cima, camadas embaixo
  const draw_ = $('draw'), split = $('dsplit'), bot = $('dbot')
  const setH = (h: number, save = true) => { const v = Math.round(Math.max(150, Math.min(h, draw_.clientHeight - 120))); draw_.style.setProperty('--lh', v + 'px'); if (save) store.set('kixel-lh', String(v)) }
  { const h = Number(store.get('kixel-lh')); if (h) draw_.style.setProperty('--lh', h + 'px') }
  split.onpointerdown = e => { e.preventDefault(); split.setPointerCapture(e.pointerId); split.onpointermove = m => setH(bot.getBoundingClientRect().bottom - m.clientY) }
  split.onlostpointercapture = () => { split.onpointermove = null }
  split.ondblclick = () => { draw_.style.removeProperty('--lh'); store.set('kixel-lh', '') }
  split.onkeydown = e => { if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return; e.preventDefault(); e.stopPropagation(); setH(bot.offsetHeight + (e.key === 'ArrowUp' ? 24 : -24)) }
  for (const b of draw_.querySelectorAll<HTMLButtonElement>('[data-fold]')) {
    const k = b.dataset.fold!
    const apply = (on: boolean) => { draw_.classList.toggle(k, on); b.setAttribute('aria-expanded', String(!on)) }
    apply(store.get('kixel-' + k) === '1')
    b.onclick = () => { const on = !draw_.classList.contains(k); apply(on); store.set('kixel-' + k, on ? '1' : '') }
  }

  // ------------------------------------------------------------ painel contextual
  let tab = 'cor'
  for (const b of document.querySelectorAll<HTMLButtonElement>('#tabs [data-tab]')) b.onclick = () => { tab = b.dataset.tab!; panels(true) }
  function panels(force = false) {
    core.syncSel()
    const frames = frameList(), nF = frames.length, f1 = single(), k = S.selCont as Cont | null, r = S.selRef as Ref | null, draw = DRAW.includes(S.tool)
    const note = S.selNote as any, none = !nF && !k && !r && !note
    const tabs = nF > 0, ka = animK(), T = tab
    // nas docas cada assunto tem o próprio painel: tudo que se aplica à seleção aparece
    const dk = document.body.classList.contains('docked'), at = (n: string) => dk || T === n
    // abas fixas: o conteúdo muda com a seleção, nunca com a ferramenta
    $('tabq').textContent = nF ? 'Quadro' : k ? 'Contêiner' : note ? 'Nota' : r ? 'Imagem' : 'Quadro'
    for (const b of document.querySelectorAll<HTMLElement>('#tabs [data-tab]')) { const on = b.dataset.tab === T; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)) }
    $('right').classList.toggle('drawing', at('cor')); show('draw', at('cor')); show('dbot', nF === 1); show('dsplit', nF === 1)
    show('s-color', at('cor')); show('s-sel', at('cor') && tabs)
    show('s-frame', at('quadro') && tabs); show('s-layers', at('cor') && nF === 1); show('s-bg', at('quadro') && tabs); show('s-align', at('quadro') && nF >= 2); show('s-adjust', at('quadro') && tabs)
    show('s-cont', at('quadro') && !!k); show('s-note', at('quadro') && !!note); show('s-ref', at('quadro') && !!r); show('s-none', at('quadro') && none); show('s-refadd', at('quadro') && none)
    show('s-anim', at('anim')); show('s-animexp', at('exportar') && !!ka); show('s-export', at('exportar') && tabs); show('s-expempty', at('exportar') && !tabs && !ka)
    // árvore
    const key = `${doc.version}|${doc.zorder.length}|${[...selSet].map((x: Frame) => x.id).join(',')}|${S.selCont?.id ?? 0}|${S.selRef?.id ?? 0}`
    if (key !== treeKey && !document.querySelector('#tree input.ren')) { treeKey = key; buildTree() }
    else for (const x of selSet as Set<Frame>) { const cv = thumbs.get(x.id); if (cv) drawThumb(cv, x) }
    // cores do quadro
    if (tabs && (tab === 'cor' || document.body.classList.contains('docked'))) {
      const sk = `${frames.map((x: Frame) => x.id).join()}|${core.uploadCount()}`
      if ((sk !== selKey || force) && !document.querySelector('#selcols input:focus') && !selToken) { selKey = sk; buildSelColors(frames) }
    }
    // paleta e cor
    if (S.sel?.palId && S.sel.palId !== S.defaultPal) { S.defaultPal = S.sel.palId; store.set('kixel-pal', S.defaultPal) }
    renderPalette()
    // quadro
    if (nF) {
      $('qtitle').textContent = nF === 1 ? 'Quadro' : `${nF} quadros`
      val('fname').disabled = nF !== 1; val('px').disabled = val('py').disabled = val('pw').disabled = val('ph').disabled = nF !== 1
      if (f1) { setVal('fname', core.fname(f1)); setVal('px', String(f1.x)); setVal('py', String(f1.y)); setVal('pw', String(f1.w)); setVal('ph', String(f1.h)) }
      else { setVal('fname', 'Vários'); for (const id of ['px', 'py', 'pw', 'ph']) setVal(id, '') }
      $('group').hidden = false; show('durrow', !!f1 && f1.parent !== undefined); if (f1) setVal('fdur', f1.dur ? String(f1.dur) : '')
      { const bg = f1?.bg ?? frames[0].bg; $('fbg').style.background = bg ?? 'repeating-conic-gradient(#c2c2c6 0 25%, #9a9a9e 0 50%) 0 0/8px 8px' }
      const sw = $('bgsw'), cols: string[] = core.paletteOf(f1 ?? frames[0]).slice(0, 16), swKey = cols.join()
      if (sw.dataset.k !== swKey) { sw.dataset.k = swKey; sw.replaceChildren(); for (const h of cols) { const b = document.createElement('button'); b.style.background = h; b.title = 'Fundo ' + h; b.setAttribute('aria-label', 'Fundo ' + h); b.onclick = () => { val('fbg').value = h; const l = frameList(); core.change(l, [], [], () => { for (const f of l) { f.bg = h; f.trace = false } }) }; sw.append(b) } }
      $('fbgnone').classList.toggle('on', !(f1 ?? frames[0]).bg)
      const info = nF === 1 ? `${core.fname(f1!)} · ${f1!.w} × ${f1!.h} px` : `${nF} quadros: um PNG para cada`
      $('einfo').textContent = info
      $('etitle').textContent = nF === 1 ? 'Exportar quadro' : `Exportar ${nF} quadros`
      const sc = val('escale').value; $('esize').textContent = nF === 1 ? `Sai com ${f1!.w * core.exportScale(f1!, sc)} × ${f1!.h * core.exportScale(f1!, sc)} px (${core.exportScale(f1!, sc)}×)` : 'Um arquivo por quadro'
      $('ecopy').hidden = nF !== 1
    }
    if (f1) {
      const lk = `${f1.id}|${f1.activeLayer}|${(f1.layers ?? []).map((l: any) => l.id + l.name + l.vis + (l.op ?? 1)).join(',')}`
      if ((lk !== layKey || force) && !document.querySelector('#llist input.ren')) { layKey = lk; layUp = core.uploadCount(); buildLayers(f1) }
      else if (layUp !== core.uploadCount()) { layUp = core.uploadCount(); for (const cv of $('llist').querySelectorAll<HTMLCanvasElement>('canvas.lth')) drawLayer(cv, f1, Number(cv.dataset.layer)) }
    }
    // nota
    if (note) {
      const ta = $('ntext') as unknown as HTMLTextAreaElement; if (document.activeElement !== ta && ta.value !== note.text) ta.value = note.text
      setVal('nw', String(note.w)); setVal('nh', String(note.h)); setVal('nsize', String(note.size))
      for (const b of $('ncolors').querySelectorAll('button')) b.classList.toggle('on', (b as HTMLElement).dataset.c === note.color)
    }
    // exportar: opções conforme o formato
    if (nF || true) {
      const fmt = val('efmt').value, notes: Record<string, string> = { png: 'PNG ampliado sem borrar.', ase: 'Mantém as camadas. Vários quadros do mesmo tamanho podem ir como animação.', sheet: 'Junta os quadros selecionados numa imagem só e gera um JSON com as posições (formato do Aseprite, aceito em Godot, Phaser e outros). Dá para deixar espaço entre eles e cortar o vazio.', svg: 'Cada pixel vira um quadrado vetorial.', gpl: 'Paleta em .gpl, abre no Aseprite, GIMP e Krita.' }
      $('efmtnote').textContent = notes[fmt]
      for (const b of $('fmtlist').querySelectorAll<HTMLElement>('.fmt')) { const on = b.dataset.fmt === fmt; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)) }
      show('sheetopts', fmt === 'sheet'); show('escalerow', fmt === 'png' || fmt === 'svg'); show('ebgrow', fmt !== 'gpl' && fmt !== 'ase'); show('eanimrow', false)
      show('eanimrow', fmt === 'ase' && nF > 1); $('ecopy').hidden = nF !== 1 || fmt !== 'png'
      if (fmt === 'ase') { show('ebgrow', nF > 1) ; for (const l of $('ebgrow').querySelectorAll('label')) (l as HTMLElement).hidden = l.id !== 'eanimrow' }
      else for (const l of $('ebgrow').querySelectorAll('label')) (l as HTMLElement).hidden = l.id === 'eanimrow'
      $('export').lastChild!.textContent = fmt === 'gpl' ? 'Baixar paleta' : 'Baixar'
    }
    // contêiner
    syncAnim()
    if (k) { setVal('cname', core.cname(k)); setVal('cx', String(k.x)); setVal('cy', String(k.y)); setVal('cw', String(k.w)); setVal('ch', String(k.h)) }
    // referência
    if (r) {
      setVal('rname', r.name); const pc = Math.round(r.opacity * 100); setVal('refop', String(pc)); $('refopv').textContent = pc + '%'
      $('reflock').setAttribute('aria-pressed', String(r.locked)); $('refabove').setAttribute('aria-pressed', String(r.above))
      for (const b of document.querySelectorAll<HTMLElement>('#rtabs [data-rtab]')) b.classList.toggle('on', b.dataset.rtab === rtab)
      show('r-img', rtab === 'img'); show('r-use', rtab === 'use')
    }
    core.syncStrip()
    dispatchEvent(new Event('kx-panels'))
    // barra
    $('empty').hidden = !!(doc.frames.size || doc.refs.length || doc.notes.length || doc.conts.size) || document.body.dataset.view !== 'editor'
    syncZoom()
    const info = core.perfInfo()
    if (!$('perf').hasAttribute('open')) return
    $('stats').innerHTML = `<b>${info.idle ? 'ocioso' : info.fps + ' fps'}</b> · render ${info.cpuMs.toFixed(1)} ms · quadros ${doc.frames.size.toLocaleString(locale())} · visíveis ${info.visible.toLocaleString(locale())} · chamadas ${info.calls} · zoom ${Math.round(info.zoom * 100)}%<br><span class="dim" translate="no">${info.gpu}</span>`
  }

  return { setWsName, saved, toggleHelp, showMenu, openExport, editNote, editingNote, init() { hydrateIcons(); ctxSync(); renderPalette(); recentChanged(); toolChanged(S.tool); panels(true) }, panels, sheet, closeRename, syncZoom, toolCursor, renameOnStage, renameSelected, ctxSync, toast, colorChanged, recentChanged, toolChanged }
}
