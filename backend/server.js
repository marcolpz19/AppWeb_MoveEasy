import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import mudanzasRouter from "./routes/mudanzas.js";
import rutaRouter from "./routes/ruta.js";

import { pool } from "./config/database.js";

dotenv.config();

const app = express();

app.use(
  cors({
    origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
  }),
);

app.use(express.json());

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      estado: "ok",
      base_datos: "conectada",
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      estado: "error",
      base_datos: "sin conexión",
    });
  }
});

app.use("/api/mudanzas", mudanzasRouter);
app.use("/api/ruta", rutaRouter);

// Ruta para verificar que la API está funcionando.
app.get("/", (_req, res) => {
  res.json({
    mensaje: "Bienvenido a la API de MoveEasy",
    estado: "funcionando",
  });
});

// Ruta para errores no encontrados.
app.use((_req, res) => {
  res.status(404).json({
    mensaje: "La ruta solicitada no existe.",
  });
});

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`MoveEasy API escuchando en http://localhost:${PORT}`);
});
