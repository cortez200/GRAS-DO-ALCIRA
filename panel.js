/* Panel de administración · GRAS Doña Alcira */

let CONFIG = null;
let COTIZACIONES = [];
let PEDIDOS = [];

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const VISTAS = {
  dashboard: ["Dashboard", "Resumen general de la operación"],
  productos: ["Productos", "Precios, presentación y disponibilidad"],
  servicios: ["Servicios", "Sembrado y transporte"],
  contenido: ["Imágenes y contenido", "Portada, proyectos y cuidados"],
  cotizaciones: ["Cotizaciones", "Solicitudes generadas desde el presupuestador"],
  pedidos: ["Pedidos", "Formularios de contacto recibidos"],
  configuracion: ["Configuración", "Datos comerciales y número de WhatsApp"],
  seguridad: ["Seguridad", "Acceso al panel administrativo"],
};

/* ---------- Utilidades ---------- */
async function getJSON(ruta) {
  const r = await fetch(ruta, { cache: "no-store" });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

async function postJSON(ruta, data) {
  const r = await fetch(ruta, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return r.json();
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function fechaCorta(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("es-PE", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
  } catch { return iso; }
}

let toastTimer = null;
function toast(msg, error) {
  const t = $("#toastPanel");
  t.textContent = msg;
  t.classList.toggle("toast--error", !!error);
  t.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("visible"), 3200);
}

function waDeTelefono(tel) {
  let d = String(tel || "").replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 9 && d.startsWith("9")) d = "51" + d;
  return d.length >= 8 ? d : null;
}

function exportarCSV(nombre, filas) {
  if (!filas || !filas.length) return toast("No hay datos para exportar.", true);
  const cols = Object.keys(filas[0]);
  const csv = [
    cols.join(";"),
    ...filas.map((f) => cols.map((c) => `"${String(f[c] ?? "").replace(/"/g, '""')}"`).join(";")),
  ].join("\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${nombre}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast("Archivo CSV descargado.");
}

/* ---------- Login ---------- */
$("#formLogin").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#loginError").textContent = "";
  try {
    const r = await postJSON("/api/login", { clave: $("#claveAcceso").value });
    if (r.ok) {
      sessionStorage.setItem("gras_admin", "1");
      arrancar();
    } else {
      $("#loginError").textContent = "Clave incorrecta. Inténtalo de nuevo.";
      $("#claveAcceso").value = "";
      $("#claveAcceso").focus();
    }
  } catch {
    $("#loginError").textContent = "Error de conexión con el servidor.";
  }
});

$("#btnSalir").addEventListener("click", () => {
  sessionStorage.removeItem("gras_admin");
  location.reload();
});

/* ---------- Navegación ---------- */
function irA(vista) {
  $$("#navPanel button").forEach((b) => b.classList.toggle("activo", b.dataset.vista === vista));
  $$(".vista").forEach((v) => v.classList.toggle("activo", v.dataset.vista === vista));
  $("#tituloVista").textContent = VISTAS[vista][0];
  $("#subVista").textContent = VISTAS[vista][1];
  window.scrollTo({ top: 0, behavior: "smooth" });
}

$("#navPanel").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-vista]");
  if (b) irA(b.dataset.vista);
});

document.addEventListener("click", (e) => {
  const ir = e.target.closest("[data-ir]");
  if (ir) irA(ir.dataset.ir);
});

