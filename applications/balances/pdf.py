"""
PDF con el resumen de pagos (paso 4, "Descargar PDF" / "Compartir PDF").

Se arma con fpdf2 usando Poppins y los colores de la página, para que se vea
igual en cualquier dispositivo y se pueda compartir como archivo.
Recibe lo que devuelve services.calcular().
"""

from __future__ import annotations

from pathlib import Path

from django.conf import settings
from django.utils import timezone
from fpdf import FPDF
from fpdf.enums import XPos, YPos
from PIL import Image

from .services import formatear_pesos, unir_lista

STATIC = Path(settings.BASE_DIR) / "static"
FUENTES = STATIC / "fonts" / "Poppins"
LOGO = STATIC / "img" / "logo.png"

# Colores de tailwind.config.js
AZUL_OSCURO = (10, 37, 64)      # primary.dark
AZUL = (0, 119, 255)            # primary
AZUL_CLARO = (241, 246, 251)    # primary.light
GRIS = (108, 117, 125)          # neutral.mid
GRIS_LINEA = (224, 224, 224)    # neutral.light
NARANJO = (255, 123, 107)       # secondary

MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
         "agosto", "septiembre", "octubre", "noviembre", "diciembre"]

MARGEN = 18
ANCHO = 210 - 2 * MARGEN


