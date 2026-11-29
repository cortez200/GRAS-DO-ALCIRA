/* Panel administrativo de GRAS Doña Alcira */

let CONFIG = null;

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

async function getJSON(ruta) {
  const r = await fetch(ruta, { cache: "no-store" });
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

function mostrarOk(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.hidden = false;
  setTimeout(() => (el.hidden = true), 1800);
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

/* ---------- Login ---------- */
function sesionActiva() {
  return sessionStorage.getItem("gras_admin") === "1";
}

$("#login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const cfg = await getJSON("/api/config");
  if ($("#clave").value === (cfg.admin && cfg.admin.clave)) {
    sessionStorage.setItem("gras_admin", "1");
    arrancar();
  } else {
    alert("Clave incorrecta.");
  }
});

$("#btnSalir").addEventListener("click", () => {
  sessionStorage.removeItem("gras_admin");
  location.reload();
});

/* ---------- Tabs ---------- */
$("#tabs").addEventListener("click", (e) => {
  const t = e.target.closest(".tab");
  if (!t) return;
  $$(".tab").forEach((x) => x.classList.toggle("activo", x === t));
  $$(".panel").forEach((p) => p.classList.toggle("activo", p.dataset.panel === t.dataset.p));
});

/* ---------- Empresa ---------- */
function pintarEmpresa() {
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
  $("#adminClave").value = (CONFIG.admin && CONFIG.admin.clave) || "";
}

$("#guardarEmpresa").addEventListener("click", async () => {
  CONFIG.empresa = {
    nombre: $("#empNombre").value, slogan: $("#empSlogan").value,
    ciudad: $("#empCiudad").value, horario: $("#empHorario").value,
    email: $("#empEmail").value, direccion: $("#empDireccion").value,
    descripcion: $("#empDescripcion").value,
  };
  CONFIG.whatsapp = {
    numero: $("#waNumero").value.replace(/\D/g, ""),
    mostrar: $("#waMostrar").value,
    numeroOriginal: $("#waOriginal").value,
  };
  CONFIG.admin = { clave: $("#adminClave").value || "alcira2026" };
  await postJSON("/api/config", CONFIG);
  mostrarOk("okEmpresa");
});

/* ---------- Productos ---------- */
function pintarProductos() {
  $("#listaAdminProductos").innerHTML = CONFIG.productos.map((p, i) => `
    <div class="card" data-prod="${i}">
      <h3>${esc(p.nombre)} <span class="badge">${esc(p.unidad)}</span></h3>
      <div class="grid3">
        <label>Nombre<input data-f="nombre" value="${esc(p.nombre)}"></label>
        <label>Precio<input data-f="precio" type="number" step="0.01" value="${p.precio}"></label>
        <label>Unidad de venta<input data-f="unidad" value="${esc(p.unidad)}"></label>
        <label>Presentación<input data-f="presentacion" value="${esc(p.presentacion || "")}"></label>
        <label>Rendimiento por saco (m²)<input data-f="rendimiento" type="number" step="1" value="${p.rendimiento ?? ""}"></label>
        <label>Categoría<input data-f="categoria" value="${esc(p.categoria || "")}"></label>
      </div>
      <label>Fotografía (ruta)<input data-f="imagen" value="${esc(p.imagen || "")}"></label>
      <label>Descripción<textarea data-f="descripcion" rows="2">${esc(p.descripcion || "")}</textarea></label>
      <label>Características (una por línea)<textarea data-f="caracteristicas" rows="5">${esc((p.caracteristicas || []).join("\n"))}</textarea></label>
      <label class="check" style="display:flex;gap:.5rem;align-items:center;font-weight:700">
        <input type="checkbox" data-f="disponible" ${p.disponible ? "checked" : ""} style="width:auto"> Disponible a la venta
      </label>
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
  await postJSON("/api/config", CONFIG);
  mostrarOk("okProductos");
});

/* ---------- Servicios ---------- */
function pintarServicios() {
  $("#listaAdminServicios").innerHTML = CONFIG.servicios.map((s, i) => `
    <div class="card" data-serv="${i}">
      <h3>${esc(s.nombre)}</h3>
      ${s.id === "transporte" ? `
        <div class="grid2">
          <label>Texto de precio<input data-f="precioTexto" value="${esc(s.precioTexto || "")}"></label>
          <label>Fotografía<input data-f="imagen" value="${esc(s.imagen || "")}"></label>
        </div>` : `
        <div class="grid3">
          <label>Precio referencial (desde) por m²<input data-f="precioReferencial" type="number" step="0.01" value="${s.precioReferencial}"></label>
          <label>Unidad<input data-f="unidad" value="${esc(s.unidad || "m²")}"></label>
          <label>Fotografía<input data-f="imagen" value="${esc(s.imagen || "")}"></label>
        </div>
        <label>Incluye<input data-f="incluye" value="${esc(s.incluye || "")}"></label>`}
      <label>Descripción<textarea data-f="descripcion" rows="2">${esc(s.descripcion || "")}</textarea></label>
      <label>Nota / condiciones<textarea data-f="nota" rows="2">${esc(s.nota || "")}</textarea></label>
      <label class="check" style="display:flex;gap:.5rem;align-items:center;font-weight:700">
        <input type="checkbox" data-f="disponible" ${s.disponible ? "checked" : ""} style="width:auto"> Servicio activo
      </label>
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
  await postJSON("/api/config", CONFIG);
  mostrarOk("okServicios");
});

/* ---------- Contenido ---------- */
function pintarContenido() {
  const info = CONFIG.informacion || (CONFIG.informacion = { proyectos: [], cuidados: [] });
  $("#listaAdminProyectos").innerHTML = (info.proyectos || []).map((p, i) => `
    <div class="grid3" data-proy="${i}">
      <label>Título<input data-f="titulo" value="${esc(p.titulo)}"></label>
      <label>Texto<input data-f="texto" value="${esc(p.texto)}"></label>
      <label>Imagen<input data-f="imagen" value="${esc(p.imagen)}"></label>
    </div>`).join("");
  $("#listaAdminCuidados").innerHTML = (info.cuidados || []).map((c, i) => `
    <div class="grid3" data-cuid="${i}">
      <label>Título<input data-f="titulo" value="${esc(c.titulo)}"></label>
      <label>Texto<input data-f="texto" value="${esc(c.texto)}"></label>
      <label>Imagen<input data-f="imagen" value="${esc(c.imagen)}"></label>
    </div>`).join("");
}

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
  await postJSON("/api/config", CONFIG);
  mostrarOk("okContenido");
});

