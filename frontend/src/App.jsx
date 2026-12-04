import { useCallback, useEffect, useState } from "react";
import {
  MapPin,
  Truck,
  CalendarDays,
  Phone,
  UserRound,
  Route,
  Clock3,
  Navigation,
  Trash2,
  Plus,
  RefreshCw,
  MapPinned,
} from "lucide-react";

import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  useMap,
  useMapEvents,
  CircleMarker,
} from "react-leaflet";

import "leaflet/dist/leaflet.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";
const CHETUMAL = [18.5001, -88.2961];

const formatoDistancia = (metros) => {
  if (metros === null || metros === undefined) return "—";
  return metros >= 1000
    ? `${(metros / 1000).toFixed(1)} km`
    : `${Math.round(metros)} m`;
};

const formatoDuracion = (segundos) => {
  if (segundos === null || segundos === undefined) return "—";
  const minutos = Math.round(segundos / 60);
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return horas ? `${horas} h ${resto} min` : `${resto} min`;
};

const fechaLocal = (fecha) => {
  if (!fecha) return "";
  const date = new Date(`${String(fecha).slice(0, 10)}T12:00:00`);
  return date.toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

// Calcula una distancia aproximada entre dos coordenadas.
const calcularDistancia = (origen, destino) => {
  const R = 6371000;
  const rad = (grados) => (grados * Math.PI) / 180;

  const lat1 = rad(origen[0]);
  const lat2 = rad(destino[0]);
  const diferenciaLat = rad(destino[0] - origen[0]);
  const diferenciaLng = rad(destino[1] - origen[1]);

  const a =
    Math.sin(diferenciaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(diferenciaLng / 2) ** 2;

  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Permite seleccionar los puntos haciendo clic en el mapa.
function SeleccionarPuntos({ modo, seleccionar }) {
  useMapEvents({
    click(event) {
      seleccionar([event.latlng.lat, event.latlng.lng], modo);
    },
  });
  return null;
}

// Ajusta la vista para mostrar las ubicaciones seleccionadas.
function AjustarMapa({ origen, destino, centro }) {
  const map = useMap();

  useEffect(() => {
    if (origen && destino) {
      map.fitBounds([origen, destino], { padding: [45, 45] });
    } else if (origen || destino) {
      map.setView(origen || destino, 15);
    } else if (centro) {
      map.setView(centro, 13);
    }
  }, [origen, destino, centro, map]);

  return null;
}

export default function App() {
  const [form, setForm] = useState({
    cliente: "",
    telefono: "",
    domicilio_anterior: "",
    nuevo_domicilio: "",
    fecha: "",
  });

  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const [modoSeleccion, setModoSeleccion] = useState("origen");
  const [centroMapa, setCentroMapa] = useState(CHETUMAL);

  const [mudanzas, setMudanzas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState({ type: "", text: "" });
  const [locationMessage, setLocationMessage] = useState(
    "Mapa centrado en Chetumal.",
  );

  const showNotice = (text, type = "success") => {
    setNotice({ text, type });
    window.setTimeout(() => setNotice({ text: "", type: "" }), 4500);
  };

  const cargarMudanzas = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_URL}/mudanzas`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.mensaje || "No se pudo cargar el listado.");
      }

      setMudanzas(data);
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarMudanzas();
  }, [cargarMudanzas]);

  // Busca la ubicación actual; si no se permite, conserva Chetumal.
  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationMessage("Se utiliza la ubicación de Chetumal.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const ubicacion = [position.coords.latitude, position.coords.longitude];
        setCentroMapa(ubicacion);
        setLocationMessage("Mapa centrado en tu ubicación actual.");
      },
      () => {
        setCentroMapa(CHETUMAL);
        setLocationMessage("No se obtuvo permiso. Se utiliza Chetumal.");
      },
    );
  }, []);

  // Selecciona el origen o destino al hacer clic en el mapa.
  const seleccionarPunto = (coordenadas, modo) => {
    if (modo === "origen") {
      setOrigin(coordenadas);
    } else {
      setDestination(coordenadas);
    }
  };

  const cambiarCampo = (event) => {
    const { name, value } = event.target;
    setForm((actual) => ({ ...actual, [name]: value }));
  };

  // Calcula distancia y tiempo aproximados.
  useEffect(() => {
    if (!origin || !destination) {
      setRouteInfo(null);
      return;
    }

    const distancia = calcularDistancia(origin, destination);

    // Estimación orientativa a 25 km/h.
    const duracion = (distancia / 1000 / 25) * 3600;

    setRouteInfo({
      distancia_metros: distancia,
      duracion_segundos: duracion,
    });
  }, [origin, destination]);

  const registrarMudanza = async (event) => {
    event.preventDefault();

    if (!origin || !destination) {
      showNotice(
        "Selecciona el origen y el destino haciendo clic en el mapa.",
        "error",
      );
      return;
    }

    if (!form.domicilio_anterior.trim() || !form.nuevo_domicilio.trim()) {
      showNotice("Escribe los dos domicilios.", "error");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch(`${API_URL}/mudanzas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          origen_lat: origin[0],
          origen_lng: origin[1],
          destino_lat: destination[0],
          destino_lng: destination[1],
          distancia_metros: routeInfo.distancia_metros,
          duracion_segundos: routeInfo.duracion_segundos,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.mensaje || "No se pudo registrar la mudanza.");
      }

      showNotice("¡Mudanza registrada correctamente!");

      setForm({
        cliente: "",
        telefono: "",
        domicilio_anterior: "",
        nuevo_domicilio: "",
        fecha: "",
      });

      setOrigin(null);
      setDestination(null);
      setRouteInfo(null);
      setCentroMapa(CHETUMAL);

      await cargarMudanzas();
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const eliminarMudanza = async (id) => {
    if (!window.confirm("¿Deseas eliminar este registro de mudanza?")) return;

    try {
      const response = await fetch(`${API_URL}/mudanzas/${id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.mensaje || "No se pudo eliminar.");
      }

      setMudanzas((actuales) => actuales.filter((item) => item.id !== id));

      showNotice("Registro eliminado.");
    } catch (error) {
      showNotice(error.message, "error");
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#inicio" aria-label="MoveEasy inicio">
          <span className="brand-icon">
            <Truck size={23} />
          </span>
          <span>
            Move<span>Easy</span>
            <small>SERVICIO DE MUDANZAS</small>
          </span>
        </a>

        <nav>
          <a href="#registro">Registrar mudanza</a>
          <a href="#listado">Mis registros</a>
        </nav>

        <div className="top-status">
          <span /> Servicio disponible
        </div>
      </header>

      <main id="inicio" className="main-content">
        <section className="hero">
          <div>
            <div className="eyebrow">
              <span /> TU MUDANZA, MÁS SENCILLA
            </div>
            <h1>
              Un nuevo comienzo
              <br />
              <em>empieza aquí.</em>
            </h1>
            <p>
              Organiza tu mudanza, encuentra la mejor ruta y ten toda la
              información en un solo lugar.
            </p>
            <a className="hero-link" href="#registro">
              Planear mi mudanza <span>→</span>
            </a>
          </div>

          <div className="hero-art" aria-hidden="true">
            <div className="sun-shape" />
            <div className="house house-back">
              <div className="roof" />
              <div className="house-body">
                <i />
                <i />
              </div>
            </div>
            <div className="house house-front">
              <div className="roof" />
              <div className="house-body">
                <i />
                <i />
                <b />
              </div>
            </div>
            <div className="moving-box box-one" />
            <div className="moving-box box-two" />
            <div className="mini-truck">
              <Truck size={66} strokeWidth={1.3} />
            </div>
          </div>
        </section>

        {notice.text && (
          <div className={`notice ${notice.type}`} role="status">
            {notice.text}
          </div>
        )}

        <section id="registro" className="section-grid">
          <div className="panel form-panel">
            <div className="section-heading">
              <div className="heading-icon">
                <Plus size={19} />
              </div>
              <div>
                <span className="eyebrow">NUEVO SERVICIO</span>
                <h2>Registrar mudanza</h2>
              </div>
            </div>

            <p className="panel-intro">
              Completa los datos y selecciona las ubicaciones en el mapa.
            </p>

            <form onSubmit={registrarMudanza}>
              <label className="field-label" htmlFor="cliente">
                Nombre del cliente
              </label>
              <div className="input-wrap">
                <UserRound size={17} />
                <input
                  id="cliente"
                  name="cliente"
                  value={form.cliente}
                  onChange={cambiarCampo}
                  placeholder="Ej. María González"
                  required
                  maxLength="120"
                />
              </div>

              <label className="field-label" htmlFor="telefono">
                Teléfono
              </label>
              <div className="input-wrap">
                <Phone size={17} />
                <input
                  id="telefono"
                  name="telefono"
                  value={form.telefono}
                  onChange={cambiarCampo}
                  placeholder="Ej. 983 123 4567"
                  required
                  maxLength="25"
                  type="tel"
                />
              </div>

              <label className="field-label" htmlFor="domicilio_anterior">
                Domicilio anterior (origen)
              </label>
              <div className="input-wrap address-input">
                <MapPin size={17} />
                <input
                  id="domicilio_anterior"
                  name="domicilio_anterior"
                  value={form.domicilio_anterior}
                  onChange={cambiarCampo}
                  placeholder="Escribe el domicilio de origen"
                  required
                />
              </div>

              <label className="field-label" htmlFor="nuevo_domicilio">
                Nuevo domicilio (destino)
              </label>
              <div className="input-wrap address-input">
                <MapPinned size={17} />
                <input
                  id="nuevo_domicilio"
                  name="nuevo_domicilio"
                  value={form.nuevo_domicilio}
                  onChange={cambiarCampo}
                  placeholder="Escribe el domicilio de destino"
                  required
                />
              </div>

              <label className="field-label" htmlFor="fecha">
                Fecha de mudanza
              </label>
              <div className="input-wrap">
                <CalendarDays size={17} />
                <input
                  id="fecha"
                  name="fecha"
                  type="date"
                  value={form.fecha}
                  onChange={cambiarCampo}
                  min={new Date().toISOString().slice(0, 10)}
                  required
                />
              </div>

              <div className="route-summary">
                <div className="route-summary-title">
                  <Route size={17} /> RESUMEN DE RUTA
                </div>
                <div className="route-stats">
                  <div>
                    <strong>
                      {routeInfo
                        ? formatoDistancia(routeInfo.distancia_metros)
                        : "—"}
                    </strong>
                    <span>Distancia aproximada</span>
                  </div>
                  <div>
                    <strong>
                      {routeInfo
                        ? formatoDuracion(routeInfo.duracion_segundos)
                        : "—"}
                    </strong>
                    <span>Tiempo estimado</span>
                  </div>
                </div>
                {!routeInfo && (
                  <small>Selecciona el origen y destino en el mapa.</small>
                )}
              </div>

              <button
                className="primary-button"
                type="submit"
                disabled={saving}
              >
                {saving ? "Registrando..." : "Registrar mudanza"} <span>→</span>
              </button>
            </form>
          </div>

          <div className="panel map-panel">
            <div className="map-heading">
              <div>
                <span className="eyebrow">PLANIFICACIÓN DEL RECORRIDO</span>
                <h2>Tu ruta en el mapa</h2>
              </div>
              <span className="map-pill">
                <span /> OpenStreetMap
              </span>
            </div>

            <p className="panel-intro">
              Selecciona qué ubicación deseas marcar y después haz clic en el
              mapa.
            </p>

            <div className="map-selection-controls">
              <button
                type="button"
                className={
                  modoSeleccion === "origen"
                    ? "primary-button"
                    : "secondary-button"
                }
                onClick={() => setModoSeleccion("origen")}
              >
                Marcar origen
              </button>

              <button
                type="button"
                className={
                  modoSeleccion === "destino"
                    ? "primary-button"
                    : "secondary-button"
                }
                onClick={() => setModoSeleccion("destino")}
              >
                Marcar destino
              </button>
            </div>

            <div className="map-canvas-wrap">
              <MapContainer
                center={CHETUMAL}
                zoom={13}
                scrollWheelZoom={true}
                style={{ height: "100%", width: "100%" }}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                <SeleccionarPuntos
                  modo={modoSeleccion}
                  seleccionar={seleccionarPunto}
                />

                <AjustarMapa
                  origen={origin}
                  destino={destination}
                  centro={centroMapa}
                />

                {origin && (
                  <CircleMarker
                    center={origin}
                    radius={9}
                    pathOptions={{
                      color: "#16834a",
                      fillColor: "#20b56a",
                      fillOpacity: 1,
                    }}
                  />
                )}

                {destination && (
                  <CircleMarker
                    center={destination}
                    radius={9}
                    pathOptions={{
                      color: "#bd493d",
                      fillColor: "#e45c4e",
                      fillOpacity: 1,
                    }}
                  />
                )}

                {origin && destination && (
                  <Polyline
                    positions={[origin, destination]}
                    pathOptions={{ color: "#f28c28", weight: 5 }}
                  />
                )}
              </MapContainer>
            </div>

            <div className="location-status">
              <Navigation size={15} /> {locationMessage}
            </div>

            <div className="map-legend">
              <div>
                <span className="legend-dot origin-dot" />
                <span>
                  <b>Origen</b>
                  <small>
                    {origin
                      ? `${origin[0].toFixed(5)}, ${origin[1].toFixed(5)}`
                      : "Sin seleccionar"}
                  </small>
                </span>
              </div>
              <div>
                <span className="legend-dot destination-dot" />
                <span>
                  <b>Destino</b>
                  <small>
                    {destination
                      ? `${destination[0].toFixed(5)}, ${destination[1].toFixed(5)}`
                      : "Sin seleccionar"}
                  </small>
                </span>
              </div>
            </div>

            <div className="map-footer">
              <span>
                <span className="route-line-sample" /> Línea aproximada entre
                puntos
              </span>
              <span>Mapa gratuito</span>
            </div>
          </div>
        </section>

        <section id="listado" className="list-section">
          <div className="list-header">
            <div>
              <span className="eyebrow">HISTORIAL DE SERVICIOS</span>
              <h2>
                Mudanzas registradas{" "}
                <span className="count">{mudanzas.length}</span>
              </h2>
              <p>Consulta los servicios que has guardado.</p>
            </div>

            <button
              className="secondary-button"
              onClick={cargarMudanzas}
              disabled={loading}
            >
              <RefreshCw size={16} className={loading ? "spin" : ""} />{" "}
              Actualizar
            </button>
          </div>

          {loading ? (
            <div className="empty-state">
              <RefreshCw className="spin" /> Cargando registros...
            </div>
          ) : mudanzas.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <Truck size={26} />
              </div>
              <b>Aún no hay mudanzas registradas</b>
              <span>Cuando registres tu primer servicio, aparecerá aquí.</span>
            </div>
          ) : (
            <div className="moves-grid">
              {mudanzas.map((item) => (
                <article className="move-card" key={item.id}>
                  <div className="move-card-top">
                    <span className="move-number">
                      MUDANZA #{String(item.id).padStart(4, "0")}
                    </span>
                    <button
                      className="delete-button"
                      title="Eliminar mudanza"
                      onClick={() => eliminarMudanza(item.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  <h3>{item.cliente}</h3>
                  <div className="move-phone">
                    <Phone size={14} /> {item.telefono}
                  </div>

                  <div className="move-addresses">
                    <div>
                      <span className="timeline-dot start" />
                      <span>
                        <small>ORIGEN</small>
                        {item.domicilio_anterior}
                      </span>
                    </div>
                    <div className="timeline-connector" />
                    <div>
                      <span className="timeline-dot end" />
                      <span>
                        <small>DESTINO</small>
                        {item.nuevo_domicilio}
                      </span>
                    </div>
                  </div>

                  <div className="move-card-bottom">
                    <span>
                      <CalendarDays size={15} /> {fechaLocal(item.fecha)}
                    </span>
                    <span>
                      <Route size={15} />{" "}
                      {formatoDistancia(item.distancia_metros)}
                    </span>
                    <span>
                      <Clock3 size={15} />{" "}
                      {formatoDuracion(item.duracion_segundos)}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="footer">
        <a className="brand footer-brand" href="#inicio">
          <span className="brand-icon">
            <Truck size={20} />
          </span>
          <span>
            Move<span>Easy</span>
          </span>
        </a>
        <span>Hacemos más fácil tu próximo comienzo.</span>
        <span>© {new Date().getFullYear()} MoveEasy</span>
      </footer>
    </div>
  );
}
