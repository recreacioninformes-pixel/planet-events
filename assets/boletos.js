/* ==========================================================================
   COMPRA DE BOLETOS EN LÍNEA · CUALQUIER DESTINO (Granja Ventura, Dinoplaneta…)
   La página pone <form id="bf" data-evento="granja">. Datos, precios y si la venta
   está abierta salen de la base del CRM (boletera_evento_publico). Si la venta está
   cerrada se muestran los precios y "Muy pronto". Al pagar, la función "boletera-pago"
   crea el pedido y abre Stripe (tarjeta u OXXO); el precio NUNCA se toma del navegador.
   ========================================================================== */
(function () {
  "use strict";

  var SUPABASE_URL = "https://ixkulonffrzctjgrgrat.supabase.co";
  var SUPABASE_ANON_KEY = "sb_publishable_r_py2xBFU1N-F2gd-A2VUQ_Vi92GU3s"; // llave pública (publishable) del CRM
  var MAX = 30;
  var DIAS = ["", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

  var form = document.getElementById("bf");
  if (!form) return;
  var EVENTO = form.getAttribute("data-evento");
  var tk = document.getElementById("tk");
  var totalEl = document.getElementById("total");
  var btn = form.querySelector(".rf-send");
  var err = form.querySelector(".err");
  var campos = form.querySelector(".rf-grid");
  var pie = form.querySelector(".compra");
  var ev = null, precios = [], cant = {};
  var fmt = function (n) { return "$" + Number(n).toLocaleString("es-MX", { maximumFractionDigits: 2 }); };
  var $ = function (n) { return form.elements[n]; };
  var cabeza = function () { return { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY, "Content-Type": "application/json" }; };
  var hoyLeon = function () { return new Date(new Date().toLocaleString("en-US", { timeZone: "America/Mexico_City" })); };
  var iso = function (d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  var isodow = function (f) { var d = new Date(f + "T12:00:00").getDay(); return d === 0 ? 7 : d; };

  function diaElegido() { var f = $("fecha"); return f && f.value ? isodow(f.value) : null; }
  function vale(p) { var d = diaElegido(); return !p.dias || d === null || p.dias.indexOf(d) >= 0; }
  function piezas() { return precios.reduce(function (s, p) { return s + (cant[p.tipo] || 0); }, 0); }
  function subtotal() { return precios.reduce(function (s, p) { return s + (cant[p.tipo] || 0) * Number(p.precio); }, 0); }
  function cargo() { return precios.reduce(function (s, p) { return s + (cant[p.tipo] || 0) * Number(p.cargo || 0); }, 0); }

  function pintar() {
    var n = piezas();
    precios.forEach(function (p) {
      var row = tk.querySelector('[data-tipo="' + p.tipo + '"]');
      if (!vale(p) && cant[p.tipo]) cant[p.tipo] = 0;   // buffet en viernes: se quita solo
      row.classList.toggle("off", !vale(p));
      row.querySelector("output").value = cant[p.tipo] || 0;
      row.querySelector(".menos").disabled = !(cant[p.tipo] > 0);
      row.querySelector(".mas").disabled = n >= MAX || !vale(p);
    });
    n = piezas();
    totalEl.textContent = fmt(subtotal() + cargo());
    var det = document.getElementById("desglose");
    if (det) det.textContent = cargo() > 0 && n > 0 ? "Boletos " + fmt(subtotal()) + " + cargo por servicio " + fmt(cargo()) : "";
    btn.disabled = n === 0;
    btn.textContent = n === 0 ? "Elige tus boletos" : "Pagar " + fmt(subtotal() + cargo());
  }

  function proximamente() {
    tk.innerHTML = "";
    var aviso = document.createElement("div");
    aviso.className = "pronto";
    aviso.innerHTML = "<b>Muy pronto podrás comprar aquí</b><span>Mientras tanto, escríbenos y con gusto te atendemos.</span>";
    tk.appendChild(aviso);
    precios.forEach(function (p) {
      var row = document.createElement("div");
      row.className = "tk-row";
      row.innerHTML = "<div><b></b><span></span></div><strong></strong>";
      row.querySelector("b").textContent = p.descripcion || p.tipo;
      row.querySelector("span").textContent = p.dias ? "Solo " + p.dias.map(function (d) { return DIAS[d]; }).join(" y ") : "";
      row.querySelector("strong").textContent = fmt(p.precio);
      tk.appendChild(row);
    });
    if (campos) campos.hidden = true;
    if (pie) pie.hidden = true;
    var po = form.querySelector(".pagos-ok"); if (po) po.hidden = true;
    var wa = document.createElement("a");
    wa.className = "btn rf-send"; wa.target = "_blank"; wa.rel = "noopener";
    wa.href = "https://wa.me/524772858643?text=" + encodeURIComponent("Hola, quiero información de boletos para " + ev.nombre);
    wa.textContent = "Escríbenos por WhatsApp";
    btn.replaceWith(wa);
  }

  function armar() {
    if (!ev) { tk.innerHTML = '<p class="est">No encontramos este destino. Escríbenos al <a href="https://wa.me/524772858643">477 285 8643</a>.</p>'; return; }
    if (!ev.venta_abierta || !precios.length) return proximamente();
    if (campos) campos.hidden = false;
    if (pie) pie.hidden = false;
    tk.innerHTML = "";
    precios.forEach(function (p) {
      cant[p.tipo] = 0;
      var row = document.createElement("div");
      row.className = "tk-row";
      row.setAttribute("data-tipo", p.tipo);
      row.innerHTML = '<div><b></b><span></span></div>' +
        '<div class="step"><button type="button" class="menos" aria-label="Quitar uno">−</button><output aria-live="polite">0</output><button type="button" class="mas" aria-label="Agregar uno">+</button></div>';
      row.querySelector("b").textContent = p.descripcion || p.tipo;
      row.querySelector("span").textContent = fmt(p.precio) + " por boleto" + (Number(p.cargo) > 0 ? " + " + fmt(p.cargo) + " de cargo por servicio" : "") +
        (p.dias ? " · solo " + p.dias.map(function (d) { return DIAS[d]; }).join(" y ") : "");
      row.querySelector(".menos").addEventListener("click", function () { cant[p.tipo] = Math.max(0, cant[p.tipo] - 1); pintar(); });
      row.querySelector(".mas").addEventListener("click", function () { if (piezas() < MAX && vale(p)) { cant[p.tipo]++; pintar(); } });
      tk.appendChild(row);
    });
    var fecha = $("fecha");
    if (fecha) {
      if (ev.pide_fecha) {
        var h = hoyLeon();
        fecha.min = iso(ev.desde && ev.desde > iso(h) ? new Date(ev.desde + "T12:00:00") : h);
        if (ev.hasta) fecha.max = ev.hasta;
        var hint = fecha.closest("label").querySelector(".hint");
        if (hint) hint.textContent = ev.horario + ". Tu boleto es válido solo ese día.";
        // Propone el siguiente día con visita (si hoy ya cerró, desde mañana)
        for (var i = h.getHours() >= 17 ? 1 : 0; i < 14; i++) {
          var d = new Date(h); d.setDate(h.getDate() + i);
          var dow = d.getDay() === 0 ? 7 : d.getDay();
          if (!ev.dias || ev.dias.indexOf(dow) >= 0) { fecha.value = iso(d); break; }
        }
        fecha.addEventListener("change", function () {
          var d = diaElegido();
          if (d && ev.dias && ev.dias.indexOf(d) < 0) falla("Ese día no hay visitas. Horario: " + ev.horario + ".", fecha);
          pintar();
        });
      } else {
        fecha.closest("label").hidden = true;
      }
    }
    cant[precios[0].tipo] = 1;
    pintar();
  }

  fetch(SUPABASE_URL + "/rest/v1/rpc/boletera_evento_publico", { method: "POST", headers: cabeza(), body: JSON.stringify({ p_evento: EVENTO }) })
    .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
    .then(function (d) { ev = d; precios = (d && d.precios) || []; armar(); })
    .catch(function () { tk.innerHTML = '<p class="est">No pudimos cargar los precios. Recarga la página o escríbenos al <a href="https://wa.me/524772858643">477 285 8643</a>.</p>'; });

  function falla(msg, campo) {
    err.textContent = msg; err.hidden = false;
    if (campo) { campo.setAttribute("aria-invalid", "true"); campo.focus(); }
  }
  form.addEventListener("input", function (e) { if (e.target.removeAttribute) e.target.removeAttribute("aria-invalid"); err.hidden = true; });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!ev || !ev.venta_abierta) return;
    err.hidden = true;
    var nombre = $("nombre").value.trim();
    var tel = $("telefono").value.replace(/\D/g, "").slice(-10);
    var correo = $("correo").value.trim();
    var fecha = ev.pide_fecha && $("fecha") ? $("fecha").value : null;
    if (!piezas()) return falla("Elige al menos un boleto.");
    if (ev.pide_fecha && !fecha) return falla("Elige el día de tu visita.", $("fecha"));
    if (fecha && ev.dias && ev.dias.indexOf(isodow(fecha)) < 0) return falla("Ese día no hay visitas. Horario: " + ev.horario + ".", $("fecha"));
    if (nombre.length < 2) return falla("Escribe tu nombre.", $("nombre"));
    if (tel.length !== 10) return falla("Escribe tu WhatsApp a 10 dígitos.", $("telefono"));
    if (correo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) return falla("Revisa tu correo.", $("correo"));

    var items = precios.filter(function (p) { return cant[p.tipo] > 0; }).map(function (p) { return { tipo: p.tipo, cantidad: cant[p.tipo] }; });
    var total = subtotal() + cargo();
    btn.disabled = true; btn.textContent = "Abriendo pago seguro…";
    fetch(SUPABASE_URL + "/functions/v1/boletera-pago", {
      method: "POST", headers: cabeza(),
      body: JSON.stringify({ accion: "crear", evento: EVENTO, nombre: nombre, telefono: tel, correo: correo || null, fecha: fecha, items: items, sitio: $("sitio").value }),
    })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.url) throw new Error(j.error || "No se pudo abrir el pago."); return j; }); })
      .then(function (j) {
        try { if (window.gtag) window.gtag("event", "begin_checkout", { value: total, currency: "MXN", items: [{ item_name: ev.nombre }] }); } catch (x) { /* medición opcional */ }
        location.href = j.url;
      })
      .catch(function (x) { falla((x && x.message) || "No se pudo abrir el pago. Intenta de nuevo."); pintar(); });
  });
})();
