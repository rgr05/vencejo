-- Portal de distribuidoras: cada distribuidora recibe los pedidos aprobados en su propia página,
-- los confirma (pudiendo ajustar cantidades), los rechaza o los marca como enviados.
--
-- La versión es una fecha (2026-12-01 10:30) y no "V5" porque varias mejoras se preparan a la vez:
-- así no chocan dos migraciones con el mismo número.

-- 1) Acceso al portal ---------------------------------------------------------------------------------
-- NUNCA se guarda el enlace secreto, solo su "huella" SHA-256 (64 caracteres hexadecimales).
-- Si alguien robara una copia de la base de datos, no podría entrar en ningún portal con ella.
-- NULL = la distribuidora no usa el portal y sigue respondiendo la distribuidora simulada.
ALTER TABLE distribuidora ADD COLUMN portal_token_hash VARCHAR(64) CHECK (length(portal_token_hash) = 64);
ALTER TABLE distribuidora ADD COLUMN portal_enlace_creado_en TIMESTAMP;
CREATE UNIQUE INDEX ux_distribuidora_portal_token ON distribuidora (portal_token_hash)
    WHERE portal_token_hash IS NOT NULL;

-- 2) Nuevo estado CONFIRMADO: la distribuidora ha aceptado el pedido y lo está preparando -------------
--    BORRADOR → APROBADO → CONFIRMADO → ENVIADO → RECIBIDO   (y RECHAZADO desde BORRADOR o APROBADO)
-- PostgreSQL llamó "pedido_estado_check" a la regla CHECK que se escribió en V1.
ALTER TABLE pedido DROP CONSTRAINT IF EXISTS pedido_estado_check;
ALTER TABLE pedido ADD CONSTRAINT pedido_estado_check
    CHECK (estado IN ('BORRADOR','APROBADO','CONFIRMADO','ENVIADO','RECIBIDO','RECHAZADO'));

-- El pedido se gestiona en el portal (TRUE) o lo atiende la distribuidora simulada (FALSE).
-- Se decide al aprobarlo y ya no cambia, aunque luego se active o desactive el portal.
ALTER TABLE pedido ADD COLUMN via_portal BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE pedido ADD COLUMN confirmado_en TIMESTAMP;
-- Quién rechazó: si fue la distribuidora, el agente SÍ puede volver a proponer esos productos.
ALTER TABLE pedido ADD COLUMN rechazado_por VARCHAR(15)
    CHECK (rechazado_por IN ('TIENDA','DISTRIBUIDORA'));
-- Lo que la distribuidora le dice a la tienda: "mañana por la mañana", o el motivo de un rechazo.
ALTER TABLE pedido ADD COLUMN nota_distribuidora VARCHAR(500);
-- "Bloqueo optimista": cada cambio suma 1. Si la tienda y la distribuidora tocan el mismo pedido a la
-- vez, el segundo cambio se rechaza en lugar de pisar al primero (p. ej. no se da entrada dos veces).
ALTER TABLE pedido ADD COLUMN version BIGINT NOT NULL DEFAULT 0;

-- La portada del portal: pedidos de una distribuidora, del más reciente al más antiguo.
CREATE INDEX idx_pedido_portal ON pedido (distribuidora_id, creado_en DESC) WHERE via_portal;

-- 3) La distribuidora puede servir MENOS de lo pedido (p. ej. le quedan 6 de 10) ------------------------
-- cantidad_solicitada guarda lo que pidió la tienda; cantidad pasa a ser lo que se va a servir.
-- Una línea puede quedarse en 0 ("sin existencias") solo si se ajustó así; nunca al crearla.
ALTER TABLE linea_pedido ADD COLUMN cantidad_solicitada INT CHECK (cantidad_solicitada > 0);
ALTER TABLE linea_pedido DROP CONSTRAINT IF EXISTS linea_pedido_cantidad_check;
ALTER TABLE linea_pedido ADD CONSTRAINT linea_pedido_cantidad_check
    CHECK (cantidad > 0 OR (cantidad = 0 AND cantidad_solicitada IS NOT NULL));
