// Cenas gravadas para a vitrine. Cada cena é um roteiro curto sobre o Kixel real, com dados fictícios.
import { gravar } from './rec.mjs'

// ---------- arte de exemplo (gerada em canvas; cores da paleta Sweetie 16) ----------
export const ARTE = `(args) => {
  const { kind, n, size } = args
  const c = document.createElement('canvas'); c.width = size * n; c.height = size
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false
  const put = (i, px, py, col) => { x.fillStyle = col; x.fillRect(i * size + px, py, 1, 1) }
  for (let i = 0; i < n; i++) {
    if (kind === 'slime') {
      const t = i / n * Math.PI * 2, squash = Math.sin(t), hh = 9 - Math.round(squash * 2), rx = 6 + Math.round(squash * 1.2)
      const base = 13, cy = base - hh / 2 - (squash > 0.6 ? 0 : 0), ry = hh / 2
      const inside = (px, py) => ((px - 8 + .5) ** 2) / (rx * rx) + ((py - cy + .5) ** 2) / (ry * ry) <= 1
      for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
        if (!inside(px, py)) continue
        const edge = !inside(px - 1, py) || !inside(px + 1, py) || !inside(px, py - 1) || !inside(px, py + 1)
        put(i, px, py, edge ? '#1a1c2c' : (py < cy - 1 ? '#a7f070' : py > cy + ry - 2.4 ? '#257179' : '#38b764'))
      }
      put(i, 5, Math.round(cy) - 2, '#f4f4f4'); put(i, 6, Math.round(cy) - 3, '#f4f4f4')
      put(i, 6, Math.round(cy), '#1a1c2c'); put(i, 10, Math.round(cy), '#1a1c2c'); put(i, 7, Math.round(cy) + 2, '#1a1c2c'); put(i, 8, Math.round(cy) + 2, '#1a1c2c'); put(i, 9, Math.round(cy) + 2, '#1a1c2c')
    } else if (kind === 'moeda') {
      const w = [6, 5, 3, 1, 3, 5][i % 6]
      for (let py = 3; py < 13; py++) for (let px = 8 - w; px < 8 + w; px++) {
        const edge = py === 3 || py === 12 || px === 8 - w || px === 8 + w - 1
        put(i, px, py, edge ? '#b13e53' : (px < 8 - w + 2 ? '#ffcd75' : '#ef7d57'))
      }
      if (w > 3) { put(i, 8, 6, '#b13e53'); put(i, 8, 7, '#b13e53'); put(i, 8, 8, '#b13e53'); put(i, 8, 9, '#b13e53') }
    } else if (kind === 'coracao') {
      const f = i % 2
      const m = ['..XX..XX..','.XXXXXXXX.','XXXXXXXXXX','XXXXXXXXXX','.XXXXXXXX.','..XXXXXX..','...XXXX...','....XX....']
      m.forEach((row, py) => [...row].forEach((ch, px) => { if (ch === 'X') put(i, 3 + px - 1, 4 + py + (f ? -1 : 0), py < 2 && px < 4 ? '#ff9faa' : '#b13e53') }))
    }
  }
  return c.toDataURL('image/png').split(',')[1]
}`


// ---------- ajudantes de cena ----------
const limpar = async A => { await A.pg.evaluate(() => { const a = __app; for (const f of [...a.doc.frames.values()]) a.selectFrame(f) }); await A.key('Delete', 200) }
const tentar = async (nome, fn) => { try { await fn() } catch (e) { console.log('   passo ignorado:', nome, '->', String(e.message).split('\n')[0].slice(0, 90)) } }
const importar = async (A, kind, n, tam) => {
  const f = await A.sheet(ARTE, { kind, n, size: tam }, `/tmp/kixel-raw/${kind}-${n}.png`)
  await A.pg.setInputFiles('#sheetfile', f); await A.pg.waitForTimeout(1200)
}
const aceitarTamanho = (A, t) => A.pg.on('dialog', d => d.accept(`${t}x${t}`))
const slimeUnico = async A => {   // um quadro 16x16 com o slime, já selecionado e ocupando a tela
  aceitarTamanho(A, 16); await limpar(A); await importar(A, 'slime', 1, 16)
  A.off = await A.pg.evaluate(() => { const a = __app, f = [...a.doc.frames.values()][0]; a.selectFrame(f); a.fitAll(false); return { x: f.x, y: f.y } }); await A.pg.waitForTimeout(500)
}