/* ---------- Dashboard ---------- */
function pintarDashboard() {
  $("#kpiCot").textContent = COTIZACIONES.length;
  $("#kpiPed").textContent = PEDIDOS.length;
  $("#kpiProd").textContent = (CONFIG.productos || []).filter((p) => p.disponible).length;
  $("#kpiServ").textContent = (CONFIG.servicios || []).filter((s) => s.disponible !== false).length;
  $("#badgeCot").textContent = COTIZACIONES.length;
  $("#badgePed").textContent = PEDIDOS.length;

  const ultPed = PEDIDOS.slice(0, 5);
  $("#dashPedidos").innerHTML = ultPed.length
    ? `<table><thead><tr><th>Fecha</th><th>Cliente</th><th></th></tr></thead><tbody>
        ${ultPed.map((p) => `<tr>
          <td>${esc(fechaCorta(p.fecha))}</td>
          <td><strong>${esc(p.nombre || "—")}</strong><br><span style="color:var(--gris);font-size:.82rem">${esc((p.mensaje || "").slice(0, 60))}…</span></td>
          <td>${responderBtn(p)}</td>
        </tr>`).join("")}
      </tbody></table>`
    : `<p class="vacio">Aún no hay pedidos.</p>`;

  const ultCot = COTIZACIONES.slice(0, 5);
  $("#dashCotizaciones").innerHTML = ultCot.length
    ? `<table><thead><tr><th>Fecha</th><th>Tipo</th><th></th></tr></thead><tbody>
        ${ultCot.map((c) => `<tr>
          <td>${esc(fechaCorta(c.fecha))}</td>
          <td><span class="chip">${esc(c.tipo)}</span></td>
          <td><button class="btn btn--suave btn--mini" data-copiar="${esc(c.resumen || "")}">Copiar</button></td>
        </tr>`).join("")}
      </tbody></table>`
    : `<p class="vacio">Aún no hay cotizaciones.</p>`;
}

function responderBtn(p) {
  const num = waDeTelefono(p.telefono);
  if (!num) return `<span style="color:var(--gris)">—</span>`;
  const msg = encodeURIComponent(
    `Hola ${p.nombre || ""}, te escribimos desde GRAS Doña Alcira. Recibimos tu solicitud: "${p.mensaje || ""}". ¿Podemos confirmar los detalles?`
  );
  return `<a class="btn btn--suave btn--mini" href="https://wa.me/${num}?text=${msg}" target="_blank" rel="noopener">Responder</a>`;
}

document.addEventListener("click", (e) => {
  const c = e.target.closest("[data-copiar]");
  if (c) {
    navigator.clipboard?.writeText(c.dataset.copiar)
      .then(() => toast("Resumen copiado al portapapeles."))
      .catch(() => toast("No se pudo copiar.", true));
  }
});

/* ---------- Productos ---------- */
function pintarProductos() {
  $("#listaAdminProductos").innerHTML = CONFIG.productos.map((p, i) => `
    <div class="tarjeta" data-prod="${i}">
      <h3>${esc(p.nombre)} <small>${esc(p.categoria || "")}</small></h3>
      <div class="grid3">
        <div class="campo"><span>Nombre</span><input data-f="nombre" value="${esc(p.nombre)}"></div>
        <div class="campo"><span>Precio</span><input data-f="precio" type="number" step="0.01" value="${p.precio}"></div>
        <div class="campo"><span>Unidad de venta</span><input data-f="unidad" value="${esc(p.unidad)}"></div>
        <div class="campo"><span>Presentación</span><input data-f="presentacion" value="${esc(p.presentacion || "")}"></div>
        <div class="campo"><span>Rendimiento por saco (m²)</span><input data-f="rendimiento" type="number" step="1" value="${p.rendimiento ?? ""}"></div>
        <div class="campo"><span>Categoría</span><input data-f="categoria" value="${esc(p.categoria || "")}"></div>
      </div>
      <div class="campo"><span>Fotografía</span><input data-f="imagen" value="${esc(p.imagen || "")}"></div>
      <div class="campo"><span>Descripción</span><textarea data-f="descripcion" rows="2">${esc(p.descripcion || "")}</textarea></div>
      <div class="campo"><span>Características (una por línea)</span><textarea data-f="caracteristicas" rows="5">${esc((p.caracteristicas || []).join("\n"))}</textarea></div>
      <label class="check"><input type="checkbox" data-f="disponible" ${p.disponible ? "checked" : ""}> Disponible a la venta</label>
    </div>`).join("");
}

