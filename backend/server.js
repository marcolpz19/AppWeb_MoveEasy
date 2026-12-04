import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mudanzasRouter from "./routes/mudanzas.js";
import rutaRouter from "./routes/ruta.js";
import { pool } from "./config/database.js";

dotenv.config();
const app = express();

app.use(cors({ origin: ["http://localhost:5173"] }));
app.use(express.json());

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ estado: "ok", base_datos: "conectada" });
  } catch {
    res.status(500).json({ estado: "error", base_datos: "sin conexión" });
  }
});

app.use("/api/mudanzas", mudanzasRouter);
app.use("/api/ruta", rutaRouter);

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`MoveEasy API escuchando en http://localhost:${PORT}`);
});
