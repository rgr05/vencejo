-- Índices para las consultas más frecuentes.
-- PostgreSQL NO crea índices automáticamente para las claves foráneas (solo para PRIMARY KEY y UNIQUE),
-- así que una búsqueda por pedido_id recorría toda la tabla linea_pedido.

-- Cargar las líneas de un pedido (cada vez que se abre la pantalla de pedidos)
CREATE INDEX IF NOT EXISTS idx_linea_pedido_pedido ON linea_pedido (pedido_id);

-- Lista de pedidos por estado y fecha, y la revisión cada 3 s de pedidos ENVIADOS ya entregados
CREATE INDEX IF NOT EXISTS idx_pedido_estado_creado ON pedido (estado, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_pedido_enviados ON pedido (enviado_en) WHERE estado = 'ENVIADO';

-- "Últimos movimientos" del panel y de la pantalla de movimientos (ordenados por fecha)
CREATE INDEX IF NOT EXISTS idx_movimiento_creado ON movimiento (creado_en DESC, id DESC);

-- Movimientos generados al recibir un pedido
CREATE INDEX IF NOT EXISTS idx_movimiento_pedido ON movimiento (pedido_id) WHERE pedido_id IS NOT NULL;
