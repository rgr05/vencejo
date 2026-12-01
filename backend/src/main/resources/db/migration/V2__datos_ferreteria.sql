-- Datos de ejemplo: «Ferretería El Tornillo» y tres distribuidoras simuladas.
-- Cuatro productos empiezan en stock bajo (dos de ellos agotados) para que la demo tenga avisos desde el principio.

INSERT INTO distribuidora (id, nombre, email, telefono, pedido_minimo, dias_entrega) VALUES
    (1, 'Suministros Industriales Norte', 'pedidos@sinorte.example', '900 100 101', 60.00, 1),
    (2, 'Pinturas y Droguería Levante',   'pedidos@pdlevante.example', '900 100 202', 80.00, 2),
    (3, 'Electro-Fontanería Sur',         'pedidos@efsur.example', '900 100 303', 100.00, 3);
SELECT setval('distribuidora_id_seq', 3);

-- sku, nombre, categoría, unidad, stock actual, mínimo, objetivo, distribuidora preferida
INSERT INTO producto (sku, nombre, categoria, unidad, stock_actual, stock_minimo, stock_objetivo, distribuidora_preferida_id) VALUES
    ('TOR-440',  'Tornillo madera 4x40 (caja 100)',  'Tornillería',   'caja',  3,  5, 15, 1),
    ('TOR-660',  'Tornillo madera 6x60 (caja 100)',  'Tornillería',   'caja',  9,  4, 12, 1),
    ('TAC-08',   'Taco nylon 8 mm (bolsa 50)',       'Tornillería',   'bolsa', 12, 5, 15, 1),
    ('TUE-M8',   'Tuerca M8 (bolsa 100)',            'Tornillería',   'bolsa', 5,  3,  8, 1),
    ('ARA-M8',   'Arandela M8 (bolsa 100)',          'Tornillería',   'bolsa', 6,  3,  8, 1),
    ('CLA-30',   'Clavo acero 30 mm (caja 500 g)',   'Tornillería',   'caja',  0,  4, 10, 1),
    ('ESC-30',   'Escarpia 30 mm (bolsa 20)',        'Tornillería',   'bolsa', 7,  3, 10, 1),
    ('MAR-500',  'Martillo carpintero 500 g',        'Herramientas',  'ud',    4,  2,  6, 1),
    ('DES-PH2',  'Destornillador Phillips PH2',      'Herramientas',  'ud',    8,  3, 10, 1),
    ('DES-PL6',  'Destornillador plano 6 mm',        'Herramientas',  'ud',    6,  3, 10, 1),
    ('ALI-200',  'Alicate universal 200 mm',         'Herramientas',  'ud',    3,  2,  6, 1),
    ('MET-5',    'Flexómetro 5 m',                   'Herramientas',  'ud',    5,  3,  8, 1),
    ('BRO-SET',  'Juego de brocas HSS 1-10 mm',      'Herramientas',  'ud',    3,  2,  5, 1),
    ('CUT-18',   'Cúter 18 mm',                      'Herramientas',  'ud',    10, 4, 12, 1),
    ('GUA-T9',   'Guantes de trabajo talla 9',       'Herramientas',  'par',   14, 6, 20, 1),
    ('PIN-BL4',  'Pintura plástica blanca 4 l',      'Pintura',       'ud',    6,  3, 10, 2),
    ('PIN-BL15', 'Pintura plástica blanca 15 l',     'Pintura',       'ud',    3,  2,  4, 2),
    ('ESM-NE',   'Esmalte sintético negro 750 ml',   'Pintura',       'ud',    5,  2,  6, 2),
    ('ROD-22',   'Rodillo antigoteo 22 cm',          'Pintura',       'ud',    7,  3, 10, 2),
    ('BRC-50',   'Brocha 50 mm',                     'Pintura',       'ud',    9,  4, 12, 2),
    ('CIN-CAR',  'Cinta de carrocero 36 mm',         'Pintura',       'rollo', 10, 6, 24, 2),
    ('DIS-1L',   'Disolvente universal 1 l',         'Pintura',       'ud',    3,  2,  6, 2),
    ('SIL-BL',   'Silicona blanca 280 ml',           'Pintura',       'ud',    1,  4, 12, 2),
    ('LED-9W',   'Bombilla LED E27 9 W',             'Electricidad',  'ud',    18, 8, 30, 3),
    ('REG-3',    'Regleta 3 tomas con interruptor',  'Electricidad',  'ud',    5,  3,  8, 3),
    ('CAB-15',   'Cable 1,5 mm² (rollo 100 m)',      'Electricidad',  'rollo', 2,  1,  3, 3),
    ('CIN-AIS',  'Cinta aislante negra',             'Electricidad',  'rollo', 12, 5, 20, 3),
    ('PIL-AA',   'Pilas alcalinas AA (pack 4)',      'Electricidad',  'pack',  0,  6, 24, 3),
    ('TEF-12',   'Cinta de teflón 12 mm',            'Fontanería',    'rollo', 8,  4, 15, 3),
    ('GRI-MON',  'Grifo monomando de lavabo',        'Fontanería',    'ud',    2,  1,  3, 3),
    ('LLA-12',   'Llave de paso 1/2"',               'Fontanería',    'ud',    4,  2,  6, 3);

