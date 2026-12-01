// Tipos de negocio y ejemplos adaptados a cada uno. Vencejo sirve para cualquier pequeño comercio
// y también para particulares (la despensa o el trastero de casa).

export const TIPOS_COMERCIO = [
  'Alimentación / ultramarinos', 'Ferretería / bricolaje', 'Droguería / limpieza', 'Papelería / librería',
  'Bazar / regalos', 'Ropa / complementos', 'Farmacia / parafarmacia', 'Bar / cafetería', 'Peluquería / estética',
  'Otro comercio',
]
export const USO_PARTICULAR = 'Uso particular (mi casa)'

export const esParticular = (tipo: string | null | undefined) => tipo === USO_PARTICULAR

// Columnas: codigo;nombre;categoria;unidad;stock;minimo;objetivo;distribuidora;precio_compra;lote
const EJEMPLOS: Record<string, string[]> = {
  'Alimentación / ultramarinos': [
    'ACE-1L;Aceite de oliva virgen extra 1 l;Aceites;ud;8;4;12;Distribuciones del Sur;6,90;6',
    ';Arroz redondo 1 kg;Arroz y legumbres;ud;20;6;24;Distribuciones del Sur;1,10;10',
    ';Leche entera 1 l;Lácteos;brik;12;6;24;Lácteos Vega;0,85;6',
  ],
  'Ferretería / bricolaje': [
    'TOR-440;Tornillo madera 4x40 (caja 100);Tornillería;caja;3;5;15;Suministros Norte;4,20;6',
    ';Cinta aislante negra;Electricidad;rollo;12;5;20;Electro Sur;0,90;10',
    ';Martillo carpintero 500 g;Herramientas;ud;4;2;6;;;',
  ],
  'Droguería / limpieza': [
    ';Lejía 2 l;Limpieza;ud;15;6;24;Droguería Levante;1,05;12',
    ';Bayeta microfibra (pack 3);Limpieza;pack;10;4;15;Droguería Levante;1,80;10',
    ';Detergente líquido 40 lavados;Lavadora;ud;6;3;12;Droguería Levante;5,40;4',
  ],
  'Papelería / librería': [
    ';Cuaderno A4 cuadrícula;Cuadernos;ud;30;10;40;Papelera Central;1,20;10',
    ';Bolígrafo azul;Escritura;ud;50;20;100;Papelera Central;0,25;50',
    ';Folios A4 (paquete 500);Papel;paquete;8;4;15;Papelera Central;3,90;5',
  ],
  'Bar / cafetería': [
    ';Café en grano 1 kg;Cafetería;ud;6;3;10;Cafés del Norte;14,50;6',
    ';Leche entera 1 l;Lácteos;brik;24;12;48;Lácteos Vega;0,85;6',
    ';Azúcar en sobres (caja 1000);Cafetería;caja;2;1;3;Cafés del Norte;9,90;1',
  ],
  'Peluquería / estética': [
    ';Champú profesional 1 l;Lavado;ud;5;2;8;Belleza Pro;7,50;6',
    ';Tinte castaño 60 ml;Color;ud;12;5;20;Belleza Pro;3,20;10',
    ';Guantes de nitrilo (caja 100);Higiene;caja;3;1;5;Belleza Pro;6,90;1',
  ],
  [USO_PARTICULAR]: [
    ';Papel higiénico (paquete 12);Baño;paquete;2;1;4;Mi supermercado;4,50;1',
    ';Aceite de oliva 1 l;Despensa;ud;2;1;3;Mi supermercado;7,20;1',
    ';Detergente lavadora;Limpieza;ud;1;1;2;Mi supermercado;6,00;1',
  ],
}
const EJEMPLOS_GENERALES = [
  'REF-001;Producto de ejemplo 1;General;ud;10;4;15;Mi distribuidora;2,50;6',
  ';Producto de ejemplo 2;General;caja;3;2;6;Mi distribuidora;12,00;1',
  ';Producto sin distribuidora todavía;General;ud;5;;;;;',
]

const CABECERA = 'codigo;nombre;categoria;unidad;stock;minimo;objetivo;distribuidora;precio_compra;lote'

/** Plantilla CSV lista para abrir con Excel, con filas de ejemplo de tu tipo de negocio. */
export function plantillaCsv(tipo: string | null | undefined): string {
  const filas = (tipo && EJEMPLOS[tipo]) || EJEMPLOS_GENERALES
  // \uFEFF (BOM) hace que Excel abra bien las tildes; «;» es el separador de Excel en español
  return '\uFEFF' + [CABECERA, ...filas].join('\r\n') + '\r\n'
}
