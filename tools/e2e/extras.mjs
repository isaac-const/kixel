// Ideias do Aseprite e do Pixelorama: Alt + clique pega a cor, cores recentes, pixel sob o cursor, Cortar sobra
import { open, ok } from './harness.mjs'
const t = await open({ lang: process.argv[2] })
const { pg, px, click, scr } = t
const hex = () => pg.evaluate(() => '#' + __app.S.color.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''))
const setHex = h => pg.evaluate(h => { const v = h.slice(1); document.getElementById('hex').value = v; document.getElementById('hex').dispatchEvent(new Event('change')) }, h)

// pinta (3,3) de vermelho, troca para azul e pinta (5,5)
await pg.keyboard.press('b')
await setHex('#ff0000'); await click(3, 3)
await setHex('#0000ff'); await click(5, 5)
ok('lápis pintou', (await px(3, 3))[0] === 255 && (await px(5, 5))[2] === 255, JSON.stringify(await px(3, 3)))

// Alt + clique em (3,3) pega o vermelho sem pintar e sem trocar de ferramenta
const p = await scr(3.5, 3.5)
await pg.keyboard.down('Alt'); await pg.mouse.move(p.x, p.y); await pg.mouse.down(); await pg.mouse.up(); await pg.keyboard.up('Alt')
ok('Alt + clique pega a cor', (await hex()) === '#ff0000', await hex())
ok('ferramenta continua lápis', await pg.evaluate(() => __app.S.tool) === 'pencil')

// recentes: azul e vermelho aparecem, o último usado primeiro
const rec = await pg.evaluate(() => [...document.querySelectorAll('#recent button')].map(b => b.dataset.hex))
ok('cores recentes guardam as usadas', rec[0] === '#0000ff' && rec[1] === '#ff0000', JSON.stringify(rec))
ok('linha de recentes visível', await pg.evaluate(() => !document.getElementById('recentrow').hidden))
await pg.click('#recent button[data-hex="#0000ff"]')
ok('clicar numa recente troca a cor', (await hex()) === '#0000ff')

// coordenada do pixel sob o cursor
const c = await scr(5.5, 7.5); await pg.mouse.move(c.x, c.y); await pg.waitForTimeout(50)
ok('mostra o pixel sob o cursor', await pg.evaluate(() => document.getElementById('zcoord').textContent) === '5, 7')
const out = await scr(40, 40); await pg.mouse.move(out.x, out.y); await pg.waitForTimeout(50)
ok('fora do quadro some', await pg.evaluate(() => document.getElementById('zcoord').hidden))

// Cortar sobra: o quadro 16x16 com pixels em (3,3) e (5,5) vira 3x3 em (3,3), os pixels ficam no mesmo lugar do mundo
await pg.evaluate(() => { const f = [...__app.doc.frames.values()].find(g => g.name === 'T'); __app.selectFrame(f); __app.ui.panels(true) })
await pg.evaluate(() => dispatchEvent(new CustomEvent('kx-show', { detail: 'quadro' }))); await pg.click('#trim')
const g = await pg.evaluate(() => { const f = [...__app.doc.frames.values()].find(g => g.name === 'T'); return { x: f.x, y: f.y, w: f.w, h: f.h } })
ok('Cortar sobra reduz o quadro', g.x === 3 && g.y === 3 && g.w === 3 && g.h === 3, JSON.stringify(g))
const w0 = await pg.evaluate(() => { const f = [...__app.doc.frames.values()].find(g => g.name === 'T'); return [f.px[0], f.px[(2 * 3 + 2) * 4 + 2]] })
ok('pixels no mesmo lugar', w0[0] === 255 && w0[1] === 255, JSON.stringify(w0))
await pg.keyboard.press('Control+z')
const u = await pg.evaluate(() => { const f = [...__app.doc.frames.values()].find(g => g.name === 'T'); return { x: f.x, w: f.w } })
ok('desfazer volta ao tamanho', u.x === 0 && u.w === 16, JSON.stringify(u))
await t.done()
