CREATE DATABASE moveeasy;

-- Después de crear la base moveeasy, conéctate a ella y ejecuta:
CREATE TABLE IF NOT EXISTS mudanzas (
    id SERIAL PRIMARY KEY,
    cliente VARCHAR(120) NOT NULL,
    telefono VARCHAR(25) NOT NULL,
    domicilio_anterior TEXT NOT NULL,
    nuevo_domicilio TEXT NOT NULL,
    fecha DATE NOT NULL,
    origen_lat DOUBLE PRECISION NOT NULL,
    origen_lng DOUBLE PRECISION NOT NULL,
    destino_lat DOUBLE PRECISION NOT NULL,
    destino_lng DOUBLE PRECISION NOT NULL,
    distancia_metros INTEGER NOT NULL,
    duracion_segundos INTEGER NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
