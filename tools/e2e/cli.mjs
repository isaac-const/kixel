// CLI (cli/kixel.mjs): o projeto feito pela linha de comando abre no editor com quadros, pixels e animação
import { execFileSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import { open, ok } from './harness.mjs'
const P = '/tmp/kixel-cli-teste.kixel', K = (...a) => execFileSync('node', [new URL('../../cli/kixel.mjs', import.meta.url).pathname, ...a], { encoding: 'utf8', input: a.includes('draw') ? '..00..\n.0440.\n044440\n.0440.\n..00..\n' : undefined })
rmSync(P, { force: true })
K('new', P, '--w', '6', '--h', '5', '--name', 'A'); K('draw', P, 'A'); K('add', P, 'B', '--from', 'A'); K('pixel', P, 'B', '2', '2', '#ff0000'); K('anim', P, 'Pisca', 'A,B', '--fps', '4')
ok('show devolve a grade', K('show', P, 'B').startsWith('..00..\n.0440.\n04g440'), K('show', P, 'B').split('\n')[2])

const t = await open({ lang: process.argv[2], frame: false })
const { pg } = t
await pg.setInputFiles('#projfile', P); await pg.waitForTimeout(800)
// no modo de teste (?fresh) a rota fica parada: abre o espaço criado pela importação sem o ?fresh
await pg.goto('http://127.0.0.1:5191/' + new URL(pg.url()).hash); await pg.waitForTimeout(1500)
const r = await pg.evaluate(() => { const fr = [...__app.doc.frames.values()], b = fr.find(f => f.name === 'B'), k = [...__app.doc.conts.values()][0]; const o = (2 * b.w + 2) * 4; return { n: fr.length, px: [...b.px.slice(o, o + 4)], anim: k?.anim, fps: k?.fps, name: k?.name, kids: fr.filter(f => f.parent === k?.id).length } })
ok('abre os 2 quadros', r.n === 2, JSON.stringify(r))
ok('pixel da CLI no lugar', r.px.join() === '255,0,0,255')
ok('animação com 2 quadros a 4 fps', r.anim === true && r.fps === 4 && r.kids === 2 && r.name === 'Pisca')
await t.done()
