// aparecer.js
// Animaciones al bajar, compartidas por las páginas de inicio y "Sobre el proyecto":
// - revelarAlBajar(): los elementos con [data-aparecer] suben y aparecen al
//   quedar a la vista, uno tras otro si aparecen juntos;
// - llenarLinea(linea): la línea vertical (.cc-linea) se llena siguiendo el
//   scroll y va activando cada marca (.cc-linea-marca), como el indicador del wizard.
//
// templates/static_pages/_aparecer.html pone la clase `cc-js` en <html> si no se
// pidió reducir movimiento. Sin ella, todo se muestra en su estado final.
import { latir } from "./animaciones.51980973b5ef.js";

window.ccAparecerListo = true;
export const animar = document.documentElement.classList.contains('cc-js') && 'IntersectionObserver' in window;

export function revelarAlBajar() {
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

// `linea` contiene .cc-linea-relleno y elementos .cc-linea-paso, cada uno con su
// .cc-linea-marca. Los pasos ya alcanzados reciben .cc-paso-activo y, cuando la
// línea pasa al siguiente, .cc-paso-hecho.
export function llenarLinea(linea) {
  if (!linea) return;
  const pasos = [...linea.querySelectorAll('.cc-linea-paso')];
  const marcas = pasos.map((paso) => paso.querySelector('.cc-linea-marca'));
  if (!marcas.length) return;
  let medidas = null;

  // Centro de cada marca, medido desde el borde superior de la línea.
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
    const completa = () => {
      medir();
      pintar(Number.POSITIVE_INFINITY);
    };
    completa();
    window.addEventListener('resize', completa);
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
