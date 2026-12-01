// animaciones.js
// Animaciones suaves con la Web Animations API (sin librerías).
//
// Idea: el estado cambia al instante y la pantalla se anima desde donde estaba
// hasta donde queda (técnica FLIP). Así nada bloquea al usuario: si toca de
// nuevo a mitad de camino, la animación nueva parte desde lo que se ve.
// Con "reducir movimiento" activado en el sistema, solo hay fundidos breves.

export function preferirMenosMovimiento() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
}

// Curva tipo resorte sin rebote (arranca rápido y frena suave).
export const CURVA = 'cubic-bezier(0.32, 0.72, 0, 1)';
export const DURACION = 320;

function animar(elemento, cuadros, opciones = {}) {
  if (!elemento?.animate) return Promise.resolve();
  return elemento.animate(cuadros, { duration: DURACION, easing: CURVA, ...opciones }).finished.catch(() => {});
}

function visible(elemento) {
  return Boolean(elemento?.isConnected) && elemento.getClientRects().length > 0;
}

// Termina de golpe cualquier animación en curso dentro del contenedor.
export function terminarAnimaciones(contenedor) {
  contenedor?.getAnimations?.({ subtree: true }).forEach((animacion) => animacion.finish());
}

// Aplica `cambio()` (que cambia el DOM) y anima la transición:
// - la altura del contenedor crece o se achica suavemente;
// - los `elementos` que siguen a la vista se deslizan a su nueva posición.
export function transicionar(contenedor, elementos, cambio) {
  if (!contenedor || preferirMenosMovimiento()) {
    cambio();
    return Promise.resolve();
  }

  const altoAntes = contenedor.getBoundingClientRect().height;
  const antes = new Map(elementos.filter(visible).map((e) => [e, e.getBoundingClientRect()]));

  cambio();

  const altoDespues = contenedor.getBoundingClientRect().height;
  const animaciones = [];

  if (Math.abs(altoAntes - altoDespues) > 0.5) {
    animaciones.push(
      animar(contenedor, [
        { height: `${altoAntes}px`, overflow: 'hidden' },
        { height: `${altoDespues}px`, overflow: 'hidden' }
      ])
    );
  }

  antes.forEach((rect, elemento) => {
    if (!visible(elemento)) return;
    const ahora = elemento.getBoundingClientRect();
    const dx = rect.left - ahora.left;
    const dy = rect.top - ahora.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    animaciones.push(animar(elemento, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }]));
  });

  return Promise.all(animaciones);
}

