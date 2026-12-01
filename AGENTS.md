# AGENTS.md — Guía de trabajo para Codex en Cuentas Claras

Este archivo define el contexto, la arquitectura, las reglas de modificación y los criterios de calidad que deben respetarse al trabajar en el proyecto **Cuentas Claras**.

Debe leerse antes de realizar cualquier cambio con Codex u otro asistente de programación.

---

## 1. Propósito del proyecto

**Cuentas Claras** es una aplicación web pensada para organizar gastos compartidos entre grupos de personas.

Su objetivo principal es permitir que un grupo ingrese:

1. quiénes participaron;
2. qué gastos se realizaron;
3. quién pagó cada gasto;
4. quiénes participaron en cada gasto;
5. y obtener como resultado final quién debe pagarle a quién.

La aplicación busca entregar un resultado **simple, justo y rápido**, minimizando la cantidad de transferencias necesarias entre los participantes.

El espíritu del proyecto es evitar cálculos manuales, confusiones, diferencias por redondeos y discusiones innecesarias en contextos como viajes, cumpleaños, convivencias, campamentos o gastos grupales cotidianos.

---

## 2. Stack actual

El proyecto actualmente usa:

- **Backend:** Django 4.2.
- **Frontend:** Django Templates + JavaScript vanilla modular.
- **Estilos:** Tailwind CSS 3 compilado a `static/css/output.css`.
- **PDF:** fpdf2 (Python), para el resumen del paso 4 con la tipografía Poppins.
- **Base de datos:** existe `db.sqlite3`, pero la lógica actual funciona principalmente en memoria durante la sesión del navegador.
- **Idioma del proyecto:** español.
- **Zona horaria:** `America/Santiago`.

No usa React, Vue, Next.js, Angular ni frameworks frontend equivalentes.

---

## 3. Estructura actual del proyecto

Estructura principal:

```txt
CuentasClaras/
├── applications/
│   └── balances/
│       ├── admin.py
│       ├── apps.py
│       ├── calculators.py      # cálculo del reparto y transferencias (funciones puras)
│       ├── casos_reparto.json  # casos compartidos: backend y calculos.js deben cumplirlos
│       ├── casos_pagos.json    # casos compartidos de transferencias con pagos ya hechos
│       ├── models.py
│       ├── pdf.py              # PDF del resumen (fpdf2 + Poppins)
│       ├── services.py         # arma la respuesta de /procesar-gastos/ y el PDF
│       ├── tests.py
│       ├── urls.py
│       ├── validators.py       # valida el payload
│       └── views.py            # solo request/response
├── cuentasclaras/
│   ├── settings.py
│   ├── urls.py
│   ├── asgi.py
│   └── wsgi.py
├── static/
│   ├── css/
│   │   ├── tailwind.css
│   │   └── output.css
│   ├── fonts/
│   ├── img/
│   └── js/
│       ├── main.js               # punto de entrada del wizard
│       ├── wizard.js             # navegación, indicador de pasos, URL/historial
│       ├── pasoParticipantes.js  # paso 1
│       ├── pasoGastos.js         # paso 2
│       ├── pasoReparto.js        # paso 3
│       ├── pasoResultado.js      # paso 4 (resultado y compartir)
│       ├── imagenResultado.js    # paso 4: imagen PNG del resumen (canvas)
│       ├── guardado.js           # lo ingresado y las marcas, en localStorage
│       ├── autoguardado.js       # guarda después de cada cambio
│       ├── calculos.js           # cálculo del reparto (funciones puras)
│       ├── calculadora.js        # calculadora del campo monto
│       ├── format.js             # formato de montos, nombres y textos
│       ├── ui.js                 # utilidades de interfaz compartidas
│       ├── stateManager.js       # estado en memoria + datos demo
│       ├── apiService.js         # fetch al backend (CSRF y errores)
│       ├── inicio.js             # página de inicio: ejemplos animados y "Tu última cuenta"
│       ├── acerca.js             # página "Sobre el proyecto"
│       └── aparecer.js           # animaciones al bajar (inicio y "Sobre el proyecto")
├── templates/
│   ├── base.html
│   ├── balances/
│   │   └── wizard.html
│   └── static_pages/
│       ├── home.html            # inicio: sin imágenes pesadas (íconos SVG en el HTML)
│       └── about.html
├── manage.py
├── package.json
├── requirements.txt
└── tailwind.config.js
```

