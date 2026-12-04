import { Router } from "express";
import { pool } from "../config/database.js";

const router = Router();

const camposObligatorios = [
  "cliente",
  "telefono",
  "domicilio_anterior",
  "nuevo_domicilio",
  "fecha",
  "origen_lat",
  "origen_lng",
  "destino_lat",
  "destino_lng",
  "distancia_metros",
  "duracion_segundos",
];

// Validar los datos recibidos.
const validarDatos = (body) => {
  const faltantes = camposObligatorios.filter(
    (campo) =>
      body[campo] === undefined ||
      body[campo] === null ||
      String(body[campo]).trim() === "",
  );

  if (faltantes.length > 0) {
    return {
      valido: false,
      mensaje: "Completa todos los campos de la mudanza.",
      campos: faltantes,
    };
  }

  const numeros = [
    "origen_lat",
    "origen_lng",
    "destino_lat",
    "destino_lng",
    "distancia_metros",
    "duracion_segundos",
  ];

  for (const campo of numeros) {
    if (!Number.isFinite(Number(body[campo]))) {
      return {
        valido: false,
        mensaje: `El campo ${campo} debe contener un número válido.`,
      };
    }
  }

  const fecha = new Date(body.fecha);

  if (Number.isNaN(fecha.getTime())) {
    return {
      valido: false,
      mensaje: "La fecha de la mudanza no es válida.",
    };
  }

  return { valido: true };
};

// Preparar los valores para PostgreSQL.
const obtenerValores = (body) => [
  body.cliente.trim(),
  body.telefono.trim(),
  body.domicilio_anterior.trim(),
  body.nuevo_domicilio.trim(),
  body.fecha,
  Number(body.origen_lat),
  Number(body.origen_lng),
  Number(body.destino_lat),
  Number(body.destino_lng),
  Math.round(Number(body.distancia_metros)),
  Math.round(Number(body.duracion_segundos)),
];

// ==========================================
// GET: CONSULTAR TODAS LAS MUDANZAS
// ==========================================

router.get("/", async (_req, res) => {
  try {
    const resultado = await pool.query(
      `SELECT *
       FROM mudanzas
       ORDER BY fecha DESC, id DESC`,
    );

    res.json(resultado.rows);
  } catch (error) {
    console.error("Error al consultar mudanzas:", error);

    res.status(500).json({
      mensaje: "No se pudieron consultar las mudanzas.",
    });
  }
});

// ==========================================
// GET: CONSULTAR UNA MUDANZA POR ID
// ==========================================

router.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        mensaje: "El identificador no es válido.",
      });
    }

    const resultado = await pool.query("SELECT * FROM mudanzas WHERE id = $1", [
      id,
    ]);

    if (resultado.rowCount === 0) {
      return res.status(404).json({
        mensaje: "No se encontró la mudanza.",
      });
    }

    res.json(resultado.rows[0]);
  } catch (error) {
    console.error("Error al consultar mudanza:", error);

    res.status(500).json({
      mensaje: "No se pudo consultar la mudanza.",
    });
  }
});

// ==========================================
// POST: REGISTRAR UNA NUEVA MUDANZA
// ==========================================

router.post("/", async (req, res) => {
  try {
    const validacion = validarDatos(req.body);

    if (!validacion.valido) {
      return res.status(400).json({
        mensaje: validacion.mensaje,
        campos: validacion.campos || [],
      });
    }

    const valores = obtenerValores(req.body);

    const resultado = await pool.query(
      `INSERT INTO mudanzas (
        cliente,
        telefono,
        domicilio_anterior,
        nuevo_domicilio,
        fecha,
        origen_lat,
        origen_lng,
        destino_lat,
        destino_lng,
        distancia_metros,
        duracion_segundos
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      RETURNING *`,
      valores,
    );

    res.status(201).json({
      mensaje: "Mudanza registrada correctamente.",
      mudanza: resultado.rows[0],
    });
  } catch (error) {
    console.error("Error al registrar mudanza:", error);

    res.status(500).json({
      mensaje: "No se pudo registrar la mudanza.",
    });
  }
});

// ==========================================
// PUT: ACTUALIZAR UNA MUDANZA
// ==========================================

router.put("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        mensaje: "El identificador no es válido.",
      });
    }

    const validacion = validarDatos(req.body);

    if (!validacion.valido) {
      return res.status(400).json({
        mensaje: validacion.mensaje,
        campos: validacion.campos || [],
      });
    }

    const valores = obtenerValores(req.body);

    const resultado = await pool.query(
      `UPDATE mudanzas
       SET
        cliente = $1,
        telefono = $2,
        domicilio_anterior = $3,
        nuevo_domicilio = $4,
        fecha = $5,
        origen_lat = $6,
        origen_lng = $7,
        destino_lat = $8,
        destino_lng = $9,
        distancia_metros = $10,
        duracion_segundos = $11
       WHERE id = $12
       RETURNING *`,
      [...valores, id],
    );

    if (resultado.rowCount === 0) {
      return res.status(404).json({
        mensaje: "No se encontró la mudanza que deseas actualizar.",
      });
    }

    res.json({
      mensaje: "Mudanza actualizada correctamente.",
      mudanza: resultado.rows[0],
    });
  } catch (error) {
    console.error("Error al actualizar mudanza:", error);

    res.status(500).json({
      mensaje: "No se pudo actualizar la mudanza.",
    });
  }
});

// ==========================================
// DELETE: ELIMINAR UNA MUDANZA
// ==========================================

router.delete("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        mensaje: "El identificador no es válido.",
      });
    }

    const resultado = await pool.query(
      "DELETE FROM mudanzas WHERE id = $1 RETURNING id",
      [id],
    );

    if (resultado.rowCount === 0) {
      return res.status(404).json({
        mensaje: "No se encontró la mudanza.",
      });
    }

    res.json({
      mensaje: "Mudanza eliminada correctamente.",
      id: resultado.rows[0].id,
    });
  } catch (error) {
    console.error("Error al eliminar mudanza:", error);

    res.status(500).json({
      mensaje: "No se pudo eliminar la mudanza.",
    });
  }
});

export default router;