// Hace aparecer elementos (fundido + leve crecimiento), con un pequeño
// escalonado entre uno y otro.
export function aparecer(elementos, { escalonado = 30, retraso = 0 } = {}) {
  const lista = [].concat(elementos).filter(visible);
  if (preferirMenosMovimiento()) {
    return Promise.all(lista.map((e) => animar(e, [{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' })));
  }
  return Promise.all(
    lista.map((e, i) =>
      animar(e, [{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'none' }], {
        delay: retraso + i * escalonado,
        fill: 'backwards'
      })
    )
  );
}

// Cancela las animaciones en curso dentro del contenedor (sin saltar al final).
// Se usa después de medir, para que lo nuevo parta desde lo que se ve.
function cancelarAnimaciones(contenedor) {
  contenedor?.getAnimations?.({ subtree: true }).forEach((animacion) => animacion.cancel());
}

// Igual que transicionar(), pero para listas que se vuelven a dibujar desde cero
// (los elementos son nuevos). Los elementos se reconocen por data-clave.
//  - modo 'alto' (listas verticales): cada elemento que cambia de alto se
//    estira o encoge; lo que está debajo lo sigue solo. Los nuevos crecen desde 0.
//  - modo 'posicion' (chips que se reacomodan): cada chip se desliza a su nuevo
//    lugar, los nuevos aparecen y el contenedor ajusta su alto.
export function transicionarLista(contenedor, cambio, { modo = 'alto', selector = '[data-clave]' } = {}) {
  if (!contenedor || preferirMenosMovimiento()) {
    cambio();
    return Promise.resolve();
  }

  const leer = () =>
    new Map(
      [...contenedor.querySelectorAll(selector)]
        .filter(visible)
        .map((e) => [e.dataset.clave, { e, r: e.getBoundingClientRect() }])
    );
  const altoAntes = contenedor.getBoundingClientRect().height;
  const antes = leer();
  cancelarAnimaciones(contenedor);

  cambio();

  const despues = leer();
  const animaciones = [];

  if (modo === 'posicion') {
    const altoDespues = contenedor.getBoundingClientRect().height;
    if (Math.abs(altoAntes - altoDespues) > 0.5) {
      animaciones.push(animar(contenedor, [{ height: `${altoAntes}px` }, { height: `${altoDespues}px` }]));
    }
  }

  despues.forEach(({ e, r }, clave) => {
    const previo = antes.get(clave);
    if (!previo) {
      if (modo !== 'alto') {
        animaciones.push(aparecer(e));
        return;
      }
      const estilo = getComputedStyle(e);
      animaciones.push(
        animar(e, [
          { height: '0px', opacity: 0, overflow: 'hidden', marginTop: '0px', marginBottom: '0px' },
          { height: `${r.height}px`, opacity: 1, overflow: 'hidden', marginTop: estilo.marginTop, marginBottom: estilo.marginBottom }
        ])
      );
      return;
    }

    if (modo === 'alto') {
      if (Math.abs(previo.r.height - r.height) < 0.5) return;
      animaciones.push(
        animar(e, [
          { height: `${previo.r.height}px`, overflow: 'hidden' },
          { height: `${r.height}px`, overflow: 'hidden' }
        ])
      );
      return;
    }

    const dx = previo.r.left - r.left;
    const dy = previo.r.top - r.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    animaciones.push(animar(e, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }]));
  });

  return Promise.all(animaciones);
}

// Elementos que llegan en orden (un resultado recién calculado): suben un poco
// y aparecen uno tras otro. El escalonado se corta en `maximo` para que una
// lista larga no se demore.
export function entrarEnCascada(elementos, { escalonado = 45, maximo = 8 } = {}) {
  const lista = [].concat(elementos).filter(visible);
  if (preferirMenosMovimiento()) {
    return Promise.all(lista.map((e) => animar(e, [{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' })));
  }
  return Promise.all(
    lista.map((e, i) =>
      animar(e, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], {
        duration: 380,
        delay: Math.min(i, maximo) * escalonado,
        fill: 'backwards'
      })
    )
  );
}

// Pequeño latido que confirma un toque (por ejemplo, al marcar algo como hecho).
export function latir(elemento, { escala = 1.18 } = {}) {
  if (!visible(elemento) || preferirMenosMovimiento()) return Promise.resolve();
  return animar(
    elemento,
    [{ transform: 'scale(1)' }, { transform: `scale(${escala})`, offset: 0.4 }, { transform: 'scale(1)' }],
    { duration: 360 }
  );
}

// Encoge un elemento hasta desaparecer (alto y opacidad a 0). Lo que está
// debajo sube suave. Devuelve una función para limpiar después de quitarlo.
export async function colapsar(elemento) {
  if (!visible(elemento) || !elemento.animate) return () => {};
  const alto = elemento.getBoundingClientRect().height;
  const animacion = elemento.animate(
    preferirMenosMovimiento()
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [
        { height: `${alto}px`, opacity: 1, overflow: 'hidden' },
        { height: '0px', opacity: 0, overflow: 'hidden', marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px' }
      ],
    { duration: preferirMenosMovimiento() ? 100 : 260, easing: CURVA, fill: 'forwards' }
  );
  await animacion.finished.catch(() => {});
  return () => animacion.cancel();
}

// Cambio de paso del wizard: el paso nuevo entra desde el lado hacia donde se
// avanza (desde la derecha al avanzar, desde la izquierda al volver).
export function entrarPaso(seccion, direccion) {
  if (!seccion) return Promise.resolve();
  if (preferirMenosMovimiento()) return animar(seccion, [{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
  return animar(seccion, [
    { opacity: 0, transform: `translateX(${direccion * 24}px)` },
    { opacity: 1, transform: 'none' }
  ]);
}

// Diálogos abiertos y cómo cancelarlos (ver cancelarModalAbierto).
const modalesAbiertos = new Map();

// Cancela el diálogo abierto (como si se tocara Cancelar). Devuelve si había uno.
// La usa wizard.js: Atrás del navegador (o del celular) cierra el diálogo en vez
// de cambiar de paso, y ningún diálogo queda abierto sobre otro paso.
export function cancelarModalAbierto() {
  const abiertos = [...modalesAbiertos.values()];
  abiertos.forEach((cancelar) => cancelar());
  return abiertos.length > 0;
}

// Diálogos: el fondo oscuro se funde y la tarjeta aparece creciendo un poco.
// `alCancelar` cierra el diálogo sin hacer nada (lo usa cancelarModalAbierto).
export function abrirModal(fondo, tarjeta, { alCancelar } = {}) {
  if (!fondo) return Promise.resolve();
  if (alCancelar) modalesAbiertos.set(fondo, alCancelar);
  cancelarAnimaciones(fondo);
  fondo.dataset.cerrando = '';
  fondo.classList.remove('hidden');
  const reducir = preferirMenosMovimiento();
  return Promise.all([
    animar(fondo, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' }),
    reducir ? Promise.resolve() : animar(tarjeta, [{ opacity: 0, transform: 'translateY(8px) scale(0.96)' }, { opacity: 1, transform: 'none' }])
  ]);
}

export async function cerrarModal(fondo, tarjeta) {
  modalesAbiertos.delete(fondo);
  if (!fondo || fondo.classList.contains('hidden')) return;
  cancelarAnimaciones(fondo);
  const turno = String(Date.now() + Math.random());
  fondo.dataset.cerrando = turno;
  const reducir = preferirMenosMovimiento();
  const opciones = { duration: 160, easing: 'ease-in', fill: 'forwards' };
  const animaciones = [fondo.animate?.([{ opacity: 1 }, { opacity: 0 }], opciones)];
  if (!reducir && tarjeta?.animate) animaciones.push(tarjeta.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.96)' }], opciones));
  await Promise.all(animaciones.filter(Boolean).map((a) => a.finished.catch(() => {})));
  if (fondo.dataset.cerrando !== turno) return; // se volvió a abrir mientras se cerraba
  fondo.classList.add('hidden');
  animaciones.filter(Boolean).forEach((a) => a.cancel());
}

// Desvanece elementos y espera a que terminen. Devuelve una función que se
// llama después de ocultarlos en el DOM, para limpiar la animación.
export async function desvanecer(elementos, { duracion = 150 } = {}) {
  const lista = [].concat(elementos).filter(visible);
  const animaciones = lista
    .filter((e) => e.animate)
    .map((e) =>
      e.animate(
        preferirMenosMovimiento()
          ? [{ opacity: 1 }, { opacity: 0 }]
          : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.94)' }],
        { duration: preferirMenosMovimiento() ? 100 : duracion, easing: 'ease-in', fill: 'forwards' }
      )
    );
  await Promise.all(animaciones.map((a) => a.finished.catch(() => {})));
  return () => animaciones.forEach((a) => a.cancel());
}

// Gira la flecha (chevron) de una fila que se abre o se cierra.
export function girarFlecha(contenedor, abierta) {
  if (preferirMenosMovimiento()) return;
  const flecha = contenedor?.querySelector('button > svg:last-child');
  flecha?.animate?.(
    [{ transform: `rotate(${abierta ? 0 : 180}deg)` }, { transform: `rotate(${abierta ? 180 : 0}deg)` }],
    { duration: DURACION, easing: CURVA }
  );
}
