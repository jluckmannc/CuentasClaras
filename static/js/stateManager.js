export const participantsList = [];
export const gastosList = [];

const DEEP_WIZARD_STEPS = ['#paso2', '#paso3', '#paso4'];

// Cambia esta constante si quieres otro escenario por defecto al abrir pasos profundos.
// Opciones disponibles:
// - 'grupo-grande'
// - 'grupo-3'
// - 'grupo-5'
// - 'topes'
const DEFAULT_WIZARD_DEMO_SCENARIO = 'grupo-grande';

const DEMO_SCENARIOS = {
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
    ...scenario.participants.map((participant) => ({ ...participant }))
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
if (DEEP_WIZARD_STEPS.includes(window.location.hash)) {
  seedWizardDemoData();
}
