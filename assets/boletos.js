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
  var ev = null, precios = [], cant = {}, irADia = null, cierres = [];
  var CORTE = Number(form.getAttribute("data-corte")) || 17;   // desde esta hora ya no se vende para hoy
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
      row.querySelector(".mas").disabled = n >= MAX || (!vale(p) && !irADia);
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

  // Botones con los próximos días abiertos (en lugar del calendario, que deja escoger días cerrados)
  var MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  var CORTO = ["", "lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
  var VISIBLES = 6, MAX_FECHAS = 24;
  function selectorDias(fecha, h) {
    if (!document.getElementById("dias-css")) {
      var css = document.createElement("style");
      css.id = "dias-css";
      css.textContent =
        ".dias-box{display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:600;margin-bottom:16px}" +
        ".dias{display:grid;grid-template-columns:repeat(var(--cols,3),1fr);gap:8px}" +
        ".dia{font:inherit;display:flex;flex-direction:column;align-items:center;gap:1px;padding:9px 6px;border:1.5px solid var(--ink);border-radius:12px;background:#fff;color:var(--ink);cursor:pointer;" +
        "transition:background-color .16s ease-out,color .16s ease-out,transform .12s ease-out}" +
        ".dia small{font-size:12px;font-weight:500;text-transform:uppercase;letter-spacing:.06em;opacity:.75}" +
        ".dia b{font-size:20px;line-height:1.1;font-variant-numeric:tabular-nums}" +
        ".dia:active{transform:scale(.96)}" +
        ".dia:focus-visible{outline:none;box-shadow:0 0 0 3px #F6C65B}" +
        ".dia[aria-pressed=true]{background:var(--ink);color:var(--paper)}" +
        "@media (hover:hover){.dia:hover:not([aria-pressed=true]){background:var(--band,#f3efe6)}}" +
        ".dias-mas{align-self:flex-start;font:inherit;font-size:13.5px;font-weight:600;background:none;border:0;padding:4px 0;text-decoration:underline;cursor:pointer;color:var(--ink)}" +
        "@media (prefers-reduced-motion:reduce){.dia{transition:none}}";
      document.head.appendChild(css);
    }
    var label = fecha.closest("label");
    var hint = label.querySelector(".hint");
    var box = document.createElement("div");
    box.className = label.className + " dias-box";
    var tit = document.createElement("span");
    tit.id = "dias-tit";
    tit.textContent = "Día de tu visita";
    var lista = document.createElement("div");
    lista.className = "dias";
    lista.setAttribute("role", "group");
    lista.setAttribute("aria-labelledby", "dias-tit");
    lista.style.setProperty("--cols", Math.min(ev.dias.length, 4));

    // Próximos días abiertos (si hoy ya cerró, desde mañana), dentro de desde/hasta
    var fechas = [];
    for (var i = h.getHours() >= CORTE ? 1 : 0; i < 120 && fechas.length < MAX_FECHAS; i++) {
      var d = new Date(h); d.setDate(h.getDate() + i);
      var f = iso(d);
      if (ev.desde && f < ev.desde) continue;
      if (ev.hasta && f > ev.hasta) break;
      if (cerrado(f)) continue;   // días de cierre (boletera_cierres)
      var dow = d.getDay() === 0 ? 7 : d.getDay();
      if (ev.dias.indexOf(dow) >= 0) fechas.push({ f: f, d: d, dow: dow, i: i });
    }

    var botones = fechas.map(function (x, n) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "dia";
      b.hidden = n >= VISIBLES;
      var arriba = x.i === 0 ? "hoy" : x.i === 1 ? "mañana" : CORTO[x.dow];
      b.innerHTML = "<small></small><b></b><small></small>";
      b.children[0].textContent = arriba;
      b.children[1].textContent = x.d.getDate();
      b.children[2].textContent = MESES[x.d.getMonth()];
      b.setAttribute("aria-label", DIAS[x.dow] + " " + x.d.getDate() + " de " + MESES[x.d.getMonth()]);
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () { elegir(x.f); err.hidden = true; });
      lista.appendChild(b);
      return b;
    });
    function elegir(f) {
      fecha.value = f;
      botones.forEach(function (b, n) { b.setAttribute("aria-pressed", String(fechas[n].f === f)); });
      pintar();
    }

    fecha.type = "hidden";
    box.appendChild(tit);
    if (!fechas.length) {
      var nada = document.createElement("p");
      nada.className = "est";
      nada.textContent = "Por ahora no hay fechas disponibles. Escríbenos por WhatsApp.";
      box.appendChild(nada);
    }
    box.appendChild(lista);
    if (fechas.length > VISIBLES) {
      var mas = document.createElement("button");
      mas.type = "button";
      mas.className = "dias-mas";
      mas.textContent = "Ver más fechas";
      mas.addEventListener("click", function () { botones.forEach(function (b) { b.hidden = false; }); mas.remove(); });
      box.appendChild(mas);
    }
    box.appendChild(fecha);
    if (hint) box.appendChild(hint);
    label.remove();
    tk.parentNode.insertBefore(box, tk);   // primero el día, luego los boletos
    // Si el boleto no aplica al día marcado, brinca al siguiente día en que sí aplica
    irADia = function (diasValidos) {
      var actual = fecha.value || "";
      var sig = fechas.filter(function (x) { return x.f >= actual && diasValidos.indexOf(x.dow) >= 0; })[0] ||
                fechas.filter(function (x) { return diasValidos.indexOf(x.dow) >= 0; })[0];
      if (!sig) return;
      var n = fechas.indexOf(sig);
      if (botones[n].hidden) botones.forEach(function (b) { b.hidden = false; });
      elegir(sig.f);
    };
    if (fechas.length) elegir(fechas[0].f);
  }

  function cerrado(f) { return cierres.some(function (c) { return f >= c.desde && f <= c.hasta; }); }

  // "solo viernes, sábado y domingo"
  function soloDias(d) {
    if (!d || !d.length || d.length >= 7) return "";
    var n = d.map(function (x) { return DIAS[x]; });
    return " · solo " + (n.length > 1 ? n.slice(0, -1).join(", ") + " y " + n[n.length - 1] : n[0]);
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
        soloDias(ev.pide_fecha ? p.dias : (p.dias || ev.dias));   // con selector de día no hace falta repetirlo
      row.querySelector(".menos").addEventListener("click", function () { cant[p.tipo] = Math.max(0, cant[p.tipo] - 1); pintar(); });
      row.querySelector(".mas").addEventListener("click", function () {
        if (!vale(p) && irADia) irADia(p.dias);   // p. ej. buffet con viernes marcado: pasa al sábado
        if (piezas() < MAX && vale(p)) { cant[p.tipo]++; pintar(); }
      });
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
        if (ev.dias && ev.dias.length) {
          // Se compra cualquier día de la semana, pero solo se puede ELEGIR un día abierto
          selectorDias(fecha, h);
        } else {
          // Sin días fijos: propone hoy (o mañana si ya es tarde)
          var d = new Date(h); if (h.getHours() >= CORTE) d.setDate(h.getDate() + 1);
          fecha.value = iso(d);
          fecha.addEventListener("change", pintar);
        }
      } else {
        fecha.closest("label").hidden = true;
      }
    }
    cant[precios[0].tipo] = 1;
    pintar();
  }

  // Días de cierre: si no cargan, la base de todos modos rechaza esas fechas al pagar
  var pideCierres = fetch(SUPABASE_URL + "/rest/v1/boletera_cierres?select=desde,hasta&evento=eq." + encodeURIComponent(EVENTO), { headers: cabeza() })
    .then(function (r) { return r.ok ? r.json() : []; })
    .then(function (d) { cierres = Array.isArray(d) ? d : []; })
    .catch(function () { cierres = []; });
  fetch(SUPABASE_URL + "/rest/v1/rpc/boletera_evento_publico", { method: "POST", headers: cabeza(), body: JSON.stringify({ p_evento: EVENTO }) })
    .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
    .then(function (d) { return pideCierres.then(function () { return d; }); })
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
    if (fecha && cerrado(fecha)) return falla("Ese día " + ev.nombre + " está cerrada. Elige otra fecha.", $("fecha"));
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