---

## 4. Flujo funcional principal

El flujo principal de la aplicación es un wizard de cuatro pasos:


El flujo principal de la aplicación es un wizard de cuatro pasos:  
  
### Paso 1 — Participantes  
  
El usuario agrega los nombres de las personas que compartieron gastos.  
  
Reglas actuales:  
  
- debe haber al menos 2 participantes para continuar;  
- no deben agregarse participantes duplicados;  
- los participantes se almacenan en `participantsList`, definido en `static/js/stateManager.js`;  
- cada participante actualmente se maneja como objeto con la forma:
```js  
{  
id: 123456789,  
nombre: "Nombre"  
}
```

### Paso 2 — Gastos

El usuario registra gastos indicando:

- nombre del gasto;
- monto;
- quién pagó;
- quiénes participaron en ese gasto.

Los gastos se almacenan en `gastosList`, definido en `static/js/stateManager.js`.

Cada gasto tiene la forma:

```js
{
  expense_name: "Nombre del gasto",
  expense_amount: 10000,
  payer: "Nombre del pagador",
  participants: ["Persona 1", "Persona 2"]
}
```

### Paso 3 — Reparto

Muestra cuánto le toca a cada persona (con el detalle por gasto) antes del resultado final, y permite una excepción: "paga como máximo $X" (tope). Lo que falta lo cubren los demás, o solo quienes se elijan en el editor ("¿Quiénes cubren lo que falta?"), y se elige "¿Cómo se reparte?": **En partes iguales** (contando cupos, lo predeterminado) o **Según lo que compartieron con [persona]** (lo que falta de cada gasto lo ponen quienes compartieron ese gasto con ella; ej.: lo de la carne lo cubre quien comió carne). Cada opción muestra los montos que resultan. La explicación muestra la cuenta con montos ("Faltan $10.000: los cubren Bruno ($5.000) y Carla ($5.000)"), para que cualquiera pueda comprobarla.

En el paso 1 se puede indicar que alguien "paga por más personas" (`cupos`, por ejemplo un papá que paga por su familia): cuenta como esa cantidad de personas en cada gasto donde participa.

La vista previa la calcula `static/js/calculos.js`; el resultado final lo calcula el backend con las mismas reglas (ver sección 5).

### Guardado en el dispositivo

Todo lo ingresado (personas, gastos, máximos, transferencias ya hechas, en qué paso se iba) se guarda en localStorage después de cada cambio (`autoguardado.js` + `guardado.js`), no solo al llegar al Resultado. Al recargar en cualquier paso se recupera; al volver otro día, el paso 1 ofrece "Tu última cuenta" con un botón Continuar que lleva al paso donde se iba. "Empezar de nuevo" lo borra. No se envía a ningún servidor.

### Paso 4 — Resultado

El frontend envía los gastos a `POST /procesar-gastos/`. El backend calcula cuánto le toca a cada uno, cuánto pagó, su balance y las transferencias necesarias.

La pantalla es minimalista:

- las transferencias se muestran agrupadas por quien paga ("Esteban le transfiere a Camila $21.000");
- cada transferencia se puede tocar para marcarla como hecha: queda registrada como un pago (`pagosHechos`) y se descuenta de lo pendiente. Si después cambia un gasto, solo queda la diferencia (Esteban ya pagó $3.000 y ahora debía $3.100: aparece tachado "$3.000" y pendiente "$100"). Marcar una nunca cambia las demás. Tocar una hecha la desmarca;
- las excepciones (cupos, montos máximos) se explican en una nota (`notas` de la respuesta);
- "Ver cuánto pagó cada uno" despliega, solo si se pide, la parte de cada persona y cuánto pagó (sin agregar contenido a la vista principal);
- si nadie le debe a nadie, se dice así;
- se comparte como PDF (`POST /exportar-pdf/`, archivo real generado en el servidor), como imagen PNG (generada en el navegador con canvas) o como texto con formato de WhatsApp. En el celular se abre el menú de compartir del sistema; en el computador se descarga. Si alguien ya transfirió, la imagen y el PDF se ven como la pantalla: el avance ("1 de 3 hechas · Faltan $3.200" con su barra, o "Todo pagado"), un check y tachado en lo hecho y un círculo vacío en lo pendiente; si nadie ha transferido, solo quién le paga a quién.

