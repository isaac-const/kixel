// Listas de escolha no estilo do app: o <select> continua na tela (é a fonte do valor), só a lista aberta é nossa.
let pop: HTMLElement | null = null, owner: HTMLSelectElement | null = null

function close(focus = false) {
  if (!pop) return
  pop.remove(); pop = null; owner?.setAttribute('aria-expanded', 'false'); if (focus) owner?.focus(); owner = null
}

function open(sel: HTMLSelectElement) {
  close(); owner = sel; sel.setAttribute('aria-expanded', 'true')
  const box = document.createElement('div'); box.className = 'dd'; box.setAttribute('role', 'listbox'); box.translate = false
  for (const o of sel.options) {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'option'); b.textContent = o.textContent; b.disabled = o.disabled
    b.setAttribute('aria-selected', String(o.selected))
    b.onclick = () => {
      const changed = sel.value !== o.value; sel.value = o.value; close(true)
      if (changed) { sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })) }
    }
    box.append(b)
  }
  box.onkeydown = e => {
    e.stopPropagation()
    const all = [...box.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')], i = all.indexOf(document.activeElement as HTMLButtonElement)
    const go = (n: number) => { e.preventDefault(); all[(n + all.length) % all.length]?.focus() }
    if (e.key === 'ArrowDown') go(i + 1); else if (e.key === 'ArrowUp') go(i - 1); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(all.length - 1)
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(true) }
  }
  document.body.append(box); pop = box
  const r = sel.getBoundingClientRect(), w = Math.max(r.width, box.offsetWidth, 120), below = innerHeight - r.bottom - 12, above = r.top - 12
  const up = below < Math.min(box.scrollHeight, 220) && above > below
  box.style.minWidth = w + 'px'; box.style.maxHeight = Math.min(320, up ? above : below) + 'px'
  box.style.left = Math.max(8, Math.min(r.left, innerWidth - box.offsetWidth - 8)) + 'px'
  box.style.top = (up ? r.top - box.offsetHeight - 4 : r.bottom + 4) + 'px'
  ;(box.querySelector<HTMLButtonElement>('[aria-selected=true]') ?? box.querySelector('button'))?.focus()
}

export function initDropdowns() {
  const selectOf = (t: EventTarget | null) => { const s = (t as HTMLElement | null)?.closest?.('select'); return s && !s.disabled && !s.multiple ? s : null }
  document.addEventListener('mousedown', e => {
    const s = selectOf(e.target)
    if (s && e.button === 0) { e.preventDefault(); if (owner === s) close(true); else open(s); return }
    if (pop && !pop.contains(e.target as Node)) close()
  }, true)
  document.addEventListener('keydown', e => {
    const s = selectOf(e.target)
    if (s && ['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); open(s) }
  }, true)
  window.addEventListener('resize', () => close())
  document.addEventListener('scroll', e => { if (pop && !pop.contains(e.target as Node)) close() }, true)
}
