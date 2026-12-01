import json
import random
from fractions import Fraction
from pathlib import Path

from django.test import Client, SimpleTestCase

from .calculators import (
    Persona,
    RepartoInvalido,
    calcular_reparto,
    calcular_transferencias,
    filas_por_deudor,
    repartir_entero,
)
from .validators import PayloadInvalido, validar_payload

CASOS = json.loads((Path(__file__).parent / "casos_reparto.json").read_text(encoding="utf-8"))["casos"]
CASOS_PAGOS = json.loads((Path(__file__).parent / "casos_pagos.json").read_text(encoding="utf-8"))["casos"]


def entrada_de(caso):
    """Convierte un caso del JSON al formato que recibe calcular_reparto."""
    return validar_payload({"expenses": caso["gastos"], "people": caso["personas"], "caps": caso["topes"],
                            "covered_by": caso.get("cubren"), "cover_split": caso.get("forma")})


def reparto(caso):
    entrada = entrada_de(caso)
    return calcular_reparto(entrada["gastos"], cupos=entrada["cupos"], topes=entrada["topes"],
                            orden=entrada["orden"], cubren=entrada["cubren"],
                            compartido=entrada["compartido"])


def gasto(nombre, monto, pagador, participantes):
    return {"expense_name": nombre, "expense_amount": monto, "payer": pagador, "participants": participantes}


class RepartirEnteroTests(SimpleTestCase):
    def test_suma_exacta_y_resto_mayor(self):
        self.assertEqual(repartir_entero(10000, [1, 1, 1]), [3334, 3333, 3333])
        self.assertEqual(repartir_entero(30000, [3, 1, 1]), [18000, 6000, 6000])

    def test_empate_de_restos_favorece_al_primero(self):
        self.assertEqual(repartir_entero(100, [1, 2, 1, 2]), [17, 33, 17, 33])

    def test_total_o_pesos_en_cero(self):
        self.assertEqual(repartir_entero(0, [1, 2]), [0, 0])
        self.assertEqual(repartir_entero(500, [0, 0]), [0, 0])


class CasosCompartidosTests(SimpleTestCase):
    """Mismos casos que debe cumplir static/js/calculos.js (vista previa del paso 3)."""

    def test_casos(self):
        for caso in CASOS:
            with self.subTest(caso=caso["nombre"]):
                if caso.get("invalido"):
                    with self.assertRaises(RepartoInvalido):
                        reparto(caso)
                    continue

                personas = reparto(caso)
                cuotas = {p.nombre: p.cuota for p in personas if p.cuota or p.nombre in caso["cuotas"]}
                self.assertEqual(cuotas, caso["cuotas"])
                total = sum(g["expense_amount"] for g in caso["gastos"])
                self.assertEqual(sum(p.cuota for p in personas), total)

    def test_nadie_queda_a_un_peso_o_mas_del_monto_exacto(self):
        # Sin topes, cada cuota está a menos de $1 de lo exacto (fracción), aunque
        # haya muchos gastos con restos: el redondeo se hace una sola vez.
        azar = random.Random(7)
        nombres = list("ABCDEFGH")
        for _ in range(500):
            gente = nombres[:azar.randint(2, 8)]
            cupos = {n: azar.randint(1, 4) for n in gente}
            gastos = [
                gasto(f"g{i}", azar.randint(1, 200000), azar.choice(gente), azar.sample(gente, azar.randint(1, len(gente))))
                for i in range(azar.randint(1, 10))
            ]
            exacto = {n: Fraction(0) for n in gente}
            for g in gastos:
                suma = sum(cupos[n] for n in g["participants"])
                for n in g["participants"]:
                    exacto[n] += Fraction(g["expense_amount"] * cupos[n], suma)
            personas = calcular_reparto(gastos, cupos=cupos, orden=gente)
            self.assertEqual(sum(p.cuota for p in personas), sum(g["expense_amount"] for g in gastos))
            for p in personas:
                self.assertLess(abs(p.cuota - exacto[p.nombre]), 1, (p.nombre, gastos))