---

## 5. Lógica de cálculo actual

El cálculo está en `applications/balances/calculators.py` (funciones puras, sin Django). `validators.py` revisa el payload, `services.py` arma la respuesta y `views.py` solo maneja request/response.

Reglas:

1. Cada gasto (con la propina ya sumada) se divide entre quienes participaron, contando los `cupos` de cada uno.
2. Topes: quien tiene tope paga como máximo ese monto. Lo que le falta lo cubren quienes se eligieron (`covered_by`; si no se eligió a nadie, todos los demás que tienen gastos), en partes iguales por persona contando cupos o, si `cover_split` dice `"shared"`, según los gastos compartidos: lo que falta se divide entre los gastos de quien tiene tope (según lo que le tocaba en cada uno) y lo de cada gasto lo cubren, por igual, quienes lo compartieron con esa persona (lo de un gasto que nadie compartió con ella va a todos los que cubren). Si al cubrir alguien supera su propio tope, queda en su tope y su exceso lo cubren sus propios cubridores; se repite en el orden del grupo hasta que nadie supere su tope. Si no queda nadie para cubrir, el backend responde 400. (Por igual es lo predeterminado porque se comprueba de cabeza. Se descartó repartir en proporción a lo que le toca en total a cada uno: no se entendía.)
3. Todo es en pesos enteros con aritmética exacta. Lo que le toca a cada uno se suma como fracción exacta en todos los gastos y se redondea una sola vez al final, con el método del resto mayor (empate: el que aparece primero). Nadie queda a $1 o más del monto exacto y las sumas cuadran sin diferencias. El detalle por gasto del paso 3 se redondea gasto a gasto; si difiere del total, se muestra una línea "Ajuste por redondeo".
4. Balance = pagado − cuota.
5. Transferencias: primero se emparejan deudas y créditos del mismo monto; luego se cruza siempre la deuda más grande con el crédito más grande.
6. Pagos ya hechos (`payments`): se descuentan en el orden en que se hicieron. Si un pago calza con una transferencia pendiente (mismas personas y monto igual o menor), se le resta; si no calza (porque un gasto cambió después de pagar), se recalculan las pendientes sobre los saldos que quedan. Así, marcar una transferencia como hecha nunca cambia las demás (recalcular todo desde cero sí las cambiaba en ~5% de los casos, al formarse montos iguales). El saldo de cada persona (`balance`) no cambia con los pagos: es lo que pagó menos su parte.

`static/js/calculos.js` replica exactamente las reglas 1 a 3 para la vista previa del paso 3, y las 5 y 6 para que el paso 4 recalcule lo pendiente al instante al marcar una transferencia. **Si cambias una regla, cámbiala en ambos archivos y agrega el caso a `casos_reparto.json` (reparto) o `casos_pagos.json` (transferencias).**

---

## 6. Regla importante para futuras ampliaciones

`views.py` ya quedó solo como capa request/response; el cálculo, la validación y la respuesta están separados (ver sección 5).

Para funcionalidades nuevas, no volver a mezclar lógica en `views.py`.

Si se agregan nuevas capacidades de cálculo, validación, historial, monedas, exportación, usuarios, grupos, eventos o persistencia, se recomienda separar responsabilidades progresivamente.

Estructura sugerida para crecer:

```txt
applications/balances/
├── services.py       # Casos de uso principales del dominio
├── calculators.py    # Algoritmos de cálculo de balances y transacciones
├── validators.py     # Validaciones de datos de entrada
├── serializers.py    # Normalización de payloads si hace falta
├── models.py         # Modelos persistentes cuando se use base de datos
├── views.py          # Solo request/response y renderizado
└── urls.py
```

Codex debe preferir refactors pequeños y controlados antes que reescrituras grandes.

---

## 7. Reglas estrictas para Codex

Al modificar este proyecto, Codex debe cumplir estas reglas:

