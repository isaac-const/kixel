// Linha do tempo embaixo (lista de animações e quadros numa régua de tempo) e janela flutuante de prévia.
// As duas dividem a mesma reprodução: tocar numa mexe na outra.
import type { Cont, Frame } from './doc'
import { icon } from './icons'
import { cfg, setStrip, setFloat } from './settings'

type Loop = 'pingpong' | 'reverse' | undefined
export type StripCtx = {
  current(): { k: Cont; frames: Frame[]; sel: Frame | null } | null
  anims(): { k: Cont; frames: Frame[]; name: string; on: boolean; pick(): void }[]; shown(): Frame | null; newAnim(): void
  playList(k: Cont): Frame[]; pixels(f: Frame): Uint8Array; uploads(): number
  pick(f: Frame): void; add(k: Cont): void; reorder(k: Cont, ids: number[]): void; setFps(k: Cont, fps: number): void; openTags(k: Cont): void
  loop(k: Cont): Loop; setLoop(k: Cont, m: Loop): void; onion(): boolean; toggleOnion(): void; dup(k: Cont, f: Frame): void; del(k: Cont, f: Frame): void
}

function paint(cv: HTMLCanvasElement, f: Frame, px: Uint8Array) {
  if (cv.width !== f.w || cv.height !== f.h) { cv.width = f.w; cv.height = f.h }
  const id = new ImageData(f.w, f.h); id.data.set(px); cv.getContext('2d')!.putImageData(id, 0, 0)
}

const btn = (cls: string, title: string, ic: string) => `<button class="${cls}" title="${title}" aria-label="${title}">${icon(ic)}</button>`
const TRANSPORT = () => btn('sprev', 'Quadro anterior', 'skipb') + btn('splay', 'Tocar ou pausar', 'play') + btn('snext', 'Próximo quadro', 'skipf')

