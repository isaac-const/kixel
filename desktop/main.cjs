// Kixel no computador: uma janela do Electron que serve o build (dist/) por um protocolo próprio.
// O protocolo app:// é "padrão e seguro", então o salvamento no IndexedDB fica guardado entre aberturas.
const { app, BrowserWindow, protocol, net, shell, Menu } = require('electron')
const path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url')

const DIST = path.join(__dirname, 'dist')
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])
app.setName('Kixel')
if (!app.requestSingleInstanceLock()) app.quit()

let win = null
const fileArg = argv => argv.slice(1).find(a => /\.kixel$/i.test(a) && fs.existsSync(a))

/** Abre um .kixel passado pelo sistema (duplo clique no arquivo) como um espaço novo. */
async function openFile(p) {
  if (!p || !win) return
  const b64 = fs.readFileSync(p).toString('base64'), name = JSON.stringify(path.basename(p))
  await win.webContents.executeJavaScript(`(async()=>{const b=Uint8Array.from(atob('${b64}'),c=>c.charCodeAt(0));await window.kixelOpenFile(new File([b],${name}))})()`)
}

function create() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 720, minHeight: 520, title: 'Kixel', backgroundColor: '#15161a',
    icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false }
  })
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) void shell.openExternal(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) { e.preventDefault(); if (/^https?:/.test(url)) void shell.openExternal(url) } })
  win.webContents.on('did-finish-load', () => void openFile(fileArg(process.argv)))
  void win.loadURL('app://kixel/index.html')
}

app.on('second-instance', (_e, argv) => { if (!win) return; if (win.isMinimized()) win.restore(); win.focus(); void openFile(fileArg(argv)) })
app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  protocol.handle('app', req => {
    const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '') || 'index.html'
    const p = path.normalize(path.join(DIST, rel))
    if (!p.startsWith(DIST)) return new Response('', { status: 403 })
    return net.fetch(pathToFileURL(fs.existsSync(p) && fs.statSync(p).isFile() ? p : path.join(DIST, 'index.html')).toString())
  })
  create()
})
app.on('window-all-closed', () => app.quit())
