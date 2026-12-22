// Linha do tempo embaixo da tela: os quadros da animação do quadro selecionado, sempre à vista.
import type { Cont, Frame } from './doc'
import { icon } from './icons'
import { cfg, setStrip } from './settings'

export type StripCtx = {
  current(): { k: Cont; frames: Frame[]; sel: Frame | null } | null
  playList(k: Cont): Frame[]; pixels(f: Frame): Uint8Array; uploads(): number
  pick(f: Frame): void; add(k: Cont): void; reorder(k: Cont, ids: number[]): void; setFps(k: Cont, fps: number): void; openTags(k: Cont): void
}

function paint(cv: HTMLCanvasElement, f: Frame, px: Uint8Array) {
  if (cv.width !== f.w || cv.height !== f.h) { cv.width = f.w; cv.height = f.h }
  const id = new ImageData(f.w, f.h); id.data.set(px); cv.getContext('2d')!.putImageData(id, 0, 0)
}

export function initStrip(c: StripCtx) {
  const el = document.getElementById('strip')!
  el.innerHTML = `<div class="spv"><canvas width="16" height="16"></canvas></div>
    <button class="splay" title="Tocar ou pausar" aria-label="Tocar ou pausar">${icon('play')}</button>
    <div class="sframes" role="listbox" aria-label="Quadros da animação"></div>
    <button class="sadd" title="Novo quadro na animação" aria-label="Novo quadro na animação">${icon('plus')}</button>
    <label class="sfps" title="Quadros por segundo"><input type="number" min="1" max="120" aria-label="Quadros por segundo" /><i>fps</i></label>
    <button class="stags" title="Ordem e tags">Ordem e tags</button>
    <button class="sclose" title="Esconder a linha do tempo" aria-label="Esconder a linha do tempo">${icon('close')}</button>`
  const q = <T extends HTMLElement>(s: string) => el.querySelector(s) as T
  const preview = q<HTMLCanvasElement>('.spv canvas'), list = q('.sframes'), fps = q<HTMLInputElement>('.sfps input'), play = q('.splay')
  let key = '', up = -1, playing = false, raf = 0, idx = 0, last = 0, drag = 0

  const stop = () => { if (!playing) return; playing = false; cancelAnimationFrame(raf); play.innerHTML = icon('play'); up = -1; sync() }
  function tick(now: number) {
    const cur = c.current(); if (!cur || !playing) return stop()
    const seq = c.playList(cur.k); if (!seq.length) return stop()
    const f = seq[idx % seq.length]
    if (now - last >= (f.dur ?? 1000 / (cur.k.fps ?? 8))) { last = now; idx++; const n = seq[idx % seq.length]; paint(preview, n, c.pixels(n)) }
    raf = requestAnimationFrame(tick)
  }
  play.onclick = () => { if (playing) return stop(); playing = true; idx = 0; last = performance.now(); play.innerHTML = icon('pause'); raf = requestAnimationFrame(tick) }
  q('.sadd').onclick = () => { const cur = c.current(); if (cur) c.add(cur.k) }
  q('.stags').onclick = () => { const cur = c.current(); if (cur) c.openTags(cur.k) }
  q('.sclose').onclick = () => setStrip(false)
  fps.onchange = () => { const cur = c.current(), v = Math.round(Number(fps.value)); if (cur && v >= 1 && v <= 120) c.setFps(cur.k, v) }
  fps.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') fps.blur() }

  function sync() {
    const cur = cfg.strip ? c.current() : null
    el.hidden = !cur
    if (!cur) { key = ''; if (playing) stop(); return }
    const { k, frames, sel } = cur
    if (document.activeElement !== fps) fps.value = String(k.fps ?? 8)
    const nk = `${k.id}|${frames.map(f => `${f.id}:${f.w}x${f.h}`).join()}`, rebuilt = nk !== key
    if (rebuilt) {
      key = nk
      list.replaceChildren(...frames.map((f, i) => {
        const b = document.createElement('button'); b.className = 'sf'; b.dataset.id = String(f.id); b.setAttribute('role', 'option'); b.draggable = true
        const cv = document.createElement('canvas'), n = document.createElement('span'); n.textContent = String(i + 1); n.translate = false
        b.append(cv, n)
        b.onclick = () => { const cur = c.current(), g = cur?.frames.find(x => x.id === f.id); if (g) c.pick(g) }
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
    }
    const redraw = rebuilt || up !== c.uploads(); up = c.uploads()
    frames.forEach((f, i) => {
      const b = list.children[i] as HTMLElement, on = f === sel
      if (redraw) paint(b.firstElementChild as HTMLCanvasElement, f, c.pixels(f))
      if (on && !b.classList.contains('on')) b.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on))
    })
    const shown = sel && frames.includes(sel) ? sel : frames[0]
    if (!playing && shown) paint(preview, shown, c.pixels(shown))
  }
  return { sync }
}
