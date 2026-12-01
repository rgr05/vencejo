// Dibuja un código EAN-13 en SVG, sin librerías. Sirve para dos cosas:
// - Probar el escáner: abre el producto en el ordenador y escanéalo con el móvil.
// - Etiquetar productos que no traen código (imprimiendo la pantalla).

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111']
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100']
// El primer dígito no se dibuja: decide qué dígitos de la izquierda usan la tabla L o la G
const PARIDAD = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']

function modulos(codigo: string): string {
  const d = codigo.split('').map(Number)
  let bits = '101'
  for (let i = 1; i <= 6; i++) bits += (PARIDAD[d[0]][i - 1] === 'L' ? L : G)[d[i]]
  bits += '01010'
  for (let i = 7; i <= 12; i++) bits += R[d[i]]
  return bits + '101'
}

export default function EtiquetaEan13({ codigo, nombre }: { codigo: string; nombre: string }) {
  const bits = modulos(codigo)
  const margen = 9 // zona en blanco a los lados: sin ella muchos lectores no lo leen
  const ancho = bits.length + margen * 2
  const barras: { x: number; w: number; larga: boolean }[] = []
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] !== '1') continue
    let w = 1
    while (bits[i + w] === '1') w++
    const larga = i < 3 || (i >= 45 && i < 50) || i >= 92 // guardas de inicio, centro y final
    barras.push({ x: i + margen, w, larga })
    i += w - 1
  }
  return (
    <figure className="etiqueta-codigo">
      <svg viewBox={`0 0 ${ancho} 62`} role="img" aria-label={`Código de barras ${codigo} de ${nombre}`}>
        <rect width={ancho} height="62" fill="#fff" />
        {barras.map((b) => <rect key={b.x} x={b.x} y="2" width={b.w} height={b.larga ? 52 : 47} fill="#000" />)}
        <text x={margen - 2} y="60" fontSize="8" textAnchor="end" fontFamily="monospace">{codigo[0]}</text>
        <text x={margen + 24} y="60" fontSize="8" textAnchor="middle" fontFamily="monospace" letterSpacing="1">{codigo.slice(1, 7)}</text>
        <text x={margen + 71} y="60" fontSize="8" textAnchor="middle" fontFamily="monospace" letterSpacing="1">{codigo.slice(7)}</text>
      </svg>
    </figure>
  )
}
