-- Vencejo · esquema de la demo (PostgreSQL)
-- Flyway aplica este archivo una sola vez. Para cambiar el esquema, crea V3__..., V4__..., nunca edites este.

CREATE TABLE distribuidora (
    id              BIGSERIAL PRIMARY KEY,
    nombre          VARCHAR(120) NOT NULL,
    email           VARCHAR(160),
    telefono        VARCHAR(30),
    pedido_minimo   NUMERIC(10,2) NOT NULL DEFAULT 0,   -- en euros
    dias_entrega    INT NOT NULL DEFAULT 2,
    activa          BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE producto (
    id                         BIGSERIAL PRIMARY KEY,
    sku                        VARCHAR(40) UNIQUE NOT NULL,
    nombre                     VARCHAR(160) NOT NULL,
    categoria                  VARCHAR(80),
    unidad                     VARCHAR(20) NOT NULL DEFAULT 'ud',  -- ud, caja, m, l...
    stock_actual               INT NOT NULL DEFAULT 0 CHECK (stock_actual >= 0),
    stock_minimo               INT NOT NULL DEFAULT 0,   -- umbral de aviso
    stock_objetivo             INT NOT NULL DEFAULT 0,   -- hasta dónde reponer
    distribuidora_preferida_id BIGINT REFERENCES distribuidora(id),
    CHECK (stock_minimo >= 0),
    CHECK (stock_objetivo >= stock_minimo)
);

CREATE TABLE catalogo_distribuidora (
    distribuidora_id  BIGINT NOT NULL REFERENCES distribuidora(id),
    producto_id       BIGINT NOT NULL REFERENCES producto(id),
    precio_unitario   NUMERIC(10,2) NOT NULL,
    unidades_por_lote INT NOT NULL DEFAULT 1,   -- p. ej. se vende en paquetes de 10
    PRIMARY KEY (distribuidora_id, producto_id)
);

CREATE TABLE pedido (
    id                 BIGSERIAL PRIMARY KEY,
    distribuidora_id   BIGINT NOT NULL REFERENCES distribuidora(id),
    estado             VARCHAR(20) NOT NULL DEFAULT 'BORRADOR'
                       CHECK (estado IN ('BORRADOR','APROBADO','ENVIADO','RECIBIDO','RECHAZADO')),
    origen             VARCHAR(10) NOT NULL DEFAULT 'AGENTE'
                       CHECK (origen IN ('AGENTE','USUARIO')),
    explicacion_agente TEXT,
    total              NUMERIC(10,2) NOT NULL DEFAULT 0,
    creado_en          TIMESTAMP NOT NULL DEFAULT now(),
    aprobado_en        TIMESTAMP,
    enviado_en         TIMESTAMP,
    recibido_en        TIMESTAMP
);

CREATE TABLE linea_pedido (
    id              BIGSERIAL PRIMARY KEY,
    pedido_id       BIGINT NOT NULL REFERENCES pedido(id) ON DELETE CASCADE,
    producto_id     BIGINT NOT NULL REFERENCES producto(id),
    cantidad        INT NOT NULL CHECK (cantidad > 0),
    precio_unitario NUMERIC(10,2) NOT NULL
);

CREATE TABLE movimiento (
    id           BIGSERIAL PRIMARY KEY,
    producto_id  BIGINT NOT NULL REFERENCES producto(id),
    tipo         VARCHAR(10) NOT NULL CHECK (tipo IN ('ENTRADA','SALIDA','AJUSTE')),
    cantidad     INT NOT NULL,          -- positiva en ENTRADA/SALIDA; en AJUSTE puede ser negativa
    motivo       VARCHAR(160),
    pedido_id    BIGINT REFERENCES pedido(id),
    creado_en    TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_movimiento_producto ON movimiento(producto_id, creado_en);

-- Productos que necesitan reposición y cuánto falta para el objetivo
CREATE VIEW v_stock_bajo AS
SELECT p.id, p.sku, p.nombre, p.categoria, p.unidad,
       p.stock_actual, p.stock_minimo, p.stock_objetivo,
       p.stock_objetivo - p.stock_actual AS cantidad_sugerida,
       p.distribuidora_preferida_id
FROM producto p
WHERE p.stock_actual <= p.stock_minimo;
