// inicio.js
// Página de inicio. Toda la página cuenta el mismo ejemplo (un fin de semana en
// Pucón) con piezas reales de la app, y se mueve a medida que se baja:
// - los bloques aparecen al quedar a la vista;
// - la tarjeta del resultado marca sola las dos primeras transferencias y se
//   puede tocar, como en el paso 4;
// - la línea de "¿Cómo funciona?" se llena con el scroll, como el indicador del wizard;
// - cada caso hace lo suyo al aparecer (cupos, máximo, propina, compartir,
//   guardado), y los de cupos y propina se pueden tocar;
// - si hay una cuenta guardada en este dispositivo, ofrece continuarla.
//
// Aparecer al bajar y la línea que se llena están en aparecer.js (también los
// usa la página "Sobre el proyecto"). Sin la clase `cc-js` en <html> (reducir
// movimiento o sin JavaScript), todo se muestra en su estado final y sin animaciones.
import { formatearPesos, plural } from "./format.a12041e29037.js";
import { leerGuardado } from "./guardado.b94de93299ad.js";
import { latir } from "./animaciones.51980973b5ef.js";
import { repartirEntero } from "./calculos.037bf797d893.js";
import { animar, revelarAlBajar, llenarLinea } from "./aparecer.25afad52608f.js";

const esperar = (ms) => new Promise((resolver) => window.setTimeout(resolver, ms));

// --- Utilidades ---------------------------------------------------------------------
// Ejecuta `accion` una sola vez, cuando el elemento queda a la vista.
function alVerUnaVez(elemento, accion, umbral = 0.6) {
  if (!elemento) return;
  const observador = new IntersectionObserver(
    (entradas) => {
      if (!entradas.some((e) => e.isIntersecting)) return;
      observador.disconnect();
      accion();
    },
    { threshold: umbral }
  );
  observador.observe(elemento);
}

// Muestra una pieza que estaba oculta (.cc-oculto) con una entrada suave.
function entrar(elemento) {
  if (!elemento) return;
  elemento.classList.add('cc-entra');
  void elemento.offsetWidth; // aplica el estado inicial antes de animar
  elemento.classList.remove('cc-oculto');
}

