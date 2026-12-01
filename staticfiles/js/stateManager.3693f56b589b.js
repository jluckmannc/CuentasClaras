// Estado del wizard en memoria.
//
// participantsList: [{ id, nombre, cupos }]
//   cupos = cuántas personas cubre (1 por defecto). Ej.: un papá que paga por él,
//   su pareja y dos hijos tiene cupos: 4.
// gastosList: [{ expense_name, expense_amount, tip_enabled, tip_percentage, payer, participants }]
// topesReparto: { [nombre]: montoMaximo }  (paso 3, "paga como máximo")
// cubrenReparto: { [nombre con máximo]: [quienes cubren lo que le falta] }. Solo
//   se guarda si se eligió a algunos; si no está, lo cubren todos los demás.
// formaCubrir: { [nombre con máximo]: 'compartido' } si lo que falta se reparte
//   según los gastos que compartieron con esa persona; si no está, en partes iguales.
// pagosHechos: [{ deudor, acreedor, monto }] transferencias ya hechas (paso 4), en
//   el orden en que se marcaron. Se descuentan de lo pendiente: si después cambia
//   un gasto, solo queda la diferencia (regla 6 de calculators.py).
import { leerGuardado } from "./guardado.b94de93299ad.js";

export const participantsList = [];
export const gastosList = [];
export const topesReparto = {};
export const cubrenReparto = {};
export const formaCubrir = {};
export const pagosHechos = [];

const DEEP_WIZARD_STEPS = ['#paso2', '#paso3', '#paso4'];

// Cambia esta constante si quieres otro escenario por defecto al abrir pasos profundos.
// Opciones disponibles:
// - 'grupo-grande'
// - 'grupo-3'
// - 'grupo-5'
// - 'topes'
// - 'familia'   (alguien paga por varias personas)
const DEFAULT_WIZARD_DEMO_SCENARIO = 'grupo-grande';

