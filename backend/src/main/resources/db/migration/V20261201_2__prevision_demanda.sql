-- Predicción de demanda por temporada.
-- Versión con fecha (20261201.2) en vez de V5 para no chocar con otras ramas que añadan migraciones.
-- Nunca se editan las migraciones ya aplicadas.

-- 1) Índice para sumar las ventas por mes sin leer la tabla entera.
--    Es "parcial" (solo SALIDAS) e incluye la cantidad, así PostgreSQL responde solo con el índice.
CREATE INDEX IF NOT EXISTS idx_movimiento_salidas
    ON movimiento (creado_en, producto_id) INCLUDE (cantidad)
    WHERE tipo = 'SALIDA';

-- 2) Cuatro productos muy de temporada para que la demo lo enseñe bien.
--    Sus números (mínimo/objetivo) están "configurados en verano": la previsión sugerirá cambiarlos.
INSERT INTO producto (sku, nombre, categoria, unidad, stock_actual, stock_minimo, stock_objetivo, distribuidora_preferida_id)
SELECT v.sku, v.nombre, v.categoria, v.unidad, v.stock, v.minimo, v.objetivo, v.dist
FROM (VALUES
    ('RAD-2000', 'Radiador de aceite 2000 W',       'Climatización', 'ud',    4, 2, 6,  3),
    ('BUR-5',    'Burlete adhesivo para puertas 5 m', 'Climatización', 'rollo', 5, 4, 12, 1),
    ('VEN-40',   'Ventilador de pie 40 cm',         'Climatización', 'ud',    6, 3, 8,  3),
    ('MAN-15',   'Manguera de jardín 15 m',         'Jardín',        'ud',    5, 3, 8,  1)
) AS v(sku, nombre, categoria, unidad, stock, minimo, objetivo, dist)
WHERE NOT EXISTS (SELECT 1 FROM producto p WHERE p.sku = v.sku);

INSERT INTO catalogo_distribuidora (distribuidora_id, producto_id, precio_unitario, unidades_por_lote)
SELECT c.dist, p.id, c.precio, c.lote
FROM (VALUES
    (3, 'RAD-2000', 34.50, 1),
    (1, 'BUR-5',     2.60, 10),
    (3, 'VEN-40',   19.90, 2),
    (1, 'MAN-15',   11.40, 2)
) AS c(dist, sku, precio, lote)
JOIN producto p ON p.sku = c.sku
ON CONFLICT DO NOTHING;

INSERT INTO movimiento (producto_id, tipo, cantidad, motivo, creado_en)
SELECT p.id, 'ENTRADA', p.stock_actual, 'Inventario inicial', now() - INTERVAL '7 days'
FROM producto p
WHERE p.sku IN ('RAD-2000', 'BUR-5', 'VEN-40', 'MAN-15')
  AND p.stock_actual > 0
  AND NOT EXISTS (SELECT 1 FROM movimiento m WHERE m.producto_id = p.id);

-- 3) Dos años de ventas de ejemplo, una fila por producto y semana (unas 3.700 filas: poco para PostgreSQL).
--
--    Venta semanal = ritmo base × factor del mes × un poco de azar.
--    - Ritmo base: el que encaja con el mínimo que tiene configurado cada producto
--      (mínimo ≈ lo que se vende durante la entrega + una semana de margen).
--    - Factor del mes: perfil de temporada de cada tipo de producto (la media de los 12 meses es 1).
--
--    Para que el historial siga explicando el stock actual, cada mes de ventas lleva su reposición
--    (ENTRADA) por la misma cantidad: la suma de movimientos de cada producto no cambia.
--    Solo se generan si la tienda aún no tiene historial anterior (no toca datos reales).
SELECT setseed(0.2026);

