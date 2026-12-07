// Prints em alta resolução (2×) das telas do Kixel, com os mesmos dados fictícios das gravações.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { ARTE } from './cenas.mjs'
const PW = process.env.PW_CORE || '/home/isaac-const/skills-lab/lemo/node_modules/playwright-core/index.mjs'
const { chromium } = await import(PW)
const URL_APP = process.env.KIXEL_URL || 'http://127.0.0.1:5191/'
const OUT = path.resolve(import.meta.dirname, '../media/prints'); fs.mkdirSync(OUT, { recursive: true })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })

async function pagina({ w = 1280, h = 800, mobile = false, lang = 'pt' } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: mobile, isMobile: mobile })
  await ctx.addInitScript(l => localStorage.setItem('kixel-lang', l), lang)
  const pg = await ctx.newPage(); pg.on('dialog', d => d.accept('16x16'))
  await pg.goto(URL_APP + '?fresh=1'); await sleep(1300)
  return pg
}
const limpar = async pg => { await pg.evaluate(() => { const a = __app; for (const f of [...a.doc.frames.values()]) a.selectFrame(f) }); await pg.keyboard.press('Delete'); await sleep(200) }
const importar = async (pg, kind, n) => { const s = await pg.evaluate(`(${ARTE})(${JSON.stringify({ kind, n, size: 16 })})`); const f = `/tmp/kixel-raw/pr/${kind}.png`; fs.mkdirSync('/tmp/kixel-raw/pr', { recursive: true }); fs.mkdirSync('/tmp/kixel-raw', { recursive: true }); fs.writeFileSync(f, Buffer.from(s, 'base64')); await pg.setInputFiles('#sheetfile', f); await sleep(1300) }
const foto = async (pg, nome) => {
  const png = path.join(OUT, nome + '.png'); await pg.screenshot({ path: png })
  execFileSync('python3', ['-I', '-c', `from PIL import Image;im=Image.open('${png}').convert('RGB');im.thumbnail((1920,1920));im.save('${path.join(OUT, nome)}.jpg',quality=86,optimize=True)`]); fs.rmSync(png)
  console.log('print', nome)
}
const slime = async pg => { await limpar(pg); await importar(pg, 'slime', 1); const o = await pg.evaluate(() => { const a = __app, f = [...a.doc.frames.values()][0]; a.selectFrame(f); a.fitAll(false); return { x: f.x, y: f.y } }); await sleep(500); return o }

// 1. editor
{ const pg = await pagina(); await slime(pg); await foto(pg, 'editor'); await pg.context().close() }
// 2. animação
{ const pg = await pagina(); await limpar(pg); await importar(pg, 'slime', 6); await pg.evaluate(() => __app.fitAll(false)); await sleep(1600); await foto(pg, 'animacao'); await pg.context().close() }
// 3. camadas (chapéu em Multiplicar)
{ const pg = await pagina(); const o = await slime(pg)
  const scr = (x, y) => pg.evaluate(([x, y]) => { const c = __app.cam, r = document.getElementById('ov').getBoundingClientRect(); return { x: r.left + (x - c.x) * c.zoom + r.width / 2, y: r.top + (y - c.y) * c.zoom + r.height / 2 } }, [x, y])
  await pg.locator('button[title^="#b13e53"]').filter({ visible: true }).first().click(); await pg.click('#tabs [data-tab=camadas]'); await pg.click('#ladd'); await sleep(300); await pg.click('button[data-tool="pencil"]')
  for (const pts of [[[3, 8], [4, 6], [6, 5], [10, 5], [12, 6], [13, 8]], [[3, 8], [8, 9], [13, 8]]]) { const p0 = await scr(pts[0][0] + o.x + .5, pts[0][1] + o.y + .5); await pg.mouse.move(p0.x, p0.y); await pg.mouse.down(); for (const [x, y] of pts.slice(1)) { const p = await scr(x + o.x + .5, y + o.y + .5); await pg.mouse.move(p.x, p.y, { steps: 4 }) } await pg.mouse.up() }
  await pg.locator('#lblend').selectOption({ label: 'Multiplicar' }); await sleep(600); await foto(pg, 'camadas'); await pg.context().close() }
// 4. mosaico de 2 mil quadros
{ const pg = await pagina(); await pg.evaluate(() => __app.spawn(2000)); await sleep(2200); await foto(pg, 'mosaico'); await pg.context().close() }
// 6. exportar (sprite sheet)
{ const pg = await pagina(); await slime(pg); await pg.click('#tabs [data-tab=exportar]'); await sleep(300); const o = await pg.locator('#efmt option').allTextContents(); await pg.locator('#efmt').selectOption({ label: o.find(t => /sheet/i.test(t)) || o[2] }); await sleep(700); await foto(pg, 'exportar'); await pg.context().close() }
// 7. celular
{ const pg = await pagina({ w: 390, h: 780, mobile: true }); await sleep(600); await foto(pg, 'celular'); await pg.context().close() }
// 8. inglês
{ const pg = await pagina({ lang: 'en' }); await limpar(pg); await importar(pg, 'slime', 6); await pg.evaluate(() => __app.fitAll(false)); await sleep(1500); await foto(pg, 'ingles'); await pg.context().close() }
await b.close()