$("#guardarProductos").addEventListener("click", async () => {
  $$("#listaAdminProductos [data-prod]").forEach((card) => {
    const i = Number(card.dataset.prod);
    const g = (f) => card.querySelector(`[data-f="${f}"]`);
    const p = CONFIG.productos[i];
    p.nombre = g("nombre").value;
    p.precio = Number(g("precio").value) || 0;
    p.unidad = g("unidad").value;
    p.presentacion = g("presentacion").value;
    p.rendimiento = g("rendimiento").value === "" ? undefined : Number(g("rendimiento").value);
    p.categoria = g("categoria").value;
    p.imagen = g("imagen").value;
    p.descripcion = g("descripcion").value;
    p.caracteristicas = g("caracteristicas").value.split("\n").map((s) => s.trim()).filter(Boolean);
    p.disponible = g("disponible").checked;
  });
  await postJSON("/api/config", { productos: CONFIG.productos });
  toast("Productos guardados correctamente.");
  pintarDashboard();
});

/* ---------- Servicios ---------- */
function pintarServicios() {
  $("#listaAdminServicios").innerHTML = CONFIG.servicios.map((s, i) => `
    <div class="tarjeta" data-serv="${i}">
      <h3>${esc(s.nombre)}</h3>
      ${s.id === "transporte" ? `
        <div class="grid2">
          <div class="campo"><span>Texto de precio</span><input data-f="precioTexto" value="${esc(s.precioTexto || "")}"></div>
          <div class="campo"><span>Fotografía</span><input data-f="imagen" value="${esc(s.imagen || "")}"></div>
        </div>` : `
        <div class="grid3">
          <div class="campo"><span>Precio referencial por m²</span><input data-f="precioReferencial" type="number" step="0.01" value="${s.precioReferencial}"></div>
          <div class="campo"><span>Unidad</span><input data-f="unidad" value="${esc(s.unidad || "m²")}"></div>
          <div class="campo"><span>Fotografía</span><input data-f="imagen" value="${esc(s.imagen || "")}"></div>
        </div>
        <div class="campo"><span>Incluye</span><input data-f="incluye" value="${esc(s.incluye || "")}"></div>`}
      <div class="campo"><span>Descripción</span><textarea data-f="descripcion" rows="2">${esc(s.descripcion || "")}</textarea></div>
      <div class="campo"><span>Nota / condiciones</span><textarea data-f="nota" rows="2">${esc(s.nota || "")}</textarea></div>
      <label class="check"><input type="checkbox" data-f="disponible" ${s.disponible ? "checked" : ""}> Servicio activo</label>
    </div>`).join("");
}

$("#guardarServicios").addEventListener("click", async () => {
  $$("#listaAdminServicios [data-serv]").forEach((card) => {
    const i = Number(card.dataset.serv);
    const g = (f) => card.querySelector(`[data-f="${f}"]`);
    const s = CONFIG.servicios[i];
    if (g("precioTexto")) s.precioTexto = g("precioTexto").value;
    if (g("precioReferencial")) s.precioReferencial = Number(g("precioReferencial").value) || 0;
    if (g("unidad")) s.unidad = g("unidad").value;
    if (g("incluye")) s.incluye = g("incluye").value;
    if (g("imagen")) s.imagen = g("imagen").value;
    s.descripcion = g("descripcion").value;
    s.nota = g("nota").value;
    s.disponible = g("disponible").checked;
  });
  await postJSON("/api/config", { servicios: CONFIG.servicios });
  toast("Servicios guardados correctamente.");
  pintarDashboard();
});