export function initStrip(c: StripCtx) {
  const el = document.getElementById('strip')!
  el.innerHTML = `<div class="sanims"><div class="slist" role="listbox" aria-label="Animações"></div><button class="snew">${icon('plus')}<span>Animação</span></button></div>
    <div class="smain">
      <div class="sbar">${TRANSPORT()}<span class="stime" translate="no"><b></b><span></span></span><span class="sp"></span>
        <label class="sfps" title="Quadros por segundo"><input type="number" min="1" max="120" aria-label="Quadros por segundo" /><i>fps</i></label>
        <select class="sloop" aria-label="Modo de reprodução"><option value="">Em sequência</option><option value="pingpong">Vai e volta</option><option value="reverse">Ao contrário</option></select>
        ${btn('sonion', 'Onion skin', 'onion')}<span class="vsep"></span>${btn('sdup', 'Duplicar quadro', 'dup')}${btn('sdel', 'Excluir quadro', 'del')}${btn('stags', 'Ordem e tags', 'listord')}${btn('sclose', 'Esconder a linha do tempo', 'close')}
      </div>
      <div class="sscroll"><div class="sframes" role="listbox" aria-label="Quadros da animação"></div><button class="sadd" title="Novo quadro na animação" aria-label="Novo quadro na animação">${icon('plus')}</button></div>
    </div>`
  const fl = document.createElement('div'); fl.id = 'fprev'; fl.hidden = true
  fl.innerHTML = `<div class="fh"><b>Prévia</b>${btn('fclose', 'Fechar prévia', 'close')}</div><div class="fv"><canvas width="16" height="16"></canvas></div><div class="ft">${TRANSPORT()}<small translate="no"></small></div>`
  document.getElementById('stage')!.append(fl)

  const q = <T extends HTMLElement>(s: string) => el.querySelector(s) as T
  const list = q('.sframes'), anims = q('.slist'), fps = q<HTMLInputElement>('.sfps input'), loop = q<HTMLSelectElement>('.sloop')
  const view = fl.querySelector('canvas')!, rate = fl.querySelector('small')!
  let key = '', akey = '', up = -1, aup = -1, playing = false, raf = 0, idx = 0, last = 0, drag = 0, head: HTMLElement | null = null

  const playIcons = () => { for (const b of document.querySelectorAll('#strip .splay, #fprev .splay')) b.innerHTML = icon(playing ? 'pause' : 'play') }
  const durOf = (k: Cont, f: Frame) => f.dur ?? 1000 / (k.fps ?? 8)
  const stop = () => { if (!playing) return; playing = false; cancelAnimationFrame(raf); playIcons(); up = -1; sync() }

  /** Marca o quadro que está aparecendo: cursor na régua, tempo e janela flutuante. */
  function mark(k: Cont, frames: Frame[], f: Frame, frac = 0) {
    const i = frames.indexOf(f); if (i < 0) return
    const before = frames.slice(0, i).reduce((s, g) => s + durOf(k, g), 0), total = frames.reduce((s, g) => s + durOf(k, g), 0)
    q('.stime b').textContent = String(Math.round(before + frac * durOf(k, f)))
    q('.stime span').textContent = ` / ${Math.round(total)} ms`
    const b = list.children[i] as HTMLElement | undefined
    if (b && head) head.style.transform = `translateX(${b.offsetLeft + frac * b.offsetWidth}px)`
    for (const x of list.children) x.classList.toggle('now', playing && x === b)
  }

  function tick(now: number) {
    const cur = c.current(); if (!cur || !playing) return stop()
    const seq = c.playList(cur.k); if (!seq.length) return stop()
    let f = seq[idx % seq.length]
    if (now - last >= durOf(cur.k, f)) { last = now; idx++; f = seq[idx % seq.length]; paint(view, f, c.pixels(f)) }
    mark(cur.k, cur.frames, f, Math.min(1, Math.max(0, (now - last) / durOf(cur.k, f))))
    raf = requestAnimationFrame(tick)
  }
  function toggle() {
    if (playing) return stop()
    const cur = c.current(); if (!cur) return
    const seq = c.playList(cur.k); idx = Math.max(0, cur.sel ? seq.indexOf(cur.sel) : 0); last = performance.now(); playing = true
    if (seq[idx]) paint(view, seq[idx], c.pixels(seq[idx]))
    playIcons(); raf = requestAnimationFrame(tick)
  }
  function step(d: number) {
    stop(); const cur = c.current(); if (!cur) return
    const n = cur.frames.length, i = cur.sel ? cur.frames.indexOf(cur.sel) : 0
    c.pick(cur.frames[(i + d + n) % n])
  }
  for (const root of [el, fl]) {
    (root.querySelector('.splay') as HTMLElement).onclick = toggle;
    (root.querySelector('.sprev') as HTMLElement).onclick = () => step(-1);
    (root.querySelector('.snext') as HTMLElement).onclick = () => step(1)
  }
  const withCur = (fn: (cur: NonNullable<ReturnType<StripCtx['current']>>) => void) => () => { const cur = c.current(); if (cur) fn(cur) }
  q('.sadd').onclick = withCur(cur => c.add(cur.k))
  q('.stags').onclick = withCur(cur => c.openTags(cur.k))
  q('.sdup').onclick = withCur(cur => c.dup(cur.k, cur.sel ?? cur.frames[cur.frames.length - 1]))
  q('.sdel').onclick = withCur(cur => { if (cur.sel) c.del(cur.k, cur.sel) })
  q('.sonion').onclick = () => { c.toggleOnion(); sync() }
  q('.snew').onclick = () => c.newAnim()
  q('.sclose').onclick = () => setStrip(false)
  loop.onchange = withCur(cur => { c.setLoop(cur.k, (loop.value || undefined) as Loop); sync() })
  fps.onchange = withCur(cur => { const v = Math.round(Number(fps.value)); if (v >= 1 && v <= 120) { c.setFps(cur.k, v); sync() } })
  fps.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') fps.blur() }

  ;(fl.querySelector('.fclose') as HTMLElement).onclick = () => setFloat(false)
  for (const n of ['wheel', 'dblclick', 'contextmenu']) fl.addEventListener(n, e => e.stopPropagation())

  function syncAnims(k: Cont) {
    const all = c.anims()
    const nk = all.map(a => `${a.k.id}:${a.name}:${a.on}:${a.frames.length}:${a.frames[0]?.id}`).join() + '|' + k.id
    const redraw = nk !== akey || aup !== c.uploads(); if (!redraw) return
    akey = nk; aup = c.uploads()
    anims.replaceChildren(...all.map(a => {
      const b = document.createElement('button'); b.className = 'sa'; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(a.k === k && a.on))
      const cv = document.createElement('canvas'), t = document.createElement('span'), n = document.createElement('small')
      t.textContent = a.name; t.translate = false; n.textContent = String(a.frames.length); n.translate = false
      paint(cv, a.frames[0], c.pixels(a.frames[0])); b.append(cv, t, n)
      b.onclick = () => { stop(); a.pick(); sync() }
      return b
    }))
  }

  function syncFrames(cur: NonNullable<ReturnType<StripCtx['current']>>) {
    const { k, frames, sel } = cur
    if (document.activeElement !== fps) fps.value = String(k.fps ?? 8)
    const m = c.loop(k) ?? ''; if (loop.value !== m) loop.value = m
    q('.sonion').setAttribute('aria-pressed', String(c.onion()))
    ;(q('.sdel') as HTMLButtonElement).disabled = !sel || !frames.includes(sel)
    const nk = `${k.id}|${frames.map(f => `${f.id}:${f.w}x${f.h}:${Math.round(durOf(k, f))}`).join()}`, rebuilt = nk !== key
    if (rebuilt) {
      key = nk
      let at = 0
      list.replaceChildren(...frames.map(f => {
        const b = document.createElement('button'); b.className = 'sf'; b.dataset.id = String(f.id); b.setAttribute('role', 'option'); b.draggable = true
        const d = durOf(k, f); b.style.width = Math.max(68, Math.min(420, Math.round(d * .68))) + 'px'
        const r = document.createElement('i'), cv = document.createElement('canvas'), n = document.createElement('span')
        r.translate = false; n.textContent = `${Math.round(d)} ms`; n.translate = false
        // régua de 125 em 125 ms; abre o passo quando os números não cabem
        let step = 125; while (step / d * parseInt(b.style.width) < 36) step *= 2
        for (let t = Math.ceil(at / step - 1e-6) * step; t < at + d - 1e-6; t += step) {
          const m = document.createElement('b'); m.textContent = String(t); m.style.left = `${Math.max(0, (t - at) / d * 100)}%`; r.append(m)
        }
        at += d
        b.append(r, cv, n)
        b.onclick = () => { stop(); const cur = c.current(), g = cur?.frames.find(x => x.id === f.id); if (g) c.pick(g) }
        b.ondragstart = e => { drag = f.id; e.dataTransfer!.setData('text/plain', 'frame'); e.dataTransfer!.effectAllowed = 'move' }
        b.ondragover = e => { if (drag) { e.preventDefault(); b.classList.add('over') } }
        b.ondragleave = () => b.classList.remove('over')
        b.ondrop = e => {
          e.preventDefault(); e.stopPropagation(); b.classList.remove('over')
          const cur = c.current(), from = drag; drag = 0; if (!cur || !from || from === f.id) return
          const ids = cur.frames.map(x => x.id), to = ids.indexOf(f.id); ids.splice(ids.indexOf(from), 1); ids.splice(to, 0, from); c.reorder(cur.k, ids)
        }
        b.ondragend = () => { drag = 0 }
        return b
      }))
      head = document.createElement('div'); head.className = 'shead'; list.append(head)
    }
    const redraw = rebuilt || up !== c.uploads(); up = c.uploads()
    frames.forEach((f, i) => {
      const b = list.children[i] as HTMLElement, on = f === sel
      if (redraw) paint(b.querySelector('canvas')!, f, c.pixels(f))
      if (on && !b.classList.contains('on')) b.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on))
    })
    if (!playing) mark(k, frames, sel && frames.includes(sel) ? sel : frames[0])
  }

  function sync() {
    const cur = c.current(), shown = c.shown() ?? cur?.frames[0] ?? null
    el.hidden = !cfg.strip || !cur
    if (!cur) { key = ''; if (playing) stop() }
    else if (!el.hidden) { syncAnims(cur.k); syncFrames(cur) }
    fl.hidden = !cfg.float || !shown
    if (fl.hidden) { if (el.hidden && playing) stop(); return }
    rate.textContent = cur ? `${cur.k.fps ?? 8} fps` : `${shown!.w} × ${shown!.h}`
    for (const b of fl.querySelectorAll<HTMLButtonElement>('.ft button')) b.disabled = !cur
    if (!playing) paint(view, shown!, c.pixels(shown!))
  }
  return { sync }
}