1. **No reescribir toda la aplicación** salvo instrucción explícita.
2. **No migrar a React, Vue, Next.js ni otro framework frontend** salvo instrucción explícita.
3. **Mantener Django Templates** como sistema principal de vistas.
4. **Mantener JavaScript vanilla modular** en `static/js/`.
5. **No romper el flujo actual:** participantes → gastos → resultado.
6. **No cambiar rutas existentes** sin actualizar templates, JS y documentación.
7. **No eliminar funcionalidades ya existentes** sin justificación clara.
8. **No mezclar grandes cambios visuales con cambios de lógica** en la misma tarea.
9. **No agregar dependencias nuevas** sin explicar por qué son necesarias.
10. **No modificar `output.css` manualmente**. Los estilos fuente deben ir en templates, JS, `tailwind.css` o `tailwind.config.js`, y luego compilar Tailwind.
11. **No guardar secretos reales en el repositorio.**
12. **No asumir que hay autenticación o usuarios persistentes** si no se ha implementado explícitamente.
13. **No romper compatibilidad con español chileno** en textos visibles.
14. **No cambiar nombres públicos del flujo** sin motivo: Participantes, Gastos, Resultado.
15. **Antes de cambios grandes**, proponer un plan breve y esperar instrucción humana si el alcance es ambiguo.

---

## 8. Criterios de estilo visual

La identidad visual actual está definida principalmente en `tailwind.config.js`.

Colores principales:

```js
primary: {
  DEFAULT: '#0077ff',
  dark: '#0a2540',
  light: '#f1f6fb',
}
secondary: {
  DEFAULT: '#ff7b6b',
  hover: '#ff5a4d',
}
neutral: {
  DEFAULT: '#ffffff',
  dark: '#1d3557',
  mid: '#6c757d',
  light: '#e0e0e0',
}
accent: {
  success: '#48cae4',
  warning: '#ff3b30',
}
```

Tipografía principal:

```js
Poppins
```

Estética esperada:

- limpia;
- amigable;
- simple;
- moderna;
- visualmente clara;
- orientada a usuarios no técnicos;
- sin sobrecargar la interfaz.

Las tarjetas, botones, chips y modales deben mantener coherencia con el estilo actual: bordes redondeados, sombras suaves, colores primarios/secundarios y textos claros.

---

## 9. Convenciones frontend actuales

El wizard se carga desde `static/js/main.js` (un solo `<script type="module">`). Cada paso tiene su módulo y no usa funciones globales en `window`.

### `stateManager.js`

Estado compartido en memoria:

- `participantsList`: `[{ id, nombre, cupos }]`. `cupos` = cuántas personas cubre (1 por defecto; ej. un papá que paga por su familia).
- `gastosList`: misma forma del contrato JSON (`expense_name`, `expense_amount`, `payer`, `participants`, más `tip_enabled`, `tip_percentage` y `tip_amount`). La propina es un porcentaje (5, 10, 15 o 20; 10 por defecto) o un monto fijo en pesos: si `tip_amount` tiene un número, manda ese monto; si es `null`, se usa `tip_percentage`. Al backend se envía `expense_amount` con la propina ya sumada.
- `topesReparto`: `{ nombre: montoMaximo }` (paso 3, "paga como máximo").
- `cubrenReparto`: `{ nombre: [quienes cubren] }`, solo si se eligió a algunos; si no está, cubren todos los demás.
- `formaCubrir`: `{ nombre: 'compartido' }` si lo que falta se reparte según los gastos compartidos con esa persona; si no está, por igual.
- `pagosHechos`: `[{ deudor, acreedor, monto }]`, transferencias ya hechas en el orden en que se marcaron (paso 4). Al quitar a una persona en el paso 1 se borran las suyas (con aviso). Las marcas guardadas antes (versión 2 de `guardado.js`, "quién|a quién|monto") se convierten en pagos al leerlas.

Contiene datos de prueba cuando la URL entra directo a `#paso2`, `#paso3` o `#paso4` (escenario elegible con `?demo=`). Una recarga en medio de una sesión real no carga datos de prueba.

### `wizard.js`

Navegación entre pasos, indicador de pasos, URL `#pasoN` e historial del navegador (Atrás/Adelante). Impide entrar a un paso sin los datos que necesita. La barra de pasos lleva a los pasos anteriores y, hacia adelante, a los ya visitados. Al avanzar con la barra o con Adelante del navegador se pasa por los mismos avisos de Continuar de cada paso (`antesDeAvanzar`: nombre escrito sin agregar, gasto sin agregar, máximo sin guardar). Con un diálogo abierto, Atrás lo cierra sin cambiar de paso, y ningún diálogo queda abierto al cambiar de paso.

