// ui.js
// Utilidades de interfaz compartidas por los pasos del wizard.

import { preferirMenosMovimiento, abrirModal, cerrarModal } from "./animaciones.51980973b5ef.js";

export { preferirMenosMovimiento };

// Crea elementos de forma segura: los textos siempre se insertan como texto,
// nunca como HTML (los nombres y gastos los escribe el usuario).
//   h('p', { class: 'text-sm', 'aria-live': 'polite' }, 'Hola ', h('strong', {}, nombre))
export function h(tag, atributos = {}, ...hijos) {
  const elemento = document.createElement(tag);

  Object.entries(atributos || {}).forEach(([clave, valor]) => {
    if (valor === null || valor === undefined || valor === false) return;
    if (clave === 'class') {
      elemento.className = valor;
    } else if (clave === 'dataset') {
      Object.assign(elemento.dataset, valor);
    } else if (clave.startsWith('on') && typeof valor === 'function') {
      elemento.addEventListener(clave.slice(2).toLowerCase(), valor);
    } else if (valor === true) {
      elemento.setAttribute(clave, '');
    } else {
      elemento.setAttribute(clave, String(valor));
    }
  });

  hijos.flat().forEach((hijo) => {
    if (hijo === null || hijo === undefined || hijo === false) return;
    elemento.append(hijo instanceof Node ? hijo : String(hijo));
  });

  return elemento;
}

// Íconos SVG fijos (no contienen datos del usuario).
const ICONOS = {
  chevron: '<path d="M6 8l4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  check: '<path d="M5 10.5l3.2 3.2L15 7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  guion: '<path d="M5.5 10h9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  cerrar: '<path d="M6 6l8 8M14 6l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  personas: '<circle cx="7.5" cy="7" r="2.5" stroke="currentColor" stroke-width="1.5"/><circle cx="13.5" cy="8" r="2" stroke="currentColor" stroke-width="1.5"/><path d="M3 16c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4M12 12.6c.5-.4 1-.6 1.5-.6 2 0 3.5 1.2 3.5 3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'
};

export function icono(nombre, clase = 'h-4 w-4') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', clase);
  svg.innerHTML = ICONOS[nombre] || '';
  return svg;
}

// --- Foco en campos de texto ------------------------------------------------
// En pantallas táctiles, poner el foco en un campo abre el teclado. Por eso, al
// tocar un botón nunca se salta a un campo: solo se mueve el foco si el teclado
// ya estaba abierto (por ejemplo, al pasar de "¿Qué se pagó?" a "Monto") o si
// se usa mouse.
function esCampoDeTexto(elemento) {
  if (!(elemento instanceof HTMLElement)) return false;
  if (elemento.isContentEditable || elemento.tagName === 'TEXTAREA') return true;
  return elemento.tagName === 'INPUT' && !['button', 'checkbox', 'radio', 'submit', 'reset'].includes(elemento.type);
}

export function enfocarCampo(campo, { seleccionar = false, ...opciones } = {}) {
  if (!campo) return;
  const tactil = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  if (tactil && !esCampoDeTexto(document.activeElement)) return;
  campo.focus(opciones);
  if (seleccionar) campo.select?.();
}

// --- Errores en formularios -------------------------------------------------
export function marcarCampo(elemento, conError) {
  if (!elemento) return;
  elemento.classList.toggle('cc-campo-error', Boolean(conError));
  if (conError) {
    elemento.setAttribute('aria-invalid', 'true');
  } else {
    elemento.removeAttribute('aria-invalid');
  }
}

export function mostrarMensaje(elemento, texto) {
  if (!elemento) return;
  elemento.textContent = texto;
  elemento.classList.toggle('cc-mensaje-visible', Boolean(texto));
}

// --- Barra de acciones pegada abajo (pasos 3 y 4) ---------------------------
// La barra es `position: sticky` (ver .cc-barra-acciones). Esto solo decide si
// "flota" (translúcida, con sombra) o si ya descansa al final de la tarjeta.
// `sensor` es un elemento vacío justo antes de la barra: marca dónde quedaría.
// Si `puedeFlotar()` es false (por ejemplo, mientras se escribe en un campo),
// la barra se queda quieta en su lugar para no ocupar espacio sobre el teclado.
// Devuelve una función para pedir una revisión (se agrupa por cuadro).
export function barraFlotante(barra, sensor, { puedeFlotar = () => true } = {}) {
  let pendiente = false;
  const revisar = () => {
    const visible = barra.getClientRects().length > 0;
    const quieta = visible && !puedeFlotar();
    const posicionNatural = sensor.getBoundingClientRect().top + barra.offsetHeight;
    barra.classList.toggle('cc-barra-quieta', quieta);
    barra.classList.toggle('cc-barra-flotando', visible && !quieta && posicionNatural > window.innerHeight + 1);
  };
  const programar = () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      pendiente = false;
      revisar();
    });
  };
  window.addEventListener('scroll', programar, { passive: true });
  window.addEventListener('resize', programar);
  // La tarjeta cambia de alto al abrir filas, animar, etc.
  if (window.ResizeObserver && barra.parentElement) new ResizeObserver(programar).observe(barra.parentElement);
  return programar;
}

