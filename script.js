/* GRAS Doña Alcira - lógica de la página pública */

let CONFIG = null;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

/* ---------- Utilidades ---------- */
function money(n) {
  return "S/ " + Number(n).toLocaleString("en-US", {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
}

function waLink(mensaje) {
  const numero = (CONFIG.whatsapp && CONFIG.whatsapp.numero) || "51918179665";
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

function abrirWa(mensaje) {
  window.open(waLink(mensaje), "_blank");
}

async function guardarRegistro(ruta, data) {
  try {
    await fetch(ruta, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  } catch (e) {
    /* silencioso: el envío por WhatsApp no depende de esto */
  }
}

/* ---------- Imagen copiada + toast ---------- */
let toastTimer = null;
function mostrarToast(texto) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = texto;
  t.hidden = false;
  requestAnimationFrame(() => t.classList.add("visible"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove("visible");
    setTimeout(() => (t.hidden = true), 350);
  }, 5000);
}

async function copiarImagen(ruta) {
  try {
    if (!navigator.clipboard || !window.ClipboardItem) return false;
    const resp = await fetch(ruta, { cache: "no-store" });
    const blob = await resp.blob();
    const bmp = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    canvas.getContext("2d").drawImage(bmp, 0, 0);
    const png = await new Promise((res) => canvas.toBlob(res, "image/png"));
    if (!png) return false;
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return true;
  } catch (e) {
    return false;
  }
}

function imagenParaCotizacion(tipo) {
  const p = CONFIG.productos || [];
  const s = CONFIG.servicios || [];
  if (tipo === "gras americano") return (p.find((x) => x.id === "plancha") || {}).imagen;
  if (tipo === "esqueje") return (p.find((x) => x.id === "esqueje") || {}).imagen;
  if (tipo === "sembrado") return (s.find((x) => x.id === "sembrado") || {}).imagen;
  if (tipo === "transporte") return (s.find((x) => x.id === "transporte") || {}).imagen;
  return "images/hero/hero-cesped-natural.webp";
}

async function enviarConImagen(mensaje, imagen) {
  /* abrir primero (gesto de usuario) para que no lo bloquee el navegador */
  window.open(waLink(mensaje), "_blank");
  const ok = await copiarImagen(imagen);
  if (ok) {
    mostrarToast("Imagen copiada: pégala en el chat de WhatsApp para que se vea tu pedido.");
  } else {
    mostrarToast("Tu pedido está listo en WhatsApp. (No se pudo copiar la imagen automáticamente.)");
  }
}

/* ---------- Render desde configuración ---------- */
function renderProductos() {
  const cont = $("#listaProductos");
  cont.innerHTML = CONFIG.productos.map((p, i) => {
    const esPlancha = p.unidad === "m²";
    const selector = p.disponible
      ? `<div class="producto__selector">
          <label>${esPlancha ? "Metro cuadrados (m²)" : "Cantidad de sacos"}
            <input type="number" min="1" step="1" value="${esPlancha ? 100 : 1}" data-cant="${p.id}">
          </label>
          ${!esPlancha && p.rendimiento ? `<label>Cobertura aprox. (m²)
            <input type="number" value="${p.rendimiento}" data-cob="${p.id}" readonly>
          </label>` : ""}
          <span class="producto__subtotal" data-sub="${p.id}">${esPlancha ? money(p.precio * 100) : money(p.precio)}</span>
        </div>
        <div class="producto__acciones">
          <button class="btn btn--primario" data-pedir="${p.id}">Cotizar por WhatsApp</button>
        </div>`
      : `<p class="producto__agotado">Producto temporalmente no disponible</p>`;

    return `
    <article class="producto">
      <div class="producto__media">
        <span class="producto__precio-badge">
          <strong>${money(p.precio)}</strong>
          <span>por ${p.unidad}</span>
        </span>
        <img src="${p.imagen}" alt="${p.nombre} - ${p.presentacion}" loading="lazy">
      </div>
      <div class="producto__cuerpo">
        <span class="producto__cat">${p.categoria}</span>
        <h3 class="producto__nombre">${p.nombre}</h3>
        <p class="producto__presentacion">Presentación: ${p.presentacion}${p.rendimiento ? ` · Rendimiento aprox. ${p.rendimiento} m² por saco` : ""}</p>
        <p class="producto__desc">${p.descripcion}</p>
        <ul class="producto__caracteristicas">
          ${p.caracteristicas.map((c) => `<li>${c}</li>`).join("")}
        </ul>
        ${selector}
      </div>
    </article>`;
  }).join("");

  // selectores de cantidad
  cont.querySelectorAll("[data-cant]").forEach((input) => {
    input.addEventListener("input", () => actualizarSubtotal(input.dataset.cant));
  });
  cont.querySelectorAll("[data-pedir]").forEach((btn) => {
    btn.addEventListener("click", () => pedirPorWhatsApp(btn.dataset.pedir));
  });
  cont.querySelectorAll("[data-detalles]").forEach((btn) => {
    btn.addEventListener("click", () => abrirModal(btn.dataset.detalles));
  });
}

function actualizarSubtotal(id) {
  const p = CONFIG.productos.find((x) => x.id === id);
  const input = document.querySelector(`[data-cant="${id}"]`);
  const sub = document.querySelector(`[data-sub="${id}"]`);
  if (!p || !input || !sub) return;
  const cant = Math.max(1, Number(input.value) || 1);
  if (p.unidad === "m²") {
    sub.textContent = money(p.precio * cant);
  } else {
    sub.textContent = money(p.precio * cant);
    const cob = document.querySelector(`[data-cob="${id}"]`);
    if (cob && p.rendimiento) cob.value = cant * p.rendimiento;
  }
}

function cotizarDesdeProducto(id) {
  const p = CONFIG.productos.find((x) => x.id === id);
  if (!p) return;
  const cant = Math.max(1, Number(document.querySelector(`[data-cant="${id}"]`)?.value) || 1);
  if (p.unidad === "m²") {
    activarTab("plancha");
    $("#planchaM2").value = cant;
    calcularPlancha();
  } else {
    activarTab("esqueje");
    $("#esquejeSacos").value = cant;
    $("#esquejeM2").value = cant * (p.rendimiento || 20);
    calcularEsqueje();
  }
  $("#presupuesto").scrollIntoView({ behavior: "smooth" });
}

/* Pedido directo: un clic y el chat de WhatsApp llega con el mensaje armado */
function pedirPorWhatsApp(id) {
  const p = CONFIG.productos.find((x) => x.id === id);
  if (!p) return;
  const cant = Math.max(1, Number(document.querySelector(`[data-cant="${id}"]`)?.value) || 1);
  const unit = p.precio;
  const subtotal = unit * cant;

  const lineas = [
    "Hola, Gras Doña Alcira. Quiero hacer un pedido desde la web.",
    "",
    `Producto: ${p.nombre} (${p.presentacion}).`,
  ];
  if (p.unidad === "m²") {
    lineas.push(`Cantidad: ${cant} m².`);
  } else {
    const rend = p.rendimiento || 20;
    lineas.push(`Cantidad: ${cant} saco${cant > 1 ? "s" : ""} (cubre aprox. ${cant * rend} m²).`);
  }
  lineas.push(
    `Precio unitario: ${money(unit)} / ${p.unidad}.`,
    `Subtotal: ${money(subtotal)}.`,
    "",
    "¿Me confirmas disponibilidad, transporte y precio final?"
  );
  const mensaje = lineas.join("\n");

  guardarRegistro("/api/cotizaciones", {
    tipo: p.unidad === "m²" ? "gras americano" : "esqueje",
    datos: { producto: p.nombre, cantidad: cant, unidad: p.unidad, subtotal, origen: "boton-directo" },
    resumen: mensaje.split("\n").slice(0, 6).join(" | "),
  });
  abrirWa(mensaje);
}

function abrirModal(id) {
  const p = CONFIG.productos.find((x) => x.id === id);
  if (!p) return;
  $("#modalCuerpo").innerHTML = `
    <img src="${p.imagen}" alt="${p.nombre}">
    <div class="modal__contenido">
      <span class="producto__cat">${p.categoria}</span>
      <h3>${p.nombre}</h3>
      <p class="modal__precio">${money(p.precio)} por ${p.unidad} · ${p.presentacion}</p>
      <p>${p.descripcion}</p>
      <ul class="producto__caracteristicas">
        ${p.caracteristicas.map((c) => `<li>${c}</li>`).join("")}
      </ul>
      <div class="producto__acciones" style="margin-top:1.2rem">
        <button class="btn btn--primario" data-modal-cotizar="${p.id}">Cotizar ahora</button>
      </div>
    </div>`;
  $("#modal").classList.add("abierto");
  $("#modal").setAttribute("aria-hidden", "false");
  document.querySelector("[data-modal-cotizar]").addEventListener("click", () => {
    cerrarModal();
    cotizarDesdeProducto(p.id);
  });
}

function cerrarModal() {
  $("#modal").classList.remove("abierto");
  $("#modal").setAttribute("aria-hidden", "true");
}

function renderServicios() {
  $("#listaServicios").innerHTML = CONFIG.servicios.map((s) => {
    const esTransporte = s.id === "transporte";
    const precio = esTransporte
      ? `<strong>${s.precioTexto || "Precio según cantidad y destino"}</strong><span>Según cantidad y destino</span>`
      : `<strong>Desde ${money(s.precioReferencial)}</strong><span>por ${s.unidad} · ${s.incluye ? "incluye semilla" : ""}</span>`;
    const lista = esTransporte
      ? `<ul class="servicio__lista">${(s.factores || []).map((f) => `<li>${f}</li>`).join("")}</ul>`
      : `<ul class="servicio__lista"><li>Incluye: ${s.incluye || "semilla en esqueje"}</li><li>Para jardines, terrenos y áreas verdes</li></ul>`;
    const btn = esTransporte
      ? `<button class="btn btn--claro" data-servicio="transporte">Cotizar transporte</button>`
      : `<button class="btn btn--claro" data-servicio="sembrado">Cotizar servicio</button>`;
    return `
    <article class="servicio">
      <div class="servicio__media">
        <img src="${s.imagen}" alt="${s.nombre}" loading="lazy">
        <div class="servicio__precio">${precio}</div>
      </div>
      <div class="servicio__cuerpo">
        <h3 class="servicio__nombre">${s.nombre}</h3>
        <p class="servicio__desc">${s.descripcion}</p>
        ${lista}
        <p class="servicio__nota">${s.nota || ""}</p>
        ${btn}
      </div>
    </article>`;
  }).join("");

  $$("[data-servicio]").forEach((b) =>
    b.addEventListener("click", () => {
      activarTab(b.dataset.servicio);
      $("#presupuesto").scrollIntoView({ behavior: "smooth" });
    })
  );
}

function renderProyectos() {
  const items = (CONFIG.informacion && CONFIG.informacion.proyectos) || [];
  $("#galeriaProyectos").innerHTML = items.map(
    (p) => `
    <figure class="galeria__item">
      <img src="${p.imagen}" alt="${p.titulo} con gras natural" loading="lazy">
      <figcaption><strong>${p.titulo}</strong><span>${p.texto}</span></figcaption>
    </figure>`
  ).join("");
}

function renderCuidados() {
  const items = (CONFIG.informacion && CONFIG.informacion.cuidados) || [];
  $("#listaCuidados").innerHTML = items.map(
    (c) => `
    <article class="cuidado">
      <img src="${c.imagen}" alt="${c.titulo} del gras natural" loading="lazy">
      <div class="cuidado__texto"><h3>${c.titulo}</h3><p>${c.texto}</p></div>
    </article>`
  ).join("");
}

function renderTestimonios() {
  const items = (CONFIG.informacion && CONFIG.informacion.testimonios) || [];
  const cont = $("#listaTestimonios");
  if (!cont) return;
  if (!items.length) {
    cont.closest(".seccion").hidden = true;
    return;
  }
  cont.innerHTML = items.map(
    (t) => `
    <figure class="testimonio">
      <div class="testimonio__estrellas" aria-label="5 de 5 estrellas">★★★★★</div>
      <blockquote>${escaparHtml(t.texto)}</blockquote>
      <figcaption><strong>${escaparHtml(t.nombre)}</strong><span>${escaparHtml(t.ubicacion || "")}</span></figcaption>
    </figure>`
  ).join("");
}

const FAQ_POR_DEFECTO = [
  {
    pregunta: "¿Cuánto cuesta el gras natural americano?",
    respuesta: "La plancha de gras americano cuesta S/ 8.00 por m² y el saco de esqueje S/ 15.00 (rinde aprox. 20 m²). El precio final, incluido el transporte, se confirma por WhatsApp según tu cantidad y ubicación.",
  },
  {
    pregunta: "¿Cuál es la diferencia entre plancha y esqueje?",
    respuesta: "La plancha es gras ya crecido y listo para colocar, ideal si quieres un área verde de inmediato. El esqueje es material vegetal vivo para sembrar y esperar su crecimiento; es la opción más económica.",
  },
  {
    pregunta: "¿La instalación o sembrado está incluido?",
    respuesta: "La plancha se entrega lista para colocar. El sembrado de esqueje es un servicio aparte desde S/ 3.00 por m² e incluye la semilla en esqueje; el monto final se confirma según la cantidad y el lugar.",
  },
  {
    pregunta: "¿Hacen envíos y a qué zonas?",
    respuesta: "Sí. Transportamos tu pedido en Trujillo y alrededores. El costo del transporte depende de la cantidad (m² o sacos) y de la distancia, y te lo confirmamos por WhatsApp.",
  },
  {
    pregunta: "¿Cuánto tarda en crecer el esqueje?",
    respuesta: "Depende del riego, la luz solar y la temporada. Con riego constante las primeras semanas la raíz se establece y el gras empieza a cubrir el terreno; te damos recomendaciones de cuidado al entregar.",
  },
];

function renderAnuncio() {
  const info = (CONFIG.informacion && CONFIG.informacion) || {};
  const texto = info.anuncio || "Asesoría gratis y cotización el mismo día · Entrega en Trujillo y alrededores";
  const el = $("#anuncioTexto");
  if (el) el.textContent = texto;
  const wa = waLink("Hola, Gras Doña Alcira. Quiero aprovechar la asesoría gratis y cotizar gras natural.");
  if ($("#anuncioWa")) $("#anuncioWa").href = wa;
  if ($("#barraWa")) $("#barraWa").href = wa;
}

function renderFaq() {
  const cont = $("#listaFaq");
  if (!cont) return;
  const items = (CONFIG.informacion && CONFIG.informacion.faq) || FAQ_POR_DEFECTO;
  cont.innerHTML = items.map(
    (f) => `
    <details class="faq__item">
      <summary>${escaparHtml(f.pregunta)}</summary>
      <p>${escaparHtml(f.respuesta)}</p>
    </details>`
  ).join("");
  renderSeoFaq(items);
}

function renderSeoFaq(items) {
  const prev = document.getElementById("seoFaq");
  if (prev) prev.remove();
  const script = document.createElement("script");
  script.type = "application/ld+json";
  script.id = "seoFaq";
  script.textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.pregunta,
      acceptedAnswer: { "@type": "Answer", text: f.respuesta },
    })),
  });
  document.head.appendChild(script);
}

