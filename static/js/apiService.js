// apiService.js
// Llamadas al backend del wizard. Los errores llegan como Error con un mensaje
// listo para mostrar al usuario.

const MENSAJE_GENERICO = 'No pudimos calcular el resultado. Revisa tu conexión e inténtalo de nuevo.';

function tokenCsrf() {
  const cookie = document.cookie.match(/csrftoken=([^;]*)/);
  return cookie ? cookie[1] : '';
}

async function enviar(url, payload) {
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': tokenCsrf() },
      body: JSON.stringify(payload)
    });
  } catch {
    throw new Error(MENSAJE_GENERICO);
  }
}

async function errorDe(respuesta) {
  const datos = await respuesta.json().catch(() => ({}));
  return new Error(datos.error || MENSAJE_GENERICO);
}

// POST /procesar-gastos/ -> { balances, resumen, total, personas, transferencias, notas }
export async function pedirResultado(payload) {
  const respuesta = await enviar('/procesar-gastos/', payload);
  if (!respuesta.ok) throw await errorDe(respuesta);
  const datos = await respuesta.json();
  if (datos.status !== 'success') throw new Error(datos.error || MENSAJE_GENERICO);
  return datos;
}

// POST /exportar-pdf/ (mismo payload) -> File con el PDF.
export async function pedirPdf(payload) {
  const respuesta = await enviar('/exportar-pdf/', payload);
  if (!respuesta.ok) throw await errorDe(respuesta);
  const nombre = /filename="([^"]+)"/.exec(respuesta.headers.get('Content-Disposition') || '')?.[1] || 'cuentas-claras.pdf';
  return new File([await respuesta.blob()], nombre, { type: 'application/pdf' });
}