class _Documento(FPDF):
    def __init__(self, total_paginas: int | None = None):
        super().__init__(orientation="P", unit="mm", format="A4")
        self.total_paginas = total_paginas
        for familia, archivo in (("Poppins", "Regular"), ("PoppinsMedio", "Medium"),
                                 ("PoppinsSemi", "SemiBold"), ("PoppinsNegrita", "Bold")):
            self.add_font(familia, "", str(FUENTES / f"Poppins-{archivo}.ttf"))
        self.set_margins(MARGEN, MARGEN, MARGEN)
        self.set_auto_page_break(auto=True, margin=20)
        self.set_title("Resumen de pagos - Cuentas Claras")
        self.set_creator("Cuentas Claras")

    # --- Utilidades ---------------------------------------------------------
    def fuente(self, familia="Poppins", tamano=10, color=AZUL_OSCURO):
        self.set_font(familia, "", tamano)
        self.set_text_color(*color)

    def alto_texto(self, ancho, alto_linea, texto) -> float:
        return self.multi_cell(ancho, alto_linea, texto, dry_run=True, output="HEIGHT")

    def asegurar_espacio(self, alto):
        if self.get_y() + alto > self.h - self.b_margin:
            self.add_page()

    def linea(self, color=GRIS_LINEA, grosor=0.25):
        self.set_draw_color(*color)
        self.set_line_width(grosor)
        self.line(MARGEN, self.get_y(), MARGEN + ANCHO, self.get_y())

    def etiqueta_seccion(self, texto):
        self.asegurar_espacio(22)
        self.ln(7)
        self.fuente("PoppinsSemi", 7.5, GRIS)
        self.set_char_spacing(1.2)
        self.cell(ANCHO, 5, texto.upper(), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        self.set_char_spacing(0)
        self.ln(1.5)

    def footer(self):
        self.set_y(-14)
        self.fuente("Poppins", 7.5, GRIS)
        self.cell(ANCHO / 2, 5, "Hecho con Cuentas Claras")
        # El total se conoce en una segunda pasada (ver construir_pdf): con el
        # alias {nb} la alineación a la derecha queda corrida.
        de = f" de {self.total_paginas}" if self.total_paginas else ""
        self.cell(ANCHO / 2, 5, f"Página {self.page_no()}{de}", align="R")


def _logo_chico() -> Image.Image:
    """El logo original es grande; a 9 mm de alto basta con ~110 px."""
    logo = Image.open(LOGO)
    logo.thumbnail((120, 120))
    return logo


def _fecha_larga(fecha) -> str:
    return f"{fecha.day} de {MESES[fecha.month - 1]} de {fecha.year}"


def _encabezado(pdf: _Documento, resultado: dict, fecha):
    y = pdf.get_y()
    if LOGO.exists():
        pdf.image(_logo_chico(), x=MARGEN, y=y, h=9)
    pdf.set_xy(MARGEN + 11, y + 1.2)
    pdf.fuente("PoppinsSemi", 12)
    pdf.cell(80, 7, "Cuentas Claras")
    pdf.set_xy(MARGEN, y + 1.2)
    pdf.fuente("Poppins", 9, GRIS)
    pdf.cell(ANCHO, 7, _fecha_larga(fecha), align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.ln(9)
    pdf.fuente("PoppinsNegrita", 22)
    pdf.cell(ANCHO, 10, "Resumen de pagos", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    personas = [p for p in resultado["personas"] if p.cuota_base > 0 or p.pagado > 0]
    gastos = resultado["gastos"]
    detalle = (f"{len(personas)} {'persona' if len(personas) == 1 else 'personas'} · "
               f"{len(gastos)} {'gasto' if len(gastos) == 1 else 'gastos'} · "
               f"Total {formatear_pesos(resultado['total'])}")
    pdf.fuente("Poppins", 10, GRIS)
    pdf.cell(ANCHO, 6, detalle, new_x=XPos.LMARGIN, new_y=YPos.NEXT)


def _marca_hecha(pdf: _Documento, x: float, y: float):
    """Círculo con un check, como la marca de "hecha" en la pantalla."""
    pdf.set_fill_color(*AZUL_OSCURO)
    pdf.ellipse(x, y, 4.2, 4.2, style="F")
    pdf.set_draw_color(255, 255, 255)
    pdf.set_line_width(0.5)
    pdf.polyline([(x + 1.1, y + 2.2), (x + 1.8, y + 2.9), (x + 3.1, y + 1.4)])


def _avance(pdf: _Documento, resultado: dict):
    """Con transferencias ya hechas: "1 de 3 hechas · Faltan $12.000" (o "Todo pagado")."""
    hechas = len(resultado["pagos"])
    if not hechas:
        return
    pendientes = resultado["transferencias"]
    if pendientes:
        falta = formatear_pesos(sum(t["monto"] for t in pendientes))
        texto = f"{hechas} de {hechas + len(pendientes)} hechas · Faltan {falta}"
    else:
        texto = "Todo pagado: todas las transferencias están hechas."
    pdf.fuente("Poppins", 9.5, GRIS)
    pdf.cell(ANCHO, 6, texto, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.ln(1)


def _transferencias(pdf: _Documento, resultado: dict):
    pdf.etiqueta_seccion("Quién le paga a quién")

    # Lo ya hecho (con su marca) y lo pendiente, agrupado por quien transfiere.
    grupos = resultado["filas"]
    if not grupos:
        pdf.fuente("Poppins", 10.5)
        pdf.multi_cell(ANCHO, 6, "Nadie le debe a nadie: cada uno pagó justo lo suyo.",
                       new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        return

    _avance(pdf, resultado)
    ancho_monto = 34
    ancho_texto = ANCHO - ancho_monto - 8
    sangria = 6.5  # espacio para la marca de "hecha"
    pdf.linea()
    for deudor, filas in grupos:
        alto_nombre = pdf.alto_texto(ancho_texto, 6, deudor)
        pdf.asegurar_espacio(alto_nombre + 7 * len(filas) + 6)
        pdf.ln(3)
        todas_hechas = all(fila["hecha"] for fila in filas)
        pdf.fuente("PoppinsSemi", 11.5, GRIS if todas_hechas else AZUL_OSCURO)
        pdf.multi_cell(ancho_texto, 6, deudor, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        for fila in filas:
            hecha = fila["hecha"]
            x = MARGEN + (sangria if hecha else 0)
            texto = f"ya le transfirió a {fila['acreedor']}" if hecha else f"le transfiere a {fila['acreedor']}"
            pdf.fuente("Poppins", 10, GRIS)
            alto = max(pdf.alto_texto(ancho_texto - (x - MARGEN), 6, texto), 6)
            y = pdf.get_y()
            if hecha:
                _marca_hecha(pdf, MARGEN, y + 0.9)
            pdf.set_xy(x, y)
            pdf.multi_cell(ancho_texto - (x - MARGEN), 6, texto, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
            pdf.set_xy(MARGEN + ANCHO - ancho_monto, y)
            pdf.fuente("PoppinsSemi", 12, GRIS if hecha else AZUL_OSCURO)
            pdf.cell(ancho_monto, 6, formatear_pesos(fila["monto"]), align="R")
            pdf.set_xy(MARGEN, y + alto + 0.5)
        pdf.ln(2.5)
        pdf.linea()


def _notas(pdf: _Documento, resultado: dict):
    if not resultado["notas"]:
        return
    texto = "\n".join(resultado["notas"])
    pdf.fuente("Poppins", 9, AZUL_OSCURO)
    alto = pdf.alto_texto(ANCHO - 10, 5, texto) + 8
    pdf.ln(5)
    pdf.asegurar_espacio(alto)
    pdf.set_fill_color(*AZUL_CLARO)
    pdf.rect(MARGEN, pdf.get_y(), ANCHO, alto, style="F", round_corners=True, corner_radius=3)
    pdf.set_xy(MARGEN + 5, pdf.get_y() + 4)
    pdf.multi_cell(ANCHO - 10, 5, texto, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.ln(4)


def _inicio(x: float, alineacion: str) -> float:
    """Columnas a la derecha dejan el espacio entre columnas a su izquierda, para
    que los montos queden alineados con el borde derecho de la página."""
    return x + 2 if alineacion == "R" else x


def _fila_tabla(pdf: _Documento, columnas: list[tuple[float, str, str, tuple, str]], alto_minimo=10):
    """
    columnas: [(ancho, texto principal, texto secundario, color principal, alineación)].
    Cada celda puede tener una segunda línea chica en gris.
    """
    altos = []
    for ancho, principal, secundario, _, _ in columnas:
        pdf.fuente("PoppinsMedio", 10)
        alto = pdf.alto_texto(ancho - 2, 5.5, principal)
        if secundario:
            pdf.fuente("Poppins", 8)
            alto += pdf.alto_texto(ancho - 2, 4.2, secundario)
        altos.append(alto)
    alto_fila = max(max(altos) + 4, alto_minimo)
    pdf.asegurar_espacio(alto_fila)

    y = pdf.get_y()
    x = MARGEN
    for ancho, principal, secundario, color, alineacion in columnas:
        pdf.set_xy(_inicio(x, alineacion), y + 2)
        pdf.fuente("PoppinsMedio", 10, color)
        pdf.multi_cell(ancho - 2, 5.5, principal, align=alineacion, new_x=XPos.LEFT, new_y=YPos.NEXT)
        if secundario:
            pdf.fuente("Poppins", 8, GRIS)
            pdf.multi_cell(ancho - 2, 4.2, secundario, align=alineacion, new_x=XPos.LEFT, new_y=YPos.NEXT)
        x += ancho
    pdf.set_xy(MARGEN, y + alto_fila)
    pdf.linea()


def _encabezado_tabla(pdf: _Documento, columnas: list[tuple[float, str, str]]):
    pdf.asegurar_espacio(20)
    pdf.fuente("PoppinsSemi", 8, GRIS)
    x = MARGEN
    y = pdf.get_y()
    for ancho, texto, alineacion in columnas:
        pdf.set_xy(_inicio(x, alineacion), y)
        pdf.cell(ancho - 2, 6, texto, align=alineacion)
        x += ancho
    pdf.set_xy(MARGEN, y + 7)
    pdf.linea()


def _personas(pdf: _Documento, resultado: dict):
    personas = [p for p in resultado["personas"] if p.cuota_base > 0 or p.pagado > 0]
    pdf.etiqueta_seccion("Cuánto le tocó a cada uno")
    anchos = (ANCHO - 3 * 36, 36, 36, 36)
    _encabezado_tabla(pdf, [(anchos[0], "Persona", "L"), (anchos[1], "Su parte", "R"),
                            (anchos[2], "Pagó", "R"), (anchos[3], "Resultado", "R")])
    for p in personas:
        extras = []
        if p.cupos > 1:
            extras.append(f"paga por {p.cupos} personas")
        if p.con_tope:
            extras.append("no paga" if p.cuota == 0 else f"máximo {formatear_pesos(p.cuota)}")
        if p.balance > 0:
            resultado_texto, color = f"Recibe {formatear_pesos(p.balance)}", AZUL
        elif p.balance < 0:
            resultado_texto, color = f"Paga {formatear_pesos(-p.balance)}", AZUL_OSCURO
        else:
            resultado_texto, color = "Al día", GRIS
        _fila_tabla(pdf, [
            (anchos[0], p.nombre, " · ".join(extras), AZUL_OSCURO, "L"),
            (anchos[1], formatear_pesos(p.cuota), "", AZUL_OSCURO, "R"),
            (anchos[2], formatear_pesos(p.pagado), "", AZUL_OSCURO, "R"),
            (anchos[3], resultado_texto, "", color, "R"),
        ])


def descripcion_entre(participantes: list[str], personas) -> str:
    """
    "entre todos" solo si el gasto incluye a todo el grupo (también a quienes no
    tienen gastos); si no, los nombres. Ej.: una cena de Ana, Benjamín y Cami en
    un grupo de cinco dice "entre Ana, Benjamín y Cami".
    """
    unicos = list(dict.fromkeys(participantes))
    grupo = {p.nombre for p in personas}
    if set(unicos) == grupo:
        return "entre todos"
    return f"entre {unir_lista(unicos)}"


def _gastos(pdf: _Documento, resultado: dict):
    pdf.etiqueta_seccion("Gastos")
    anchos = (ANCHO - 56, 56)
    _encabezado_tabla(pdf, [(anchos[0], "Gasto", "L"), (anchos[1], "Monto", "R")])
    gastos = resultado["gastos"]
    for indice, gasto in enumerate(gastos):
        if indice == len(gastos) - 1:
            pdf.asegurar_espacio(24)  # que el Total no quede solo en otra página
        entre = descripcion_entre(gasto["participants"], resultado["personas"])
        propina = gasto.get("propina", 0)
        _fila_tabla(pdf, [
            (anchos[0], gasto["expense_name"] or "Gasto", f"Pagó {gasto['payer']} · {entre}", AZUL_OSCURO, "L"),
            (anchos[1], formatear_pesos(gasto["expense_amount"]),
             f"incluye propina de {formatear_pesos(propina)}" if propina else "", AZUL_OSCURO, "R"),
        ])
    pdf.ln(3)
    pdf.fuente("PoppinsSemi", 11)
    pdf.cell(ANCHO / 2, 7, "Total")
    pdf.cell(ANCHO / 2, 7, formatear_pesos(resultado["total"]), align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)


def _dibujar(resultado: dict, fecha, total_paginas: int | None = None) -> _Documento:
    pdf = _Documento(total_paginas)
    pdf.add_page()
    _encabezado(pdf, resultado, fecha)
    _transferencias(pdf, resultado)
    _notas(pdf, resultado)
    _personas(pdf, resultado)
    _gastos(pdf, resultado)
    return pdf


def construir_pdf(resultado: dict, fecha=None) -> tuple[bytes, str]:
    """Devuelve (bytes del PDF, nombre de archivo)."""
    fecha = fecha or timezone.localdate()
    paginas = _dibujar(resultado, fecha).pages_count
    pdf = _dibujar(resultado, fecha, total_paginas=paginas)
    return bytes(pdf.output()), f"cuentas-claras-{fecha.isoformat()}.pdf"
