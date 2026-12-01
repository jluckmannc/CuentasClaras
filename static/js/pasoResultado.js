// pasoResultado.js
// Paso 4: quién le paga a quién, agrupado por quien tiene que pagar.
// Cada transferencia se puede marcar como hecha (queda guardado en este
// dispositivo) y el resumen se comparte como PDF, imagen o texto.
import { participantsList, gastosList, topesReparto, cubrenReparto, formaCubrir, wizardDemoActive, copiaDatos } from './stateManager.js';
import { totalDe, cuposDe, propinaDe } from './calculos.js';
import { formatearPesos } from './format.js';
import { h, icono, mostrarAviso, confirmar, barraFlotante } from './ui.js';
import { pedirResultado, pedirPdf } from './apiService.js';
import { guardarResultado, marcarHecha, borrarGuardado, claveTransferencia } from './guardado.js';
import { crearImagen } from './imagenResultado.js';
import { detenerAutoguardado } from './autoguardado.js';
import { transicionar, entrarEnCascada, latir, girarFlecha } from './animaciones.js';

let el = {};
const estado = {
  resultado: null,
  hechas: new Set(),
  pdf: null,      // Promise<File>: se pide apenas llega el resultado
  imagen: null,   // Promise<File>: se rehace al marcar transferencias
  consulta: 0,
  completo: false, // para celebrar solo cuando se pasa a "Todo pagado"
  contenidoCopiar: null
};

// Payload de POST /procesar-gastos/ y /exportar-pdf/ (ver applications/balances/validators.py):
// - expenses: el monto va con la propina ya sumada; `tip` dice cuánto es propina (solo para el PDF);
// - people: cuántas personas cubre cada uno (en el orden del grupo);
// - caps: "paga como máximo" del paso 3;
// - covered_by: quiénes cubren lo que no paga cada persona con máximo (solo si se eligió);
// - cover_split: "proportional" si eso se reparte según la parte de cada uno (si no, partes iguales).
export function construirPayload() {
  const caps = Object.fromEntries(
    Object.entries(topesReparto).filter(([, monto]) => monto !== null && monto !== undefined)
  );
  const coveredBy = Object.fromEntries(
    Object.entries(cubrenReparto).filter(([nombre, quienes]) => nombre in caps && quienes.length)
  );
  return {
    expenses: gastosList.map((gasto) => ({ ...gasto, expense_amount: totalDe(gasto), tip: propinaDe(gasto) })),
    people: participantsList.map((p) => ({ name: p.nombre, headcount: cuposDe(p) })),
    caps,
    covered_by: coveredBy,
    cover_split: Object.fromEntries(
      Object.keys(formaCubrir).filter((nombre) => nombre in caps).map((nombre) => [nombre, 'proportional'])
    )
  };
}

// --- Compartir --------------------------------------------------------------------
const esTactil = () => window.matchMedia?.('(pointer: coarse)')?.matches ?? false;

// En el celular se abre el menú de compartir (WhatsApp, correo, etc.). En el
// computador se descarga el archivo: el menú de compartir de escritorio confunde.
function puedeCompartir(tipo, nombre) {
  if (!esTactil() || !navigator.canShare) return false;
  try {
    return navigator.canShare({ files: [new File([''], nombre, { type: tipo })] });
  } catch {
    return false;
  }
}

function descargar(archivo, mensaje) {
  const url = URL.createObjectURL(archivo);
  const enlace = h('a', { href: url, download: archivo.name, class: 'hidden' });
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  mostrarAviso(mensaje);
}

async function compartirODescargar(archivo, { compartir, mensajeDescarga }) {
  if (compartir) {
    try {
      await navigator.share({ files: [archivo], title: 'Resumen de pagos' });
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return; // la persona cerró el menú
    }
  }
  descargar(archivo, mensajeDescarga);
}