/* ---------- Contenido ---------- */
function pintarContenido() {
  const info = CONFIG.informacion || (CONFIG.informacion = { proyectos: [], cuidados: [] });
  const h = info.hero || (info.hero = {});
  $("#heroEtiqueta").value = h.etiqueta || "";
  $("#heroTitulo").value = h.titulo || "";
  $("#heroTexto").value = h.texto || "";
  $("#heroImagen").value = h.imagen || "";

  $("#listaAdminProyectos").innerHTML = (info.proyectos || []).map((p, i) => `
    <div class="grid3" data-proy="${i}">
      <div class="campo"><span>Título</span><input data-f="titulo" value="${esc(p.titulo)}"></div>
      <div class="campo"><span>Texto</span><input data-f="texto" value="${esc(p.texto)}"></div>
      <div class="campo"><span>Imagen</span><input data-f="imagen" value="${esc(p.imagen)}"></div>
    </div>`).join("");

  $("#listaAdminCuidados").innerHTML = (info.cuidados || []).map((c, i) => `
    <div class="grid3" data-cuid="${i}">
      <div class="campo"><span>Título</span><input data-f="titulo" value="${esc(c.titulo)}"></div>
      <div class="campo"><span>Texto</span><input data-f="texto" value="${esc(c.texto)}"></div>
      <div class="campo"><span>Imagen</span><input data-f="imagen" value="${esc(c.imagen)}"></div>
    </div>`).join("");
}

$("#guardarHero").addEventListener("click", async () => {
  CONFIG.informacion.hero = {
    etiqueta: $("#heroEtiqueta").value,
    titulo: $("#heroTitulo").value,
    texto: $("#heroTexto").value,
    imagen: $("#heroImagen").value,
  };
  await postJSON("/api/config", { informacion: CONFIG.informacion });
  toast("Portada actualizada.");
});

$("#guardarContenido").addEventListener("click", async () => {
  const info = CONFIG.informacion;
  $$("#listaAdminProyectos [data-proy]").forEach((row) => {
    const i = Number(row.dataset.proy);
    info.proyectos[i] = {
      titulo: row.querySelector('[data-f="titulo"]').value,
      texto: row.querySelector('[data-f="texto"]').value,
      imagen: row.querySelector('[data-f="imagen"]').value,
    };
  });
  $$("#listaAdminCuidados [data-cuid]").forEach((row) => {
    const i = Number(row.dataset.cuid);
    info.cuidados[i] = {
      titulo: row.querySelector('[data-f="titulo"]').value,
      texto: row.querySelector('[data-f="texto"]').value,
      imagen: row.querySelector('[data-f="imagen"]').value,
    };
  });
  await postJSON("/api/config", { informacion: info });
  toast("Proyectos y cuidados guardados.");
});

/* ---------- Cotizaciones y pedidos ---------- */
async function cargarRegistros() {
  [COTIZACIONES, PEDIDOS] = await Promise.all([
    getJSON("/api/cotizaciones"),
    getJSON("/api/pedidos"),
  ]);
}

function pintarCotizaciones() {
  $("#tablaCot").innerHTML = COTIZACIONES.length
    ? `<table><thead><tr><th>Fecha</th><th>Tipo</th><th>Detalle</th><th>Resumen</th><th></th></tr></thead><tbody>
        ${COTIZACIONES.map((c) => `<tr>
          <td>${esc(fechaCorta(c.fecha))}</td>
          <td><span class="chip">${esc(c.tipo)}</span></td>
          <td style="font-size:.8rem;color:var(--gris)">${esc(JSON.stringify(c.datos || {}))}</td>
          <td>${esc((c.resumen || "").slice(0, 90))}…</td>
          <td><button class="btn btn--suave btn--mini" data-copiar="${esc(c.resumen || "")}">Copiar</button></td>
        </tr>`).join("")}
      </tbody></table>`
    : `<p class="vacio">Aún no hay cotizaciones registradas.</p>`;
}

function pintarPedidos() {
  $("#tablaPed").innerHTML = PEDIDOS.length
    ? `<table><thead><tr><th>Fecha</th><th>Nombre</th><th>Teléfono</th><th>Mensaje</th><th>Transporte</th><th></th></tr></thead><tbody>
        ${PEDIDOS.map((p) => `<tr>
          <td>${esc(fechaCorta(p.fecha))}</td>
          <td><strong>${esc(p.nombre || "—")}</strong></td>
          <td>${esc(p.telefono || "—")}</td>
          <td>${esc(p.mensaje || "")}</td>
          <td>${p.transporte ? '<span class="chip chip--oro">Sí</span>' : "No"}</td>
          <td>${responderBtn(p)}</td>
        </tr>`).join("")}
      </tbody></table>`
    : `<p class="vacio">Aún no hay pedidos registrados.</p>`;
}