-- Catálogo: lo que vende cada distribuidora, precio y tamaño de lote.
-- Algunos productos los venden dos distribuidoras para que el agente (paso 3) tenga que elegir.
INSERT INTO catalogo_distribuidora (distribuidora_id, producto_id, precio_unitario, unidades_por_lote)
SELECT c.dist, p.id, c.precio, c.lote
FROM (VALUES
    (1, 'TOR-440', 4.20, 6),  (1, 'TOR-660', 6.80, 6),  (1, 'TAC-08', 2.10, 10), (1, 'TUE-M8', 3.50, 4),
    (1, 'ARA-M8', 2.40, 4),   (1, 'CLA-30', 2.90, 5),   (1, 'ESC-30', 1.80, 10), (1, 'MAR-500', 9.50, 1),
    (1, 'DES-PH2', 3.20, 5),  (1, 'DES-PL6', 3.10, 5),  (1, 'ALI-200', 8.40, 2), (1, 'MET-5', 4.90, 4),
    (1, 'BRO-SET', 12.50, 1), (1, 'CUT-18', 1.90, 6),   (1, 'GUA-T9', 2.30, 12),
    (2, 'PIN-BL4', 18.90, 2), (2, 'PIN-BL15', 49.00, 1), (2, 'ESM-NE', 9.80, 3), (2, 'ROD-22', 4.60, 5),
    (2, 'BRC-50', 2.80, 6),   (2, 'CIN-CAR', 1.50, 12), (2, 'DIS-1L', 3.40, 3),  (2, 'SIL-BL', 3.90, 12),
    (3, 'LED-9W', 2.20, 10),  (3, 'REG-3', 6.90, 4),    (3, 'CAB-15', 39.00, 1), (3, 'CIN-AIS', 0.90, 10),
    (3, 'PIL-AA', 3.60, 12),  (3, 'TEF-12', 0.70, 10),  (3, 'GRI-MON', 34.00, 1), (3, 'LLA-12', 7.20, 2),
    -- alternativas
    (1, 'SIL-BL', 4.10, 6),   (1, 'CIN-CAR', 1.65, 6),  (1, 'CIN-AIS', 0.95, 10), (1, 'PIL-AA', 3.80, 12)
) AS c(dist, sku, precio, lote)
JOIN producto p ON p.sku = c.sku;

-- Historial: una entrada de inventario inicial hace 7 días con el stock actual de cada producto.
INSERT INTO movimiento (producto_id, tipo, cantidad, motivo, creado_en)
SELECT id, 'ENTRADA', stock_actual, 'Inventario inicial', now() - INTERVAL '7 days'
FROM producto
WHERE stock_actual > 0;
