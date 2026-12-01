-- Onboarding: los datos de la tienda y si ya terminó la configuración inicial.
-- Solo hay UNA tienda (la demo no es multiempresa todavía), por eso id = 1 siempre.

CREATE TABLE tienda (
    id                     SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    nombre                 VARCHAR(120) NOT NULL,
    tipo_negocio           VARCHAR(60),
    ciudad                 VARCHAR(80),
    responsable            VARCHAR(120),
    email                  VARCHAR(160),
    es_demo                BOOLEAN NOT NULL DEFAULT FALSE,   -- TRUE = datos de la ferretería de ejemplo
    onboarding_completado  BOOLEAN NOT NULL DEFAULT FALSE,
    creada_en              TIMESTAMP NOT NULL DEFAULT now()
);

-- Las bases de datos que ya existen tienen la ferretería de ejemplo cargada (V2):
-- la marcamos como demo ya configurada, así nada cambia para quien ya la usaba.
INSERT INTO tienda (id, nombre, tipo_negocio, ciudad, es_demo, onboarding_completado)
VALUES (1, 'Ferretería El Tornillo', 'Ferretería', NULL, TRUE, TRUE);
