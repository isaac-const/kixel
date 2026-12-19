// Painel direito com abas fixas (Cor, Quadro, Animação, Exportar): o conteúdo segue a seleção, não a ferramenta
import { open, ok } from './harness.mjs'
const t = await open({ lang: process.argv[2] })
const { pg } = t
const vis = id => pg.evaluate(id => { const e = document.getElementById(id); return !!e && !e.closest('[hidden]') && e.offsetParent !== null }, id)
const tab = n => pg.click(`#tabs [data-tab=${n}]`)

await pg.evaluate(() => { __app.selectFrames([]); __app.ui.panels(true) })
ok('abas aparecem sem nada selecionado', await vis('tabs'))
await tab('quadro')
ok('Quadro vazio mostra a dica e Criar quadro', await vis('s-none') && await vis('nonenew'))
await tab('exportar')
ok('Exportar vazio explica o que fazer', await vis('s-expempty') && !(await vis('s-export')))

await pg.evaluate(() => { const a = __app, f = [...a.doc.frames.values()].find(g => g.name === 'T'); a.selectFrame(f); a.ui.panels(true) })
await tab('quadro')
ok('Quadro: propriedades, camadas e ajustar cores juntos', await vis('s-frame') && await vis('s-layers') && await vis('s-adjust'))
await pg.evaluate(() => { __app.setTool('fill'); __app.setTool('pencil') })
ok('trocar de ferramenta não troca a aba', await pg.evaluate(() => document.querySelector('#tabs .on').dataset.tab === 'quadro'))
await tab('anim')
ok('quadro solto: Animação explica', await vis('animempty') && !(await vis('animbox')))

// quadro dentro de um contêiner: a aba Animação mostra o contêiner dele
await pg.evaluate(() => { const a = __app, fs = [0, 1].map(i => a.newFrame(40 + i * 20, 0, 8, 8, false, 'F' + i)); a.selectFrames(fs); a.groupSelection('Anda'); a.selectFrame(fs[0]); a.ui.panels(true) })
ok('quadro de animação: Animação mostra o contêiner', await vis('animbox') && await pg.evaluate(() => document.getElementById('atitle').textContent === 'Anda'))
await pg.click('#animtoggle')
ok('Player na tela liga pelo quadro selecionado', await pg.evaluate(() => [...__app.doc.conts.values()].some(k => k.name === 'Anda' && k.anim)))
await tab('exportar')
ok('Exportar mostra animação e quadro', await vis('s-animexp') && await vis('s-export') && await vis('gifout'))
await pg.click('#fmtlist [data-fmt=sheet]')
ok('cartão de formato escolhe o formato', await pg.evaluate(() => document.getElementById('efmt').value === 'sheet' && document.querySelector('#fmtlist .on').dataset.fmt === 'sheet'))
ok('opções de sprite sheet aparecem', await vis('sheetopts'))
await pg.click('#fmtlist [data-fmt=png]')
await t.done()
