// Miniaturas das camadas e barra de cima com espelho/pontilhado em ícone
import { open, ok } from './harness.mjs'
const t = await open({ lang: process.argv[2] })
const { pg } = t
const paint = () => pg.evaluate(() => [...document.querySelectorAll('#llist canvas.lth')].map(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n }))
await pg.click('#ladd'); await t.drag(2, 2, 6, 6); await pg.waitForTimeout(300)
const n = await paint()
ok('cada camada tem miniatura do próprio desenho', n.length === 2 && n[0] === 5 && n[1] === 0, n.join())
ok('espelho é só ícone', (await pg.locator('#cmirror').boundingBox()).width < 40)
await pg.selectOption('#dither', '2'); await pg.waitForTimeout(100)
ok('ícone acende quando a opção está ligada', await pg.evaluate(() => document.getElementById('dithrow').classList.contains('on')))
await t.done()
