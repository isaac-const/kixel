// Configurações do editor: aparência, prévia, linha do tempo e atalhos das ferramentas. Ficam guardadas no navegador.
import { LANGS, getLang, setLang, type Lang } from './i18n'
import { icon } from './icons'

export const ACCENTS: [string, string][] = [['#4de3b5', 'Verde'], ['#6ea8ff', 'Azul'], ['#b69cff', 'Roxo'], ['#ff7ab6', 'Rosa'], ['#ffb454', 'Laranja'], ['#a3e635', 'Limão']]
export const CHECKS: Record<string, { name: string; a: number[]; b: number[] }> = {
  light: { name: 'Claro', a: [0.60, 0.60, 0.62], b: [0.76, 0.76, 0.78] },
  mid: { name: 'Médio', a: [0.36, 0.36, 0.39], b: [0.45, 0.45, 0.48] },
  dark: { name: 'Escuro', a: [0.17, 0.17, 0.20], b: [0.23, 0.23, 0.26] },
  white: { name: 'Branco', a: [0.90, 0.90, 0.92], b: [0.98, 0.98, 0.99] }
}
export type Cfg = { accent: string; check: string; side: 'right' | 'left'; preview: number; strip: boolean; keys: Record<string, string>; float: boolean }
const DEF: Cfg = { accent: ACCENTS[0][0], check: 'dark', side: 'right', preview: 100, strip: true, keys: {}, float: true }
function load(): Cfg {
  try {
    const c = { ...DEF, ...JSON.parse(localStorage.getItem('kixel-cfg') || '{}') } as Cfg
    if (!CHECKS[c.check]) c.check = DEF.check
    if (!/^#[0-9a-f]{6}$/i.test(c.accent)) c.accent = DEF.accent
    c.keys = { ...c.keys }
    // o visual novo vem com o xadrez escuro; quem estava no claro padrão muda uma vez
    if (!localStorage.getItem('kixel-look2')) { localStorage.setItem('kixel-look2', '1'); if (c.check === 'light') c.check = 'dark' }
    return c
  } catch { return { ...DEF, keys: {} } }
}
export const cfg = load()
const listeners: (() => void)[] = []
export const onCfg = (fn: () => void) => { listeners.push(fn) }
export function accentAlpha(a: number) { const n = parseInt(cfg.accent.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})` }

export function applyCfg() {
  const s = document.documentElement.style
  s.setProperty('--acc', cfg.accent)
  document.body.classList.toggle('panel-left', cfg.side === 'left')
  document.body.classList.toggle('float', cfg.float)
  for (const fn of listeners) fn()
}
function set<K extends keyof Cfg>(k: K, v: Cfg[K]) { cfg[k] = v; try { localStorage.setItem('kixel-cfg', JSON.stringify(cfg)) } catch { /* sem armazenamento */ } applyCfg() }
export const setStrip = (on: boolean) => set('strip', on)
export const setFloat = (on: boolean) => set('float', on)

// ---- atalhos das ferramentas: a chave é a letra original da ferramenta
/** Letras com função fixa: espelho (X, Y), laço (Q) e varinha (W). */
const FIXED = ['x', 'y', 'q', 'w']
export const keyOf = (original: string) => (cfg.keys[original.toLowerCase()] ?? original).toUpperCase()
/** Converte a tecla apertada na letra original da ferramenta ('' quando a letra ficou sem função). */
export function translateKey(k: string) {
  if (!/^[a-z]$/.test(k)) return k
  for (const [orig, c] of Object.entries(cfg.keys)) if (c === k) return orig
  return cfg.keys[k] ? '' : k
}
function assign(tools: string[], orig: string, key: string) {
  if (!/^[a-z]$/.test(key) || FIXED.includes(key)) return false
  const now = (o: string) => cfg.keys[o] ?? o, keys = { ...cfg.keys }, other = tools.find(o => o !== orig && now(o) === key)
  if (other) keys[other] = now(orig)
  keys[orig] = key
  for (const [o, c] of Object.entries(keys)) if (o === c) delete keys[o]
  set('keys', keys); return true
}

// ---- janela
let win: HTMLElement | null = null
export function closeSettings() { win?.remove(); win = null }
export function openSettings(tools: [string, string][], shortcuts: () => void) {
  closeSettings()
  const w = document.createElement('div'); w.id = 'setwin'
  const draw = () => {
    const radio = (on: boolean) => `aria-pressed="${on}"`
    w.innerHTML = `<div class="card" role="dialog" aria-label="Configurações"><header><h3>Configurações</h3><button class="x" aria-label="Fechar" title="Fechar (Esc)">${icon('close')}</button></header>
      <div class="sr"><span>Cor de destaque</span><div class="sw">${ACCENTS.map(([h, n]) => `<button data-accent="${h}" style="background:${h}" title="${n}" aria-label="${n}" ${radio(cfg.accent === h)}></button>`).join('')}</div></div>
      <div class="sr"><span>Fundo xadrez</span><div class="sw">${Object.entries(CHECKS).map(([id, c]) => { const rgb = (v: number[]) => `rgb(${v.map(x => Math.round(x * 255)).join(',')})`; return `<button data-check="${id}" style="background:repeating-conic-gradient(${rgb(c.a)} 0 25%,${rgb(c.b)} 0 50%) 0 0/12px 12px" title="${c.name}" aria-label="${c.name}" ${radio(cfg.check === id)}></button>` }).join('')}</div></div>
      <div class="sr dockonly"><span>Painéis</span><div class="kb"><button data-do="swap">Trocar os lados</button><button data-do="dockreset">Redefinir para o padrão</button></div></div>
      <label class="sr"><span>Opacidade da prévia do lápis</span><span class="rg"><input id="setpreview" type="range" min="0" max="100" step="5" value="${cfg.preview}" /><b>${cfg.preview}%</b></span></label>
      <label class="sr"><span>Linha do tempo nas animações</span><input id="setstrip" type="checkbox" ${cfg.strip ? 'checked' : ''} /></label>
      <label class="sr"><span>Janela de prévia</span><input id="setfloat" type="checkbox" ${cfg.float ? 'checked' : ''} /></label>
      <label class="sr"><span>Idioma</span><select id="setlang" translate="no">${LANGS.map(l => `<option value="${l.id}" ${getLang() === l.id ? 'selected' : ''}>${l.name}</option>`).join('')}</select></label>
      <details class="sk"><summary>Atalhos das ferramentas</summary><div class="keys">${tools.map(([orig, name]) => `<label><span>${name}</span><input data-key="${orig}" value="${keyOf(orig)}" maxlength="1" readonly /></label>`).join('')}</div>
        <div class="kb"><button data-do="reset">Voltar ao padrão</button><button data-do="all">Ver todos os atalhos</button></div></details></div>`
  }
  draw()
  w.onclick = e => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('button'), d = t?.dataset
    if (e.target === w || t?.classList.contains('x')) return closeSettings()
    if (!d) return
    if (d.accent) set('accent', d.accent); else if (d.check) set('check', d.check); else if (d.side) set('side', d.side as Cfg['side'])
    else if (d.do === 'swap' || d.do === 'dockreset') return void dispatchEvent(new Event(d.do === 'swap' ? 'dock-swap' : 'dock-reset'))
    else if (d.do === 'reset') set('keys', {}); else if (d.do === 'all') { closeSettings(); return shortcuts() } else return
    const open = w.querySelector('details')!.open; draw(); w.querySelector('details')!.open = open
  }
  w.oninput = e => { const t = e.target as HTMLInputElement; if (t.id === 'setpreview') { set('preview', Number(t.value)); t.nextElementSibling!.textContent = t.value + '%' } }
  w.onchange = e => { const t = e.target as HTMLInputElement; if (t.id === 'setstrip') set('strip', t.checked); if (t.id === 'setfloat') set('float', t.checked); if (t.id === 'setlang') { setLang(t.value as Lang); draw() } }
  w.onkeydown = e => {
    e.stopPropagation()
    const t = e.target as HTMLInputElement
    if (e.key === 'Escape') { e.preventDefault(); return closeSettings() }
    if (t.dataset.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      if (assign(tools.map(x => x[0]), t.dataset.key, e.key.toLowerCase())) for (const i of w.querySelectorAll<HTMLInputElement>('input[data-key]')) i.value = keyOf(i.dataset.key!)
    }
  }
  w.tabIndex = -1; document.body.append(w); win = w; w.querySelector<HTMLElement>('.x')!.focus()
}