### `pasoParticipantes.js`, `pasoGastos.js`, `pasoReparto.js`

Un módulo por paso. Cada uno exporta `init...()` (eventos, una sola vez) y `mostrar...()` (render al entrar al paso). El paso 2 usa un único formulario para agregar y editar gastos.

### `calculos.js`

Cálculo del reparto en el navegador, como funciones puras (sin DOM): división por gasto con cupos, propina, topes y redondeo a pesos enteros. Es la vista previa del paso 3 y replica exactamente `applications/balances/calculators.py`, que calcula el resultado final.

### `format.js`, `ui.js`, `calculadora.js`

Formato de montos y nombres; utilidades de interfaz (`h()` para crear DOM seguro, chips, avisos con "Deshacer", diálogo de confirmación); calculadora del campo monto.

### `pasoResultado.js`, `imagenResultado.js`, `guardado.js`

Paso 4: arma el payload, muestra lo hecho y lo pendiente (calculado con `transferenciasPendientes` y `filasPorDeudor` de `calculos.js`), registra los pagos al marcar y comparte (PDF, imagen, texto). El PDF se pide apenas llega el resultado y de nuevo poco después de marcar, para que "Compartir" abra el menú del celular al instante.

### `apiService.js`

Centraliza `fetch` al backend (`pedirResultado`, `pedirPdf`), CSRF y mensajes de error.

---

## 10. Convenciones recomendadas para nuevo JavaScript

Cuando se agregue JavaScript nuevo:

- Usar módulos ES (`import` / `export`).
- Evitar duplicar lógica DOM.
- Evitar funciones globales en `window`, salvo que sea necesario por compatibilidad con HTML existente.
- Mantener nombres en español cuando representen conceptos del dominio visible: participante, gasto, resultado, pagador.
- Mantener nombres técnicos en inglés si ya existen en payloads: `expense_name`, `expense_amount`, `payer`, `participants`.
- Evitar mezclar manipulación DOM con lógica de cálculo financiero.
- Si una función crece demasiado, dividirla en funciones pequeñas.
- No usar librerías externas si vanilla JS resuelve el problema razonablemente.

---

## 11. Contrato de datos frontend → backend

El frontend envía al backend un payload con esta forma (`people` y `caps` son opcionales; sin ellos todos cuentan como 1 persona y no hay topes):

```json
{
  "expenses": [
    {
      "expense_name": "Cena",
      "expense_amount": 33000,
      "payer": "Camila",
      "participants": ["Camila", "Esteban", "Rocío"]
    }
  ],
  "people": [
    {"name": "Camila", "headcount": 1},
    {"name": "Esteban", "headcount": 3},
    {"name": "Rocío", "headcount": 1}
  ],
  "caps": {"Rocío": 5000}
}
```

- `expense_amount`: entero en pesos, con la propina ya sumada.
- `people`: el orden del grupo y cuántas personas cubre cada uno (`headcount`, 1 a 50).
- `caps`: monto máximo que paga esa persona (entero ≥ 0).
- `covered_by` (opcional): `{"Rocío": ["Camila"]}`, quiénes cubren lo que no paga cada persona con máximo. Sin él, cubren todos los demás que tienen gastos.
- `cover_split` (opcional): `{"Rocío": "shared"}` para que lo de cada gasto lo cubran quienes lo compartieron con Rocío; sin él (o con `"equal"`), por igual.
- `tip` (opcional, en cada gasto): cuánto de `expense_amount` es propina. Solo se usa para mostrarlo en el PDF.
- `payments` (opcional): `[{"from": "Esteban", "to": "Camila", "amount": 10000}]`, transferencias ya hechas en el orden en que se hicieron. Se descuentan de lo pendiente (regla 6). Solo entre personas del grupo.

El backend responde (ejemplo real para el payload anterior: $6.600 por persona; Esteban cubre 3 y Rocío paga como máximo $5.000, así que sus $1.600 restantes se reparten en partes iguales por persona: Camila 1 parte y Esteban 3):

