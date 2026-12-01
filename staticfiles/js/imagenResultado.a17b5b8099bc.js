// imagenResultado.js
// Dibuja el resumen "¿Quién le paga a quién?" como imagen PNG, con el mismo
// estilo de la página, para compartirla (por ejemplo, en WhatsApp).
// Usa solo <canvas>: no necesita librerías.
import { formatearPesos } from "./format.2c90d136b465.js";

const ANCHO = 1080;
const MARGEN = 48;          // fondo alrededor de la tarjeta
const RELLENO = 64;         // dentro de la tarjeta
const X0 = MARGEN + RELLENO;
const X1 = ANCHO - MARGEN - RELLENO;
const CONTENIDO = X1 - X0;

const COLOR = {
  fondo: '#f1f6fb',
  tarjeta: '#ffffff',
  texto: '#0a2540',
  gris: '#6c757d',
  linea: '#e0e0e0',
  notas: '#f1f6fb'
};

const fuente = (peso, tamano) => `${peso} ${tamano}px Poppins, system-ui, sans-serif`;

let logo = null;
function cargarLogo() {
  if (!logo) {
    logo = new Promise((resolver) => {
      const imagen = new Image();
      imagen.onload = () => resolver(imagen);
      imagen.onerror = () => resolver(null);
      imagen.src = '/static/img/logo.png';
    });
  }
  return logo;
}

async function prepararFuentes() {
  if (!document.fonts?.load) return;
  await Promise.all([400, 500, 600, 700].map((peso) => document.fonts.load(fuente(peso, 32))));
}

function recortar(ctx, texto, anchoMaximo) {
  if (ctx.measureText(texto).width <= anchoMaximo) return texto;
  let corto = texto;
  while (corto.length > 1 && ctx.measureText(`${corto}…`).width > anchoMaximo) corto = corto.slice(0, -1);
  return `${corto.trimEnd()}…`;
}

function partirEnLineas(ctx, texto, anchoMaximo) {
  const lineas = [];
  let actual = '';
  texto.split(/\s+/).forEach((palabra) => {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (actual && ctx.measureText(prueba).width > anchoMaximo) {
      lineas.push(actual);
      actual = palabra;
    } else {
      actual = prueba;
    }
  });
  if (actual) lineas.push(actual);
  return lineas;
}

function rectanguloRedondo(ctx, x, y, ancho, alto, radio) {
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, ancho, alto, radio) : ctx.rect(x, y, ancho, alto);
}

function agruparPorDeudor(transferencias) {
  const grupos = new Map();
  transferencias.forEach((t) => {
    if (!grupos.has(t.deudor)) grupos.set(t.deudor, []);
    grupos.get(t.deudor).push(t);
  });
  return [...grupos.entries()];
}

