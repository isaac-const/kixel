// Parte de cores do painel: cartão da cor atual, menu da paleta, círculo de guardar e lista com barras de uso
import { open, ok } from './harness.mjs'
const t = await open({ lang: process.argv[2], frame: false })
const { pg } = t
await pg.evaluate(() => { const a = __app; a.selectFrame([...a.doc.frames.values()][0]) }); await pg.waitForTimeout(200)
const txt = s => pg.evaluate(s => document.querySelector(s)?.textContent.trim(), s)

// cartão: hex em maiúsculas, RGB e fundo na cor atual
await pg.evaluate(() => { __app.S.color = [239, 125, 87, 255]; __app.ui.colorChanged() })
ok('cartão mostra o RGB', await txt('#crgb') === '239 125 87')
ok('hex em maiúsculas', await pg.inputValue('#hex') === 'EF7D57')
ok('cartão pinta o fundo com a cor', await pg.evaluate(() => getComputedStyle(document.getElementById('ccard')).backgroundColor) === 'rgb(239, 125, 87)')
await pg.fill('#hex', '38b764'); await pg.press('#hex', 'Enter'); await pg.click('#cpick'); await pg.keyboard.press('Escape')
ok('digitar o hex troca a cor', await pg.evaluate(() => __app.S.color.slice(0, 3).join()) === '56,183,100', await pg.evaluate(() => __app.S.color.join()))
await pg.click('#ccard', { position: { x: 180, y: 25 } }); await pg.waitForTimeout(150)
ok('clicar no cartão abre o seletor', await pg.evaluate(() => !!document.querySelector('.cpop canvas.sv')))
await pg.keyboard.press('Escape'); await pg.mouse.click(120, 600)   // fora do desenho, na lista da esquerda

// ações da paleta visíveis, compactas e ao lado do seletor
ok('quatro ações visíveis na linha da paleta', await pg.locator('.pal-actions button').count() === 4)
await pg.evaluate(() => { __app.S.color = [12, 34, 56, 255] }); const before = await pg.evaluate(() => __app.S.mine.length)
await pg.click('#palramp'); await pg.waitForTimeout(150)
ok('Gerar tons adiciona 7 cores', (await pg.evaluate(() => __app.S.mine.length)) - before === 7)

// em Minha paleta aparece o círculo de guardar
ok('círculo "+" só em Minha paleta', await pg.evaluate(() => !!document.querySelector('#palette .add')))
await pg.evaluate(() => { __app.S.color = [1, 2, 3, 255] }); const n0 = await pg.evaluate(() => __app.S.mine.length)
await pg.click('#palette .add'); await pg.waitForTimeout(100)
ok('círculo guarda a cor atual', await pg.evaluate(() => __app.S.mine.length) === n0 + 1)
await pg.selectOption('#palsel', 'sweetie'); await pg.waitForTimeout(150)
ok('sem o círculo nas outras paletas', await pg.evaluate(() => !document.querySelector('#palette .add')))

// cores do quadro: linha com hex, pixels e barra; opacidade só quando menor que 100%
await pg.click('[data-dtab=usadas]')
const rows = await pg.evaluate(() => [...document.querySelectorAll('#selcols .cq')].map(r => ({ hex: r.querySelector('b').textContent, op: !r.querySelector('em').hidden, bar: parseFloat(r.querySelector('.bar').style.width) })))
ok('lista com as cores do quadro', rows.length === 3 && rows[0].hex === 'FFCD75' && rows.every(r => !r.op) && rows[0].bar === 100 && rows[2].bar < rows[0].bar, JSON.stringify(rows))
ok('título mostra a contagem', await txt('#selcount') === '3')
await pg.click('#selcols .cq'); await pg.waitForTimeout(150)
ok('clicar na linha abre o seletor', await pg.evaluate(() => !!document.querySelector('.cpop canvas.sv')))
await t.done()