// Cuenta un monto de `desde` a `hasta` (arranca rápido y frena suave).
function contar(elemento, desde, hasta, ms = 650) {
  if (!elemento) return;
  const turno = (elemento.ccConteo = (elemento.ccConteo || 0) + 1);
  if (!animar || desde === hasta) {
    elemento.textContent = formatearPesos(hasta);
    return;
  }
  const inicio = performance.now();
  const paso = (ahora) => {
    if (elemento.ccConteo !== turno) return; // empezó otro conteo
    const avance = Math.min(1, (ahora - inicio) / ms);
    const suave = 1 - (1 - avance) ** 3;
    elemento.textContent = formatearPesos(Math.round(desde + (hasta - desde) * suave));
    if (avance < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

// --- Tarjeta de ejemplo del resultado ------------------------------------------------------
const CHECK =
  '<svg class="h-3 w-3" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 10.5l3.2 3.2L15 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function iniciarEjemplo() {
  const tarjeta = document.getElementById('inicio-ejemplo');
  if (!tarjeta) return;
  const botones = [...tarjeta.querySelectorAll('.cc-transferencia')];
  const progreso = document.getElementById('inicio-progreso');
  const texto = document.getElementById('inicio-progreso-texto');
  const cuenta = document.getElementById('inicio-progreso-cuenta');
  const barra = document.getElementById('inicio-progreso-barra');
  const nota = document.getElementById('inicio-nota');
  let tocada = false; // si la persona ya tocó, no se marca nada sola
  let completo = false;

  const actualizar = () => {
    const hechas = botones.filter((b) => b.getAttribute('aria-pressed') === 'true');
    const faltan = botones
      .filter((b) => !hechas.includes(b))
      .reduce((suma, b) => suma + Number(b.dataset.monto), 0);
    const ahoraCompleto = hechas.length === botones.length;

    barra.style.width = `${(hechas.length / botones.length) * 100}%`;
    progreso.classList.toggle('cc-progreso-completo', ahoraCompleto);
    if (ahoraCompleto) {
      texto.innerHTML = `<span class="cc-insignia">${CHECK}</span>Todo pagado`;
      cuenta.textContent = '';
      if (!completo) latir(texto.querySelector('.cc-insignia'), { escala: 1.3 });
    } else {
      texto.textContent = `${hechas.length} de ${botones.length} hechas`;
      cuenta.textContent = `Faltan ${formatearPesos(faltan)}`;
    }
    completo = ahoraCompleto;

    botones.forEach((b) => {
      const deudor = b.closest('li')?.querySelector('.cc-deudor');
      deudor?.classList.toggle('cc-deudor-listo', b.getAttribute('aria-pressed') === 'true');
    });
  };

  const marcar = (boton, hecha) => {
    boton.setAttribute('aria-pressed', String(hecha));
    if (hecha) latir(boton.querySelector('.cc-transferencia-marca'));
    actualizar();
  };

  botones.forEach((boton) => {
    boton.addEventListener('click', () => {
      tocada = true;
      marcar(boton, boton.getAttribute('aria-pressed') !== 'true');
    });
  });
  actualizar();

  if (!animar) return;
  // Demostración: marca las dos primeras y luego aparece la nota que invita a tocar.
  alVerUnaVez(tarjeta, async () => {
    for (const boton of botones.slice(0, 2)) {
      await esperar(boton === botones[0] ? 900 : 1100);
      if (!tocada && boton.getAttribute('aria-pressed') !== 'true') marcar(boton, true);
    }
    await esperar(700);
    nota?.classList.add('cc-visible');
  });
}

// --- Casos -----------------------------------------------------------------------------------
// Tomás paga por su familia: el asado se divide entre los cinco, y Tomás cuenta
// por tantas personas como cubre. Se muestra la cuenta completa para comprobarla.
// $126.000 se divide exacto entre 5 y 10 partes (de 1 a 6 personas para Tomás).
function casoCupos(caso) {
  const ASADO = 126000;
  const chip = caso.querySelector('[data-cupos-chip]');
  const texto = caso.querySelector('[data-cupos-texto]');
  const partes = caso.querySelector('[data-cupos-partes]');
  const tomasPartes = caso.querySelector('[data-cupos-tomas-partes]');
  const monto = caso.querySelector('[data-cupos-monto]');
  const otros = caso.querySelector('[data-cupos-otros]');
  const menos = caso.querySelector('[data-cupos-menos]');
  const mas = caso.querySelector('[data-cupos-mas]');
  // Igual que la app: Camila, Esteban, Rocío y Martina cuentan 1; Tomás, n.
  const reparto = (n) => repartirEntero(ASADO, [1, 1, 1, 1, n]);
  let cupos = 3;
  let tocado = false;

  const pintar = (n, { latido = false } = {}) => {
    const antes = reparto(cupos);
    const ahora = reparto(n);
    cupos = n;
    chip.textContent = String(n);
    texto.textContent = plural(n, 'persona');
    partes.textContent = `${4 + n} partes de ${formatearPesos(ahora[0])}`;
    tomasPartes.textContent = `· ${plural(n, 'parte')}`;
    contar(monto, antes[4], ahora[4]);
    contar(otros, antes[0], ahora[0]);
    menos.disabled = n <= 1;
    mas.disabled = n >= 6;
    if (latido) latir(chip.closest('.cc-persona-cupos'), { escala: 1.25 });
  };
  menos.addEventListener('click', () => {
    tocado = true;
    pintar(Math.max(1, cupos - 1), { latido: true });
  });
  mas.addEventListener('click', () => {
    tocado = true;
    pintar(Math.min(6, cupos + 1), { latido: true });
  });

  if (!animar) {
    pintar(3);
    return;
  }
  cupos = 1;
  pintar(1);
  alVerUnaVez(caso.querySelector('.cc-caso-ejemplo'), async () => {
    for (const n of [2, 3]) {
      await esperar(n === 2 ? 700 : 600);
      if (!tocado) pintar(n, { latido: true });
    }
  });
}

// Rocío paga como máximo $25.000: aparece el máximo y su monto baja.
function casoMaximo(caso) {
  if (!animar) return; // el HTML ya muestra el estado final
  const etiqueta = caso.querySelector('[data-max-etiqueta]');
  const antes = caso.querySelector('[data-max-antes]');
  const monto = caso.querySelector('[data-max-monto]');
  const nota = caso.querySelector('[data-max-nota]');
  monto.textContent = formatearPesos(40000);
  alVerUnaVez(caso.querySelector('.cc-caso-ejemplo'), async () => {
    await esperar(600);
    entrar(etiqueta);
    await esperar(350);
    entrar(antes);
    contar(monto, 40000, 25000, 800);
    await esperar(700);
    entrar(nota);
  });
}

// Propina de la cena: se elige un porcentaje y cambian la propina y el total.
function casoPropina(caso) {
  const CUENTA = 48000;
  const chips = [...caso.querySelectorAll('[data-propina]')];
  const monto = caso.querySelector('[data-propina-monto]');
  const total = caso.querySelector('[data-propina-total]');
  let actual = 10;
  let tocado = false;

  const elegir = (porcentaje) => {
    const antes = Math.round((CUENTA * actual) / 100);
    const ahora = Math.round((CUENTA * porcentaje) / 100);
    actual = porcentaje;
    chips.forEach((chip) => chip.setAttribute('aria-pressed', String(Number(chip.dataset.propina) === porcentaje)));
    contar(monto, antes, ahora, 450);
    contar(total, CUENTA + antes, CUENTA + ahora, 450);
  };
  chips.forEach((chip) =>
    chip.addEventListener('click', () => {
      tocado = true;
      elegir(Number(chip.dataset.propina));
    })
  );

  if (!animar) return;
  actual = 0;
  chips.forEach((chip) => chip.setAttribute('aria-pressed', 'false'));
  monto.textContent = formatearPesos(0);
  total.textContent = formatearPesos(CUENTA);
  alVerUnaVez(caso.querySelector('.cc-caso-ejemplo'), async () => {
    for (const porcentaje of [5, 10]) {
      await esperar(porcentaje === 5 ? 700 : 650);
      if (!tocado) elegir(porcentaje);
    }
  });
}

// Compartir: el chat del grupo. Camila pregunta, llegan el resumen como texto,
// el PDF y la imagen (y se marca cada formato a la izquierda), y Esteban avisa
// que ya transfirió. "Ver de nuevo" lo repite. El celular tiene alto fijo:
// los mensajes nuevos empujan a los de arriba, como en un chat de verdad.
function casoCompartir(caso) {
  const telefono = caso.querySelector('[data-telefono]');
  const mensajes = [...caso.querySelectorAll('[data-msj]')];
  const escribiendo = caso.querySelector('[data-escribiendo]');
  const formatos = [...caso.querySelectorAll('[data-formato-chip]')];
  const repetir = caso.querySelector('[data-repetir]');
  if (!animar) return; // el HTML ya muestra la conversación completa

  const resaltar = (formato) => {
    formatos.forEach((chip) => {
      const activo = chip.dataset.formatoChip === formato;
      if (activo && !chip.classList.contains('cc-formato-activo')) latir(chip, { escala: 1.08 });
      chip.classList.toggle('cc-formato-activo', activo);
    });
  };
  const mostrarRepetir = (visible) => {
    repetir.classList.toggle('invisible', !visible);
    repetir.tabIndex = visible ? 0 : -1;
  };

  let turno = 0;
  const reproducir = async () => {
    const mio = ++turno;
    const sigue = () => turno === mio;
    mostrarRepetir(false);
    resaltar(null);
    mensajes.forEach((m) => m.classList.add('cc-msj-oculto'));
    escribiendo.classList.add('cc-msj-oculto');
    await esperar(500);

    for (const mensaje of mensajes) {
      if (!sigue()) return;
      if ('escribe' in mensaje.dataset) {
        escribiendo.classList.remove('cc-msj-oculto');
        await esperar(1200);
        if (!sigue()) return;
        escribiendo.classList.add('cc-msj-oculto');
      } else {
        await esperar(650);
        if (!sigue()) return;
      }
      mensaje.classList.remove('cc-msj-oculto');
      if (mensaje.dataset.formato) resaltar(mensaje.dataset.formato);
      await esperar(900);
    }
    if (!sigue()) return;
    resaltar(null);
    mostrarRepetir(true);
  };

  mensajes.forEach((m) => m.classList.add('cc-msj-oculto'));
  repetir.addEventListener('click', reproducir);
  alVerUnaVez(telefono, reproducir, 0.5);
}

// Guardado: aparece el aviso "Tu última cuenta", como en el paso 1.
function casoRetomar(caso) {
  if (!animar) return;
  const tarjeta = caso.querySelector('[data-retomar-ejemplo]');
  alVerUnaVez(caso.querySelector('.cc-caso-ejemplo'), async () => {
    await esperar(600);
    entrar(tarjeta);
  });
}

const CASOS = { cupos: casoCupos, maximo: casoMaximo, propina: casoPropina, compartir: casoCompartir, retomar: casoRetomar };
function iniciarCasos() {
  document.querySelectorAll('[data-caso]').forEach((caso) => CASOS[caso.dataset.caso]?.(caso));
}

// --- "Tu última cuenta" -----------------------------------------------------------------------
function ofrecerRetomar() {
  const enlace = document.getElementById('inicio-retomar');
  const detalle = document.getElementById('inicio-retomar-detalle');
  const guardado = leerGuardado(false);
  if (!enlace || !detalle || !guardado) return;

  const { participantes, gastos } = guardado.datos;
  const partes = [plural(participantes.length, 'persona')];
  if (gastos.length) partes.push(plural(gastos.length, 'gasto'), formatearPesos(guardado.total));
  detalle.textContent = partes.join(' · ');
  enlace.classList.remove('hidden');
  enlace.setAttribute('data-aparecer', '');
}

ofrecerRetomar();
iniciarEjemplo();
llenarLinea(document.getElementById('inicio-linea'));
iniciarCasos();
revelarAlBajar();