// Deja el botón ocupado mientras se prepara el archivo. El indicador solo
// aparece si demora (normalmente el archivo ya está listo y no parpadea nada),
// y el botón mantiene su ancho.
async function conBotonOcupado(boton, tarea) {
  if (boton.getAttribute('aria-busy') === 'true') return;
  const contenido = [...boton.childNodes];
  boton.setAttribute('aria-busy', 'true');
  const compacto = boton.classList.contains('cc-boton-icono');
  const espera = window.setTimeout(() => {
    boton.style.minWidth = `${boton.getBoundingClientRect().width}px`;
    boton.disabled = true;
    boton.replaceChildren(
      h('span', { class: `cc-girando ${compacto ? 'my-0.5' : ''}`, 'aria-hidden': 'true' }),
      compacto ? h('span', {}, 'Un momento') : h('span', { class: 'ml-2' }, 'Preparando…')
    );
  }, 150);
  try {
    await tarea();
  } catch (error) {
    mostrarAviso(error?.message || 'No pudimos preparar el archivo. Inténtalo de nuevo.');
  } finally {
    window.clearTimeout(espera);
    boton.replaceChildren(...contenido);
    boton.disabled = false;
    boton.style.minWidth = '';
    boton.removeAttribute('aria-busy');
  }
}

function obtenerPdf() {
  if (!estado.pdf) estado.pdf = pedirPdf(construirPayload());
  return estado.pdf.catch((error) => {
    estado.pdf = null;
    throw error;
  });
}

function prepararImagen() {
  if (!estado.resultado) return;
  estado.imagen = crearImagen({
    transferencias: estado.resultado.transferencias,
    hechas: new Set(estado.hechas),
    claveDe: claveTransferencia,
    notas: estado.resultado.notas,
    total: estado.resultado.total
  });
  estado.imagen.catch(() => {});
}

function compartirPdf({ forzarDescarga = false } = {}) {
  const boton = forzarDescarga ? el.descargar : el.pdf;
  conBotonOcupado(boton, async () => {
    const archivo = await obtenerPdf();
    await compartirODescargar(archivo, {
      compartir: !forzarDescarga && puedeCompartir('application/pdf', archivo.name),
      mensajeDescarga: 'Listo, se descargó el PDF.'
    });
  });
}

function compartirImagen() {
  conBotonOcupado(el.imagen, async () => {
    if (!estado.imagen) prepararImagen();
    const archivo = await estado.imagen;
    await compartirODescargar(archivo, {
      compartir: puedeCompartir('image/png', archivo.name),
      mensajeDescarga: 'Listo, se descargó la imagen.'
    });
  });
}

// Texto con formato de WhatsApp (*negrita*, _cursiva_).
function textoParaCompartir() {
  const { transferencias, notas, total } = estado.resultado;
  const lineas = ['*Resumen de pagos* (Cuentas Claras)', ''];
  if (!transferencias.length) {
    lineas.push('Nadie le debe a nadie: cada uno pagó justo lo suyo.');
  }
  agruparPorDeudor(transferencias).forEach(([deudor, pagos]) => {
    pagos.forEach((t) => {
      const marca = estado.hechas.has(claveTransferencia(t)) ? '✅ ' : '';
      lineas.push(`${marca}*${deudor}* le transfiere ${formatearPesos(t.monto)} a ${t.acreedor}`);
    });
  });
  lineas.push('', `Total: ${formatearPesos(total)}`);
  notas.forEach((nota) => lineas.push(`_${nota}_`));
  return lineas.join('\n');
}

async function copiarTexto() {
  const texto = textoParaCompartir();
  let copiado = false;
  try {
    await navigator.clipboard.writeText(texto);
    copiado = true;
  } catch {
    // Navegadores sin acceso al portapapeles (o http): se usa un campo temporal.
    const campo = h('textarea', { class: 'fixed -left-[9999px] top-0', readonly: true });
    campo.value = texto;
    document.body.append(campo);
    campo.select();
    copiado = document.execCommand('copy');
    campo.remove();
  }
  mostrarAviso(copiado ? 'Copiado. Pégalo en el grupo de WhatsApp.' : 'No se pudo copiar el texto.');
  if (copiado) confirmarCopiado();
}

let temporizadorCopiado = null;
function confirmarCopiado() {
  if (!estado.contenidoCopiar) estado.contenidoCopiar = [...el.copiar.childNodes];
  window.clearTimeout(temporizadorCopiado);
  el.copiar.replaceChildren(icono('check', 'h-5 w-5'), h('span', {}, 'Copiado'));
  latir(el.copiar.firstChild);
  temporizadorCopiado = window.setTimeout(() => {
    el.copiar.replaceChildren(...estado.contenidoCopiar);
    estado.contenidoCopiar = null;
  }, 1800);
}

// La barra de compartir "flota" mientras está pegada abajo de la pantalla
// (ver barraFlotante en ui.js). Se asigna en initPasoResultado.
let programarRevisionBarra = () => {};

