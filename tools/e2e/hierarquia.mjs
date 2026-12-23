// Grupos aninhados na lista de objetos, tela inicial sem painéis soltos e painéis parados sem remontar.
import { open, ok } from './harness.mjs'
const t = await open({ lang: process.argv[2] })
const { pg } = t
const g = () => pg.evaluate(() => { const d = __app.doc, T = [...d.frames.values()].find(f => f.name === 'T'), c = d.conts.get(T.parent); return { dentro: !!c?.group, acima: !!d.conts.get(c?.parent)?.group, grupos: [...d.conts.values()].filter(k => k.group).length } })
await pg.keyboard.press('Control+g'); await pg.waitForTimeout(300)
ok('Ctrl+G cria um grupo', (await g()).dentro)
await pg.keyboard.press('Control+g'); await pg.waitForTimeout(300)
let s = await g(); ok('grupo dentro de grupo', s.grupos === 2 && s.dentro && s.acima, JSON.stringify(s))
ok('a lista recua o que está dentro', await pg.evaluate(() => Math.max(...[...document.querySelectorAll('#tree .tr')].map(e => +e.style.getPropertyValue('--d'))) === 2))
await pg.keyboard.press('Control+Shift+g'); await pg.waitForTimeout(300)
s = await g(); ok('desagrupar sobe um nível', s.grupos === 1 && s.dentro && !s.acima, JSON.stringify(s))
await pg.keyboard.press('Control+z'); await pg.waitForTimeout(300)
s = await g(); ok('desfazer devolve o grupo de fora', s.grupos === 2 && s.acima, JSON.stringify(s))

// com nada selecionado os painéis não podem ser remontados sem parar (os ícones piscavam)
await pg.keyboard.press('Escape'); await pg.waitForTimeout(500)
const novos = await pg.evaluate(async () => { let n = 0; const o = new MutationObserver(l => { for (const r of l) n += r.addedNodes.length }); o.observe(document.getElementById('app'), { childList: true, subtree: true }); const d = document.querySelector('.dgroup'); await new Promise(r => setTimeout(r, 800)); o.disconnect(); return { n, mesmo: d.isConnected } })
ok('painéis parados não são remontados', novos.mesmo, JSON.stringify(novos))

const frames = () => pg.evaluate(() => __app.doc.frames.size)
const antes = await frames()
await pg.evaluate(() => { document.body.dataset.view = 'home' })
ok('tela inicial sem painel solto', await pg.evaluate(() => [...document.querySelectorAll('.dfloats')].every(e => !e.offsetParent && getComputedStyle(e).display === 'none')))
await pg.keyboard.press('Control+a'); await pg.keyboard.press('Delete'); await pg.waitForTimeout(200)
ok('tecla na tela inicial não apaga nada', await frames() === antes)
await t.done()
