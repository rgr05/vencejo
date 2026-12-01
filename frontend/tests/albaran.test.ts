// Pruebas del lector de albaranes (solo la parte que interpreta el texto; el OCR es de Tesseract).
// Ejecutar: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { interpretarAlbaran, lineasACsv } from '../src/albaran.ts'

// Texto tal cual lo devuelve Tesseract con una foto de prueba (columnas separadas por espacios)
const ALBARAN = `DISTRIBUCIONES DEL SUR S.L.
CIF B12345678 - Tel. 954 000 000
ALBARÁN N* 2026-1184 Fecha: 28/11/2026 Cliente: Ultramarinos Paqui
Referencia      Descripción     Cant.   Precio  Importe
ACE-1L             Aceite de oliva virgen extra 1 |                  12          6,90          82,80
ARR-1K             Arroz redondo 1 kg                               20          1,10          22,00
ATU-3               Atún en aceite pack 3                            10          3,45          34,50
GAL-MAR           Galletas María 800 g                             8           2,15          17,20
Base imponible 179,30 - IVA 10% 17,93 - TOTAL 197,23 €`

test('lee código, nombre, cantidad y precio y salta cabeceras y totales', () => {
  const lineas = interpretarAlbaran(ALBARAN)
  assert.deepEqual(lineas.map((l) => [l.codigo, l.nombre, l.cantidad, l.precio, l.dudosa]), [
    ['ACE-1L', 'Aceite de oliva virgen extra 1 l', '12', '6,90', false],
    ['ARR-1K', 'Arroz redondo 1 kg', '20', '1,10', false],
    ['ATU-3', 'Atún en aceite pack 3', '10', '3,45', false],
    ['GAL-MAR', 'Galletas María 800 g', '8', '2,15', false],
  ])
})

test('usa el importe para separar los números que son parte del nombre', () => {
  const [l] = interpretarAlbaran('Pilas AA pack 4   6   3,60   21,60')
  assert.equal(l.nombre, 'Pilas AA pack 4')
  assert.equal(l.cantidad, '6')
})

test('entiende una columna de descuento', () => {
  const [l] = interpretarAlbaran('Cinta americana 50 m   4   3,20  10%  11,52')
  assert.equal(l.cantidad, '4')
  assert.equal(l.precio, '3,20')
  assert.equal(l.dudosa, false)
})

test('marca como dudosa la línea cuyo importe no cuadra', () => {
  const [l] = interpretarAlbaran('Leche entera   7   0,85   9,99')
  assert.equal(l.dudosa, true)
})

test('acepta la cantidad delante del nombre', () => {
  const [l] = interpretarAlbaran('6 Tornillos rosca chapa')
  assert.equal(l.cantidad, '6')
  assert.equal(l.nombre, 'Tornillos rosca chapa')
})

test('el CSV solo lleva las líneas incluidas y escapa las comillas', () => {
  const lineas = interpretarAlbaran('Tubo "PVC" 20 mm   5   1,00   5,00\nArroz 1 kg   2   1,10   2,20')
  lineas[1].incluir = false
  const csv = lineasACsv(lineas, 'Distribuciones del Sur')
  assert.equal(csv, 'codigo;nombre;stock;distribuidora;precio_compra\n"";"Tubo ""PVC"" 20 mm";"5";"Distribuciones del Sur";"1"')
})