/* ---------- Cotizaciones y pedidos ---------- */
async function pintarRegistros() {
  const cots = await getJSON("/api/cotizaciones");
  $("#tablaCot").innerHTML = cots.length
    ? `<table><thead><tr><th>Fecha</th><th>Tipo</th><th>Detalle</th><th>Resumen</th></tr></thead><tbody>
        ${cots.map((c) => `<tr>
          <td>${esc((c.fecha || "").replace("T", " "))}</td>
          <td><strong>${esc(c.tipo)}</strong></td>
          <td>${esc(JSON.stringify(c.datos || {}))}</td>
          <td>${esc(c.resumen || "")}</td>
        </tr>`).join("")}
      </tbody></table>`
    : `<p class="vacio">Aún no hay cotizaciones registradas.</p>`;

  const peds = await getJSON("/api/pedidos");
  $("#tablaPed").innerHTML = peds.length
    ? `<table><thead><tr><th>Fecha</th><th>Nombre</th><th>Teléfono</th><th>Mensaje</th><th>Transporte</th></tr></thead><tbody>
        ${peds.map((p) => `<tr>
          <td>${esc((p.fecha || "").replace("T", " "))}</td>
          <td>${esc(p.nombre)}</td>
          <td>${esc(p.telefono)}</td>
          <td>${esc(p.mensaje)}</td>
          <td>${p.transporte ? "Sí" : "No"}</td>
        </tr>`).join("")}
      </tbody></table>`
    : `<p class="vacio">Aún no hay pedidos registrados.</p>`;
}

$("#limpiarCot").addEventListener("click", async () => {
  if (!confirm("¿Vaciar la lista de cotizaciones?")) return;
  await postJSON("/api/limpiar", { tipo: "cotizaciones" });
  pintarRegistros();
});

$("#limpiarPed").addEventListener("click", async () => {
  if (!confirm("¿Vaciar la lista de pedidos?")) return;
  await postJSON("/api/limpiar", { tipo: "pedidos" });
  pintarRegistros();
});

/* ---------- Arranque ---------- */
async function arrancar() {
  $("#login").hidden = true;
  $("#app").hidden = false;
  $("#btnSalir").style.display = "";
  CONFIG = await getJSON("/api/config");
  pintarEmpresa();
  pintarProductos();
  pintarServicios();
  pintarContenido();
  pintarRegistros();
}

if (sesionActiva()) arrancar();