function renderHero() {
  const h = (CONFIG.informacion && CONFIG.informacion.hero) || {};
  if (h.etiqueta) $("#heroEtq").textContent = h.etiqueta;
  if (h.titulo) $("#heroTit").innerHTML = escaparHtml(h.titulo).replace(/\|/g, "<br>");
  if (h.texto) $("#heroTxt").innerHTML = escaparHtml(h.texto);
  if (h.imagen) $("#heroImg").src = h.imagen;
}

function escaparHtml(s) {
  return String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
}

function renderContacto() {
  const e = CONFIG.empresa;
  const w = CONFIG.whatsapp;
  const wa = waLink("Hola, Gras Doña Alcira. Estoy interesado en realizar un pedido.");
  $("#headerWa").href = wa;
  $("#waFloat").href = wa;
  $("#contactoWa").href = wa;
  if ($("#heroWa")) $("#heroWa").href = wa;
  $("#contactoWa").textContent = w.mostrar || w.numero;
  $("#contactoCiudad").textContent = e.ciudad;
  $("#contactoHorario").textContent = e.horario;
  $("#footerNombre").textContent = e.nombre;
  $("#footerSlogan").textContent = e.slogan || "";
  $("#statPrecio").textContent = money((CONFIG.productos[0] || {}).precio || 8);
  const esq = CONFIG.productos.find((p) => p.id === "esqueje");
  $("#statSaco").textContent = (esq && esq.rendimiento ? esq.rendimiento : 20) + " m²";
}