$("#exportarCot").addEventListener("click", () =>
  exportarCSV("cotizaciones-gras", COTIZACIONES.map((c) => ({
    fecha: c.fecha, tipo: c.tipo, detalle: JSON.stringify(c.datos || {}), resumen: c.resumen,
  })))
);
$("#exportarPed").addEventListener("click", () =>
  exportarCSV("pedidos-gras", PEDIDOS.map((p) => ({
    fecha: p.fecha, nombre: p.nombre, telefono: p.telefono, mensaje: p.mensaje, transporte: p.transporte ? "Si" : "No",
  })))
);

$("#limpiarCot").addEventListener("click", async () => {
  if (!confirm("¿Vaciar toda la lista de cotizaciones?")) return;
  await postJSON("/api/limpiar", { tipo: "cotizaciones" });
  await cargarRegistros();
  pintarCotizaciones();
  pintarDashboard();
  toast("Lista de cotizaciones vaciada.");
});

$("#limpiarPed").addEventListener("click", async () => {
  if (!confirm("¿Vaciar toda la lista de pedidos?")) return;
  await postJSON("/api/limpiar", { tipo: "pedidos" });
  await cargarRegistros();
  pintarPedidos();
  pintarDashboard();
  toast("Lista de pedidos vaciada.");
});

/* ---------- Configuración ---------- */
function pintarConfig() {
  const e = CONFIG.empresa, w = CONFIG.whatsapp;
  $("#empNombre").value = e.nombre || "";
  $("#empSlogan").value = e.slogan || "";
  $("#empCiudad").value = e.ciudad || "";
  $("#empHorario").value = e.horario || "";
  $("#empEmail").value = e.email || "";
  $("#empDireccion").value = e.direccion || "";
  $("#empDescripcion").value = e.descripcion || "";
  $("#waNumero").value = w.numero || "";
  $("#waMostrar").value = w.mostrar || "";
  $("#waOriginal").value = w.numeroOriginal || "";
}

$("#guardarEmpresa").addEventListener("click", async () => {
  await postJSON("/api/config", {
    empresa: {
      nombre: $("#empNombre").value, slogan: $("#empSlogan").value,
      ciudad: $("#empCiudad").value, horario: $("#empHorario").value,
      email: $("#empEmail").value, direccion: $("#empDireccion").value,
      descripcion: $("#empDescripcion").value,
    },
    whatsapp: {
      numero: $("#waNumero").value.replace(/\D/g, ""),
      mostrar: $("#waMostrar").value,
      numeroOriginal: $("#waOriginal").value,
    },
  });
  toast("Configuración guardada.");
});

/* ---------- Seguridad ---------- */
$("#guardarClave").addEventListener("click", async () => {
  const clave = $("#nuevaClave").value.trim();
  if (clave.length < 6) return toast("La clave debe tener al menos 6 caracteres.", true);
  await postJSON("/api/config", { admin: { clave } });
  $("#nuevaClave").value = "";
  toast("Clave actualizada correctamente.");
});

/* ---------- Arranque ---------- */
async function arrancar() {
  $("#vistaLogin").hidden = true;
  $("#vistaApp").hidden = false;
  $("#fechaHoy").textContent = new Date().toLocaleDateString("es-PE", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  try {
    [CONFIG] = await Promise.all([getJSON("/api/config")]);
    await cargarRegistros();
  } catch (e) {
    toast("Error al cargar los datos del servidor.", true);
    return;
  }

  pintarDashboard();
  pintarProductos();
  pintarServicios();
  pintarContenido();
  pintarCotizaciones();
  pintarPedidos();
  pintarConfig();
}

if (sessionStorage.getItem("gras_admin") === "1") arrancar();
