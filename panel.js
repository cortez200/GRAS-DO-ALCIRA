/* Panel de administración · GRAS Doña Alcira */

let CONFIG = null;
let COTIZACIONES = [];
let PEDIDOS = [];

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const VISTAS = {
  dashboard: ["Inicio", "Lo último que llega de tu web"],
  productos: ["Precios y servicios", "Cambia tus precios desde aquí"],
  contenido: ["Fotos y textos", "Portada, testimonios y galería"],
  cotizaciones: ["Consultas", "Clientes que pidieron precios"],
  pedidos: ["Pedidos", "Mensajes del formulario de tu web"],
  configuracion: ["Mis datos", "WhatsApp, datos del negocio y clave"],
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
  $("#badgeCot").textContent = COTIZACIONES.length;
  $("#badgePed").textContent = PEDIDOS.length;

  const recientes = [
    ...PEDIDOS.slice(0, 5).map((p) => ({ fecha: p.fecha, html: fichaPedido(p) })),
    ...COTIZACIONES.slice(0, 5).map((c) => ({ fecha: c.fecha, html: fichaConsulta(c) })),
  ]
    .sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")))
    .slice(0, 6);

  $("#dashRecientes").innerHTML = recientes.length
    ? recientes.map((r) => r.html).join("")
    : `<p class="vacio">Todavía no hay mensajes. Cuando alguien te escriba desde la web, aparecerá aquí.</p>`;
}

function fichaConsulta(c) {
  return `
    <div class="ficha">
      <div class="ficha__top">
        <span class="chip">${esc(c.tipo)}</span>
        <span class="ficha__fecha">${esc(fechaCorta(c.fecha))}</span>
      </div>
      <p>${esc(c.resumen || "")}</p>
      <div class="acciones">
        <button class="btn btn--suave btn--mini" data-copiar="${esc(c.resumen || "")}">Copiar</button>
      </div>
    </div>`;
}