class TransferenciasTests(SimpleTestCase):
    def assertCuadra(self, personas, transferencias):
        """Las transferencias dejan a todos en cero y no sobran pagos."""
        saldo = {p.nombre: p.balance for p in personas}
        self.assertEqual(sum(saldo.values()), 0)
        for t in transferencias:
            self.assertGreater(t["monto"], 0)
            saldo[t["deudor"]] += t["monto"]
            saldo[t["acreedor"]] -= t["monto"]
        self.assertTrue(all(valor == 0 for valor in saldo.values()), saldo)
        con_saldo = sum(1 for p in personas if p.balance != 0)
        self.assertLessEqual(len(transferencias), max(con_saldo - 1, 0))

    def test_escenarios_basicos(self):
        casos = [
            # Ana paga $12.000 por ella y Luis: Luis le debe la mitad.
            ([gasto("Almuerzo", 12000, "Ana", ["Ana", "Luis"])],
             {"Luis": -6000, "Ana": 6000},
             [{"deudor": "Luis", "acreedor": "Ana", "monto": 6000}]),
            # Cena $18.000 (Ana) y taxi $6.000 (Luis) entre tres.
            ([gasto("Cena", 18000, "Ana", ["Ana", "Luis", "Carlos"]),
              gasto("Taxi", 6000, "Luis", ["Ana", "Luis", "Carlos"])],
             {"Carlos": -8000, "Luis": -2000, "Ana": 10000},
             [{"deudor": "Carlos", "acreedor": "Ana", "monto": 8000},
              {"deudor": "Luis", "acreedor": "Ana", "monto": 2000}]),
            # Cada uno pagó lo suyo: nadie debe nada.
            ([gasto("Desayuno", 2500, "Ana", ["Ana"]),
              gasto("Almuerzo", 4000, "Luis", ["Luis"]),
              gasto("Cena", 6000, "Carlos", ["Carlos"])],
             {"Ana": 0, "Luis": 0, "Carlos": 0},
             []),
            # Cabaña de $200.000 entre cuatro, paga Ana.
            ([gasto("Cabaña", 200000, "Ana", ["Ana", "Luis", "Carlos", "Sofía"])],
             {"Ana": 150000, "Luis": -50000, "Carlos": -50000, "Sofía": -50000},
             [{"deudor": "Luis", "acreedor": "Ana", "monto": 50000},
              {"deudor": "Carlos", "acreedor": "Ana", "monto": 50000},
              {"deudor": "Sofía", "acreedor": "Ana", "monto": 50000}]),
        ]
        for gastos, balances, transferencias in casos:
            with self.subTest(gastos=[g["expense_name"] for g in gastos]):
                personas = calcular_reparto(gastos)
                self.assertEqual({p.nombre: p.balance for p in personas}, balances)
                self.assertEqual(calcular_transferencias(personas), transferencias)

    def test_sin_diferencias_de_un_peso(self):
        # Caso real que antes dejaba $1 descuadrado (Isidora debía $7.285 y pagaba $7.284).
        gastos = [
            gasto("Doggis", 65520, "Alberto", ["Pedro", "Ignacia", "Alberto", "Ángel"]),
            gasto("Fantasilandia", 124970, "Ángel", ["Pedro", "Tamara", "Joaquín", "Alberto", "Isidora", "Ángel"]),
            gasto("Locomoción", 36420, "Isidora", ["Pedro", "Joaquín", "Isidora", "Ángel"]),
            gasto("Hospedaje", 96400, "Tamara", ["Pedro", "Tamara", "Ignacia", "Joaquín", "Alberto", "Isidora", "Ángel"]),
        ]
        personas = calcular_reparto(gastos)
        self.assertCuadra(personas, calcular_transferencias(personas))
        # Mismos balances que daban las pruebas antiguas, salvo Isidora: antes
        # quedaba en -7.285 y los balances sumaban -1; ahora suman 0.
        self.assertEqual({p.nombre: p.balance for p in personas}, {
            "Pedro": -60085, "Joaquín": -43705, "Ignacia": -30151, "Isidora": -7284,
            "Alberto": 14540, "Tamara": 61800, "Ángel": 64885,
        })
        self.assertEqual(len(calcular_transferencias(personas)), 6)

    def test_pagador_que_no_participa_aparece_en_el_resultado(self):
        # B paga algo que consume solo A: B igual debe aparecer, con su crédito.
        personas = calcular_reparto([gasto("Regalo", 151285, "B", ["A"]), gasto("Café", 12212, "A", ["A"])])
        self.assertEqual({p.nombre: p.balance for p in personas}, {"A": -151285, "B": 151285})
        self.assertEqual(calcular_transferencias(personas), [{"deudor": "A", "acreedor": "B", "monto": 151285}])

    def test_empareja_montos_iguales_primero(self):
        # Balances: A +25.000, C +15.000, B -15.000, D -15.000, E -5.000, F -5.000.
        # B y C tienen el mismo monto: se saldan con un solo pago directo.
        gastos = [
            gasto("Uno", 30000, "A", ["A", "B", "C", "D", "E", "F"]),
            gasto("Dos", 20000, "C", ["B", "D"]),
        ]
        personas = calcular_reparto(gastos)
        transferencias = calcular_transferencias(personas)
        self.assertCuadra(personas, transferencias)
        self.assertIn({"deudor": "B", "acreedor": "C", "monto": 15000}, transferencias)
        self.assertEqual(len(transferencias), 4)

    def test_cupos_y_topes_en_balances(self):
        caso = next(c for c in CASOS if c["nombre"].startswith("Familia"))
        entrada = entrada_de(caso)
        personas = calcular_reparto(entrada["gastos"], cupos=entrada["cupos"], topes={"Luis": 0}, orden=entrada["orden"])
        luis = next(p for p in personas if p.nombre == "Luis")
        self.assertEqual(luis.cuota, 0)
        self.assertEqual(luis.balance, 30000)  # pagó las entradas y no le toca nada
        self.assertCuadra(personas, calcular_transferencias(personas))