/* ---------- Cotizador ---------- */
function activarTab(tab) {
  $$(".cot-tab").forEach((t) => t.classList.toggle("activo", t.dataset.tab === tab));
  $$(".cot-panel").forEach((p) => p.classList.toggle("activo", p.dataset.panel === tab));
}

function precioDe(id, defecto) {
  const p = (CONFIG.productos || []).find((x) => x.id === id);
  if (p) return p.precio;
  const s = (CONFIG.servicios || []).find((x) => x.id === id);
  if (s && s.precioReferencial != null) return s.precioReferencial;
  return defecto;
}

function calcularPlancha() {
  const m2 = Math.max(0, Number($("#planchaM2").value) || 0);
  const unit = precioDe("plancha", 8);
  $("#planchaUnit").textContent = `${money(unit)} / m²`;
  $("#planchaCant").textContent = `${m2} m²`;
  $("#planchaTotal").textContent = money(unit * m2);
}

function calcularEsqueje() {
  const unit = precioDe("esqueje", 15);
  const esq = (CONFIG.productos || []).find((x) => x.id === "esqueje");
  const rend = (esq && esq.rendimiento) || 20;
  let sacos = Number($("#esquejeSacos").value);
  let m2 = Number($("#esquejeM2").value);

  if (document.activeElement === $("#esquejeSacos") || $("#esquejeSacos").value !== "") {
    if (!isNaN(sacos) && sacos > 0) {
      m2 = sacos * rend;
      $("#esquejeM2").value = m2;
    }
  }
  if (!isNaN(m2) && m2 > 0) {
    sacos = Math.ceil(m2 / rend);
    $("#esquejeSacos").value = sacos;
  } else {
    sacos = Math.max(1, sacos || 1);
  }

  $("#esquejeUnit").textContent = `${money(unit)} / saco`;
  $("#esquejeCant").textContent = `${sacos} saco${sacos > 1 ? "s" : ""}`;
  $("#esquejeCob").textContent = `${sacos * rend} m²`;
  $("#esquejeTotal").textContent = money(unit * sacos);
}

