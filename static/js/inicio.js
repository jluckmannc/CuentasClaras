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
// home.html pone la clase `cc-js` en <html> si no se pidió reducir movimiento.
// Sin ella, todo se muestra en su estado final y sin animaciones.
import { formatearPesos, plural } from './format.js';
import { leerGuardado } from './guardado.js';
import { latir } from './animaciones.js';
import { repartirEntero } from './calculos.js';

window.ccInicioListo = true;
const animar = document.documentElement.classList.contains('cc-js') && 'IntersectionObserver' in window;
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

// --- Aparecer al bajar ------------------------------------------------------------------
function revelarAlBajar() {
  const elementos = [...document.querySelectorAll('[data-aparecer]')];
  // Al terminar, se quita el atributo: así el elemento recupera sus propias
  // transiciones (por ejemplo, la del botón al presionarlo).
  const limpiar = (elemento) => {
    elemento.removeAttribute('data-aparecer');
    elemento.classList.remove('cc-visible');
    elemento.style.removeProperty('--retraso');
  };
  if (!animar) {
    elementos.forEach(limpiar);
    return;
  }

  const observador = new IntersectionObserver(
    (entradas) => {
      const nuevos = entradas
        .filter((e) => e.isIntersecting)
        .map((e) => e.target)
        .sort((a, b) => {
          const ra = a.getBoundingClientRect();
          const rb = b.getBoundingClientRect();
          return ra.top - rb.top || ra.left - rb.left;
        });
      // Los que aparecen juntos lo hacen uno tras otro.
      nuevos.forEach((elemento, i) => {
        observador.unobserve(elemento);
        const retraso = Math.min(i, 5) * 90;
        elemento.style.setProperty('--retraso', `${retraso}ms`);
        elemento.classList.add('cc-visible');
        window.setTimeout(() => limpiar(elemento), retraso + 800);
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
  );
  elementos.forEach((elemento) => observador.observe(elemento));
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

// --- Cómo funciona: la línea se llena con el scroll -------------------------------------------
function lineaDePasos() {
  const linea = document.getElementById('inicio-linea');
  if (!linea) return;
  const pasos = [...linea.querySelectorAll('.cc-linea-paso')];
  const marcas = pasos.map((paso) => paso.querySelector('.cc-linea-marca'));
  let medidas = null;

  // Centro de cada número, medido desde el borde superior de la línea.
  const medir = () => {
    const base = linea.getBoundingClientRect().top + window.scrollY;
    const centros = marcas.map((m) => {
      const r = m.getBoundingClientRect();
      return r.top + window.scrollY + r.height / 2 - base;
    });
    medidas = { base, centros };
    linea.style.setProperty('--linea-inicio', `${centros[0]}px`);
    linea.style.setProperty('--linea-alto', `${centros.at(-1) - centros[0]}px`);
  };

  const pintar = (punto) => {
    const { centros } = medidas;
    linea.style.setProperty('--linea-relleno', `${Math.max(0, Math.min(centros.at(-1), punto) - centros[0])}px`);
    pasos.forEach((paso, i) => {
      const activo = punto >= centros[i] - 2;
      const siguiente = i < centros.length - 1 ? centros[i + 1] : centros[i] + 48;
      if (activo && !paso.classList.contains('cc-paso-activo') && animar) latir(marcas[i], { escala: 1.15 });
      paso.classList.toggle('cc-paso-activo', activo);
      paso.classList.toggle('cc-paso-hecho', activo && punto >= siguiente - 2);
    });
  };

  if (!animar) {
    medir();
    pintar(Number.POSITIVE_INFINITY);
    window.addEventListener('resize', () => {
      medir();
      pintar(Number.POSITIVE_INFINITY);
    });
    return;
  }

  // La línea avanza hasta el punto que está al 60% de la pantalla.
  let pendiente = false;
  const actualizar = () => {
    pendiente = false;
    if (!medidas) medir();
    pintar(window.scrollY + window.innerHeight * 0.6 - medidas.base);
  };
  const programar = () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(actualizar);
  };
  const remedir = () => {
    medidas = null;
    programar();
  };
  window.addEventListener('scroll', programar, { passive: true });
  window.addEventListener('resize', remedir);
  if (window.ResizeObserver) new ResizeObserver(remedir).observe(linea);
  programar();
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
lineaDePasos();
iniciarCasos();
revelarAlBajar();