const DEMO_SCENARIOS = {
  familia: {
    participants: [
      { id: 1, nombre: 'Pedro', cupos: 4 },
      { id: 2, nombre: 'Ana' },
      { id: 3, nombre: 'Luis' },
      { id: 4, nombre: 'Sofía', cupos: 2 }
    ],
    expenses: [
      {
        expense_name: 'Bencina viaje',
        expense_amount: 48000,
        tip_enabled: false,
        tip_percentage: 10,
        payer: 'Pedro',
        participants: ['Pedro', 'Ana', 'Luis', 'Sofía']
      },
      {
        expense_name: 'Almuerzo en ruta',
        expense_amount: 64000,
        tip_enabled: true,
        tip_percentage: 10,
        payer: 'Ana',
        participants: ['Pedro', 'Ana', 'Luis', 'Sofía']
      },
      {
        expense_name: 'Entradas al parque',
        expense_amount: 30000,
        tip_enabled: false,
        tip_percentage: 10,
        payer: 'Luis',
        participants: ['Ana', 'Luis', 'Sofía']
      }
    ]
  },
  'grupo-grande': {
    participants: [
      { id: 1, nombre: 'Camila Soto' },
      { id: 2, nombre: 'Esteban' },
      { id: 3, nombre: 'Rocío Fernández' },
      { id: 4, nombre: 'Damián' },
      { id: 5, nombre: 'Martina del Solar' },
      { id: 6, nombre: 'Lucas' },
      { id: 7, nombre: 'Bastián' },
      { id: 8, nombre: 'Paula' },
      { id: 9, nombre: 'Tomás Lagos' },
      { id: 10, nombre: 'Ignacia Rojas' },
      { id: 11, nombre: 'Felipe' }
    ],
    expenses: [
      {
        expense_name: 'Desayuno en cafetería',
        expense_amount: 8420,
        tip_enabled: false,
        tip_percentage: 10,
        payer: 'Camila Soto',
        participants: ['Camila Soto', 'Esteban', 'Rocío Fernández']
      },
      {
        expense_name: 'Arriendo de cabaña',
        expense_amount: 48450,
        tip_enabled: false,
        tip_percentage: 10,
        payer: 'Lucas',
        participants: ['Martina del Solar', 'Lucas', 'Bastián', 'Paula']
      },
      {
        expense_name: 'Tour guiado',
        expense_amount: 19800,
        tip_enabled: false,
        tip_percentage: 10,
        payer: 'Tomás Lagos',
        participants: ['Tomás Lagos', 'Ignacia Rojas', 'Felipe', 'Rocío Fernández', 'Damián']
      }
    ]
  },
  'grupo-3': {
    participants: [
      { id: 1, nombre: 'Camila' },
      { id: 2, nombre: 'Esteban' },
      { id: 3, nombre: 'Rocío' }
    ],
    expenses: [
      {
        expense_name: 'Almuerzo',
        expense_amount: 18000,
        tip_enabled: false,
        tip_percentage: 10,
        payer: 'Camila',
        participants: ['Camila', 'Esteban', 'Rocío']
      },
      {
        expense_name: 'Bencina',
        expense_amount: 12000,
        tip_enabled: false,
        tip_percentage: 10,
        payer: 'Esteban',
        participants: ['Camila', 'Esteban']
      },
      {
        expense_name: 'Snacks',
        expense_amount: 6000,
        tip_enabled: false,
        tip_percentage: 10,
        payer: 'Rocío',
        participants: ['Esteban', 'Rocío']
      }
    ]
  },
  'grupo-5': {
    participants: [
      { id: 1, nombre: 'Camila' },
      { id: 2, nombre: 'Esteban' },
      { id: 3, nombre: 'Rocío' },
      { id: 4, nombre: 'Damián' },
      { id: 5, nombre: 'Martina' }
    ],
    expenses: [
      {
        expense_name: 'Supermercado',
        expense_amount: 32600,
        tip_enabled: false,
        tip_percentage: 10,
        payer: 'Martina',
        participants: ['Camila', 'Esteban', 'Rocío', 'Damián', 'Martina']
      },
      {
        expense_name: 'Uber',
        expense_amount: 9700,
        tip_enabled: false,
        tip_percentage: 10,
        payer: 'Damián',
        participants: ['Camila', 'Damián', 'Martina']
      },
      {
        expense_name: 'Once',
        expense_amount: 15400,
        tip_enabled: false,
        tip_percentage: 10,
        payer: 'Camila',
        participants: ['Camila', 'Esteban', 'Rocío']
      }
    ]
  },
  topes: {
    participants: [
      { id: 1, nombre: 'Camila' },
      { id: 2, nombre: 'Esteban' },
      { id: 3, nombre: 'Rocío' },
      { id: 4, nombre: 'Damián' }
    ],
    expenses: [
      {
        expense_name: 'Cabaña',
        expense_amount: 40000,
        tip_enabled: false,
        tip_percentage: 10,
        payer: 'Camila',
        participants: ['Camila', 'Esteban', 'Rocío', 'Damián']
      },
      {
        expense_name: 'Comida',
        expense_amount: 16000,
        tip_enabled: false,
        tip_percentage: 10,
        payer: 'Rocío',
        participants: ['Camila', 'Esteban', 'Rocío', 'Damián']
      }
    ]
  }
};

function getRequestedDemoScenario() {
  const searchParams = new URLSearchParams(window.location.search);
  const scenarioFromUrl = searchParams.get('demo');

  if (scenarioFromUrl && DEMO_SCENARIOS[scenarioFromUrl]) {
    return scenarioFromUrl;
  }

  return DEFAULT_WIZARD_DEMO_SCENARIO;
}

function seedWizardDemoData() {
  const scenarioKey = getRequestedDemoScenario();
  const scenario = DEMO_SCENARIOS[scenarioKey] || DEMO_SCENARIOS[DEFAULT_WIZARD_DEMO_SCENARIO];

  participantsList.push(
    ...scenario.participants.map((participant) => ({ cupos: 1, ...participant }))
  );

  gastosList.push(
    ...scenario.expenses.map((expense) => ({
      ...expense,
      participants: [...expense.participants]
    }))
  );
}