def personas_con_saldos(saldos):
    """[(nombre, saldo)] -> Personas cuyo balance (pagó − su parte) es ese saldo."""
    return [Persona(nombre=nombre, pagado=saldo) for nombre, saldo in saldos]


def como_pagos(lista):
    return [{"deudor": de, "acreedor": a, "monto": monto} for de, a, monto in lista]


class PagosHechosTests(SimpleTestCase):
    """Transferencias ya hechas (regla 6). Mismos casos que static/js/calculos.js."""

    def assertCuadra(self, saldos, pagos, pendientes):
        """Lo pagado más lo pendiente deja a todos en cero."""
        saldo = dict(saldos)
        for t in pagos + pendientes:
            self.assertGreater(t["monto"], 0)
            saldo[t["deudor"]] += t["monto"]
            saldo[t["acreedor"]] -= t["monto"]
        self.assertTrue(all(valor == 0 for valor in saldo.values()), saldo)

    def test_casos_compartidos(self):
        for caso in CASOS_PAGOS:
            with self.subTest(caso=caso["nombre"]):
                personas = personas_con_saldos(caso["saldos"])
                pagos = como_pagos(caso["pagos"])
                pendientes = calcular_transferencias(personas, pagos)
                self.assertEqual(pendientes, como_pagos(caso["pendientes"]))
                self.assertCuadra(caso["saldos"], pagos, pendientes)
                filas = [[deudor, [[f["acreedor"], f["monto"], f["hecha"]] for f in grupo]]
                         for deudor, grupo in filas_por_deudor(personas, pagos, pendientes)]
                self.assertEqual(filas, caso["filas"])

    def test_marcar_como_hecha_nunca_cambia_las_demas(self):
        # Se marcan las pendientes una a una, en cualquier orden: cada vez
        # desaparece justo esa y las demás quedan iguales. También después de
        # pagos que obligan a recalcular (como cuando cambia un gasto).
        azar = random.Random(11)
        for _ in range(400):
            n = azar.randint(2, 8)
            escala = azar.choice([3, 10, 1000, 50000])
            saldos = [azar.randint(-escala, escala) for _ in range(n - 1)]
            saldos.append(-sum(saldos))
            saldos = [(f"P{i}", s) for i, s in enumerate(saldos)]
            personas = personas_con_saldos(saldos)
            pagos = [{"deudor": f"P{azar.randrange(n)}", "acreedor": f"P{azar.randrange(n)}",
                      "monto": azar.randint(1, escala)} for _ in range(azar.randint(0, 2))]
            pagos = [p for p in pagos if p["deudor"] != p["acreedor"]]
            pendientes = calcular_transferencias(personas, pagos)
            self.assertCuadra(saldos, pagos, pendientes)
            while pendientes:
                elegida = azar.choice(pendientes)
                pagos.append(dict(elegida))
                despues = calcular_transferencias(personas, pagos)
                esperadas = list(pendientes)
                esperadas.remove(elegida)
                self.assertEqual(despues, esperadas)
                pendientes = despues
            self.assertCuadra(saldos, pagos, [])

    def test_las_filas_no_se_mueven_al_marcar(self):
        azar = random.Random(5)
        for _ in range(200):
            n = azar.randint(2, 7)
            saldos = [azar.randint(-40, 40) for _ in range(n - 1)]
            saldos.append(-sum(saldos))
            personas = personas_con_saldos([(f"P{i}", s) for i, s in enumerate(saldos)])
            pagos = []
            pendientes = calcular_transferencias(personas, pagos)

            def filas():
                return [(f["deudor"], f["acreedor"], f["monto"])
                        for _, grupo in filas_por_deudor(personas, pagos, pendientes) for f in grupo]

            while pendientes:
                antes = filas()
                pagos.append(dict(azar.choice(pendientes)))
                pendientes = calcular_transferencias(personas, pagos)
                self.assertEqual(filas(), antes)

    def test_respuesta_con_pagos(self):
        from .services import procesar_gastos
        base = {
            "expenses": [gasto("Cena", 30000, "Camila", ["Camila", "Esteban", "Rocío"])],
            "payments": [{"from": "Esteban", "to": "Camila", "amount": 10000}],
        }
        datos = procesar_gastos(base)
        self.assertEqual(datos["transferencias"], [{"deudor": "Rocío", "acreedor": "Camila", "monto": 10000}])
        self.assertEqual(datos["pagos"], [{"deudor": "Esteban", "acreedor": "Camila", "monto": 10000}])
        # La cena subió $300 después de pagar: Esteban debe $100 más.
        base["expenses"][0]["expense_amount"] = 30300
        datos = procesar_gastos(base)
        self.assertEqual(datos["transferencias"], [
            {"deudor": "Esteban", "acreedor": "Camila", "monto": 100},
            {"deudor": "Rocío", "acreedor": "Camila", "monto": 10100},
        ])
        # El saldo de cada uno no cambia con los pagos: es lo que pagó menos su parte.
        self.assertEqual(datos["balances"], {"Esteban": -10100, "Rocío": -10100, "Camila": 20200})


