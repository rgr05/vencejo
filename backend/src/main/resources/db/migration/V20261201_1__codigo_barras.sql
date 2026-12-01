-- Código de barras de cada producto (EAN-13, UPC, o el código interno que lleve la etiqueta).
-- Opcional: un producto sin etiqueta sigue funcionando con su SKU.
-- El número de versión es una fecha para no chocar con migraciones de otras ramas (ver application.properties).

ALTER TABLE producto ADD COLUMN codigo_barras VARCHAR(32);

-- Único: al escanear, un código tiene que llevar a un solo producto.
-- PostgreSQL crea un índice para la restricción UNIQUE, así que buscar por código es instantáneo.
-- Varios productos pueden quedarse sin código (NULL no cuenta como repetido).
ALTER TABLE producto ADD CONSTRAINT uq_producto_codigo_barras UNIQUE (codigo_barras);

-- Códigos de ejemplo para la ferretería de la demo. Empiezan por 200: el rango que GS1 reserva para
-- etiquetas internas de una tienda, así no coinciden con ningún producto real del supermercado.
UPDATE producto p SET codigo_barras = c.codigo
FROM (VALUES
    ('TOR-440', '2000000000015'),
    ('TOR-660', '2000000000022'),
    ('TAC-08', '2000000000039'),
    ('TUE-M8', '2000000000046'),
    ('ARA-M8', '2000000000053'),
    ('CLA-30', '2000000000060'),
    ('ESC-30', '2000000000077'),
    ('MAR-500', '2000000000084'),
    ('DES-PH2', '2000000000091'),
    ('DES-PL6', '2000000000107'),
    ('ALI-200', '2000000000114'),
    ('MET-5', '2000000000121'),
    ('BRO-SET', '2000000000138'),
    ('CUT-18', '2000000000145'),
    ('GUA-T9', '2000000000152'),
    ('PIN-BL4', '2000000000169'),
    ('PIN-BL15', '2000000000176'),
    ('ESM-NE', '2000000000183'),
    ('ROD-22', '2000000000190'),
    ('BRC-50', '2000000000206'),
    ('CIN-CAR', '2000000000213'),
    ('DIS-1L', '2000000000220'),
    ('SIL-BL', '2000000000237'),
    ('LED-9W', '2000000000244'),
    ('REG-3', '2000000000251'),
    ('CAB-15', '2000000000268'),
    ('CIN-AIS', '2000000000275'),
    ('PIL-AA', '2000000000282'),
    ('TEF-12', '2000000000299'),
    ('GRI-MON', '2000000000305'),
    ('LLA-12', '2000000000312')
) AS c(sku, codigo)
WHERE p.sku = c.sku;