function fichaPedido(p) {
  const num = waDeTelefono(p.telefono);
  const msg = encodeURIComponent(
    `Hola ${p.nombre || ""}, te escribimos desde GRAS Doña Alcira. Recibimos tu solicitud: "${p.mensaje || ""}". ¿Podemos confirmar los detalles?`
  );
  const btn = num
    ? `<a class="btn btn--mini" style="background:#128c7e;color:#fff" href="https://wa.me/${num}?text=${msg}" target="_blank" rel="noopener">Responder por WhatsApp</a>`
    : `<span class="hint">Sin teléfono para responder</span>`;
  return `
    <div class="ficha">
      <div class="ficha__top">
        <strong>${esc(p.nombre || "Cliente")}</strong>
        <span class="ficha__fecha">${esc(fechaCorta(p.fecha))}</span>
      </div>
      <p>${esc(p.mensaje || "")}</p>
      <div class="acciones">
        ${btn}
        <span class="chip ${p.transporte ? "chip--oro" : ""}">${p.transporte ? "Con transporte" : "Sin transporte"}</span>
      </div>
    </div>`;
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
        <div class="campo"><span>Precio (S/)</span><input data-f="precio" type="number" step="0.01" value="${p.precio}"></div>
        <div class="campo"><span>Vendido por</span><input data-f="unidad" value="${esc(p.unidad)}" placeholder="m² o saco"></div>
        <div class="campo" style="justify-content:end">
          <label class="check"><input type="checkbox" data-f="disponible" ${p.disponible ? "checked" : ""}> A la venta</label>
        </div>
      </div>
      <details class="mas">
        <summary>Más opciones (nombre, foto y descripción)</summary>
        <div class="grid2">
          <div class="campo"><span>Nombre</span><input data-f="nombre" value="${esc(p.nombre)}"></div>
          <div class="campo"><span>Categoría</span><input data-f="categoria" value="${esc(p.categoria || "")}"></div>
        </div>
        <div class="grid2">
          <div class="campo"><span>Presentación</span><input data-f="presentacion" value="${esc(p.presentacion || "")}"></div>
          <div class="campo"><span>Rendimiento por saco (m²)</span><input data-f="rendimiento" type="number" step="1" value="${p.rendimiento ?? ""}"></div>
        </div>
        <div class="campo"><span>Foto</span><input data-f="imagen" value="${esc(p.imagen || "")}" placeholder="images/products/..."></div>
        <div class="campo"><span>Descripción</span><textarea data-f="descripcion" rows="2">${esc(p.descripcion || "")}</textarea></div>
        <div class="campo"><span>Características (una por línea)</span><textarea data-f="caracteristicas" rows="4">${esc((p.caracteristicas || []).join("\n"))}</textarea></div>
      </details>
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
        <div class="campo"><span>Precio que se muestra</span><input data-f="precioTexto" value="${esc(s.precioTexto || "")}"></div>
      ` : `
        <div class="grid3">
          <div class="campo"><span>Precio desde (S/ por m²)</span><input data-f="precioReferencial" type="number" step="0.01" value="${s.precioReferencial}"></div>
          <div class="campo"><span>Incluye</span><input data-f="incluye" value="${esc(s.incluye || "")}"></div>
          <div class="campo" style="justify-content:end">
            <label class="check"><input type="checkbox" data-f="disponible" ${s.disponible !== false ? "checked" : ""}> Activo</label>
          </div>
        </div>
      `}
      <details class="mas">
        <summary>Más opciones (foto y descripción)</summary>
        <div class="campo"><span>Foto</span><input data-f="imagen" value="${esc(s.imagen || "")}" placeholder="images/services/..."></div>
        <div class="campo"><span>Descripción</span><textarea data-f="descripcion" rows="2">${esc(s.descripcion || "")}</textarea></div>
        <div class="campo"><span>Nota / condiciones</span><textarea data-f="nota" rows="2">${esc(s.nota || "")}</textarea></div>
        ${s.id === "transporte" ? `<label class="check"><input type="checkbox" data-f="disponible" ${s.disponible !== false ? "checked" : ""}> Activo</label>` : ""}
      </details>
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

  pintarTestimonios();
}

function pintarTestimonios() {
  const info = CONFIG.informacion || (CONFIG.informacion = {});
  info.testimonios = info.testimonios || [];
  $("#listaAdminTestimonios").innerHTML = info.testimonios.map((t, i) => `
    <div class="tarjeta" data-testi="${i}" style="padding:1rem">
      <div class="grid3">
        <div class="campo"><span>Nombre del cliente</span><input data-f="nombre" value="${esc(t.nombre || "")}"></div>
        <div class="campo"><span>Ubicación / tipo de obra</span><input data-f="ubicacion" value="${esc(t.ubicacion || "")}"></div>
      </div>
      <div class="campo"><span>Testimonio</span><textarea data-f="texto" rows="3">${esc(t.texto || "")}</textarea></div>
      <div class="acciones"><button class="btn btn--peligro btn--mini" data-quitarti="${i}">Quitar</button></div>
    </div>`).join("") || `<p class="vacio">Aún no hay testimonios.</p>`;

  $$("#listaAdminTestimonios [data-quitarti]").forEach((b) =>
    b.addEventListener("click", () => {
      CONFIG.informacion.testimonios.splice(Number(b.dataset.quitarti), 1);
      pintarTestimonios();
    })
  );
}

$("#agregarTestimonio").addEventListener("click", () => {
  const info = CONFIG.informacion || (CONFIG.informacion = {});
  info.testimonios = info.testimonios || [];
  info.testimonios.push({ nombre: "", ubicacion: "", texto: "" });
  pintarTestimonios();
});

$("#guardarTestimonios").addEventListener("click", async () => {
  const filas = $$("#listaAdminTestimonios [data-testi]");
  CONFIG.informacion.testimonios = filas.map((row) => ({
    nombre: row.querySelector('[data-f="nombre"]').value,
    ubicacion: row.querySelector('[data-f="ubicacion"]').value,
    texto: row.querySelector('[data-f="texto"]').value,
  })).filter((t) => t.texto.trim() || t.nombre.trim());
  await postJSON("/api/config", { informacion: CONFIG.informacion });
  pintarTestimonios();
  toast("Testimonios guardados correctamente.");
});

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
    ? COTIZACIONES.map(fichaConsulta).join("")
    : `<p class="vacio">Aún no hay consultas de precios.</p>`;
}

function pintarPedidos() {
  $("#tablaPed").innerHTML = PEDIDOS.length
    ? PEDIDOS.map(fichaPedido).join("")
    : `<p class="vacio">Aún no hay pedidos.</p>`;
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
  $("#waUnico").value = w.numeroOriginal || String(w.numero || "").replace(/^51/, "");
}

$("#guardarEmpresa").addEventListener("click", async () => {
  const soloDigitos = $("#waUnico").value.replace(/\D/g, "");
  const numero = soloDigitos.startsWith("51") ? soloDigitos : "51" + soloDigitos.replace(/^0/, "");
  await postJSON("/api/config", {
    empresa: {
      nombre: $("#empNombre").value, slogan: $("#empSlogan").value,
      ciudad: $("#empCiudad").value, horario: $("#empHorario").value,
      email: $("#empEmail").value, direccion: $("#empDireccion").value,
      descripcion: $("#empDescripcion").value,
    },
    whatsapp: {
      numero,
      mostrar: soloDigitos.replace(/^51/, "").replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3"),
      numeroOriginal: soloDigitos.replace(/^51/, ""),
    },
  });
  toast("Datos guardados correctamente.");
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