class ValidarPayloadTests(SimpleTestCase):
    def assertInvalido(self, datos, fragmento):
        with self.assertRaises(PayloadInvalido) as contexto:
            validar_payload(datos)
        self.assertIn(fragmento, str(contexto.exception).lower())

    def test_formato_antiguo_sin_people_ni_caps(self):
        entrada = validar_payload({"expenses": [gasto("Cena", 1000, "Ana", ["Ana"])]})
        self.assertEqual(entrada["cupos"], {})
        self.assertEqual(entrada["topes"], {})

    def test_errores(self):
        base = gasto("Cena", 1000, "Ana", ["Ana", "Luis"])
        self.assertInvalido({}, "lista de gastos")
        self.assertInvalido({"expenses": []}, "lista de gastos")
        self.assertInvalido({"expenses": [{**base, "expense_amount": 0}]}, "monto entero mayor a 0")
        self.assertInvalido({"expenses": [{**base, "expense_amount": True}]}, "monto entero mayor a 0")
        self.assertInvalido({"expenses": [{**base, "payer": ""}]}, "quién pagó")
        self.assertInvalido({"expenses": [{**base, "participants": []}]}, "al menos una persona")
        self.assertInvalido({"expenses": [base], "people": [{"name": "Ana", "headcount": 0}]}, "entre 1 y")
        self.assertInvalido({"expenses": [base], "people": [{"name": "Ana"}, {"name": "Ana"}]}, "repetido")
        self.assertInvalido({"expenses": [base], "caps": {"Ana": -1}}, "mayor o igual a 0")
        self.assertInvalido({"expenses": [base], "covered_by": {"Ana": []}}, "al menos una persona que cubra")
        self.assertInvalido({"expenses": [base], "covered_by": {"Ana": "Luis"}}, "quienes cubren")
        self.assertInvalido({"expenses": [base], "cover_split": {"Ana": "mitad"}}, "forma de repartir")
        self.assertInvalido({"expenses": [base], "cover_split": {"Ana": "proportional"}}, "forma de repartir")
        pago = {"from": "Luis", "to": "Ana", "amount": 500}
        self.assertInvalido({"expenses": [base], "payments": pago}, "transferencias hechas")
        self.assertInvalido({"expenses": [base], "payments": [{**pago, "to": "Luis"}]}, "quién la hizo")
        self.assertInvalido({"expenses": [base], "payments": [{**pago, "from": ""}]}, "quién la hizo")
        self.assertInvalido({"expenses": [base], "payments": [{**pago, "to": "Pedro"}]}, "no está en el grupo")
        self.assertInvalido({"expenses": [base], "payments": [{**pago, "amount": 0}]}, "monto entero")
        self.assertInvalido({"expenses": [base], "payments": [{**pago, "amount": 1.5}]}, "monto entero")
        self.assertEqual(validar_payload({"expenses": [base], "payments": [pago]})["pagos"],
                         [{"deudor": "Luis", "acreedor": "Ana", "monto": 500}])