// Recorre el diseño completo. Si `ctx` dibuja, pinta; siempre devuelve el alto.
function componer(ctx, datos, imagenLogo, dibujar) {
  const { transferencias, hechas, notas, total, fecha, claveDe } = datos;
  let y = MARGEN + RELLENO;

  // Encabezado: logo, nombre y fecha
  if (dibujar) {
    if (imagenLogo) ctx.drawImage(imagenLogo, X0, y, 52, 52 * (imagenLogo.height / imagenLogo.width));
    ctx.fillStyle = COLOR.texto;
    ctx.font = fuente(600, 30);
    ctx.textAlign = 'left';
    ctx.fillText('Cuentas Claras', X0 + (imagenLogo ? 66 : 0), y + 10);
    ctx.fillStyle = COLOR.gris;
    ctx.font = fuente(400, 24);
    ctx.textAlign = 'right';
    ctx.fillText(fecha, X1, y + 14);
    ctx.textAlign = 'left';
  }
  y += 52 + 48;

  if (dibujar) {
    ctx.fillStyle = COLOR.texto;
    ctx.font = fuente(700, 52);
    ctx.fillText('¿Quién le paga a quién?', X0, y);
    ctx.fillStyle = COLOR.gris;
    ctx.font = fuente(400, 28);
    ctx.fillText(`Total ${formatearPesos(total)}`, X0, y + 72);
  }
  y += 72 + 40 + 24;

  const linea = (posicion) => {
    if (!dibujar) return;
    ctx.fillStyle = COLOR.linea;
    ctx.fillRect(X0, posicion, CONTENIDO, 2);
  };

  const grupos = agruparPorDeudor(transferencias);
  if (!grupos.length) {
    if (dibujar) {
      ctx.fillStyle = COLOR.texto;
      ctx.font = fuente(500, 32);
      ctx.fillText('Nadie le debe a nadie.', X0, y);
      ctx.fillStyle = COLOR.gris;
      ctx.font = fuente(400, 28);
      ctx.fillText('Cada uno pagó justo lo suyo.', X0, y + 46);
    }
    y += 46 + 40 + 16;
  } else {
    linea(y);
    grupos.forEach(([deudor, pagos]) => {
      y += 32;
      const todasHechas = pagos.every((t) => hechas.has(claveDe(t)));
      if (dibujar) {
        ctx.font = fuente(600, 36);
        ctx.fillStyle = todasHechas ? COLOR.gris : COLOR.texto;
        ctx.fillText(recortar(ctx, deudor, CONTENIDO), X0, y);
      }
      y += 54;

      pagos.forEach((t) => {
        const hecha = hechas.has(claveDe(t));
        if (dibujar) {
          const monto = formatearPesos(t.monto);
          ctx.font = fuente(600, 36);
          const anchoMonto = ctx.measureText(monto).width;
          ctx.fillStyle = hecha ? COLOR.gris : COLOR.texto;
          ctx.textAlign = 'right';
          ctx.fillText(monto, X1, y);
          ctx.textAlign = 'left';

          let x = X0;
          if (hecha) {
            // Marca de "hecha": círculo con check
            ctx.fillStyle = COLOR.texto;
            ctx.beginPath();
            ctx.arc(X0 + 16, y + 21, 16, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 4;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(X0 + 9, y + 22);
            ctx.lineTo(X0 + 14, y + 27);
            ctx.lineTo(X0 + 24, y + 15);
            ctx.stroke();
            x += 48;
          }

          ctx.font = fuente(400, 30);
          ctx.fillStyle = COLOR.gris;
          const texto = recortar(ctx, `le transfiere a ${t.acreedor}`, X1 - anchoMonto - 32 - x);
          ctx.fillText(texto, x, y + 3);

          if (hecha) {
            ctx.fillStyle = COLOR.gris;
            const anchoTexto = ctx.measureText(texto).width;
            ctx.fillRect(x, y + 22, anchoTexto, 2);
            ctx.fillRect(X1 - anchoMonto, y + 22, anchoMonto, 2);
          }
        }
        y += 54;
      });
      y += 20;
      linea(y);
    });
    y += 8;
  }

  // Notas (cupos, montos máximos)
  if (notas.length) {
    ctx.font = fuente(400, 26);
    const lineas = notas.flatMap((nota) => partirEnLineas(ctx, nota, CONTENIDO - 56));
    const alto = lineas.length * 38 + 48;
    y += 32;
    if (dibujar) {
      ctx.fillStyle = COLOR.notas;
      rectanguloRedondo(ctx, X0, y, CONTENIDO, alto, 24);
      ctx.fill();
      ctx.fillStyle = COLOR.texto;
      lineas.forEach((texto, i) => ctx.fillText(texto, X0 + 28, y + 24 + i * 38));
    }
    y += alto;
  }

  y += 48;
  if (dibujar) {
    ctx.fillStyle = COLOR.gris;
    ctx.font = fuente(400, 22);
    ctx.textAlign = 'center';
    ctx.fillText('Hecho con Cuentas Claras', ANCHO / 2, y);
    ctx.textAlign = 'left';
  }
  y += 30;

  return y + RELLENO + MARGEN;
}

// datos: { transferencias, hechas: Set, claveDe, notas, total }
// Devuelve un File PNG.
export async function crearImagen(datos) {
  await prepararFuentes();
  const imagenLogo = await cargarLogo();
  const hoy = new Date();
  const completos = {
    ...datos,
    fecha: hoy.toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' })
  };

  const lienzo = document.createElement('canvas');
  const ctx = lienzo.getContext('2d');
  ctx.textBaseline = 'top';
  const alto = componer(ctx, completos, imagenLogo, false);

  lienzo.width = ANCHO;
  lienzo.height = Math.ceil(alto);
  ctx.textBaseline = 'top';
  ctx.fillStyle = COLOR.fondo;
  ctx.fillRect(0, 0, ANCHO, lienzo.height);

  ctx.save();
  ctx.shadowColor = 'rgba(10, 37, 64, 0.08)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = COLOR.tarjeta;
  rectanguloRedondo(ctx, MARGEN, MARGEN, ANCHO - 2 * MARGEN, lienzo.height - 2 * MARGEN, 40);
  ctx.fill();
  ctx.restore();

  componer(ctx, completos, imagenLogo, true);

  const blob = await new Promise((resolver) => lienzo.toBlob(resolver, 'image/png'));
  const dia = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  return new File([blob], `cuentas-claras-${dia}.png`, { type: 'image/png' });
}