// --- Render -------------------------------------------------------------------------
function agruparPorDeudor(transferencias) {
  const grupos = new Map();
  transferencias.forEach((t) => {
    if (!grupos.has(t.deudor)) grupos.set(t.deudor, []);
    grupos.get(t.deudor).push(t);
  });
  return [...grupos.entries()];
}

function mostrar(elemento, visible) {
  elemento.classList.toggle('hidden', !visible);
}

function botonTransferencia(t) {
  const hecha = estado.hechas.has(claveTransferencia(t));
  return h(
    'button',
    {
      type: 'button',
      class: 'cc-transferencia',
      'aria-pressed': String(hecha),
      'aria-label': `${t.deudor} le transfiere ${formatearPesos(t.monto)} a ${t.acreedor}. Marcar como hecha`,
      dataset: { clave: claveTransferencia(t) },
      onClick: () => alternar(t)
    },
    h('span', { class: 'cc-transferencia-marca' }, icono('check', 'h-3.5 w-3.5')),
    h('span', { class: 'min-w-0 flex-1 text-sm text-neutral-mid' },
      h('span', { class: 'cc-tachado' }, 'le transfiere a ', h('span', { class: 'font-medium text-primary-dark' }, t.acreedor))),
    h('span', { class: 'shrink-0 text-base font-semibold tabular-nums text-primary-dark' },
      h('span', { class: 'cc-tachado' }, formatearPesos(t.monto)))
  );
}

function renderLista() {
  const grupos = agruparPorDeudor(estado.resultado.transferencias);
  el.lista.replaceChildren(
    ...grupos.map(([deudor, pagos]) =>
      h(
        'li',
        { class: 'px-5 py-3 sm:px-8', dataset: { deudor } },
        h('p', { class: 'cc-deudor' }, deudor),
        h('ul', { class: 'mt-1' }, ...pagos.map((t) => h('li', {}, botonTransferencia(t))))
      )
    )
  );
  actualizarMarcas();
}

// Avance y nombres de quienes ya pagaron todo, sin rehacer la lista (así no se
// pierde el foco). Al completar todo, la barra se llena y aparece "Todo pagado".
function actualizarMarcas({ celebrar = false } = {}) {
  const { transferencias } = estado.resultado;
  const pendientes = transferencias.filter((t) => !estado.hechas.has(claveTransferencia(t)));
  const hechas = transferencias.length - pendientes.length;

  el.lista.querySelectorAll('[data-deudor]').forEach((fila) => {
    const botones = [...fila.querySelectorAll('.cc-transferencia')];
    const todas = botones.every((b) => b.getAttribute('aria-pressed') === 'true');
    fila.querySelector('.cc-deudor').classList.toggle('cc-deudor-listo', todas);
  });

  if (!transferencias.length) {
    mostrar(el.progreso, false);
    return;
  }
  mostrar(el.progreso, true);
  const completo = pendientes.length === 0;
  el.progreso.classList.toggle('cc-progreso-completo', completo);
  el.progresoBarra.style.width = `${(hechas / transferencias.length) * 100}%`;

  if (completo) {
    el.progresoTexto.replaceChildren(h('span', { class: 'cc-insignia' }, icono('check', 'h-3 w-3')), 'Todo pagado');
    el.progresoCuenta.textContent = '';
  } else {
    el.progresoTexto.textContent = `${hechas} de ${transferencias.length} hechas`;
    el.progresoCuenta.textContent = `Faltan ${formatearPesos(pendientes.reduce((suma, t) => suma + t.monto, 0))}`;
  }
  el.subtitulo.textContent = completo
    ? 'Todas las transferencias están hechas. ¡Cuentas claras!'
    : 'Toca cada transferencia cuando esté hecha.';

  if (completo && !estado.completo && celebrar) latir(el.progresoTexto.querySelector('.cc-insignia'), { escala: 1.3 });
  estado.completo = completo;
}

function alternar(t) {
  const clave = claveTransferencia(t);
  const hecha = !estado.hechas.has(clave);
  if (hecha) estado.hechas.add(clave);
  else estado.hechas.delete(clave);
  marcarHecha(wizardDemoActive, clave, hecha);

  const boton = [...el.lista.querySelectorAll('.cc-transferencia')].find((b) => b.dataset.clave === clave);
  boton?.setAttribute('aria-pressed', String(hecha));
  if (hecha) latir(boton?.querySelector('.cc-transferencia-marca'));
  actualizarMarcas({ celebrar: true });
  prepararImagen();
}

