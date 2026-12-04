import { Router } from "express";
import { pool } from "../config/database.js";

const router = Router();

const camposObligatorios = [
  "cliente", "telefono", "domicilio_anterior", "nuevo_domicilio", "fecha",
  "origen_lat", "origen_lng", "destino_lat", "destino_lng",
  "distancia_metros", "duracion_segundos"
];

router.get("/", async (_req, res) => {
  try {
    const resultado = await pool.query(
      "SELECT * FROM mudanzas ORDER BY fecha DESC, id DESC"
    );
    res.json(resultado.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ mensaje: "No se pudieron consultar las mudanzas." });
  }
});

router.post("/", async (req, res) => {
  try {
    const faltantes = camposObligatorios.filter((campo) =>
      req.body[campo] === undefined || req.body[campo] === null ||
      String(req.body[campo]).trim() === ""
    );

    if (faltantes.length) {
      return res.status(400).json({
        mensaje: "Completa todos los campos y calcula la ruta antes de registrar.",
        campos: faltantes
      });
    }

    const {
      cliente, telefono, domicilio_anterior, nuevo_domicilio, fecha,
      origen_lat, origen_lng, destino_lat, destino_lng,
      distancia_metros, duracion_segundos
    } = req.body;

    const valoresNumericos = [
      origen_lat, origen_lng, destino_lat, destino_lng,
      distancia_metros, duracion_segundos
    ];
    if (!valoresNumericos.every((valor) => Number.isFinite(Number(valor)))) {
      return res.status(400).json({ mensaje: "Las coordenadas y los datos de la ruta no son válidos." });
    }

    const resultado = await pool.query(
      `INSERT INTO mudanzas
       (cliente, telefono, domicilio_anterior, nuevo_domicilio, fecha,
        origen_lat, origen_lng, destino_lat, destino_lng,
        distancia_metros, duracion_segundos)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [
        cliente.trim(), telefono.trim(), domicilio_anterior.trim(),
        nuevo_domicilio.trim(), fecha,
        Number(origen_lat), Number(origen_lng),
        Number(destino_lat), Number(destino_lng),
        Math.round(Number(distancia_metros)),
        Math.round(Number(duracion_segundos))
      ]
    );

    res.status(201).json(resultado.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ mensaje: "No se pudo registrar la mudanza." });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ mensaje: "El identificador no es válido." });
    }
    const resultado = await pool.query(
      "DELETE FROM mudanzas WHERE id = $1 RETURNING id",
      [id]
    );
    if (!resultado.rowCount) {
      return res.status(404).json({ mensaje: "No se encontró la mudanza." });
    }
    res.json({ mensaje: "Mudanza eliminada correctamente." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ mensaje: "No se pudo eliminar la mudanza." });
  }
});

export default router;
