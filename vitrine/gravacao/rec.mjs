// Biblioteca de gravação das cenas da vitrine. Grava o Kixel de verdade (Chromium + Playwright), com cursor visível.
// Uso: PW_CORE=/caminho/playwright-core/index.mjs node gravar.mjs [cena ...]   (servidor: npx vite --port 5191 --host 127.0.0.1)
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const PW = process.env.PW_CORE || '/home/isaac-const/skills-lab/lemo/node_modules/playwright-core/index.mjs'
const { chromium } = await import(PW)
export const URL_APP = process.env.KIXEL_URL || 'http://127.0.0.1:5191/'
export const OUT = process.env.VITRINE_MEDIA || path.resolve(import.meta.dirname, '../media')
const RAW = '/tmp/kixel-raw'

const CURSOR = `(() => {
  if (window.__kcur) return; window.__kcur = 1
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div'); c.id = 'kcur'
    c.style.cssText = 'position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.55))'
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 26 26"><path d="M4 2.5v18.2l4.6-4.3 3.1 7 3-1.3-3-6.9h6.4z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>'
    document.body.appendChild(c)
    addEventListener('mousemove', e => { c.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)' }, true)
    addEventListener('mousedown', e => {
      const r = document.createElement('div')
      r.style.cssText = 'position:fixed;left:' + (e.clientX - 20) + 'px;top:' + (e.clientY - 20) + 'px;width:40px;height:40px;border-radius:50%;border:3px solid #4de3b5;z-index:2147483646;pointer-events:none'
      document.body.appendChild(r)
      r.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(1.5)', opacity: 0 }], { duration: 520, easing: 'ease-out' }).onfinish = () => r.remove()
    }, true)
  })
})()`

const sleep = ms => new Promise(r => setTimeout(r, ms))

export async function gravar(nome, fn, { w = 1280, h = 800, lang = 'pt', mobile = false, gif = false, posterAt = 0.6, escala = 1, crf = 20, vp9 = 34, depois } = {}) {
  fs.mkdirSync(RAW + '/' + nome, { recursive: true }); fs.mkdirSync(OUT, { recursive: true })
  for (const f of fs.readdirSync(RAW + '/' + nome)) fs.rmSync(RAW + '/' + nome + '/' + f)
  const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: escala, hasTouch: mobile, isMobile: mobile, recordVideo: { dir: RAW + '/' + nome, size: { width: w * escala, height: h * escala } } })
  const t0 = Date.now()
  await ctx.addInitScript(l => { localStorage.setItem('kixel-lang', l) }, lang)
  if (!mobile) await ctx.addInitScript(CURSOR)
  const pg = await ctx.newPage(), errs = []
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 120)))
  await pg.goto(URL_APP + '?fresh=1'); await pg.waitForTimeout(1200)
  if (!mobile) await pg.mouse.move(w * 0.55, h * 0.45)

  const A = {
    pg, sleep, inicio: 0, off: { x: 0, y: 0 },
    marcar: () => { A.inicio = (Date.now() - t0) / 1000 + 0.15 },
    scr: (x, y) => pg.evaluate(([x, y]) => { const c = __app.cam, r = document.getElementById('ov').getBoundingClientRect(); return { x: r.left + (x - c.x) * c.zoom + r.width / 2, y: r.top + (y - c.y) * c.zoom + r.height / 2 } }, [x, y]),
    glide: async (x, y, steps = 14) => { await pg.mouse.move(x, y, { steps }) },
    tool: async t => { await pg.click(`button[data-tool="${t}"]`); await sleep(350) },
    key: async (k, ms = 350) => { await pg.keyboard.press(k); await sleep(ms) },
    clickEl: async (sel, ms = 450) => { const b = await pg.locator(sel).filter({ visible: true }).first().boundingBox(); await pg.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 16 }); await sleep(120); await pg.mouse.down(); await pg.mouse.up(); await sleep(ms) },
    clickText: async (txt, ms = 450) => { const l = pg.getByText(txt, { exact: true }).first(); const b = await l.boundingBox(); await pg.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 16 }); await sleep(120); await pg.mouse.down(); await pg.mouse.up(); await sleep(ms) },
    // arrasta pelos pontos (coordenadas do quadro, em pixels)
    stroke: async (pts, { step = 3, hold = 0 } = {}) => {
      const p0 = await A.scr(pts[0][0] + A.off.x + .5, pts[0][1] + A.off.y + .5); await pg.mouse.move(p0.x, p0.y, { steps: 10 }); await sleep(100); await pg.mouse.down()
      for (const [x, y] of pts.slice(1)) { const p = await A.scr(x + A.off.x + .5, y + A.off.y + .5); await pg.mouse.move(p.x, p.y, { steps: step }) }
      if (hold) await sleep(hold); await pg.mouse.up(); await sleep(260)
    },
    dot: async (x, y) => { const p = await A.scr(x + A.off.x + .5, y + A.off.y + .5); await pg.mouse.move(p.x, p.y, { steps: 8 }); await sleep(90); await pg.mouse.down(); await pg.mouse.up(); await sleep(170) },
    // monta uma sprite sheet em canvas, devolve o caminho do PNG
    sheet: async (fnSrc, args, file) => {
      const b64 = await pg.evaluate(`(${fnSrc})(${JSON.stringify(args)})`)
      fs.writeFileSync(file, Buffer.from(b64, 'base64')); return file
    },
  }
  A.marcar()
  await fn(A)
  const t1 = Date.now()
  await pg.waitForTimeout(500)
  const video = pg.video(); await ctx.close(); const rawPath = await video.path(); await b.close()
  if (errs.length) console.log('  erros do app em', nome, errs.slice(0, 3))
  // o vídeo começa quando a página abre; corta o carregamento
  const ini = Math.max(0, (A.inicio || 0))
  const dur = (t1 - t0) / 1000
  const base = path.join(OUT, nome)
  const vf = `fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p`
  const cut = ['-ss', String(ini), '-i', rawPath]
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...cut, '-vf', vf, '-c:v', 'libx264', '-crf', String(crf), '-preset', 'medium', '-movflags', '+faststart', '-an', base + '.mp4'])
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...cut, '-vf', vf.replace('format=yuv420p', 'format=yuv420p'), '-c:v', 'libvpx-vp9', '-crf', String(vp9), '-b:v', '0', '-row-mt', '1', '-an', base + '.webm'])
  const total = parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', base + '.mp4']).toString())
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', String(Math.min(total - 0.2, posterAt * total)), '-i', base + '.mp4', '-frames:v', '1', '-q:v', '3', base + '-poster.jpg'])
  if (gif) {
    const g = `fps=10,scale=${mobile ? 360 : 640}:-1:flags=lanczos`
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', base + '.mp4', '-vf', `${g},split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, base + '.gif'])
  }
  if (depois) await depois(base)
  const kb = f => (fs.statSync(f).size / 1024).toFixed(0) + ' KB'
  console.log(`OK ${nome}: ${total.toFixed(1)} s · mp4 ${kb(base + '.mp4')} · webm ${kb(base + '.webm')}${gif ? ' · gif ' + kb(base + '.gif') : ''}`)
  return { total, base }
}

export function folha(base, n = 8) {
  const out = base + '-folha.jpg'
  const d = parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', base + '.mp4']).toString())
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', base + '.mp4', '-vf', `fps=${(n / d).toFixed(3)},scale=480:-1,tile=4x${Math.ceil(n / 4)}`, '-frames:v', '1', out])
  return out
}
