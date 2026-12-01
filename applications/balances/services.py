"""Casos de uso del dominio: arma la respuesta de /procesar-gastos/ y el PDF."""

from __future__ import annotations

from .calculators import (
    Persona,
    agrupar_por_acreedor,
    calcular_reparto,
    calcular_transferencias,
    filas_por_deudor,
)
from .validators import validar_payload


def formatear_pesos(monto: int) -> str:
    """33000 -> "$33.000" (formato chileno)."""
    signo = "-" if monto < 0 else ""
    return f"{signo}${abs(monto):,}".replace(",", ".")


def unir_lista(nombres: list[str]) -> str:
    """["Ana", "Luis", "Pedro"] -> "Ana, Luis y Pedro"."""
    if len(nombres) <= 1:
        return "".join(nombres)
    return f"{', '.join(nombres[:-1])} y {nombres[-1]}"


def calcular(datos) -> dict:
    """
    Valida el payload y calcula reparto y transferencias.

    Lanza validators.PayloadInvalido o calculators.RepartoInvalido con un mensaje
    para el usuario.
    """
    entrada = validar_payload(datos)
    personas = calcular_reparto(
        entrada["gastos"],
        cupos=entrada["cupos"],
        topes=entrada["topes"],
        orden=entrada["orden"],
        cubren=entrada["cubren"],
        compartido=entrada["compartido"],
    )
    pagos = entrada["pagos"]
    transferencias = calcular_transferencias(personas, pagos)
    return {
        "gastos": entrada["gastos"],
        "personas": personas,
        "pagos": pagos,
        "transferencias": transferencias,
        # Lo hecho y lo pendiente, agrupado por quien transfiere (lo usa el PDF).
        "filas": filas_por_deudor(personas, pagos, transferencias),
        "total": sum(g["expense_amount"] for g in entrada["gastos"]),
        "notas": notas_del_reparto(personas, entrada["compartido"]),
    }


def resumen_aportes(aportes: list[tuple[str, int]]) -> str:
    """
    Quiénes cubren y cuánto, corto aunque sean muchos:
    - todos lo mismo (o $1 de diferencia por redondeo): "Bruno y Carla (~$4.167 cada uno)";
      con más de tres, "5 personas ($2.000 cada uno)";
    - montos distintos: hasta tres con su monto y "y N más".
    """
    nombres = [nombre for nombre, _ in aportes]
    montos = [monto for _, monto in aportes]
    if max(montos) - min(montos) <= 1:
        quienes = unir_lista(nombres) if len(nombres) <= 3 else f"{len(nombres)} personas"
        aprox = "" if max(montos) == min(montos) else "~"
        return f"{quienes} ({aprox}{formatear_pesos(max(montos))} cada uno)"
    detalle = [f"{nombre} ({formatear_pesos(monto)})" for nombre, monto in aportes]
    if len(detalle) <= 3:
        return unir_lista(detalle)
    return f"{', '.join(detalle[:3])} y {len(detalle) - 3} más"


def notas_del_reparto(personas: list[Persona], compartido: set[str] = frozenset()) -> list[str]:
    """Explica en palabras simples las excepciones: cupos y montos máximos."""
    notas = []

    con_cupos = [p for p in personas if p.cupos > 1]
    if con_cupos:
        primera, *resto = con_cupos
        partes = [f"{primera.nombre} paga por {primera.cupos} personas"]
        partes += [f"{p.nombre} por {p.cupos}" for p in resto]
        notas.append(unir_lista(partes) + ".")

    # Con montos explícitos, para que cualquiera pueda comprobar la cuenta:
    # "Lo que falta ($10.000) lo cubren Bruno ($5.000) y Carla ($5.000)."
    con_tope = [p for p in personas if p.con_tope]
    if con_tope:
        partes = [
            f"{p.nombre} no paga nada" if p.cuota == 0 else f"{p.nombre} paga como máximo {formatear_pesos(p.cuota)}"
            for p in con_tope
        ]
        cubren = [(p.nombre, p.cuota - p.cuota_base) for p in personas if not p.con_tope and p.cuota > p.cuota_base]
        falta = formatear_pesos(sum(monto for _, monto in cubren))
        texto = unir_lista(partes) + "."
        if len(cubren) == 1:
            texto += f" Lo que falta ({falta}) lo cubre {cubren[0][0]}."
        elif cubren:
            # Si se reparte según lo compartido, se dice: explica por qué los montos difieren.
            segun = all(p.nombre in compartido for p in con_tope)
            con_quien = unir_lista([p.nombre for p in con_tope])
            texto += f" Lo que falta ({falta}) lo cubren {resumen_aportes(cubren)}" + (
                f", según los gastos que compartieron con {con_quien}." if segun else ".")
        notas.append(texto)

    return notas


def procesar_gastos(datos) -> dict:
    """Respuesta de POST /procesar-gastos/."""
    resultado = calcular(datos)
    personas = resultado["personas"]
    transferencias = resultado["transferencias"]

    # Se mantiene el orden histórico: de quien más debe a quien más le deben.
    balances = {p.nombre: p.balance for p in sorted(personas, key=lambda p: p.balance)}

    return {
        "status": "success",
        "balances": balances,
        "resumen": agrupar_por_acreedor(transferencias),
        "total": resultado["total"],
        # Detalle por persona (mismos números que el paso 3).
        "personas": [
            {
                "nombre": p.nombre,
                "cupos": p.cupos,
                "cuota_base": p.cuota_base,
                "cuota": p.cuota,
                "pagado": p.pagado,
                "balance": p.balance,
                "tope": p.tope,
            }
            for p in personas
        ],
        # Quién le paga a quién (lo pendiente, ya descontados los pagos hechos).
        "transferencias": transferencias,
        # Transferencias ya hechas, en el orden en que se hicieron.
        "pagos": resultado["pagos"],
        # Excepciones explicadas en palabras (cupos, montos máximos).
        "notas": resultado["notas"],
    }


def generar_pdf(datos) -> tuple[bytes, str]:
    """Devuelve (contenido del PDF, nombre de archivo) con el resumen de pagos."""
    from .pdf import construir_pdf  # fpdf2 solo se carga si se pide un PDF

    return construir_pdf(calcular(datos))