function calcularSembrado() {
  const m2 = Math.max(0, Number($("#sembradoM2").value) || 0);
  const unit = precioDe("sembrado", 3);
  $("#sembradoUnit").textContent = `Desde ${money(unit)} / m²`;
  $("#sembradoTotal").textContent = money(unit * m2);
}

function mensajePlancha() {
  const p = (CONFIG.productos || []).find((x) => x.id === "plancha") || {};
  const m2 = Math.max(0, Number($("#planchaM2").value) || 0);
  const unit = p.precio || 8;
  const transporte = $("#planchaTransporte").checked ? "Sí" : "No";
  const ubic = $("#planchaUbicacion").value.trim() || "[Ubicación ingresada]";
  return [
    "Hola, Gras Doña Alcira. Estoy interesado en realizar un pedido.",
    "",
    `Producto: ${p.nombre || "Gras natural americano"}.`,
    `Cantidad: ${m2} m².`,
    `Precio unitario: ${money(unit)}.`,
    `Subtotal: ${money(unit * m2)}.`,
    `Transporte: ${transporte}.`,
    `Ubicación: ${ubic}.`,
    "",
    "Me gustaría confirmar la disponibilidad y el precio final.",
  ].join("\n");
}

function mensajeEsqueje() {
  const p = (CONFIG.productos || []).find((x) => x.id === "esqueje") || {};
  const sacos = Math.max(1, Number($("#esquejeSacos").value) || 1);
  const unit = p.precio || 15;
  const rend = p.rendimiento || 20;
  const transporte = $("#esquejeTransporte").checked ? "Sí" : "No";
  const ubic = $("#esquejeUbicacion").value.trim() || "[Ubicación ingresada]";
  return [
    "Hola, Gras Doña Alcira. Estoy interesado en realizar un pedido.",
    "",
    `Producto: ${p.nombre || "Semilla de gras natural en esqueje"}.`,
    `Cantidad: ${sacos} saco${sacos > 1 ? "s" : ""} (rendimiento aprox. ${rend} m² por saco).`,
    `Precio unitario: ${money(unit)}.`,
    `Subtotal: ${money(unit * sacos)}.`,
    `Transporte: ${transporte}.`,
    `Ubicación: ${ubic}.`,
    "",
    "Me gustaría confirmar la disponibilidad y el precio final.",
  ].join("\n");
}