class ProcesarGastosViewTests(SimpleTestCase):
    url = "/procesar-gastos/"

    def post(self, datos):
        cuerpo = datos if isinstance(datos, str) else json.dumps(datos)
        return Client().post(self.url, data=cuerpo, content_type="application/json")

    def test_formato_antiguo_sigue_funcionando(self):
        respuesta = self.post({"expenses": [gasto("Almuerzo", 12000, "Ana", ["Ana", "Luis"])]})
        self.assertEqual(respuesta.status_code, 200)
        datos = respuesta.json()
        self.assertEqual(datos["status"], "success")
        self.assertEqual(datos["balances"], {"Luis": -6000, "Ana": 6000})
        self.assertEqual(datos["resumen"], {"Ana": [{"deudor": "Luis", "monto": 6000}]})

    def test_cupos_y_topes(self):
        respuesta = self.post({
            "expenses": [gasto("Auto", 30000, "Ana", ["Pedro", "Ana", "Luis"])],
            "people": [{"name": "Pedro", "headcount": 3}, {"name": "Ana", "headcount": 1}, {"name": "Luis", "headcount": 1}],
            "caps": {"Luis": 0},
        })
        self.assertEqual(respuesta.status_code, 200)
        datos = respuesta.json()
        cuotas = {p["nombre"]: p["cuota"] for p in datos["personas"]}
        # Sin tope: Pedro 18.000, Ana 6.000, Luis 6.000. Luis no paga y sus
        # 6.000 se reparten 3 a 1 entre Pedro y Ana.
        self.assertEqual(cuotas, {"Pedro": 22500, "Ana": 7500, "Luis": 0})
        self.assertEqual(datos["total"], 30000)
        self.assertEqual(datos["resumen"], {"Ana": [{"deudor": "Pedro", "monto": 22500}]})

    def test_topes_imposibles(self):
        respuesta = self.post({
            "expenses": [gasto("Cena", 20000, "Ana", ["Ana", "Luis"])],
            "caps": {"Ana": 1000, "Luis": 1000},
        })
        self.assertEqual(respuesta.status_code, 400)
        self.assertIn("no queda nadie", respuesta.json()["error"].lower())

    def test_metodo_no_permitido(self):
        self.assertEqual(Client().get(self.url).status_code, 405)
        self.assertEqual(Client().put(self.url).status_code, 405)

    def test_json_mal_formado(self):
        respuesta = self.post("no es json")
        self.assertEqual(respuesta.status_code, 400)
        self.assertIn("inválido", respuesta.json()["error"].lower())

    def test_rechaza_montos_no_enteros_o_negativos(self):
        for monto in (-5000, 5000.5):
            with self.subTest(monto=monto):
                respuesta = self.post({"expenses": [gasto("Cena", monto, "Ana", ["Ana", "Luis"])]})
                self.assertEqual(respuesta.status_code, 400)
                self.assertIn("monto entero mayor a 0", respuesta.json()["error"].lower())

    def test_rechaza_gasto_sin_participantes(self):
        respuesta = self.post({"expenses": [gasto("Cena", 1000, "Ana", [])]})
        self.assertEqual(respuesta.status_code, 400)


