// Mascote de exemplo desenhado por código: um broto saltador em 6 quadros de 32 × 32.
export type Dots = [number, number, string][]
const SHAPE = [[11, 10, 28], [13, 8, 28], [9, 12, 27], [10, 11, 22], [9.5, 11.5, 25], [13, 8, 28]]
const ORDER = ['Cor base', 'Contorno', 'Luz e sombra', 'Broto', 'Rosto']

function slime([rx, ry, bot]: number[]) {
  const cy = bot - ry * .7
  const inside = (x: number, y: number) => { const dx = Math.abs(x + .5 - 16) / rx, t = y + .5 - cy, dy = Math.abs(t) / (t < 0 ? ry : ry * .7), e = t < 0 ? 2 : 3; return dx ** e + dy ** e <= 1 }
  const L: Record<string, Dots> = Object.fromEntries(ORDER.map(l => [l, []])), put = (l: string, x: number, y: number, c: string) => L[l].push([x, y, c])
  let top = 32
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (inside(x, y)) {
    top = Math.min(top, y)
    put('Cor base', x, y, '#38b764')
    if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) put('Contorno', x, y, '#1a1c2c')
    else if (!inside(x + 2, y + 2)) put('Luz e sombra', x, y, '#257179')
    else if (!inside(x - 2, y - 2) && x < 16) put('Luz e sombra', x, y, '#a7f070')
  }
  const fy = Math.round(cy) - 2, gx = 16 - Math.round(rx * .55)
  put('Luz e sombra', gx, fy - 3, '#f4f4f4'); put('Luz e sombra', gx + 1, fy - 3, '#f4f4f4'); put('Luz e sombra', gx, fy - 2, '#f4f4f4')
  for (const ex of [11, 19]) { for (let y = 0; y < 3; y++) for (let x = 0; x < 2; x++) put('Rosto', ex + x, fy + y, '#1a1c2c'); put('Rosto', ex, fy, '#f4f4f4') }
  for (const [x, y] of [[14, 4], [15, 5], [16, 5], [17, 4]]) put('Rosto', x, fy + y, '#1a1c2c')
  for (const x of [9, 10, 21, 22]) put('Rosto', x, fy + 4, '#ef7d57')
  for (const [x, y] of [[16, 1], [16, 2], [15, 3]]) put('Broto', x, top - y, '#257179')
  for (const [x, y] of [[17, 3], [18, 4], [19, 4], [18, 3], [19, 3], [20, 4]]) put('Broto', x, top - y, '#a7f070')
  for (const [x, y] of [[14, 4], [13, 4], [14, 3], [13, 5]]) put('Broto', x, top - y, '#38b764')
  return L
}

/** Camadas de cada quadro, de baixo para cima. */
export const brotoFrames = () => SHAPE.map(s => { const L = slime(s); return ORDER.map(name => ({ name, dots: L[name].filter(([x, y]) => x >= 0 && y >= 0 && x < 32 && y < 32) })) })