function mensajeSembrado() {
  const s = (CONFIG.servicios || []).find((x) => x.id === "sembrado") || {};
  const m2 = Math.max(0, Number($("#sembradoM2").value) || 0);
  const unit = s.precioReferencial || 3;
  const distrito = $("#sembradoDistrito").value.trim() || "[Distrito]";
  const obs = $("#sembradoComentarios").value.trim() || "Sin comentarios";
  return [
    "Hola, Gras Doña Alcira. Estoy interesado en realizar un pedido.",
    "",
    `Servicio: ${s.nombre || "Sembrado de gras natural en esqueje"}.`,
    `Cantidad: ${m2} m².`,
    `Precio referencial: ${money(unit)} por m².`,
    `Total estimado: ${money(unit * m2)} (incluye semilla, sujeto a confirmación).`,
    `Distrito: ${distrito}.`,
    `Comentarios: ${obs}.`,
    "",
    "Me gustaría confirmar la disponibilidad y el precio final.",
  ].join("\n");
}

function mensajeTransporte() {
  const s = (CONFIG.servicios || []).find((x) => x.id === "transporte") || {};
  const cantidad = $("#transporteCantidad").value.trim() || "[Cantidad]";
  const distrito = $("#transporteDistrito").value.trim() || "[Distrito]";
  const dir = $("#transporteDireccion").value.trim() || "[Dirección o referencia]";
  return [
    "Hola, Gras Doña Alcira. Estoy interesado en realizar un pedido.",
    "",
    `Servicio: ${s.nombre || "Transporte de gras natural"}.`,
    `Cantidad: ${cantidad}.`,
    `Distrito: ${distrito}.`,
    `Dirección: ${dir}.`,
    "",
    "Necesito cotizar el transporte. Según la información, el costo del transporte será confirmado mediante WhatsApp según la cantidad y ubicación de entrega.",
  ].join("\n");
}