class NotasYTransferenciasTests(SimpleTestCase):
    def test_respuesta_incluye_transferencias_y_notas(self):
        respuesta = Client().post("/procesar-gastos/", content_type="application/json", data=json.dumps({
            "expenses": [gasto("Auto", 30000, "Ana", ["Pedro", "Ana", "Luis"])],
            "people": [{"name": "Pedro", "headcount": 3}, {"name": "Ana"}, {"name": "Luis"}],
            "caps": {"Luis": 0},
        }))
        datos = respuesta.json()
        self.assertEqual(datos["transferencias"], [{"deudor": "Pedro", "acreedor": "Ana", "monto": 22500}])
        self.assertEqual(datos["notas"], [
            "Pedro paga por 3 personas.",
            "Luis no paga nada. Lo que falta ($6.000) lo cubren Pedro ($4.500) y Ana ($1.500).",
        ])

    def test_sin_excepciones_no_hay_notas(self):
        from .services import procesar_gastos
        self.assertEqual(procesar_gastos({"expenses": [gasto("Cena", 1000, "Ana", ["Ana", "Luis"])]})["notas"], [])

    def test_nota_segun_lo_compartido(self):
        from .services import procesar_gastos
        datos = procesar_gastos({
            "expenses": [gasto("Carne", 60000, "Bruno", ["Andrés", "Bruno"]),
                         gasto("Verduras", 30000, "Carla", ["Andrés", "Bruno", "Carla"])],
            "caps": {"Andrés": 30000},
            "cover_split": {"Andrés": "shared"},
        })
        self.assertEqual(datos["notas"], [
            "Andrés paga como máximo $30.000. Lo que falta ($10.000) lo cubren Bruno ($8.750) "
            "y Carla ($1.250), según los gastos que compartieron con Andrés.",
        ])

    def test_nota_corta_aunque_cubran_muchos(self):
        from .services import resumen_aportes
        self.assertEqual(resumen_aportes([("Bruno", 5000), ("Carla", 5000)]), "Bruno y Carla ($5.000 cada uno)")
        self.assertEqual(resumen_aportes([("Carlitos", 4167), ("Mirmidones", 4166)]),
                         "Carlitos y Mirmidones (~$4.167 cada uno)")
        self.assertEqual(resumen_aportes([(n, 2000) for n in "ABCDE"]), "5 personas ($2.000 cada uno)")
        self.assertEqual(resumen_aportes([("A", 100), ("B", 200), ("C", 300), ("D", 400), ("E", 500)]),
                         "A ($100), B ($200), C ($300) y 2 más")

    def test_tope_cubierto_por_una_sola_persona(self):
        from .services import procesar_gastos
        datos = procesar_gastos({"expenses": [gasto("Cena", 20000, "Ana", ["Ana", "Luis"])], "caps": {"Luis": 4000}})
        self.assertEqual(datos["notas"], ["Luis paga como máximo $4.000. Lo que falta ($6.000) lo cubre Ana."])


