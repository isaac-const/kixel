// Listas de escolha no estilo do app e cor aberta no painel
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
ok('cor aberta no painel: quadrado, matiz e código', await pg.locator('.cin .csv').isVisible() && await pg.locator('.cin .chue').isVisible() && (await pg.inputValue('.cin .chx input')) === 'EF7D57')
await pg.click('.cin .csw'); await pg.waitForTimeout(150)
ok('o quadradinho da cor abre o seletor', await pg.locator('.cpop canvas.sv').count() === 1)
await t.done()