function enviarCotizacion(tipo, datos, mensaje) {
  guardarRegistro("/api/cotizaciones", {
    tipo,
    datos,
    resumen: mensaje.split("\n").slice(0, 6).join(" | "),
  });
  enviarConImagen(mensaje, imagenParaCotizacion(tipo));
}

/* ---------- Eventos del cotizador ---------- */
function initCotizador() {
  $$(".cot-tab").forEach((t) => t.addEventListener("click", () => activarTab(t.dataset.tab)));

  $("#planchaM2").addEventListener("input", calcularPlancha);
  $("#planchaCalcular").addEventListener("click", () => {
    const l = Number($("#planchaLargo").value) || 0;
    const a = Number($("#planchaAncho").value) || 0;
    if (l > 0 && a > 0) {
      $("#planchaM2").value = Math.round(l * a * 100) / 100;
      calcularPlancha();
    } else {
      alert("Ingresa largo y ancho en metros.");
    }
  });

  $("#esquejeM2").addEventListener("input", () => {
    $("#esquejeSacos").value = "";
    const m2 = Number($("#esquejeM2").value) || 0;
    const p = (CONFIG.productos || []).find((x) => x.id === "esqueje");
    const rend = (p && p.rendimiento) || 20;
    if (m2 > 0) {
      const sacos = Math.ceil(m2 / rend);
      $("#esquejeSacos").value = sacos;
      $("#esquejeCant").textContent = `${sacos} saco${sacos > 1 ? "s" : ""}`;
      $("#esquejeCob").textContent = `${sacos * rend} m²`;
      $("#esquejeTotal").textContent = money((p ? p.precio : 15) * sacos);
      $("#esquejeUnit").textContent = `${money(p ? p.precio : 15)} / saco`;
    }
  });
  $("#esquejeSacos").addEventListener("input", () => {
    $("#esquejeM2").value = "";
    calcularEsqueje();
  });

  $("#sembradoM2").addEventListener("input", calcularSembrado);

  $("#planchaEnviar").addEventListener("click", () => {
    const m2 = Number($("#planchaM2").value) || 0;
    if (m2 <= 0) return alert("Ingresa los metros cuadrados.");
    enviarCotizacion("gras americano", { m2, ubicacion: $("#planchaUbicacion").value, transporte: $("#planchaTransporte").checked }, mensajePlancha());
  });
  $("#esquejeEnviar").addEventListener("click", () => {
    const sacos = Number($("#esquejeSacos").value) || 0;
    if (sacos <= 0) return alert("Ingresa los metros cuadrados o sacos.");
    enviarCotizacion("esqueje", { sacos, m2: $("#esquejeM2").value, ubicacion: $("#esquejeUbicacion").value, transporte: $("#esquejeTransporte").checked }, mensajeEsqueje());
  });
  $("#sembradoEnviar").addEventListener("click", () => {
    const m2 = Number($("#sembradoM2").value) || 0;
    if (m2 <= 0) return alert("Ingresa los metros cuadrados a sembrar.");
    enviarCotizacion("sembrado", { m2, distrito: $("#sembradoDistrito").value, comentarios: $("#sembradoComentarios").value }, mensajeSembrado());
  });
  $("#transporteEnviar").addEventListener("click", () => {
    const cantidad = $("#transporteCantidad").value.trim();
    if (!cantidad) return alert("Indica la cantidad (m² o sacos).");
    enviarCotizacion("transporte", { cantidad, distrito: $("#transporteDistrito").value, direccion: $("#transporteDireccion").value }, mensajeTransporte());
  });
}

