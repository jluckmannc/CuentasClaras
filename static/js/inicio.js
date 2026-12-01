// inicio.js
// Página de inicio:
// - la tarjeta de ejemplo del resultado se puede tocar (como en el paso 4) y, al
//   aparecer en pantalla, marca sola las dos primeras transferencias;
// - si hay una cuenta guardada en este dispositivo, ofrece continuarla;
// - en pantallas táctiles, las tarjetas de "Pensado para la vida real" se
//   levantan un poco al quedar a la vista (en el computador, al pasar el mouse).
import { formatearPesos, plural } from './format.js';
import { leerGuardado } from './guardado.js';
import { latir, preferirMenosMovimiento } from './animaciones.js';

const CHECK =
  '<svg class="h-3 w-3" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 10.5l3.2 3.2L15 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// --- Tarjeta de ejemplo ------------------------------------------------------------
function iniciarEjemplo() {
  const tarjeta = document.getElementById('inicio-ejemplo');
  if (!tarjeta) return;
  const botones = [...tarjeta.querySelectorAll('.cc-transferencia')];
  const progreso = document.getElementById('inicio-progreso');
  const texto = document.getElementById('inicio-progreso-texto');
  const cuenta = document.getElementById('inicio-progreso-cuenta');
  const barra = document.getElementById('inicio-progreso-barra');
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

  // Demostración: cuando la tarjeta queda a la vista, se marcan las dos primeras.
  if (preferirMenosMovimiento() || !('IntersectionObserver' in window)) return;
  const observador = new IntersectionObserver(
    (entradas) => {
      if (!entradas.some((e) => e.isIntersecting)) return;
      observador.disconnect();
      [botones[0], botones[1]].forEach((boton, i) => {
        window.setTimeout(() => {
          if (!tocada && boton.getAttribute('aria-pressed') !== 'true') marcar(boton, true);
        }, 900 + i * 1100);
      });
    },
    { threshold: 0.6 }
  );
  observador.observe(tarjeta);
}

// --- "Tu última cuenta" -----------------------------------------------------------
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
}

// --- Tarjetas que se levantan al quedar a la vista (pantallas táctiles) --------------
function levantarAlVer() {
  const tactil = window.matchMedia?.('(hover: none)')?.matches;
  if (!tactil || preferirMenosMovimiento() || !('IntersectionObserver' in window)) return;
  const observador = new IntersectionObserver(
    (entradas) => entradas.forEach((e) => e.target.classList.toggle('cc-caso-visible', e.isIntersecting)),
    { threshold: 0.85 }
  );
  document.querySelectorAll('.cc-caso').forEach((caso) => observador.observe(caso));
}

iniciarEjemplo();
ofrecerRetomar();
levantarAlVer();