```json
{
  "status": "success",
  "balances": {"Esteban": -21000, "Rocío": -5000, "Camila": 26000},
  "resumen": {
    "Camila": [
      {"deudor": "Esteban", "monto": 21000},
      {"deudor": "Rocío", "monto": 5000}
    ]
  },
  "total": 33000,
  "personas": [
    {"nombre": "Camila", "cupos": 1, "cuota_base": 6600, "cuota": 7000, "pagado": 33000, "balance": 26000, "tope": null},
    {"nombre": "Esteban", "cupos": 3, "cuota_base": 19800, "cuota": 21000, "pagado": 0, "balance": -21000, "tope": null},
    {"nombre": "Rocío", "cupos": 1, "cuota_base": 6600, "cuota": 5000, "pagado": 0, "balance": -5000, "tope": 5000}
  ],
  "transferencias": [
    {"deudor": "Esteban", "acreedor": "Camila", "monto": 21000},
    {"deudor": "Rocío", "acreedor": "Camila", "monto": 5000}
  ],
  "pagos": [],
  "notas": [
    "Esteban paga por 3 personas.",
    "Rocío paga como máximo $5.000. Lo que falta ($1.600) lo cubren Camila ($400) y Esteban ($1.200)."
  ]
}
```

`transferencias` es lo pendiente (ya descontados los `payments`) y `pagos` repite los pagos recibidos, validados, con la misma forma que las transferencias.

`POST /exportar-pdf/` recibe el mismo payload y responde el PDF, con lo ya transferido marcado y lo que falta (`application/pdf`, descarga `cuentas-claras-AAAA-MM-DD.pdf`). Requiere el token CSRF (la vista del wizard deja la cookie).

Errores: `{"error": "mensaje para el usuario"}` con status 400 (payload inválido o topes imposibles) o 405 (método distinto de POST).

Codex no debe cambiar este contrato sin actualizar simultáneamente:

- backend;
- frontend;
- renderizado de resultados;
- documentación;
- pruebas, si existen.

---

## 12. Reglas de cálculo financiero

Los cálculos deben respetar estas ideas:

1. Cada gasto se divide entre las personas que participaron en ese gasto.
2. No necesariamente todos los participantes participan en todos los gastos.
3. El pagador puede o no estar incluido entre los participantes del gasto, según lo que permita la interfaz.
4. El resultado debe equilibrar deudas: la suma de balances debe tender a cero.
5. Las transferencias deben intentar minimizar la cantidad de pagos necesarios.
6. Los montos visibles al usuario deben formatearse en pesos chilenos con `toLocaleString('es-CL')` o equivalente.
7. Al trabajar con pesos chilenos, normalmente no se necesitan decimales.
8. Cuidar redondeos: si se agregan monedas con decimales o división exacta, revisar esta regla.

---

## 13. Funcionalidades futuras esperables

El proyecto puede crecer hacia funcionalidades como:

- guardar eventos o grupos;
- historial de gastos;
- edición avanzada de participantes;
- persistencia en base de datos;
- compartir resultados por enlace;
- exportar resumen a texto, PDF o imagen;
- copiar mensaje para WhatsApp;
- distintas monedas;
- login opcional;
- grupos recurrentes;
- plantillas de gastos;
- comprobantes o adjuntos;
- validaciones más robustas;
- tests unitarios del algoritmo de balance.

Estas funcionalidades deben agregarse respetando el flujo y la arquitectura existente.

---

## 14. Criterio para introducir base de datos

Actualmente la experiencia principal funciona en memoria durante el uso del navegador.

Si se implementa persistencia, hacerlo de forma gradual:

1. definir modelos claros en `models.py`;
2. crear migraciones;
3. mantener compatibilidad con el flujo actual;
4. no obligar a login si la funcionalidad puede seguir siendo anónima;
5. separar “evento/grupo” de “participantes” y “gastos”.

Modelo conceptual futuro posible:

```txt
Evento
├── nombre
├── fecha_creacion
├── slug/token opcional

Participante
├── evento
├── nombre

Gasto
├── evento
├── nombre
├── monto
├── pagador

ParticipacionGasto
├── gasto
├── participante
```

No implementar esto automáticamente salvo que la tarea lo pida.

---

## 15. Seguridad y configuración

Estado actual observado:

- `DEBUG = True`.
- `ALLOWED_HOSTS = ['*']`.
- Hay `SECRET_KEY` en `settings.py`.

