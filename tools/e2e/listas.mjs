// Listas de escolha no estilo do app e campo pequeno do código da cor
import { open, ok } from './harness.mjs'
const t = await open({ lang: process.argv[2] })
const { pg } = t
await pg.click('#cmirror')
ok('clicar abre a lista do app', await pg.locator('.dd [role=option]').count() === 4)
await pg.locator('.dd [role=option]').nth(1).click()
ok('escolher aplica o valor', await pg.evaluate(() => __app.S.opt.mirror && !document.querySelector('.dd')))
await pg.click('#cmirror'); await pg.keyboard.press('Escape')
ok('Esc fecha a lista', await pg.locator('.dd').count() === 0)
await pg.focus('#cmirror'); await pg.keyboard.press('Enter'); await pg.keyboard.press('ArrowUp'); await pg.keyboard.press('Enter')
ok('teclado escolhe', await pg.evaluate(() => !__app.S.opt.mirror))
const hex = await pg.locator('.ccard .chex').boundingBox(), card = await pg.locator('#ccard').boundingBox()
ok('só o código é campo pequeno', hex.width < card.width / 2 && card.height > 60, `${hex.width}/${card.width} x ${card.height}`)
await pg.mouse.click(card.x + card.width - 30, hex.y + hex.height / 2); await pg.waitForTimeout(150)
ok('clicar fora do código abre o seletor', await pg.locator('.cpop canvas.sv').count() === 1)
await t.done()
