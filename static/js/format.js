// format.js
// Formato de montos, nombres y textos. Sin acceso al DOM salvo `enlazarCampoMonto`.
import { mostrarAviso } from './ui.js';

const MAX_DIGITOS_MONTO = 10;

export function formatearPesos(valor) {
  return `$${Math.round(Number(valor) || 0).toLocaleString('es-CL')}`;
}

// "30.000" -> "30000". Quita todo lo que no sea dígito y ceros a la izquierda.
// Los montos son pesos enteros y en Chile la coma separa decimales: lo que va
// después de la coma se descarta ("1.234,56" -> "1234", no "123456").
export function digitosMonto(valor) {
  return String(valor ?? '')
    .split(',')[0]
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, MAX_DIGITOS_MONTO);
}

export function montoDesdeTexto(valor) {
  const digitos = digitosMonto(valor);
  return digitos ? Number(digitos) : null;
}

export function formatearDigitos(digitos) {
  return digitos ? Number(digitos).toLocaleString('es-CL') : '';
}

// Si al escribir o pegar se descartó algo, se explica qué pasó (nunca en silencio).
// "$" y espacios se aceptan sin aviso: "$ 5.000" es un monto válido.
export function motivoAjusteMonto(texto) {
  const valor = String(texto ?? '');
  if (valor.includes(',')) return 'Los montos van en pesos enteros, sin decimales.';
  if (valor.includes('-')) return 'Los montos no pueden ser negativos.';
  if (/[^\d.\s$]/.test(valor)) return 'El monto solo acepta números.';
  if (valor.replace(/\D/g, '').replace(/^0+(?=\d)/, '').length > MAX_DIGITOS_MONTO) return 'El monto es demasiado grande.';
  return '';
}

// Parte decimal que se escribió después de la coma (",56"). Se deja a la vista
// mientras se escribe —si se borrara, los dígitos siguientes se sumarían a los
// pesos: "1234,5" pasaría a $12.345—, pero no cuenta y se quita al salir del campo.
function colaDecimal(texto) {
  const coma = texto.indexOf(',');
  return coma >= 0 ? `,${texto.slice(coma + 1).replace(/\D/g, '')}` : '';
}

// Formatea un campo de monto mientras se escribe (30000 -> 30.000) sin mover el cursor.
export function enlazarCampoMonto(input, alCambiar = null) {
  if (!input || input.dataset.montoEnlazado === 'true') return;
  let ultimoMotivo = '';

  input.addEventListener('input', () => {
    const texto = input.value;
    const motivo = motivoAjusteMonto(texto);
    if (motivo && motivo !== ultimoMotivo) mostrarAviso(motivo);
    ultimoMotivo = motivo;

    // Posición del cursor contada en dígitos y coma, que son lo que se conserva.
    const cursor = input.selectionStart ?? texto.length;
    const significativos = (valor) => (valor.match(/[\d,]/g) || []).length;
    const antesDelCursor = significativos(texto.slice(0, cursor));
    const formateado = formatearDigitos(digitosMonto(texto)) + colaDecimal(texto);

    if (formateado !== texto) {
      input.value = formateado;
      if (document.activeElement === input) {
        let posicion = 0;
        let vistos = 0;
        while (posicion < formateado.length && vistos < antesDelCursor) {
          if (/[\d,]/.test(formateado[posicion])) vistos += 1;
          posicion += 1;
        }
        input.setSelectionRange(posicion, posicion);
      }
    }

    alCambiar?.(montoDesdeTexto(input.value));
  });

  input.addEventListener('blur', () => {
    if (!input.value.includes(',')) return;
    input.value = formatearDigitos(digitosMonto(input.value));
    ultimoMotivo = '';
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
