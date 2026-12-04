import { useCallback, useEffect, useRef, useState } from "react";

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
  Pencil,
  X,
} from "lucide-react";

import {
  MapContainer,
  TileLayer,
  Polyline,
  useMap,
  useMapEvents,
  CircleMarker,
} from "react-leaflet";

import "leaflet/dist/leaflet.css";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3001/api"
).replace(/\/$/, "");

const CHETUMAL = [18.5001, -88.2961];

// ==========================================
// OBTENER DIRECCIÓN A PARTIR DE COORDENADAS
// ==========================================

const obtenerDireccion = async (lat, lng) => {
  try {
    const url =
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2` +
      `&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=es`;

    const respuesta = await fetch(url);

    if (!respuesta.ok) {
      throw new Error("No se pudo consultar la dirección.");
    }

    const datos = await respuesta.json();
    const direccion = datos.address || {};

    const calle =
      direccion.road ||
      direccion.pedestrian ||
      direccion.residential ||
      direccion.path ||
      "";

    const numero = direccion.house_number || "";

    const colonia =
      direccion.neighbourhood ||
      direccion.suburb ||
      direccion.quarter ||
      direccion.city_district ||
      "";

    const ciudad =
      direccion.city ||
      direccion.town ||
      direccion.village ||
      direccion.municipality ||
      "";

    const estado = direccion.state || "";

    const partes = [
      calle ? `${calle}${numero ? ` ${numero}` : ""}` : "",
      colonia,
      ciudad,
      estado,
    ].filter(Boolean);

    // Evitar repetir nombres en la dirección.
    const partesUnicas = [...new Set(partes)];

    if (partesUnicas.length > 0) {
      return partesUnicas.join(", ");
    }

    return datos.display_name || "Ubicación seleccionada";
  } catch (error) {
    console.error("Error al obtener dirección:", error);
    return "No se pudo obtener la dirección. Intenta seleccionar nuevamente.";
  }
};

// ==========================================
// FORMATO DE DISTANCIA
// ==========================================

const formatoDistancia = (metros) => {
  if (metros === null || metros === undefined) return "—";

  return Number(metros) >= 1000
    ? `${(Number(metros) / 1000).toFixed(1)} km`
    : `${Math.round(Number(metros))} m`;
};

// ==========================================
// FORMATO DE DURACIÓN
// ==========================================

const formatoDuracion = (segundos) => {
  if (segundos === null || segundos === undefined) return "—";

  const minutos = Math.round(Number(segundos) / 60);
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;

  return horas ? `${horas} h ${resto} min` : `${resto} min`;
};

// ==========================================
// FORMATO DE FECHA
// ==========================================

const fechaLocal = (fecha) => {
  if (!fecha) return "Sin fecha";

  const date = new Date(`${String(fecha).slice(0, 10)}T12:00:00`);

  return date.toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

// ==========================================
// CALCULAR DISTANCIA ENTRE DOS PUNTOS
// ==========================================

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

// ==========================================
// LEER RESPUESTAS DE LA API
// ==========================================

const leerRespuesta = async (response) => {
  const contenido = await response.text();

  let data;

  try {
    data = contenido ? JSON.parse(contenido) : {};
  } catch {
    if (contenido.trim().startsWith("<")) {
      throw new Error(
        `El servidor devolvió HTML en lugar de JSON. Verifica la URL: ${response.url}`,
      );
    }

    throw new Error("El servidor devolvió una respuesta no válida.");
  }

  if (!response.ok) {
    throw new Error(
      data.mensaje || data.error || `Error del servidor (${response.status}).`,
    );
  }

  return data;
};

// ==========================================
// SELECCIONAR PUNTOS EN EL MAPA
// ==========================================

function SeleccionarPuntos({ modo, seleccionar }) {
  useMapEvents({
    click(event) {
      seleccionar([event.latlng.lat, event.latlng.lng], modo);
    },
  });

  return null;
}

// ==========================================
// AJUSTAR AUTOMÁTICAMENTE EL MAPA
// ==========================================

function AjustarMapa({ origen, destino, centro }) {
  const map = useMap();

  useEffect(() => {
    if (origen && destino) {
      map.fitBounds([origen, destino], {
        padding: [45, 45],
      });
    } else if (origen || destino) {
      map.setView(origen || destino, 15);
    } else if (centro) {
      map.setView(centro, 13);
    }
  }, [origen, destino, centro, map]);

  return null;
}

// ==========================================
// APLICACIÓN MOVEEASY
// ==========================================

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

  const [editandoId, setEditandoId] = useState(null);

  const [notice, setNotice] = useState({
    type: "",
    text: "",
  });

  const [locationMessage, setLocationMessage] = useState(
    "Mapa centrado en Chetumal.",
  );

  const [buscandoOrigen, setBuscandoOrigen] = useState(false);
  const [buscandoDestino, setBuscandoDestino] = useState(false);

  // Evitar que una consulta anterior sobrescriba una selección nueva.
  const solicitudOrigen = useRef(0);
  const solicitudDestino = useRef(0);

  // ==========================================
  // MOSTRAR MENSAJES
  // ==========================================

  const showNotice = (text, type = "success") => {
    setNotice({ text, type });

    window.setTimeout(() => {
      setNotice({ text: "", type: "" });
    }, 4500);
  };

  // ==========================================
  // CONSULTAR MUDANZAS
  // ==========================================

  const cargarMudanzas = useCallback(async () => {
    try {
      setLoading(true);

      const response = await fetch(`${API_URL}/mudanzas`);
      const data = await leerRespuesta(response);

      if (!Array.isArray(data)) {
        throw new Error("La API no devolvió una lista de mudanzas.");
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

  // ==========================================
  // OBTENER UBICACIÓN ACTUAL
  // ==========================================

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

  // ==========================================
  // SELECCIONAR ORIGEN O DESTINO
  // ==========================================

  const seleccionarPunto = async (coordenadas, modo) => {
    const [lat, lng] = coordenadas;

    if (modo === "origen") {
      const numeroSolicitud = ++solicitudOrigen.current;

      setOrigin(coordenadas);
      setBuscandoOrigen(true);

      setForm((actual) => ({
        ...actual,
        domicilio_anterior: "Buscando dirección...",
      }));

      const direccion = await obtenerDireccion(lat, lng);

      if (numeroSolicitud === solicitudOrigen.current) {
        setForm((actual) => ({
          ...actual,
          domicilio_anterior: direccion,
        }));

        setBuscandoOrigen(false);
      }
    } else {
      const numeroSolicitud = ++solicitudDestino.current;

      setDestination(coordenadas);
      setBuscandoDestino(true);

      setForm((actual) => ({
        ...actual,
        nuevo_domicilio: "Buscando dirección...",
      }));

      const direccion = await obtenerDireccion(lat, lng);

      if (numeroSolicitud === solicitudDestino.current) {
        setForm((actual) => ({
          ...actual,
          nuevo_domicilio: direccion,
        }));

        setBuscandoDestino(false);
      }
    }
  };

  // ==========================================
  // ACTUALIZAR CAMPOS DEL FORMULARIO
  // ==========================================

  const cambiarCampo = (event) => {
    const { name, value } = event.target;

    setForm((actual) => ({
      ...actual,
      [name]: value,
    }));
  };

  // ==========================================
  // CALCULAR DISTANCIA Y TIEMPO
  // ==========================================

  useEffect(() => {
    if (!origin || !destination) {
      setRouteInfo(null);
      return;
    }

    const distancia = calcularDistancia(origin, destination);

    // Estimación aproximada a 25 km/h.
    const duracion = (distancia / 1000 / 25) * 3600;

    setRouteInfo({
      distancia_metros: distancia,
      duracion_segundos: duracion,
    });
  }, [origin, destination]);

  // ==========================================
  // LIMPIAR FORMULARIO
  // ==========================================

  const limpiarFormulario = () => {
    solicitudOrigen.current++;
    solicitudDestino.current++;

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

    setBuscandoOrigen(false);
    setBuscandoDestino(false);

    setEditandoId(null);
    setModoSeleccion("origen");
    setCentroMapa(CHETUMAL);

    window.location.hash = "registro";
  };

  // ==========================================
  // EDITAR MUDANZA
  // ==========================================

  const editarMudanza = (item) => {
    solicitudOrigen.current++;
    solicitudDestino.current++;

    setEditandoId(item.id);

    setForm({
      cliente: item.cliente || "",
      telefono: item.telefono || "",
      domicilio_anterior: item.domicilio_anterior || "",
      nuevo_domicilio: item.nuevo_domicilio || "",
      fecha: String(item.fecha || "").slice(0, 10),
    });

    const nuevoOrigen = [Number(item.origen_lat), Number(item.origen_lng)];

    const nuevoDestino = [Number(item.destino_lat), Number(item.destino_lng)];

    setOrigin(nuevoOrigen);
    setDestination(nuevoDestino);

    setRouteInfo({
      distancia_metros: Number(item.distancia_metros),
      duracion_segundos: Number(item.duracion_segundos),
    });

    setBuscandoOrigen(false);
    setBuscandoDestino(false);

    setModoSeleccion("origen");
    setCentroMapa(nuevoOrigen);

    showNotice("Modifica los datos y guarda los cambios.");

    window.location.hash = "registro";
  };

  // ==========================================
  // REGISTRAR O ACTUALIZAR MUDANZA
  // ==========================================

  const registrarMudanza = async (event) => {
    event.preventDefault();

    if (!origin || !destination) {
      showNotice("Selecciona el origen y el destino en el mapa.", "error");
      return;
    }

    if (buscandoOrigen || buscandoDestino) {
      showNotice("Espera a que se obtengan las direcciones.", "error");
      return;
    }

    if (!routeInfo) {
      showNotice("No se pudo calcular la ruta.", "error");
      return;
    }

    if (
      !form.cliente.trim() ||
      !form.telefono.trim() ||
      !form.domicilio_anterior.trim() ||
      !form.nuevo_domicilio.trim() ||
      !form.fecha
    ) {
      showNotice("Completa todos los campos.", "error");
      return;
    }

    try {
      setSaving(true);

      const datosMudanza = {
        ...form,
        origen_lat: origin[0],
        origen_lng: origin[1],
        destino_lat: destination[0],
        destino_lng: destination[1],
        distancia_metros: routeInfo.distancia_metros,
        duracion_segundos: routeInfo.duracion_segundos,
      };

      const url = editandoId
        ? `${API_URL}/mudanzas/${editandoId}`
        : `${API_URL}/mudanzas`;

      const response = await fetch(url, {
        method: editandoId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(datosMudanza),
      });

      await leerRespuesta(response);

      showNotice(
        editandoId
          ? "¡Mudanza actualizada correctamente!"
          : "¡Mudanza registrada correctamente!",
      );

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

      setBuscandoOrigen(false);
      setBuscandoDestino(false);

      setEditandoId(null);
      setModoSeleccion("origen");
      setCentroMapa(CHETUMAL);

      await cargarMudanzas();

      window.location.hash = "listado";
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // ELIMINAR MUDANZA
  // ==========================================

  const eliminarMudanza = async (id) => {
    if (!window.confirm("¿Deseas eliminar este registro de mudanza?")) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/mudanzas/${id}`, {
        method: "DELETE",
      });

      await leerRespuesta(response);

      setMudanzas((actuales) => actuales.filter((item) => item.id !== id));

      if (Number(editandoId) === Number(id)) {
        limpiarFormulario();
      }

      showNotice("Mudanza eliminada correctamente.");
    } catch (error) {
      showNotice(error.message, "error");
    }
  };

  // ==========================================
  // INTERFAZ
  // ==========================================

  return (
    <div className="app-shell">
      {/* ENCABEZADO */}

      <header className="topbar">
        <a className="brand" href="#inicio">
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
          <span />
          Servicio disponible
        </div>
      </header>

      <main id="inicio" className="main-content">
        {/* PRESENTACIÓN */}

        <section className="hero">
          <div>
            <div className="eyebrow">
              <span />
              TU MUDANZA, MÁS SENCILLA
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

        {/* MENSAJES */}

        {notice.text && (
          <div className={`notice ${notice.type}`} role="status">
            {notice.text}
          </div>
        )}

        <section id="registro" className="section-grid">
          {/* FORMULARIO */}

          <div className="panel form-panel">
            <div className="section-heading">
              <div className="heading-icon">
                {editandoId ? <Pencil size={19} /> : <Plus size={19} />}
              </div>

              <div>
                <span className="eyebrow">
                  {editandoId ? "MODIFICAR SERVICIO" : "NUEVO SERVICIO"}
                </span>

                <h2>{editandoId ? "Editar mudanza" : "Registrar mudanza"}</h2>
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
                  maxLength={120}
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
                  maxLength={25}
                  type="tel"
                />
              </div>

              <label className="field-label" htmlFor="domicilio_anterior">
                Domicilio anterior (origen)
              </label>

              <div className="input-wrap">
                <MapPin size={17} />
                <input
                  id="domicilio_anterior"
                  name="domicilio_anterior"
                  value={form.domicilio_anterior}
                  onChange={cambiarCampo}
                  placeholder={
                    buscandoOrigen
                      ? "Buscando dirección..."
                      : "Selecciona el origen en el mapa"
                  }
                  required
                />
              </div>

              {buscandoOrigen && (
                <small className="address-loading">
                  Buscando dirección del origen...
                </small>
              )}

              <label className="field-label" htmlFor="nuevo_domicilio">
                Nuevo domicilio (destino)
              </label>

              <div className="input-wrap">
                <MapPinned size={17} />
                <input
                  id="nuevo_domicilio"
                  name="nuevo_domicilio"
                  value={form.nuevo_domicilio}
                  onChange={cambiarCampo}
                  placeholder={
                    buscandoDestino
                      ? "Buscando dirección..."
                      : "Selecciona el destino en el mapa"
                  }
                  required
                />
              </div>

              {buscandoDestino && (
                <small className="address-loading">
                  Buscando dirección del destino...
                </small>
              )}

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

              {/* RESUMEN DE RUTA */}

              <div className="route-summary">
                <div className="route-summary-title">
                  <Route size={17} />
                  RESUMEN DE RUTA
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
                disabled={saving || buscandoOrigen || buscandoDestino}
              >
                {saving
                  ? "Guardando..."
                  : editandoId
                    ? "Guardar cambios"
                    : "Registrar mudanza"}
                <span>→</span>
              </button>

              {editandoId && (
                <button
                  className="cancel-button"
                  type="button"
                  onClick={limpiarFormulario}
                >
                  <X size={16} />
                  Cancelar edición
                </button>
              )}
            </form>
          </div>

          {/* MAPA */}

          <div className="panel map-panel">
            <div className="map-heading">
              <div>
                <span className="eyebrow">PLANIFICACIÓN DEL RECORRIDO</span>
                <h2>Tu ruta en el mapa</h2>
              </div>

              <span className="map-pill">
                <span />
                OpenStreetMap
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
                    pathOptions={{
                      color: "#f28c28",
                      weight: 5,
                    }}
                  />
                )}
              </MapContainer>
            </div>

            <div className="location-status">
              <Navigation size={15} />
              {locationMessage}
            </div>

            {/* DIRECCIONES EN PALABRAS */}

            <div className="map-legend">
              <div>
                <span className="legend-dot origin-dot" />
                <span>
                  <b>Origen</b>
                  <small>
                    {buscandoOrigen
                      ? "Buscando dirección..."
                      : origin
                        ? form.domicilio_anterior || "Dirección no disponible"
                        : "Sin seleccionar"}
                  </small>
                </span>
              </div>

              <div>
                <span className="legend-dot destination-dot" />
                <span>
                  <b>Destino</b>
                  <small>
                    {buscandoDestino
                      ? "Buscando dirección..."
                      : destination
                        ? form.nuevo_domicilio || "Dirección no disponible"
                        : "Sin seleccionar"}
                  </small>
                </span>
              </div>
            </div>

            <div className="map-footer">
              <span>
                <span className="route-line-sample" />
                Línea aproximada entre puntos
              </span>
              <span>Mapa gratuito</span>
            </div>
          </div>
        </section>

        {/* HISTORIAL */}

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
              type="button"
              onClick={cargarMudanzas}
              disabled={loading}
            >
              <RefreshCw size={16} className={loading ? "spin" : ""} />
              Actualizar
            </button>
          </div>

          {loading ? (
            <div className="empty-state">
              <RefreshCw className="spin" />
              Cargando registros...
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

                    <div className="card-actions">
                      <button
                        className="edit-button"
                        title="Editar mudanza"
                        type="button"
                        onClick={() => editarMudanza(item)}
                      >
                        <Pencil size={16} />
                      </button>

                      <button
                        className="delete-button"
                        title="Eliminar mudanza"
                        type="button"
                        onClick={() => eliminarMudanza(item.id)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="move-client">
                    <h3>{item.cliente}</h3>

                    <div className="move-phone">
                      <Phone size={16} />
                      <span>{item.telefono}</span>
                    </div>
                  </div>

                  <div className="move-divider" />

                  <div className="move-addresses">
                    <div className="move-address-row">
                      <div className="address-icon origin-icon">
                        <MapPin size={19} />
                      </div>

                      <div className="address-content">
                        <small>ORIGEN</small>
                        <p>{item.domicilio_anterior}</p>
                      </div>
                    </div>

                    <div className="move-address-row">
                      <div className="address-icon destination-icon">
                        <MapPinned size={19} />
                      </div>

                      <div className="address-content">
                        <small>DESTINO</small>
                        <p>{item.nuevo_domicilio}</p>
                      </div>
                    </div>
                  </div>

                  <div className="move-card-bottom">
                    <div className="move-detail">
                      <CalendarDays size={15} />
                      {fechaLocal(item.fecha)}
                    </div>

                    <div className="move-detail">
                      <Route size={15} />
                      {formatoDistancia(item.distancia_metros)}
                    </div>

                    <div className="move-detail">
                      <Clock3 size={15} />
                      {formatoDuracion(item.duracion_segundos)}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* PIE DE PÁGINA */}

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