function render() {
  transicionar(el.tarjeta, [], dibujarResultado).then(programarRevisionBarra);
  entrarEnCascada([
    el.progreso,
    ...el.lista.querySelectorAll(':scope > li'),
    el.vacio,
    el.notas,
    el.totalFila,
    el.detalleBloque,
    el.acciones
  ]);
}

// --- Detalle por persona (desplegable) -------------------------------------------
// Para quien quiera revisar la cuenta: su parte − lo que pagó = lo que paga o recibe.
function filaPersona(p) {
  const extras = [];
  if (p.cupos > 1) extras.push(`paga por ${p.cupos}`);
  if (p.tope !== null && p.tope !== undefined && p.cuota < p.cuota_base) {
    extras.push(p.cuota === 0 ? 'no paga' : `máximo ${formatearPesos(p.cuota)}`);
  }
  let resultado = 'Al día';
  let clase = 'text-neutral-mid';
  if (p.balance > 0) {
    resultado = `Recibe ${formatearPesos(p.balance)}`;
    clase = 'text-primary';
  } else if (p.balance < 0) {
    resultado = `Paga ${formatearPesos(-p.balance)}`;
    clase = 'text-primary-dark';
  }

  return h(
    'li',
    { class: 'px-4 py-2.5' },
    h('div', { class: 'flex items-baseline justify-between gap-3' },
      h('p', { class: 'min-w-0 truncate text-sm font-medium text-primary-dark' },
        p.nombre,
        extras.length ? h('span', { class: 'ml-1.5 text-[11px] font-normal text-neutral-mid' }, extras.join(' · ')) : null),
      h('p', { class: `shrink-0 text-sm font-semibold tabular-nums ${clase}` }, resultado)),
    h('p', { class: 'mt-0.5 text-xs tabular-nums text-neutral-mid' },
      `Su parte ${formatearPesos(p.cuota)} · pagó ${formatearPesos(p.pagado)}`)
  );
}

function renderDetalle() {
  const personas = estado.resultado.personas.filter((p) => p.cuota_base > 0 || p.pagado > 0);
  el.detalle.replaceChildren(...personas.map(filaPersona));
  mostrar(el.detalleBloque, personas.length > 0);
}

function alternarDetalle() {
  const abrir = el.detalle.classList.contains('hidden');
  transicionar(el.tarjeta, [], () => {
    mostrar(el.detalle, abrir);
    el.detalleBoton.setAttribute('aria-expanded', String(abrir));
    el.detalleTexto.textContent = abrir ? 'Ocultar cuánto pagó cada uno' : 'Ver cuánto pagó cada uno';
    el.detalleBoton.querySelector('svg')?.classList.toggle('rotate-180', abrir);
  }).then(programarRevisionBarra);
  girarFlecha(el.detalleBloque, abrir);
}

function dibujarResultado() {
  const { transferencias, notas, total } = estado.resultado;
  const hayTransferencias = transferencias.length > 0;

  mostrar(el.cargando, false);
  mostrar(el.error, false);
  mostrar(el.lista, hayTransferencias);
  mostrar(el.vacio, !hayTransferencias);
  if (hayTransferencias) renderLista();
  else actualizarMarcas();
  if (!hayTransferencias) el.subtitulo.textContent = 'Listo, este es el resumen.';

  el.notas.replaceChildren(...notas.map((nota) => h('p', {}, nota)));
  mostrar(el.notas, notas.length > 0);

  el.total.textContent = formatearPesos(total);
  mostrar(el.totalFila, true);
  renderDetalle();

  const compartePdf = puedeCompartir('application/pdf', 'resumen.pdf');
  el.pdf.textContent = compartePdf ? 'Compartir PDF' : 'Descargar PDF';
  mostrar(el.descargar, compartePdf);
  const textoImagen = puedeCompartir('image/png', 'resumen.png') ? 'Compartir imagen' : 'Guardar imagen';
  el.imagen.setAttribute('aria-label', textoImagen);
  el.imagen.title = textoImagen;
  mostrar(el.acciones, true);
  programarRevisionBarra();
}