CREATE TEMPORARY TABLE perfil_temporada (perfil VARCHAR(20), mes INT, factor NUMERIC) ON COMMIT DROP;
INSERT INTO perfil_temporada (perfil, mes, factor)
SELECT perfil, mes, factor
FROM (VALUES
    --           ene  feb  mar  abr  may  jun  jul  ago  sep  oct  nov  dic
    ('calor',    ARRAY[2.2, 1.6, 0.8, 0.3, 0.1, 0.1, 0.1, 0.1, 0.3, 1.0, 2.2, 3.2]),
    ('frio',     ARRAY[0.1, 0.1, 0.2, 0.5, 1.4, 2.6, 3.2, 2.4, 0.9, 0.3, 0.1, 0.2]),
    ('jardin',   ARRAY[0.2, 0.3, 0.9, 1.6, 2.0, 2.0, 1.8, 1.4, 0.8, 0.5, 0.2, 0.3]),
    ('pintura',  ARRAY[0.7, 0.8, 1.1, 1.3, 1.3, 1.2, 1.1, 0.8, 1.1, 1.0, 0.9, 0.7]),
    ('navidad',  ARRAY[1.1, 0.9, 0.9, 0.8, 0.8, 0.8, 0.8, 0.8, 1.0, 1.1, 1.3, 1.7]),
    ('normal',   ARRAY[0.9, 0.9, 1.0, 1.1, 1.1, 1.0, 0.9, 0.8, 1.1, 1.1, 1.0, 1.1])
) AS t(perfil, factores),
LATERAL unnest(factores) WITH ORDINALITY AS u(factor, mes);

CREATE TEMPORARY TABLE ventas_ejemplo (producto_id BIGINT, semana TIMESTAMP, cantidad INT) ON COMMIT DROP;

WITH productos AS (
    SELECT p.id,
           -- ritmo base semanal (un poco por debajo de lo que justifica el mínimo, como en una tienda real)
           p.stock_minimo * 7.0 / (COALESCE(d.dias_entrega, 2) + 7) * 0.8 AS base,
           CASE
               WHEN p.sku IN ('RAD-2000', 'BUR-5')                THEN 'calor'
               WHEN p.sku = 'VEN-40'                              THEN 'frio'
               WHEN p.categoria = 'Jardín'                        THEN 'jardin'
               WHEN p.categoria = 'Pintura'                       THEN 'pintura'
               WHEN p.sku IN ('PIL-AA', 'LED-9W', 'REG-3')        THEN 'navidad'
               ELSE 'normal'
           END AS perfil
    FROM producto p
    LEFT JOIN distribuidora d ON d.id = p.distribuidora_preferida_id
    -- solo en una tienda sin historial anterior (la demo recién creada)
    WHERE NOT EXISTS (SELECT 1 FROM movimiento m WHERE m.creado_en < now() - INTERVAL '30 days')
),
semanas AS (
    SELECT generate_series(date_trunc('week', now()) - INTERVAL '104 weeks',
                           date_trunc('week', now()) - INTERVAL '1 week',
                           INTERVAL '1 week') AS semana
)
INSERT INTO ventas_ejemplo (producto_id, semana, cantidad)
SELECT pr.id, s.semana,
       -- floor(x + azar) redondea "a veces arriba, a veces abajo": así 0,4 por semana da ventas sueltas
       floor(pr.base * t.factor * (0.75 + 0.5 * random()) + random())::int
FROM productos pr
CROSS JOIN semanas s
JOIN perfil_temporada t ON t.perfil = pr.perfil AND t.mes = EXTRACT(MONTH FROM s.semana + INTERVAL '3 days');

-- Ventas: el sábado de cada semana por la tarde
INSERT INTO movimiento (producto_id, tipo, cantidad, motivo, creado_en)
SELECT producto_id, 'SALIDA', cantidad, 'Ventas de la semana (historial de ejemplo)', semana + INTERVAL '5 days 19 hours'
FROM ventas_ejemplo
WHERE cantidad > 0;

-- Reposiciones: una por producto y mes, el día 1, por lo vendido ese mes
INSERT INTO movimiento (producto_id, tipo, cantidad, motivo, creado_en)
SELECT producto_id, 'ENTRADA', sum(cantidad), 'Reposición (historial de ejemplo)',
       date_trunc('month', semana + INTERVAL '5 days') + INTERVAL '9 hours'
FROM ventas_ejemplo
WHERE cantidad > 0
GROUP BY producto_id, date_trunc('month', semana + INTERVAL '5 days');
