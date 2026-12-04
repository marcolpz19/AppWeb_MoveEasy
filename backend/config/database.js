import pg from "pg";
import dotenv from "dotenv";

dotenv.config();
const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Para bases alojadas en proveedores que requieren SSL, configura
  // ssl: { rejectUnauthorized: false } según las indicaciones del proveedor.
});

pool.on("error", (error) => {
  console.error("Error inesperado en PostgreSQL:", error);
});