function mostrarError(mensaje) {
  transicionar(el.tarjeta, [], () => {
    mostrar(el.cargando, false);
    el.errorTexto.textContent = mensaje;
    mostrar(el.error, true);
  });
  entrarEnCascada(el.error);
}

function reiniciarVista() {
  [el.lista, el.vacio, el.notas, el.totalFila, el.detalleBloque, el.acciones, el.error, el.progreso].forEach((e) => mostrar(e, false));
  el.progresoBarra.style.width = '0%';
  estado.completo = false;
  el.subtitulo.textContent = 'Toca cada transferencia cuando esté hecha.';
  mostrar(el.cargando, true);
}

// --- API del paso -----------------------------------------------------------------
export function initPasoResultado({ alVolver }) {
  el = {
    seccion: document.getElementById('step-resultados'),
    tarjeta: document.getElementById('res-tarjeta'),
    volver: document.getElementById('res-volver'),
    subtitulo: document.getElementById('res-subtitulo'),
    progreso: document.getElementById('res-progreso'),
    progresoTexto: document.getElementById('res-progreso-texto'),
    progresoCuenta: document.getElementById('res-progreso-cuenta'),
    progresoBarra: document.getElementById('res-progreso-barra'),
    cargando: document.getElementById('res-cargando'),
    lista: document.getElementById('res-lista'),
    vacio: document.getElementById('res-vacio'),
    notas: document.getElementById('res-notas'),
    error: document.getElementById('res-error'),
    errorTexto: document.getElementById('res-error-texto'),
    reintentar: document.getElementById('res-reintentar'),
    totalFila: document.getElementById('res-total-fila'),
    total: document.getElementById('res-total'),
    detalleBloque: document.getElementById('res-detalle-bloque'),
    detalleBoton: document.getElementById('res-detalle-boton'),
    detalleTexto: document.getElementById('res-detalle-texto'),
    detalle: document.getElementById('res-detalle'),
    acciones: document.getElementById('res-acciones'),
    sensor: document.getElementById('res-sensor'),
    pdf: document.getElementById('res-pdf'),
    descargar: document.getElementById('res-descargar'),
    imagen: document.getElementById('res-imagen'),
    copiar: document.getElementById('res-copiar'),
    reiniciar: document.getElementById('res-reiniciar')
  };

  el.volver.addEventListener('click', alVolver);
  el.reintentar.addEventListener('click', () => mostrarPasoResultado());
  el.detalleBoton.append(icono('chevron', 'h-3.5 w-3.5 transition-none'));
  el.detalleBoton.addEventListener('click', alternarDetalle);
  programarRevisionBarra = barraFlotante(el.acciones, el.sensor);
  el.pdf.addEventListener('click', () => compartirPdf());
  el.descargar.addEventListener('click', () => compartirPdf({ forzarDescarga: true }));
  el.imagen.addEventListener('click', compartirImagen);
  el.copiar.addEventListener('click', copiarTexto);
  el.reiniciar.addEventListener('click', async () => {
    const ok = await confirmar({
      titulo: '¿Empezar de nuevo?',
      mensaje: 'Se borrarán las personas, los gastos y las transferencias marcadas.',
      textoConfirmar: 'Empezar de nuevo',
      peligro: true
    });
    if (!ok) return;
    detenerAutoguardado();
    borrarGuardado(wizardDemoActive);
    window.location.href = '/organizar-gastos/';
  });
}

export async function mostrarPasoResultado() {
  const consulta = ++estado.consulta;
  estado.resultado = null;
  estado.pdf = null;
  estado.imagen = null;
  reiniciarVista();

  const payload = construirPayload();
  let resultado;
  try {
    resultado = await pedirResultado(payload);
  } catch (error) {
    if (consulta === estado.consulta) mostrarError(error.message);
    return;
  }
  if (consulta !== estado.consulta) return; // se volvió a entrar al paso mientras tanto

  estado.resultado = resultado;
  estado.hechas = guardarResultado({
    demo: wizardDemoActive,
    datos: copiaDatos(),
    transferencias: resultado.transferencias,
    total: resultado.total
  });
  // El PDF se pide de inmediato: así, al tocar "Compartir", el menú del celular
  // se abre al instante (algunos navegadores lo bloquean si hay que esperar).
  estado.pdf = pedirPdf(payload);
  estado.pdf.catch(() => {});
  render();
  prepararImagen();
}
