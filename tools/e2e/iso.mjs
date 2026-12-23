// Isométrico (grade 2:1, linha 2:1, Cubo, encaixe) e extras: sombra pela paleta, contorno dentro, tamanho real, GIF no player
import { open, ok } from './harness.mjs'
const t = await open({ lang: process.argv[2] })
const { pg, px, drag } = t
await pg.click('.dgroup:has(.dk[data-p=previa]) .dclose', { force: true }) // fecha a prévia: volta o player ao lado do contêiner
const T = `[...__app.doc.frames.values()].find(g=>g.name==='T')`
const clear = () => pg.evaluate(`(()=>{const f=${T};f.px.fill(0);if(f.layers)for(const l of f.layers)l.px.fill(0);__app.R.upload(__app.doc,f)})()`)
const painted = () => pg.evaluate(`(()=>{const f=${T},o=[];for(let y=0;y<f.h;y++)for(let x=0;x<f.w;x++)if(f.px[(y*f.w+x)*4+3])o.push(x+','+y);return o})()`)
const setColor = c => pg.evaluate(c => { __app.S.color = c }, c)
await setColor([239, 125, 87, 255])
// pixels nas bordas da célula: centro dos pixels (x + .5)
const d = (x0, y0, x1, y1) => drag(x0 + .5, y0 + .5, x1 + .5, y1 + .5, 8)

// linha 2:1 exata: degraus sempre de 2 pixels
await pg.keyboard.press('l'); await d(0, 8, 8, 4)
let p = await painted()
ok('linha 2:1 com degraus de 2', p.length === 9 && ['0,8', '1,8', '2,7', '3,7', '4,6', '5,6', '6,5', '7,5', '8,4'].every(k => p.includes(k)), p.join(' '))
// Shift trava em 2:1 mesmo com o mouse torto
await clear(); await pg.keyboard.down('Shift'); await d(0, 15, 10, 11); await pg.keyboard.up('Shift')
p = await painted()
ok('Shift trava a linha em 2:1', p.includes('0,15') && p.includes('1,15') && p.includes('2,14') && p.includes('10,10') && p.length === 11, p.join(' '))

// Cubo: topo claro, lado esquerdo na cor, lado direito escuro
await clear(); await pg.keyboard.press('k'); ok('K escolhe o Cubo', await pg.evaluate(() => __app.S.tool) === 'cube')
await d(0, 0, 7, 9)
const lumOf = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]
const top = await px(3, 1), left = await px(1, 6), right = await px(6, 6)
ok('cubo com 3 tons', top[3] === 255 && left.join() === '239,125,87,255' && lumOf(top) > lumOf(left) && lumOf(right) < lumOf(left), JSON.stringify([top, left, right]))
ok('cantos do topo vazios', (await px(0, 0))[3] === 0 && (await px(7, 0))[3] === 0)

// grade isométrica: liga pelo menu Mais e a linha gruda no vértice
await clear(); await pg.keyboard.press('l'); await pg.click('#cmore'); await pg.selectOption('#isosize', '16')
ok('grade ligada ao escolher o tamanho', await pg.evaluate(() => __app.S.opt.iso && __app.S.isoSize === 16))
await d(1, 1, 7, 4)   // perto dos vértices (0,0) e (8,4)
p = await painted()
ok('linha gruda nos vértices da grade', p.includes('0,0') && p.includes('8,4') && !p.includes('1,1'), p.join(' '))
await pg.evaluate(() => { __app.S.opt.iso = false })

// sombra pela paleta: laranja da Sweetie clareia para o amarelo da mesma família
await clear(); await pg.keyboard.press('b'); await setColor([239, 125, 87, 255]); await t.click(5, 5)
await pg.keyboard.press('d'); await pg.click('#cramp')
ok('Pela paleta ligado', await pg.evaluate(() => __app.S.opt.shadeRamp))
await t.click(5, 5)
ok('sombra troca pelo tom vizinho da paleta', (await px(5, 5)).join() === '255,205,117,255', JSON.stringify(await px(5, 5)))
await pg.evaluate(() => { __app.S.opt.shadeRamp = false })

// contorno por dentro: bloco 3x3 vira borda na cor atual, o centro fica
await clear(); await pg.keyboard.press('b'); await setColor([56, 183, 100, 255])
for (let y = 4; y <= 6; y++) for (let x = 4; x <= 6; x++) await t.click(x, y)
await setColor([26, 28, 44, 255])
await pg.evaluate(() => dispatchEvent(new CustomEvent('kx-show', { detail: 'quadro' }))); await pg.evaluate(() => { document.getElementById('adjbox').open = true }); await pg.click('#adjin')
ok('contorno dentro pinta a borda', (await px(4, 4)).join() === '26,28,44,255' && (await px(5, 5)).join() === '56,183,100,255')
await pg.click('#adjout')
ok('contorno fora pinta em volta', (await px(3, 5)).join() === '26,28,44,255' && (await px(3, 3))[3] === 0)

// tamanho real
await pg.keyboard.press('b'); await pg.click('#cmore'); await pg.click('#cmorepop [data-opt=real]'); await pg.waitForTimeout(150)
ok('prévia em tamanho real aparece', await pg.evaluate(() => !document.getElementById('realview').hidden && document.getElementById('rv1').width === 16 && document.getElementById('rv2').width === 32))
await pg.click('#rvclose'); await pg.waitForTimeout(100); ok('fechar esconde a prévia', await pg.evaluate(() => document.getElementById('realview').hidden && !__app.S.opt.real))

// GIF direto do player
await pg.evaluate(() => { const a = __app, f = [...a.doc.frames.values()].find(g => g.name === 'T'), g = a.newFrame(20, 0, 16, 16, false, 'T2'); a.selectFrames([f, g]); a.ui.panels(true) })
await pg.evaluate(() => document.getElementById('mkanim').click()); await pg.waitForTimeout(400)
const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 5000 }).catch(() => null), pg.click('.aplayer .gif')])
ok('botão GIF do player baixa o GIF', !!dl && /\.gif$/.test(dl.suggestedFilename()), dl?.suggestedFilename())
await t.done()