class ExportarPdfTests(SimpleTestCase):
    url = "/exportar-pdf/"

    def post(self, datos):
        return Client().post(self.url, data=json.dumps(datos), content_type="application/json")

    def test_devuelve_un_pdf(self):
        respuesta = self.post({
            "expenses": [
                {**gasto("Almuerzo", 70400, "Ana", ["Pedro", "Ana", "Luis"]), "tip": 6400},
                gasto("Entradas", 30000, "Luis", ["Ana", "Luis"]),
            ],
            "people": [{"name": "Pedro", "headcount": 4}, {"name": "Ana"}, {"name": "Luis"}],
            "caps": {"Luis": 0},
        })
        self.assertEqual(respuesta.status_code, 200)
        self.assertEqual(respuesta["Content-Type"], "application/pdf")
        self.assertRegex(respuesta["Content-Disposition"], r'attachment; filename="cuentas-claras-\d{4}-\d{2}-\d{2}\.pdf"')
        self.assertTrue(respuesta.content.startswith(b"%PDF"))

    def test_con_transferencias_hechas(self):
        respuesta = self.post({
            "expenses": [gasto("Cena", 30300, "Camila", ["Camila", "Esteban", "Rocío"])],
            "payments": [{"from": "Esteban", "to": "Camila", "amount": 10000},
                         {"from": "Rocío", "to": "Camila", "amount": 10101}],
        })
        self.assertEqual(respuesta.status_code, 200)
        self.assertTrue(respuesta.content.startswith(b"%PDF"))

    def test_nadie_debe_nada_y_nombres_con_emoji(self):
        respuesta = self.post({"expenses": [gasto("Café", 2500, "Ana 🌸", ["Ana 🌸"])]})
        self.assertEqual(respuesta.status_code, 200)
        self.assertTrue(respuesta.content.startswith(b"%PDF"))

    def test_errores(self):
        self.assertEqual(Client().get(self.url).status_code, 405)
        self.assertEqual(self.post({"expenses": []}).status_code, 400)
        malo = {"expenses": [{**gasto("Cena", 1000, "Ana", ["Ana"]), "tip": 2000}]}
        respuesta = self.post(malo)
        self.assertEqual(respuesta.status_code, 400)
        self.assertIn("propina", respuesta.json()["error"])


class DescripcionEntreTests(SimpleTestCase):
    def test_entre_todos_solo_si_incluye_a_todo_el_grupo(self):
        from .pdf import descripcion_entre
        from .services import calcular

        # Cena de Ana, Benjamín y Cami; después se suman Diego y Elisa al grupo
        # sin gastos propios. La cena no es "entre todos".
        resultado = calcular({
            "expenses": [gasto("Cena", 9000, "Ana", ["Ana", "Benjamín", "Cami"])],
            "people": [{"name": n} for n in ["Ana", "Benjamín", "Cami", "Diego", "Elisa"]],
        })
        self.assertEqual(descripcion_entre(["Ana", "Benjamín", "Cami"], resultado["personas"]),
                         "entre Ana, Benjamín y Cami")
        self.assertEqual(descripcion_entre(["Elisa", "Ana", "Diego", "Cami", "Benjamín"], resultado["personas"]),
                         "entre todos")
