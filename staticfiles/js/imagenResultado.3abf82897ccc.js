// imagenResultado.js
// Dibuja el resumen "¿Quién le paga a quién?" como imagen PNG, con el mismo
// estilo de la página, para compartirla (por ejemplo, en WhatsApp).
// Si ya hay transferencias hechas, se ve como en la pantalla: el avance ("1 de 3
// hechas · Faltan $3.200", con su barra), un check en lo hecho (tachado) y un
// círculo vacío en lo pendiente. Si nadie ha transferido, solo quién le paga a quién.
// Usa solo <canvas>: no necesita librerías.
import { formatearPesos } from "./format.a12041e29037.js";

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
  notas: '#f1f6fb',
  exito: '#48cae4',                // accent.success: "Todo pagado"
  marca: 'rgba(108, 117, 125, 0.4)' // círculo de lo pendiente (como en la pantalla)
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

function check(ctx, cx, cy, escala = 1) {
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 7 * escala, cy + 1 * escala);
  ctx.lineTo(cx - 2 * escala, cy + 6 * escala);
  ctx.lineTo(cx + 8 * escala, cy - 6 * escala);
  ctx.stroke();
}

// Marca de cada transferencia: check sobre círculo lleno (hecha) o círculo vacío (pendiente).
function marca(ctx, cx, cy, hecha) {
  ctx.beginPath();
  ctx.arc(cx, cy, hecha ? 17 : 15, 0, Math.PI * 2);
  if (hecha) {
    ctx.fillStyle = COLOR.texto;
    ctx.fill();
    check(ctx, cx, cy);
  } else {
    ctx.strokeStyle = COLOR.marca;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
}

// Recorre el diseño completo. Si `ctx` dibuja, pinta; siempre devuelve el alto.
function componer(ctx, datos, imagenLogo, dibujar) {
  const { filas: grupos, notas, total, fecha } = datos;
  const todas = grupos.flatMap(([, filas]) => filas);
  const hechas = todas.filter((f) => f.hecha).length;
  const conEstado = hechas > 0; // marcas y avance solo si alguien ya transfirió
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

  // Avance, como en la pantalla: "1 de 3 hechas" y "Faltan $3.200" con la barra
  // debajo; al completar, "Todo pagado" con la barra llena.
  if (conEstado) {
    const completo = hechas === todas.length;
    if (dibujar) {
      if (completo) {
        ctx.fillStyle = COLOR.exito;
        ctx.beginPath();
        ctx.arc(X0 + 16, y + 13, 16, 0, Math.PI * 2);
        ctx.fill();
        check(ctx, X0 + 16, y + 13, 0.85);
        ctx.fillStyle = COLOR.texto;
        ctx.font = fuente(500, 28);
        ctx.fillText('Todo pagado', X0 + 44, y + 1);
      } else {
        ctx.fillStyle = COLOR.texto;
        ctx.font = fuente(500, 28);
        ctx.fillText(`${hechas} de ${todas.length} hechas`, X0, y + 1);
        const falta = todas.filter((f) => !f.hecha).reduce((suma, f) => suma + f.monto, 0);
        ctx.fillStyle = COLOR.gris;
        ctx.font = fuente(400, 28);
        ctx.textAlign = 'right';
        ctx.fillText(`Faltan ${formatearPesos(falta)}`, X1, y + 1);
        ctx.textAlign = 'left';
      }
      ctx.fillStyle = COLOR.linea;
      rectanguloRedondo(ctx, X0, y + 54, CONTENIDO, 12, 6);
      ctx.fill();
      ctx.fillStyle = completo ? COLOR.exito : COLOR.texto;
      rectanguloRedondo(ctx, X0, y + 54, Math.max(12, CONTENIDO * (hechas / todas.length)), 12, 6);
      ctx.fill();
    }
    y += 54 + 12 + 40;
  }

  const linea = (posicion) => {
    if (!dibujar) return;
    ctx.fillStyle = COLOR.linea;
    ctx.fillRect(X0, posicion, CONTENIDO, 2);
  };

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
      const todasHechas = pagos.every((t) => t.hecha);
      if (dibujar) {
        ctx.font = fuente(600, 36);
        ctx.fillStyle = todasHechas ? COLOR.gris : COLOR.texto;
        ctx.fillText(recortar(ctx, deudor, CONTENIDO), X0, y);
      }
      y += 54;

      pagos.forEach((t) => {
        const { hecha } = t;
        if (dibujar) {
          const monto = formatearPesos(t.monto);
          ctx.font = fuente(600, 36);
          const anchoMonto = ctx.measureText(monto).width;
          ctx.fillStyle = hecha ? COLOR.gris : COLOR.texto;
          ctx.textAlign = 'right';
          ctx.fillText(monto, X1, y);
          ctx.textAlign = 'left';

          let x = X0;
          // Centros medidos con Poppins: el texto (30 px, arriba en y + 3) tiene su
          // centro visual en y + 16, igual que la marca en la pantalla.
          if (conEstado) {
            marca(ctx, X0 + 17, y + 16, hecha);
            x += 54;
          }

          // "le transfiere a" en gris y el nombre destacado, como en la pantalla.
          const prefijo = 'le transfiere a ';
          ctx.font = fuente(400, 30);
          const anchoPrefijo = ctx.measureText(prefijo).width;
          ctx.fillStyle = COLOR.gris;
          ctx.fillText(prefijo, x, y + 3);
          ctx.font = fuente(500, 30);
          const nombre = recortar(ctx, t.acreedor, X1 - anchoMonto - 32 - x - anchoPrefijo);
          ctx.fillStyle = hecha ? COLOR.gris : COLOR.texto;
          ctx.fillText(nombre, x + anchoPrefijo, y + 3);

          if (hecha) {
            // Tachado, como en la pantalla.
            ctx.fillStyle = COLOR.gris;
            ctx.fillRect(x, y + 18, anchoPrefijo + ctx.measureText(nombre).width, 2);
            ctx.fillRect(X1 - anchoMonto, y + 18, anchoMonto, 2);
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

// datos: { filas: [[deudor, filas]] (ver filasPorDeudor en calculos.js), notas, total }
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