export const CENAS = {
  // 1. lápis, espelho e balde: um slime desenhado com o mouse
  desenhar: { opts: { gif: true }, run: async A => {
    const { pg } = A
    await pg.evaluate(() => { const a = __app; for (const f of [...a.doc.frames.values()]) a.selectFrame(f) })
    await A.key('Delete', 200)
    await pg.evaluate(() => { const a = __app, f = a.newFrame(0, 0, 32, 32, false, 'Slime'); a.selectFrame(f); a.fitAll(false) })
    await pg.waitForTimeout(500); A.marcar()
    await A.tool('pencil')
    await A.clickEl('button.tgl:has-text("Espelho horizontal")', 500)          // espelho horizontal: só um lado é desenhado
    await A.key('1', 250)
    await A.stroke([[16, 8], [13, 8], [11, 9], [9, 11], [8, 14], [7, 17], [7, 21], [8, 23], [11, 24], [16, 24]], { step: 4 })
    await A.key('g', 250); await A.key('7', 250)
    await A.dot(12, 17)                                            // balde
    await A.tool('pencil'); await A.key('8', 250)
    await A.stroke([[9, 22], [14, 23], [16, 23]], { step: 3 })     // sombra na base
    await A.key('1', 250); await A.dot(12, 15); await A.dot(12, 16)  // olhos (espelhados)
    await A.stroke([[13, 19], [14, 20], [15, 20]], { step: 3 })    // sorriso
    await A.clickEl('button.tgl:has-text("Espelho horizontal")', 400)          // desliga o espelho para o brilho
    await A.clickEl('button[title^="#f4f4f4"]', 300)
    await A.stroke([[10, 12], [11, 11], [13, 10]], { step: 3 })
    await A.clickEl('button[title^="#a7f070"]', 300)
    await A.dot(12, 12)
    await pg.waitForTimeout(1100)
  } },

  // 2. importar sprite sheet pelo menu: vira animação, com player, velocidade, tags e GIF
  animacao: { opts: { gif: true }, run: async A => {
    const { pg } = A
    aceitarTamanho(A, 16); await limpar(A); A.marcar()
    await A.clickEl('#homebtn', 500)
    const f = await A.sheet(ARTE, { kind: 'slime', n: 6, size: 16 }, '/tmp/kixel-raw/slime-6.png')
    const [fc] = await Promise.all([pg.waitForEvent('filechooser'), (async () => { const l = pg.getByText(/Importar sprite sheet/).first(); const b = await l.boundingBox(); await pg.mouse.move(b.x + 40, b.y + b.height / 2, { steps: 14 }); await A.sleep(160); await pg.mouse.down(); await pg.mouse.up() })()])
    await fc.setFiles(f); await A.sleep(1500)
    await pg.evaluate(() => __app.fitAll(false)); await A.sleep(2200)
    await tentar('velocidade', async () => { await A.clickEl('.aplayer button:has-text("+")', 500); await A.clickEl('.aplayer button:has-text("+")', 1400) })
    await tentar('organizar', async () => {
      await A.clickText('Organizar frames e tags', 700)
      const cards = () => pg.$$('#tl .tlc')
      await (await cards())[0].click(); await A.sleep(300); await (await cards())[2].click({ modifiers: ['Shift'] }); await A.sleep(500)
      await A.clickEl('#tl .tlnew', 400); await pg.keyboard.type('pulo', { delay: 90 }); await A.key('Enter', 900)
      await A.key('Escape', 400)
    })
    await A.sleep(1500)
  } },

  // 3. seleção de pixels: varinha mágica, retângulo, mover arrastando e espelhar
  selecao: { opts: { gif: true }, run: async A => {
    const { pg } = A
    await slimeUnico(A); A.marcar(); await A.sleep(500)
    const arrastar = async (x0, y0, x1, y1, passos = 14) => { const a = await A.scr(x0 + A.off.x, y0 + A.off.y), b = await A.scr(x1 + A.off.x, y1 + A.off.y); await pg.mouse.move(a.x, a.y, { steps: 12 }); await A.sleep(150); await pg.mouse.down(); await pg.mouse.move(b.x, b.y, { steps: passos }); await pg.mouse.up(); await A.sleep(700) }
    await tentar('varinha', async () => { await A.key('w', 300); await A.dot(8, 10); await A.sleep(1200); await A.key('Control+d', 500) })
    await tentar('retangulo', async () => { await A.key('m', 300); await arrastar(3, 3, 13, 9); await A.sleep(500) })
    await tentar('mover', async () => { await arrastar(8, 6, 10, 7, 16); await A.sleep(500) })
    await tentar('espelhar', async () => { await A.key('Shift+h', 1000) })
    await tentar('desfazer', async () => { await A.key('Control+z', 600); await A.key('Control+z', 900) })
  } },

  // 4. camadas: nova camada, desenho por cima, mesclagem, opacidade e ocultar
  camadas: { opts: { gif: true }, run: async A => {
    const { pg } = A
    await slimeUnico(A); A.marcar(); await A.sleep(500)
    await A.clickEl('button[title^="#b13e53"]', 350)                       // cor vermelha, na aba Cor
    await A.clickEl('#tabs [data-tab=camadas]', 700)
    await A.clickEl('#ladd', 800)                                          // nova camada
    await tentar('desenhar na camada nova', async () => {
      await A.tool('pencil')
      await A.stroke([[3, 8], [4, 6], [6, 5], [10, 5], [12, 6], [13, 8]], { step: 3 })
      await A.stroke([[3, 8], [8, 9], [13, 8]], { step: 3 })
      await A.sleep(600)
    })
    await tentar('mesclagem', async () => { const sel = pg.locator('#lblend'); const b = await sel.boundingBox(); await pg.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 14 }); await A.sleep(250); await sel.selectOption({ label: 'Multiplicar' }); await A.sleep(1100) })
    await tentar('opacidade', async () => { const b = await pg.locator('#lop').boundingBox(); await pg.mouse.move(b.x + b.width - 6, b.y + b.height / 2, { steps: 12 }); await pg.mouse.down(); await pg.mouse.move(b.x + b.width * 0.4, b.y + b.height / 2, { steps: 22 }); await pg.mouse.up(); await A.sleep(1100) })
    await tentar('ocultar e mostrar', async () => { await A.clickEl('button[title="Ocultar camada"]', 900); await A.clickEl('button[title="Mostrar camada"]', 1000) })
  } },

  // 5. exportar: PNG com escala, sprite sheet, Aseprite, Godot
  exportar: { opts: { gif: true }, run: async A => {
    const { pg } = A
    await slimeUnico(A); A.marcar(); await A.sleep(400)
    await A.clickEl('#tabs [data-tab=exportar]', 800)
    await tentar('escala', async () => { for (const v of ['4×', '8×', '16×']) { const sel = pg.locator('#escale'); const b = await sel.boundingBox(); await pg.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 }); await sel.selectOption({ label: v }); await A.sleep(900) } })
    await tentar('formato', async () => { const sel = pg.locator('#efmt'); const opts = await sel.locator('option').allTextContents(); for (const t of opts.slice(1, 4)) { const b = await sel.boundingBox(); await pg.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 }); await sel.selectOption({ label: t }); await A.sleep(1100) } })
    await tentar('baixar', async () => { pg.on('download', () => {}); await A.clickEl('#export', 1200) })
    await A.sleep(800)
  } },

  // 6. tela infinita: mosaico de quadros, zoom, seleção de vários, contêiner e 2 mil quadros de uma vez
  'tela-infinita': { opts: { crf: 30, vp9: 42 }, run: async A => {
    const { pg } = A
    await pg.evaluate(() => { __app.spawn(48) }); await A.sleep(1000); A.marcar(); await A.sleep(900)
    const mundo = (c, l) => [c * 20 + 8, l * 20 + 8]
    await tentar('zoom', async () => { const p = await A.scr(...mundo(3, 2)); await pg.mouse.move(p.x, p.y, { steps: 14 }); for (let i = 0; i < 6; i++) { await pg.mouse.wheel(0, -260); await A.sleep(200) } await A.sleep(700); for (let i = 0; i < 6; i++) { await pg.mouse.wheel(0, 260); await A.sleep(180) } await A.sleep(500) })
    await tentar('selecionar vários', async () => {
      await A.key('v', 300)
      const alvos = [mundo(2, 1), mundo(3, 1), mundo(4, 1), mundo(2, 2), mundo(3, 2)]
      for (let i = 0; i < alvos.length; i++) { const p = await A.scr(...alvos[i]); await pg.mouse.move(p.x, p.y, { steps: 10 }); await A.sleep(100); if (i) await pg.keyboard.down('Shift'); await pg.mouse.down(); await pg.mouse.up(); if (i) await pg.keyboard.up('Shift'); await A.sleep(380) }
      await A.sleep(600); await A.key('Control+g', 1200)
    })
    await tentar('arrastar o contêiner', async () => { const a = await A.scr(...mundo(3, 1)), b = await A.scr(...mundo(3, 5)); await pg.mouse.move(a.x, a.y, { steps: 10 }); await pg.mouse.down(); await pg.mouse.move(b.x, b.y + 60, { steps: 26 }); await pg.mouse.up(); await A.sleep(900) })
    await tentar('2 mil', async () => { await pg.evaluate(() => { __app.spawn(2000) }); await A.sleep(1800); await pg.mouse.move(640, 380, { steps: 10 }); for (let i = 0; i < 4; i++) { await pg.mouse.wheel(0, -300); await A.sleep(260) } await A.sleep(900); await A.key('Shift+1', 1500) })
  } },

  // 7. três idiomas, trocados na hora
  idiomas: { opts: { gif: true }, run: async A => {
    const { pg } = A
    aceitarTamanho(A, 16); await limpar(A); await importar(A, 'slime', 6, 16)
    await pg.evaluate(() => __app.fitAll(false)); await A.sleep(700); A.marcar(); await A.sleep(900)
    for (const t of ['English', 'Español', 'Português']) {
      await A.clickEl('#homebtn', 500)
      const l = pg.locator('#homemenu, .homemenu, [role=menu], body').locator('text=' + t).last(); const b = await l.boundingBox(); await pg.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 14 }); await A.sleep(200); await pg.mouse.down(); await pg.mouse.up(); await A.sleep(1500)
    }
  } },

  // 8. celular: o mesmo editor, com layout de ilhas e toque
  celular: { opts: { w: 390, h: 780, mobile: true, escala: 2, gif: true }, run: async A => {
    const { pg } = A
    pg.setDefaultTimeout(5000)
    const cdp = await pg.context().newCDPSession(pg)
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] })
    const toque = async sel => { const b = await pg.locator(sel).filter({ visible: true }).first().boundingBox(); await pg.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await A.sleep(550) }
    const arrasta = async pts => { await touch('touchStart', pts[0][0], pts[0][1]); await A.sleep(80); for (const [x, y] of pts.slice(1)) { await touch('touchMove', x, y); await A.sleep(45) } await touch('touchEnd'); await A.sleep(500) }
    await A.sleep(1300); A.marcar()
    const F = await pg.evaluate(() => { const f = [...__app.doc.frames.values()][0]; return { x: f.x, y: f.y } })
    const c = await A.scr(F.x + 8, F.y + 8), z = await pg.evaluate(() => __app.cam.zoom)
    const P = (x, y) => [c.x + (x - 8) * z, c.y + (y - 8) * z]
    const linha = (x0, y0, x1, y1, n = 10) => Array.from({ length: n + 1 }, (_, i) => P(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n))
    const pontos = async (cor, lista) => { await toque(`button[title^="${cor}"]`); for (const [x, y] of lista) { const [px, py] = P(x, y); await pg.touchscreen.tap(px, py); await A.sleep(260) } }
    await tentar('rosa', () => pontos('#b13e53', [[3, 1], [5, 0], [7, 1], [9, 0], [11, 1], [12, 3]]))      // franja de cabelo, um toque por pixel
    await tentar('verde', () => pontos('#a7f070', [[1, 14], [3, 15], [5, 14], [10, 14], [12, 15], [14, 14]]))   // grama
    await tentar('desfazer', async () => { await toque('#undo'); await toque('#undo') })
    pg.setDefaultTimeout(5000)
    await tentar('camadas', async () => { await pg.locator('button', { hasText: 'Camadas' }).first().tap(); await A.sleep(1700); await pg.touchscreen.tap(195, 150); await A.sleep(800) })
    await tentar('painel', async () => { await pg.locator('button', { hasText: 'Painel' }).first().tap(); await A.sleep(1900); await pg.touchscreen.tap(195, 120); await A.sleep(800) })
    await A.sleep(600)
  } },
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const nomes = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CENAS)
  for (const n of nomes) { const c = CENAS[n]; if (!c) { console.log('cena desconhecida', n); continue } await gravar(n, c.run, c.opts) }
}