Para desarrollo local esto puede funcionar, pero para producción debe corregirse.

Si la tarea es preparar producción, Codex debe:

- mover `SECRET_KEY` a variable de entorno;
- configurar `DEBUG` desde variable de entorno;
- restringir `ALLOWED_HOSTS`;
- revisar CSRF;
- revisar manejo de archivos estáticos;
- no subir secretos reales.

No realizar estos cambios en tareas pequeñas de UI o lógica si no han sido solicitados.

---

## 16. Comandos útiles

Instalar dependencias Python:

```bash
pip install -r requirements.txt
```

Instalar dependencias Node:

```bash
npm install
```

Correr servidor Django:

```bash
python manage.py runserver
```

Compilar Tailwind en modo observación, si el script no existe en `package.json`, usar comando equivalente:

```bash
npx tailwindcss -i ./static/css/tailwind.css -o ./static/css/output.css --watch
```

Correr las pruebas del backend:

```bash
python manage.py test
```

Compilar Tailwind una vez:

```bash
npx tailwindcss -i ./static/css/tailwind.css -o ./static/css/output.css
```

---

## 17. Pruebas recomendadas antes de cerrar una tarea

Antes de considerar terminado un cambio, revisar manualmente:

1. La home carga correctamente.
2. La página “Sobre el proyecto” carga correctamente.
3. El wizard abre en `/organizar-gastos/`.
4. No se puede avanzar con menos de 2 participantes.
5. Se pueden agregar participantes.
6. Se pueden agregar gastos.
7. Se pueden editar gastos.
8. Se pueden eliminar gastos.
9. El botón continuar aparece solo cuando hay gastos.
10. El resultado se calcula correctamente.
11. El resumen se puede copiar.
12. Los modales abren y cierran correctamente.
13. El diseño sigue viéndose bien en móvil.
14. La consola del navegador no muestra errores nuevos.
15. Django no muestra errores en terminal.

---

## 18. Reglas para refactor

Si se pide refactorizar:

- preservar comportamiento observable;
- hacerlo en pasos pequeños;
- explicar qué se movió y por qué;
- no mezclar refactor con nuevas funcionalidades grandes;
- agregar pruebas del algoritmo si se modifica la lógica de cálculo;
- mantener nombres de rutas y contratos JSON salvo instrucción contraria.

Refactor recomendado prioritario:

1. mover cálculo desde `views.py` hacia `calculators.py`;
2. mover agrupación de transacciones hacia `services.py` o `calculators.py`;
3. dejar `views.py` solo como capa request/response;
4. mover `fetch` a `apiService.js`;
5. reducir funciones globales en `window` cuando sea posible.

---

## 19. Tono de la aplicación

Los textos visibles deben ser:

- claros;
- cercanos;
- simples;
- no técnicos;
- en español natural;
- orientados a reducir confusión.

Evitar lenguaje excesivamente corporativo o demasiado complejo.

Ejemplos de tono adecuado:

- “Agrega a las personas que participaron.”
- “Registra quién pagó y quiénes participaron.”
- “Listo, este es el resumen de pagos.”
- “Copia el resumen y compártelo con tu grupo.”

---

## 20. Instrucción base para Codex

Cuando Codex trabaje en este repositorio, debe asumir esta instrucción:

> Lee y respeta `AGENTS.md` antes de modificar el proyecto. Mantén la arquitectura Django + Templates + JavaScript vanilla modular + Tailwind. No reescribas la aplicación ni migres de stack. Protege el flujo participantes → gastos → resultado. Haz cambios pequeños, coherentes y fáciles de revisar. Si una tarea requiere alterar rutas, contratos JSON, estructura de datos o lógica central de cálculo, explica el impacto antes de implementar.

---

## 21. Prioridad de decisiones

Cuando haya dudas, priorizar en este orden:

1. Que el cálculo sea correcto.
2. Que el flujo sea simple para el usuario.
3. Que no se rompa lo existente.
4. Que el código sea mantenible.
5. Que el diseño sea coherente con la identidad actual.
6. Que las nuevas funcionalidades no compliquen innecesariamente la experiencia.

---

## 22. Nota final

Cuentas Claras nació como una solución práctica a un problema cotidiano. El proyecto debe crecer sin perder esa esencia: resolver gastos grupales de manera clara, justa y simple.
