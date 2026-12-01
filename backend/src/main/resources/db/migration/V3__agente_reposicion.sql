-- Paso 3: agente de reposición.
-- Flyway aplica este archivo después de V1 y V2. Nunca se editan las migraciones ya aplicadas.

-- Cuándo se rechazó un pedido: el agente no vuelve a proponer esos productos durante 24 horas.
ALTER TABLE pedido ADD COLUMN rechazado_en TIMESTAMP;

-- El número de pedido que devuelve la distribuidora (simulada) al recibirlo.
ALTER TABLE pedido ADD COLUMN referencia_distribuidora VARCHAR(40);

-- Quién escribió la explicación: "Ollama (qwen2.5:3b)" o "Reglas".
ALTER TABLE pedido ADD COLUMN redactado_por VARCHAR(60);

-- Como mucho UN borrador del agente abierto por distribuidora.
-- Es un índice único "parcial": solo cuenta las filas que cumplen el WHERE.
-- Si el agente encuentra un borrador abierto, le añade líneas en vez de crear otro pedido.
CREATE UNIQUE INDEX ux_pedido_un_borrador_por_distribuidora
    ON pedido (distribuidora_id)
    WHERE estado = 'BORRADOR' AND origen = 'AGENTE';

CREATE INDEX idx_linea_pedido_producto ON linea_pedido (producto_id);

-- Dos productos sin distribuidora preferida y que venden dos distribuidoras:
-- así, en la demo, el agente tiene que elegir (y aquí es donde ayuda el LLM).
UPDATE producto SET distribuidora_preferida_id = NULL WHERE sku IN ('SIL-BL', 'PIL-AA');