// --- Aviso inferior (toast), con acción opcional "Deshacer" ----------------
let temporizadorAviso = null;

export function mostrarAviso(texto, { accion = null, duracion = 2600 } = {}) {
  const aviso = document.getElementById('cc-aviso');
  const textoEl = document.getElementById('cc-aviso-texto');
  const boton = document.getElementById('cc-aviso-accion');
  if (!aviso || !textoEl || !boton) return;

  window.clearTimeout(temporizadorAviso);
  textoEl.textContent = texto;

  if (accion) {
    boton.textContent = accion.texto;
    boton.onclick = () => {
      ocultarAviso();
      accion.alHacer();
    };
    boton.classList.remove('hidden');
  } else {
    boton.onclick = null;
    boton.classList.add('hidden');
  }

  aviso.classList.remove('hidden');
  requestAnimationFrame(() => aviso.classList.add('cc-aviso-visible'));
  temporizadorAviso = window.setTimeout(ocultarAviso, accion ? Math.max(duracion, 5000) : duracion);
}

export function ocultarAviso() {
  const aviso = document.getElementById('cc-aviso');
  if (!aviso) return;
  aviso.classList.remove('cc-aviso-visible');
  window.clearTimeout(temporizadorAviso);
  temporizadorAviso = window.setTimeout(() => aviso.classList.add('hidden'), 200);
}

// --- Diálogo de confirmación ------------------------------------------------
// Devuelve una promesa con true (confirmó) o false (canceló, Esc o clic fuera).
export function confirmar({ titulo, mensaje, textoConfirmar = 'Confirmar', peligro = false }) {
  const modal = document.getElementById('cc-confirmar');
  const tituloEl = document.getElementById('cc-confirmar-titulo');
  const mensajeEl = document.getElementById('cc-confirmar-mensaje');
  const aceptar = document.getElementById('cc-confirmar-aceptar');
  const cancelar = document.getElementById('cc-confirmar-cancelar');
  if (!modal) return Promise.resolve(window.confirm(mensaje));

  const focoPrevio = document.activeElement;
  tituloEl.textContent = titulo;
  mensajeEl.textContent = mensaje;
  aceptar.textContent = textoConfirmar;
  aceptar.classList.toggle('cc-boton-peligro', peligro);
  aceptar.classList.add('cc-boton-primario');

  return new Promise((resolver) => {
    const cerrar = (resultado) => {
      cerrarModal(modal, modal.firstElementChild);
      aceptar.onclick = null;
      cancelar.onclick = null;
      modal.onclick = null;
      document.removeEventListener('keydown', alTeclear, true);
      if (esCampoDeTexto(focoPrevio)) enfocarCampo(focoPrevio, { preventScroll: true });
      else if (focoPrevio instanceof HTMLElement) focoPrevio.focus({ preventScroll: true });
      resolver(resultado);
    };
    const alTeclear = (evento) => {
      if (evento.key === 'Escape') {
        evento.preventDefault();
        evento.stopPropagation();
        cerrar(false);
      }
    };

    aceptar.onclick = () => cerrar(true);
    cancelar.onclick = () => cerrar(false);
    modal.onclick = (evento) => {
      if (evento.target === modal) cerrar(false);
    };
    document.addEventListener('keydown', alTeclear, true);

    // Atrás del navegador lo cancela (ver cancelarModalAbierto en animaciones.js).
    abrirModal(modal, modal.firstElementChild, { alCancelar: () => cerrar(false) });
    // Si borra algo, el foco parte en Cancelar: Enter no borra por accidente.
    (peligro ? cancelar : aceptar).focus();
  });
}

// --- Chips seleccionables ---------------------------------------------------
// Un mismo componente para "¿Quién pagó?" (uno) y "¿Entre quiénes?" (varios).
export function chip({ texto, seleccionado = false, extra = null, tipo = 'multiple', alTocar }) {
  const boton = h(
    'button',
    {
      type: 'button',
      class: 'cc-chip',
      role: tipo === 'unico' ? 'radio' : null,
      'aria-checked': tipo === 'unico' ? String(seleccionado) : null,
      'aria-pressed': tipo === 'unico' ? null : String(seleccionado),
      dataset: { nombre: texto },
      onClick: alTocar
    },
    texto,
    extra ? h('span', { class: 'cc-chip-extra' }, extra) : null
  );
  return boton;
}

export function desplazarHasta(elemento, margen = 16) {
  if (!elemento) return;
  const arriba = elemento.getBoundingClientRect().top + window.scrollY - margen;
  window.scrollTo({ top: Math.max(arriba, 0), behavior: preferirMenosMovimiento() ? 'auto' : 'smooth' });
}

