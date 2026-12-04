import { Router } from "express";

const router = Router();

router.post("/", async (req, res) => {
  try {
    const { origen, destino } = req.body;
    const puntosValidos = (punto) =>
      punto && Number.isFinite(Number(punto.lat)) &&
      Number.isFinite(Number(punto.lng));

    if (!puntosValidos(origen) || !puntosValidos(destino)) {
      return res.status(400).json({ mensaje: "El origen y el destino deben tener coordenadas válidas." });
    }

    const apiKey = process.env.GOOGLE_MAPS_SERVER_KEY;
    if (!apiKey) {
      return res.status(500).json({ mensaje: "Falta configurar GOOGLE_MAPS_SERVER_KEY en el backend." });
    }

    const respuesta = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline"
      },
      body: JSON.stringify({
        origin: {
          location: { latLng: { latitude: Number(origen.lat), longitude: Number(origen.lng) } }
        },
        destination: {
          location: { latLng: { latitude: Number(destino.lat), longitude: Number(destino.lng) } }
        },
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_UNAWARE",
        languageCode: "es-MX",
        units: "METRIC"
      })
    });

    const datos = await respuesta.json();
    if (!respuesta.ok) {
      console.error("Google Routes API:", datos);
      return res.status(respuesta.status).json({
        mensaje: datos.error?.message || "Google no pudo calcular la ruta."
      });
    }

    const ruta = datos.routes?.[0];
    if (!ruta) {
      return res.status(404).json({ mensaje: "No se encontró una ruta entre los domicilios." });
    }

    res.json({
      distancia_metros: ruta.distanceMeters,
      duracion_segundos: Number.parseInt(String(ruta.duration || "0s").replace("s", ""), 10),
      polyline: ruta.polyline?.encodedPolyline || ""
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ mensaje: "Ocurrió un error al calcular la ruta." });
  }
});

export default router;
