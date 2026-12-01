// format.js
// Formato de montos, nombres y textos. Sin acceso al DOM salvo `enlazarCampoMonto`.
import { marcarCampo } from "./ui.7ce4bbe9d0fb.js";

const MAX_DIGITOS_MONTO = 10;

export function formatearPesos(valor) {
  return `$${Math.round(Number(valor) || 0).toLocaleString('es-CL')}`;
}

// "30.000" -> "30000". Quita todo lo que no sea dígito y ceros a la izquierda.
export function digitosMonto(valor) {
  return String(valor ?? '')
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, MAX_DIGITOS_MONTO);
}

// Por qué un monto escrito no es válido ('' si lo es). Nunca se corrige solo:
// "-1200" no es $1.200, "1,500" puede querer decir $1.500 o $1,5 y "1.234,56"
// tiene centavos. Se pide corregirlo antes de guardar. "$", puntos y espacios valen.
export function problemaMonto(texto) {
  const valor = String(texto ?? '').trim();
  if (valor.includes('-')) return 'El monto no puede ser negativo. Si fue una devolución, réstala del gasto original.';
  if (valor.includes(',')) return 'Escribe el monto en pesos, sin coma ni decimales (ej. 1.234).';
  if (/[^\d.\s$]/.test(valor)) return 'El monto solo puede tener números.';
  if (valor.replace(/\D/g, '').replace(/^0+(?=\d)/, '').length > MAX_DIGITOS_MONTO) return 'El monto es demasiado grande.';
  return '';
}

// Monto en pesos, o null si está vacío o no es válido (ver problemaMonto).
export function montoDesdeTexto(valor) {
  if (problemaMonto(valor)) return null;
  const digitos = digitosMonto(valor);
  return digitos ? Number(digitos) : null;
}

export function formatearDigitos(digitos) {
  return digitos ? Number(digitos).toLocaleString('es-CL') : '';
}

// Mensaje de error bajo el campo (se crea la primera vez que hace falta).
function mensajeDeCampo(input) {
  const grupo = input.closest('.cc-input-grupo') || input;
  let mensaje = grupo.nextElementSibling;
  if (!mensaje?.matches('[data-monto-mensaje]')) {
    mensaje = document.createElement('p');
    mensaje.dataset.montoMensaje = '';
    mensaje.className = 'mt-1.5 hidden text-xs leading-snug text-error';
    mensaje.setAttribute('role', 'alert');
    mensaje.id = `${input.id || 'monto'}-problema`;
    grupo.after(mensaje);
  }
  return { grupo, mensaje };
}

// Marca (o desmarca) el campo según lo escrito. Devuelve el problema, o ''.
export function marcarProblemaMonto(input) {
  if (!input) return '';
  const problema = problemaMonto(input.value);
  const { grupo, mensaje } = mensajeDeCampo(input);
  mensaje.textContent = problema;
  mensaje.classList.toggle('hidden', !problema);
  marcarCampo(grupo, Boolean(problema));
  if (problema) input.setAttribute('aria-describedby', mensaje.id);
  return problema;
}

// Formatea un campo de monto mientras se escribe (30000 -> 30.000) sin mover el
// cursor. Si lo escrito no es un monto válido, se deja tal cual y se marca el
// campo con el motivo: quien escribe decide cómo corregirlo.
export function enlazarCampoMonto(input, alCambiar = null) {
  if (!input || input.dataset.montoEnlazado === 'true') return;

  input.addEventListener('input', () => {
    const texto = input.value;
    const problema = marcarProblemaMonto(input);

    if (!problema) {
      const cursor = input.selectionStart ?? texto.length;
      const digitosAntesDelCursor = digitosMonto(texto.slice(0, cursor)).length;
      const formateado = formatearDigitos(digitosMonto(texto));
      if (formateado !== texto) {
        input.value = formateado;
        if (document.activeElement === input) {
          let posicion = 0;
          let vistos = 0;
          while (posicion < formateado.length && vistos < digitosAntesDelCursor) {
            if (/\d/.test(formateado[posicion])) vistos += 1;
            posicion += 1;
          }
          input.setSelectionRange(posicion, posicion);
        }
      }
    }

    alCambiar?.(montoDesdeTexto(input.value));
  });

  input.dataset.montoEnlazado = 'true';
}

export function normalizarNombre(valor) {
  return String(valor ?? '').replace(/\s+/g, ' ').trim();
}

// "Camila", "camila" y "Camíla" son la misma persona.
export function claveNombre(valor) {
  return normalizarNombre(valor)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

// ["a", "b", "c"] -> "a, b y c"
export function unirLista(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

export function plural(cantidad, singular, pluralTexto = `${singular}s`) {
  return `${cantidad} ${cantidad === 1 ? singular : pluralTexto}`;
}