/* ---------- Formulario de contacto ---------- */
function initFormulario() {
  const form = $("#formPedido");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!form.checkValidity()) return form.reportValidity();
    const datos = Object.fromEntries(new FormData(form).entries());

    const mensaje = [
      "Hola, Gras Doña Alcira. Estoy interesado en realizar un pedido.",
      "",
      `Nombre: ${datos.nombre}`,
      `Teléfono: ${datos.telefono}`,
      `Mensaje: ${datos.mensaje}`,
      `Transporte: ${datos.transporte ? "Sí" : "No"}`,
      "",
      "Me gustaría confirmar la disponibilidad y el precio final.",
    ].join("\n");

    /* abrir WhatsApp primero (gesto del usuario) */
    window.open(waLink(mensaje), "_blank");
    guardarRegistro("/api/pedidos", datos);
    copiarImagen("images/hero/hero-cesped-natural.webp").then((ok) => {
      if (ok) mostrarToast("Imagen copiada: pégala en el chat de WhatsApp.");
    });

    $("#formExito").hidden = false;
    form.reset();
    setTimeout(() => ($("#formExito").hidden = true), 6000);
  });
}

/* ---------- Enlaces directos de WhatsApp (copian la imagen de la web) ---------- */
function initEnlacesWa() {
  ["waFloat", "headerWa", "footerWa", "contactoWa", "anuncioWa", "barraWa"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", () => {
      copiarImagen("images/hero/hero-cesped-natural.webp").then((ok) => {
        if (ok) mostrarToast("Imagen copiada: pégala en el chat de WhatsApp.");
      });
    });
  });
}

/* ---------- Pantalla de carga ---------- */
function ocultarSplash() {
  const s = document.getElementById("splash");
  if (s) s.classList.add("oculto");
}

/* ---------- Init ---------- */
async function init() {
  $("#anio").textContent = new Date().getFullYear();
  $("#btnMenu").addEventListener("click", () => $("#nav").classList.toggle("abierto"));
  $("#nav").addEventListener("click", (e) => {
    if (e.target.tagName === "A") $("#nav").classList.remove("abierto");
  });
  $("#modalCerrar").addEventListener("click", cerrarModal);
  $("#modal").addEventListener("click", (e) => {
    if (e.target === $("#modal")) cerrarModal();
  });

  try {
    const r = await fetch("/api/config", { cache: "no-store" });
    CONFIG = await r.json();
  } catch (e) {
    ocultarSplash();
    alert("No se pudo cargar la configuración. Revisa que el servidor esté corriendo (python server.py).");
    return;
  }

  renderProductos();
  renderServicios();
  renderProyectos();
  renderCuidados();
  renderTestimonios();
  renderHero();
  renderAnuncio();
  renderFaq();
  renderContacto();
  initEnlacesWa();
  initCotizador();
  initFormulario();
  calcularPlancha();
  calcularEsqueje();
  calcularSembrado();

  /* esperar un instante para que se vea la carga aunque todo sea rápido */
  setTimeout(ocultarSplash, 500);
}

/* ocultar el splash pase lo que pase al terminar de cargar la página */
window.addEventListener("load", () => setTimeout(ocultarSplash, 2500));
setTimeout(ocultarSplash, 8000); /* red de seguridad */

init();