// Datos de prueba automáticos para entrar directo a pasos profundos del wizard.
// Ejemplos útiles:
// - /organizar-gastos#paso3                 -> usa DEFAULT_WIZARD_DEMO_SCENARIO
// - /organizar-gastos?demo=grupo-3#paso3   -> escenario chico de 3 personas
// - /organizar-gastos?demo=grupo-5#paso3   -> escenario mediano
// - /organizar-gastos?demo=topes#paso3     -> útil para probar límites
//
// El wizard guarda en history.state { ccWizard: true, paso, demo } al navegar.
// Ese estado sobrevive a una recarga, así que si alguien recarga en #paso3 durante
// una sesión real (demo: false) NO se cargan los datos de prueba: el wizard vuelve
// al paso 1. Si la URL se escribió a mano (sin history.state) o la sesión ya era
// demo, se cargan los datos de prueba como siempre.
const wizardHistoryState = window.history.state;
const isReloadOfRealSession = Boolean(wizardHistoryState?.ccWizard && !wizardHistoryState?.demo);

export const wizardDemoActive =
  DEEP_WIZARD_STEPS.includes(window.location.hash) && !isReloadOfRealSession;

if (wizardDemoActive) {
  seedWizardDemoData();
}

// Copia del estado para guardarlo (ver guardado.js).
export function copiaDatos() {
  return {
    participantes: participantsList.map((p) => ({ ...p })),
    gastos: gastosList.map((g) => ({ ...g, participants: [...g.participants] })),
    topes: { ...topesReparto },
    cubren: Object.fromEntries(Object.entries(cubrenReparto).map(([nombre, quienes]) => [nombre, [...quienes]])),
    forma: { ...formaCubrir },
    pagos: pagosHechos.map((p) => ({ ...p }))
  };
}

const esPago = (p) =>
  typeof p?.deudor === 'string' && typeof p?.acreedor === 'string' && p.deudor !== p.acreedor &&
  Number.isInteger(p?.monto) && p.monto > 0;

// Reemplaza el estado por datos guardados (ver guardado.js).
export function cargarDatos({ participantes = [], gastos = [], topes = {}, cubren = {}, forma = {}, pagos = [] }) {
  participantsList.splice(0, participantsList.length, ...participantes.map((p) => ({ cupos: 1, ...p })));
  gastosList.splice(0, gastosList.length, ...gastos.map((g) => ({ ...g, participants: [...g.participants] })));
  Object.keys(topesReparto).forEach((nombre) => delete topesReparto[nombre]);
  Object.assign(topesReparto, topes);
  Object.keys(cubrenReparto).forEach((nombre) => delete cubrenReparto[nombre]);
  Object.entries(cubren || {}).forEach(([nombre, quienes]) => {
    if (Array.isArray(quienes) && quienes.length) cubrenReparto[nombre] = [...quienes];
  });
  Object.keys(formaCubrir).forEach((nombre) => delete formaCubrir[nombre]);
  Object.entries(forma || {}).forEach(([nombre, valor]) => {
    if (valor === 'compartido') formaCubrir[nombre] = valor;
  });
  const nombres = new Set(participantsList.map((p) => p.nombre));
  pagosHechos.splice(0, pagosHechos.length, ...(Array.isArray(pagos) ? pagos : [])
    .filter((p) => esPago(p) && nombres.has(p.deudor) && nombres.has(p.acreedor))
    .map(({ deudor, acreedor, monto }) => ({ deudor, acreedor, monto })));
}

// Si se recarga en medio de una sesión real (en cualquier paso), se recupera lo
// guardado en este dispositivo: personas, gastos, máximos y transferencias hechas.
if (isReloadOfRealSession) {
  const guardado = leerGuardado(false);
  if (guardado) cargarDatos(guardado.datos);
}
