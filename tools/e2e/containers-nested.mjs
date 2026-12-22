// Contêineres podem ser aninhados, movidos como unidade e não podem criar ciclos.
import { open, ok } from './harness.mjs'
const t = await open({ lang: 'pt', frame: false })
const { pg } = t
const ids = await pg.evaluate(() => {
  const a = __app.createContainer(0, 0, 48, 48, [], [], 'Exterior')
  const b = __app.createContainer(64, 0, 32, 32, [], [], 'Interior')
  __app.ui.panels(true)
  return [a.id, b.id]
})
const outer = pg.locator(`.tr[data-key="c:${ids[0]}"]`), inner = pg.locator(`.tr[data-key="c:${ids[1]}"]`)
await pg.evaluate(([from, to]) => {
  const source = document.querySelector(`.tr[data-key="c:${from}"]`), target = document.querySelector(`.tr[data-key="c:${to}"]`)
  const dataTransfer = new DataTransfer()
  source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer }))
  const r = target.getBoundingClientRect(), y = r.top + r.height / 2
  target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer, clientY: y }))
  target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer, clientY: y }))
}, [ids[1], ids[0]])
await pg.waitForTimeout(150)
ok('contêiner interno aparece dentro do externo', await pg.evaluate(id => __app.doc.conts.get(id).parent, ids[1]) === ids[0])
// Arrastar o pai para dentro do filho seria um ciclo; o modelo deve permanecer válido.
await pg.evaluate(([from, to]) => {
  const source = document.querySelector(`.tr[data-key="c:${from}"]`), target = document.querySelector(`.tr[data-key="c:${to}"]`)
  const dataTransfer = new DataTransfer()
  source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer }))
  const r = target.getBoundingClientRect(), y = r.top + r.height / 2
  target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer, clientY: y }))
  target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer, clientY: y }))
}, [ids[0], ids[1]])
await pg.waitForTimeout(100)
ok('não permite ciclo na hierarquia', await pg.evaluate(([a,b]) => __app.doc.conts.get(a).parent !== b, ids))
const snap = await pg.evaluate(() => { const c = [...__app.doc.conts.values()]; const d = __app.serializeProject?.(); return c.length })
ok('os dois contêineres continuam no documento', snap >= 2)
await t.done()
