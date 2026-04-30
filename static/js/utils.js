import {
  initializeGastosHandlers,
  crearGastoCard,
  showError
} from './domHandlers.js';
import { participantsList, gastosList } from './stateManager.js';
import { enviarDatosAGestionar, renderResultados } from './resultRenderer.js';

const REPARTO_COLLAPSE_THRESHOLD = 8;
const REPARTO_PRESET_WEIGHTS = [0.5, 1, 2];
const REPARTO_FALLBACK_PARTICIPANTS = [
  'Camila Soto',
  'Esteban',
  'Roc\u00edo Fern\u00e1ndez',
  'Dami\u00e1n',
  'Martina del Solar',
  'Lucas',
  'Basti\u00e1n',
  'Paula',
  'Tom\u00e1s Lagos',
  'Ignacia Rojas',
  'Felipe'
];
const REPARTO_FALLBACK_EXPENSES = [
  {
    expense_name: 'Desayuno en cafeter\u00eda',
    expense_amount: 8420,
    tip_enabled: false,
    tip_percentage: 10,
    participants: ['Camila Soto', 'Esteban', 'Roc\u00edo Fern\u00e1ndez']
  },
  {
    expense_name: 'Arriendo de caba\u00f1a',
    expense_amount: 48450,
    tip_enabled: false,
    tip_percentage: 10,
    participants: ['Martina del Solar', 'Lucas', 'Basti\u00e1n', 'Paula']
  },
  {
    expense_name: 'Tour guiado',
    expense_amount: 19800,
    tip_enabled: false,
    tip_percentage: 10,
    participants: ['Tom\u00e1s Lagos', 'Ignacia Rojas', 'Felipe', 'Roc\u00edo Fern\u00e1ndez', 'Dami\u00e1n']
  }
];

let _pasoActual = 1;
let repartoUIState = null;
let repartoWarningToastTimerId = null;

export function getPasoActual() {
  return _pasoActual;
}

export function setPasoActual(valor) {
  _pasoActual = valor;
  renderizarSeccionActual();
}

export function renderizarSeccionActual() {
  const paso1 = document.getElementById('step-participants');
  const paso2 = document.getElementById('step-gastos');
  const paso3 = document.getElementById('step-reparto');
  const paso4 = document.getElementById('step-resultados');
  const isPasoReparto = getPasoActual() === 3;

  document.body?.classList.toggle('reparto-mobile-active', isPasoReparto);

  if (getPasoActual() === 1) {
    paso1?.classList.remove('hidden');
    paso2?.classList.add('hidden');
    paso3?.classList.add('hidden');
    paso4?.classList.add('hidden');
    return;
  }

  if (getPasoActual() === 2) {
    paso1?.classList.add('hidden');
    paso2?.classList.remove('hidden');
    paso3?.classList.add('hidden');
    paso4?.classList.add('hidden');

    initializeGastosHandlers();

    const gastosContainer = document.getElementById('gastos-container');
    if (gastosContainer) {
      gastosContainer.innerHTML = '';
      gastosList.forEach((gasto, index) => {
        const card = crearGastoCard(
          gasto.expense_name,
          gasto.expense_amount,
          gasto.payer,
          gasto.participants,
          index,
          gasto.tip_enabled ?? false,
          gasto.tip_percentage ?? 10
        );
        gastosContainer.appendChild(card);
      });
    }

    const continuarBtn = document.getElementById('go-to-step-3');
    if (continuarBtn) {
      continuarBtn.classList.toggle('hidden', gastosList.length === 0);
    }
    return;
  }

  if (getPasoActual() === 3) {
    paso1?.classList.add('hidden');
    paso2?.classList.add('hidden');
    paso3?.classList.remove('hidden');
    paso4?.classList.add('hidden');
    initializePasoRepartoView();
    return;
  }

  if (getPasoActual() === 4) {
    paso1?.classList.add('hidden');
    paso2?.classList.add('hidden');
    paso3?.classList.add('hidden');
    paso4?.classList.remove('hidden');

    enviarDatosAGestionar().then((res) => {
      if (res?.resumen) {
        renderResultados(res.resumen);
      }
    });
  }
}

function smoothScrollToTop(callback) {
  if (window.scrollY === 0) {
    callback();
    return;
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });

  const checkIfScrolledToTop = () => {
    if (window.scrollY === 0) {
      window.removeEventListener('scroll', checkIfScrolledToTop);
      callback();
    }
  };

  window.addEventListener('scroll', checkIfScrolledToTop);
}

export function cambiarPaso(nuevoPaso) {
  const pasoActual = getPasoActual();

  if (Math.abs(nuevoPaso - pasoActual) <= 1) {
    const direccion = nuevoPaso > pasoActual ? 'avanzar' : 'retroceder';
    const conectorId = `#conector-${Math.min(pasoActual, nuevoPaso)}-${Math.max(pasoActual, nuevoPaso)}`;
    const barra = document.querySelector(conectorId);

    smoothScrollToTop(() => {
      if (!barra) {
        setPasoActual(nuevoPaso);
        return;
      }

      barra.style.width = direccion === 'avanzar' ? '100%' : '0%';
      barra.addEventListener(
        'transitionend',
        (event) => {
          if (event.propertyName === 'width') {
            setPasoActual(nuevoPaso);
          }
        },
        { once: true }
      );
    });
    return;
  }

  const pasos = [];
  if (nuevoPaso > pasoActual) {
    for (let index = pasoActual; index < nuevoPaso; index += 1) {
      pasos.push([index, index + 1, 'avanzar']);
    }
  } else {
    for (let index = pasoActual; index > nuevoPaso; index -= 1) {
      pasos.push([index, index - 1, 'retroceder']);
    }
  }

  const avanzarPaso = (indice) => {
    if (indice >= pasos.length) {
      setPasoActual(nuevoPaso);
      return;
    }

    const [desde, hacia, direccion] = pasos[indice];
    const conectorId = `#conector-${Math.min(desde, hacia)}-${Math.max(desde, hacia)}`;
    const barra = document.querySelector(conectorId);

    smoothScrollToTop(() => {
      if (!barra) {
        setPasoActual(hacia);
        avanzarPaso(indice + 1);
        return;
      }

      barra.style.width = direccion === 'avanzar' ? '100%' : '0%';
      barra.addEventListener(
        'transitionend',
        (event) => {
          if (event.propertyName === 'width') {
            setPasoActual(hacia);
            avanzarPaso(indice + 1);
          }
        },
        { once: true }
      );
    });
  };

  avanzarPaso(0);
}

export function pasoSiguiente() {
  cambiarPaso(getPasoActual() + 1);
}

export function pasoAnterior() {
  cambiarPaso(getPasoActual() - 1);
}

export function initializeWizardNavigation() {
  const botonPaso1 = document.getElementById('go-to-step-2');
  const botonPaso2 = document.getElementById('go-to-step-3');
  const botonPaso3 = document.getElementById('go-to-step-4');
  const botonVolverReparto = document.getElementById('volver-gastos-from-reparto');

  if (window.location.hash === '#paso2') {
    setPasoActual(2);
    hydrateGastosStep();
  } else if (window.location.hash === '#paso3') {
    activarWizardPaso(2);
    activarWizardPaso(3);
    hydrateGastosStep();
    setPasoActual(3);
  } else if (window.location.hash === '#paso4') {
    activarWizardPaso(2);
    activarWizardPaso(3);
    activarWizardPaso(4);
    hydrateGastosStep();
    setPasoActual(4);
  } else {
    setPasoActual(1);
  }

  botonPaso1?.addEventListener('click', () => {
    if (participantsList.length >= 2) {
      pasoSiguiente();
      activarWizardPaso(2);
      return;
    }

    const errorMessage = document.getElementById('error-message');
    showError(errorMessage, 'Debes agregar al menos 2 participantes para continuar.');
  });

  botonPaso2?.addEventListener('click', () => {
    pasoSiguiente();
    activarWizardPaso(3);
  });

  botonPaso3?.addEventListener('click', () => {
    if (!repartoUIState) {
      renderRepartoUI();
      return;
    }

    if (repartoUIState.invalidReason) {
      notifyInvalidRepartoState(repartoUIState.invalidReason);
      return;
    }

    if (repartoUIState.dirty) {
      renderRepartoUI();
      pulseRepartoFloatingBar('Primero aplica los cambios.');
      return;
    }

    pasoSiguiente();
    activarWizardPaso(4);
  });

  botonVolverReparto?.addEventListener('click', () => {
    cambiarPaso(2);
    desactivarWizardPaso(4);
  });
}

function hydrateGastosStep() {
  if (!gastosList.length) return;

  const gastosContainer = document.getElementById('gastos-container');
  if (!gastosContainer) return;

  gastosContainer.innerHTML = '';

  gastosList.forEach((gasto, index) => {
    const card = crearGastoCard(
      gasto.expense_name,
      gasto.expense_amount,
      gasto.payer,
      gasto.participants,
      index,
      gasto.tip_enabled ?? false,
      gasto.tip_percentage ?? 10
    );
    gastosContainer.appendChild(card);
  });

  document.getElementById('go-to-step-3')?.classList.remove('hidden');
}

export function activarWizardPaso(paso) {
  const circulo = document.getElementById(`wizard-${paso}`);
  const step = circulo?.parentElement;
  const texto = step?.querySelector('p');

  if (!circulo || !texto) return;

  circulo.className =
    'w-6 h-6 rounded-full bg-primary-dark flex items-center justify-center text-white text-sm';
  texto.className = 'mt-2 text-xs md:text-sm font-body text-primary-dark';
}

export function desactivarWizardPaso(paso) {
  const circulo = document.getElementById(`wizard-${paso}`);
  const step = circulo?.parentElement;
  const texto = step?.querySelector('p');

  if (!circulo || !texto) return;

  circulo.className =
    'w-6 h-6 rounded-full bg-neutral-light flex items-center justify-center text-primary-dark text-sm';
  texto.className = 'mt-2 text-xs md:text-sm font-body text-neutral-mid';
}

export function setParticipantButtonState(button, isSelected) {
  button.classList.toggle('bg-secondary', isSelected);
  button.classList.toggle('bg-white', !isSelected);
  button.classList.toggle('text-white', isSelected);
  button.classList.toggle('text-primary-dark', !isSelected);
  button.classList.toggle('border-primary-dark', true);
  button.classList.toggle('hover:bg-primary-light', !isSelected);
}

export function showToast(message) {
  const toast = document.getElementById('toastSuccess');
  if (!toast) return;

  toast.textContent = message;
  toast.classList.remove('hidden');
  window.setTimeout(() => {
    toast.classList.add('hidden');
  }, 2000);
}

function showRepartoWarningToast(message) {
  const toast = document.getElementById('toastRepartoWarning');
  if (!toast) return;

  if (repartoWarningToastTimerId) {
    window.clearTimeout(repartoWarningToastTimerId);
    repartoWarningToastTimerId = null;
  }

  toast.textContent = message;
  toast.classList.remove('hidden', 'opacity-0', '-translate-y-2');
  toast.classList.add('opacity-100', 'translate-y-0');

  repartoWarningToastTimerId = window.setTimeout(() => {
    toast.classList.remove('opacity-100', 'translate-y-0');
    toast.classList.add('opacity-0', '-translate-y-2');
    window.setTimeout(() => {
      toast.classList.add('hidden');
    }, 300);
  }, 2600);
}

function getExpenseTotalAmount(expense) {
  const baseAmount = Number(expense?.expense_amount || 0);
  const tipEnabled = Boolean(expense?.tip_enabled);
  const tipPercentage = tipEnabled ? Number(expense?.tip_percentage || 10) : 0;
  const tipAmount = tipEnabled ? Math.round(baseAmount * (tipPercentage / 100)) : 0;
  return baseAmount + tipAmount;
}

function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCurrency(value) {
  return `$${Math.round(Number(value) || 0).toLocaleString('es-CL')}`;
}

function formatWeightLabel(value) {
  const numberValue = Number(value) || 1;
  if (Number.isInteger(numberValue)) {
    return `${numberValue}x`;
  }

  return `${numberValue.toFixed(2).replace(/\.?0+$/, '')}x`;
}

function parsePositiveNumber(rawValue) {
  const normalized = String(rawValue || '').replace(',', '.').trim();
  if (!normalized) return null;

  const numberValue = Number(normalized);
  if (!Number.isFinite(numberValue) || numberValue <= 0) return null;

  return numberValue;
}

function parseLimitValue(rawValue) {
  const digitsOnly = String(rawValue || '').replace(/\D/g, '');
  if (!digitsOnly) return null;

  const numberValue = Number(digitsOnly);
  if (!Number.isFinite(numberValue) || numberValue <= 0) return null;

  return numberValue;
}

function createDefaultRepartoRow(name, baseAmount, index) {
  return {
    id: `reparto-${index}`,
    name,
    baseAmount,
    estimatedAmount: Math.round(baseAmount),
    weightMode: 'preset',
    weightValue: 1,
    customWeightInput: '',
    limitInput: '',
    open: false
  };
}

function getFallbackSourceData() {
  return {
    usesFallback: true,
    participantNames: [...REPARTO_FALLBACK_PARTICIPANTS],
    expenses: [...REPARTO_FALLBACK_EXPENSES]
  };
}

function getCurrentSourceData() {
  const hasRealParticipants = participantsList.length > 0;
  const hasRealExpenses = gastosList.length > 0;

  if (!hasRealParticipants && !hasRealExpenses) {
    return getFallbackSourceData();
  }

  const participantNames = participantsList.map((participant) => participant.nombre);
  const expenses = hasRealExpenses ? [...gastosList] : [];

  expenses.forEach((expense) => {
    (expense.participants || []).forEach((name) => {
      if (!participantNames.includes(name)) {
        participantNames.push(name);
      }
    });
  });

  return {
    usesFallback: false,
    participantNames,
    expenses
  };
}

function buildRepartoSourceSignature(participantNames, expenses) {
  return JSON.stringify({
    participants: participantNames,
    expenses: expenses.map((expense) => ({
      name: expense.expense_name,
      amount: expense.expense_amount,
      payer: expense.payer,
      participants: expense.participants,
      tip_enabled: expense.tip_enabled,
      tip_percentage: expense.tip_percentage
    }))
  });
}

function buildRepartoBaseRows() {
  const { participantNames, expenses, usesFallback } = getCurrentSourceData();
  const uniqueNames = [...new Set(participantNames)];
  const baseAmounts = new Map(uniqueNames.map((name) => [name, 0]));

  expenses.forEach((expense) => {
    const participants = Array.isArray(expense.participants)
      ? expense.participants.filter(Boolean)
      : [];

    if (!participants.length) return;

    const totalAmount = getExpenseTotalAmount(expense);
    const share = totalAmount / participants.length;

    participants.forEach((name) => {
      baseAmounts.set(name, (baseAmounts.get(name) || 0) + share);
    });
  });

  const rows = uniqueNames.map((name, index) =>
    createDefaultRepartoRow(name, baseAmounts.get(name) || 0, index)
  );
  const totalAmount = Array.from(baseAmounts.values()).reduce((sum, value) => sum + value, 0);

  return {
    rows,
    totalAmount,
    signature: buildRepartoSourceSignature(uniqueNames, expenses),
    usesFallback
  };
}

function cloneRepartoRows(rows) {
  return rows.map((row) => ({ ...row }));
}

function getEffectiveWeight(row) {
  const weightValue =
    row.weightMode === 'custom'
      ? parsePositiveNumber(row.customWeightInput)
      : Number(row.weightValue);
  return Number.isFinite(weightValue) && weightValue > 0 ? weightValue : 1;
}

function getLimitValue(row) {
  const parsedLimit = parseLimitValue(row.limitInput);
  return parsedLimit ?? Infinity;
}

function rowHasAdjustment(row) {
  return getEffectiveWeight(row) !== 1 || Boolean(parseLimitValue(row.limitInput));
}

function getActiveExceptionMode(row) {
  if (parseLimitValue(row.limitInput) !== null) {
    return 'limit';
  }

  if (row.weightMode === 'custom' || getEffectiveWeight(row) !== 1) {
    return 'weight';
  }

  return 'none';
}

function calculateRoundedAllocations(entries, targetTotal) {
  const roundedAmounts = entries.map((entry) => Math.floor(entry.amount));
  let remainder = Math.round(targetTotal) - roundedAmounts.reduce((sum, value) => sum + value, 0);

  const candidates = entries
    .map((entry, index) => ({
      index,
      fraction: entry.amount - Math.floor(entry.amount),
      maxRounded: Number.isFinite(entry.limit) ? Math.floor(entry.limit) : Infinity
    }))
    .sort((left, right) => right.fraction - left.fraction);

  while (remainder > 0) {
    const nextCandidate = candidates.find(
      (candidate) => roundedAmounts[candidate.index] < candidate.maxRounded
    );

    if (!nextCandidate) {
      return { isValid: false, roundedAmounts };
    }

    roundedAmounts[nextCandidate.index] += 1;
    remainder -= 1;
  }

  return { isValid: true, roundedAmounts };
}

function calculateEstimatedAmounts(rows, totalAmount) {
  const targetTotal = Math.round(totalAmount);
  if (targetTotal <= 0) {
    return {
      isValid: true,
      amounts: rows.map(() => 0),
      invalidReason: ''
    };
  }

  const entries = rows.map((row, index) => ({
    index,
    score: Math.max(row.baseAmount, 0) * getEffectiveWeight(row),
    limit: getLimitValue(row),
    amount: 0
  }));

  let activeEntries = entries.filter((entry) => entry.score > 0);
  let remainingTotal = targetTotal;

  while (activeEntries.length > 0 && remainingTotal > 0.0001) {
    const totalScore = activeEntries.reduce((sum, entry) => sum + entry.score, 0);

    if (totalScore <= 0) {
      break;
    }

    const cappedEntries = [];
    const stillActive = [];

    activeEntries.forEach((entry) => {
      const proposedAmount = remainingTotal * (entry.score / totalScore);
      const room = Number.isFinite(entry.limit) ? entry.limit - entry.amount : Infinity;

      if (room <= 0.0001) {
        cappedEntries.push(entry);
        return;
      }

      if (Number.isFinite(entry.limit) && proposedAmount >= room - 0.0001) {
        entry.amount += room;
        cappedEntries.push(entry);
        return;
      }

      stillActive.push(entry);
    });

    if (!cappedEntries.length) {
      activeEntries.forEach((entry) => {
        entry.amount += remainingTotal * (entry.score / totalScore);
      });
      remainingTotal = 0;
      break;
    }

    remainingTotal =
      targetTotal - entries.reduce((sum, entry) => sum + Math.max(entry.amount, 0), 0);
    activeEntries = stillActive;
  }

  if (remainingTotal > 0.5) {
    return {
      isValid: false,
      amounts: rows.map((row) => Math.round(row.estimatedAmount || row.baseAmount || 0)),
      invalidReason: 'Los topes actuales no alcanzan para repartir el total.'
    };
  }

  const roundedResult = calculateRoundedAllocations(entries, targetTotal);
  if (!roundedResult.isValid) {
    return {
      isValid: false,
      amounts: rows.map((row) => Math.round(row.estimatedAmount || row.baseAmount || 0)),
      invalidReason: 'Los topes actuales no alcanzan para repartir el total.'
    };
  }

  return {
    isValid: true,
    amounts: roundedResult.roundedAmounts,
    invalidReason: ''
  };
}

function getAdjustmentCount(rows) {
  return rows.filter(rowHasAdjustment).length;
}

function resetRowAdjustments(row) {
  row.weightMode = 'preset';
  row.weightValue = 1;
  row.customWeightInput = '';
  row.limitInput = '';
}

function cloneAdjustmentState(rows) {
  return rows.map((row) => ({
    id: row.id,
    weightMode: row.weightMode,
    weightValue: row.weightValue,
    customWeightInput: row.customWeightInput,
    limitInput: row.limitInput
  }));
}

function hasPendingAdjustmentChanges(state) {
  const current = JSON.stringify(cloneAdjustmentState(state.rows));
  const applied = JSON.stringify(state.appliedRows || []);
  return current !== applied;
}

function createResetUndoSnapshot(state) {
  return {
    rows: state.rows.map((row) => ({
      id: row.id,
      weightMode: row.weightMode,
      weightValue: row.weightValue,
      customWeightInput: row.customWeightInput,
      limitInput: row.limitInput,
      estimatedAmount: row.estimatedAmount,
      open: row.open
    })),
    appliedRows: (state.appliedRows || []).map((row) => ({ ...row })),
    previousValidAmounts: [...state.previousValidAmounts],
    dirty: state.dirty,
    invalidReason: state.invalidReason,
    editorOpen: state.editorOpen
  };
}

function clearResetUndoState(state) {
  if (!state) return;

  if (state.lastResetTimerId) {
    window.clearTimeout(state.lastResetTimerId);
  }

  if (state.lastResetDismissHandler) {
    document.removeEventListener('click', state.lastResetDismissHandler);
  }

  state.lastResetSnapshot = null;
  state.lastResetTimerId = null;
  state.lastResetDismissHandler = null;
}

function finalizeResetUndoState(state) {
  if (!state?.lastResetSnapshot) return;

  applyRepartoChanges();
  renderRepartoUI();
  smoothScrollToTopSlow();
}

function scheduleResetUndoExpiry(state, delayMs = 4000) {
  if (!state?.lastResetSnapshot) return;

  if (state.lastResetTimerId) {
    window.clearTimeout(state.lastResetTimerId);
  }

  if (state.lastResetDismissHandler) {
    document.removeEventListener('click', state.lastResetDismissHandler);
    state.lastResetDismissHandler = null;
  }

  state.lastResetTimerId = window.setTimeout(() => {
    if (!repartoUIState || repartoUIState !== state) return;
    finalizeResetUndoState(state);
  }, delayMs);

  const dismissHandler = (event) => {
    if (!repartoUIState || repartoUIState !== state || !state.lastResetSnapshot) return;

    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('#btn-recalcular')) return;

    finalizeResetUndoState(state);
  };

  state.lastResetDismissHandler = dismissHandler;
  window.setTimeout(() => {
    if (!repartoUIState || repartoUIState !== state || !state.lastResetSnapshot) return;
    document.addEventListener('click', dismissHandler);
  }, 0);
}

function restoreResetUndoSnapshot(state) {
  if (!state?.lastResetSnapshot) return;

  const snapshot = state.lastResetSnapshot;
  state.rows.forEach((row) => {
    const savedRow = snapshot.rows.find((item) => item.id === row.id);
    if (!savedRow) return;

    row.weightMode = savedRow.weightMode;
    row.weightValue = savedRow.weightValue;
    row.customWeightInput = savedRow.customWeightInput;
    row.limitInput = savedRow.limitInput;
    row.estimatedAmount = savedRow.estimatedAmount;
    row.open = savedRow.open;
  });

  state.appliedRows = snapshot.appliedRows.map((row) => ({ ...row }));
  state.previousValidAmounts = [...snapshot.previousValidAmounts];
  state.dirty = snapshot.dirty;
  state.invalidReason = snapshot.invalidReason;
  state.editorOpen = snapshot.editorOpen;
  clearResetUndoState(state);
}

function ensureRepartoState(force = false) {
  const source = buildRepartoBaseRows();

  if (!force && repartoUIState?.sourceSignature === source.signature) {
    return repartoUIState;
  }

  repartoUIState = {
    sourceSignature: source.signature,
    totalAmount: source.totalAmount,
    rows: cloneRepartoRows(source.rows),
    usesFallback: source.usesFallback,
    editorOpen: false,
    hideIdleFocusCard: false,
    searchQuery: '',
    showRegularParticipants: source.rows.length <= REPARTO_COLLAPSE_THRESHOLD,
    dirty: false,
    invalidReason: '',
    previousValidAmounts: source.rows.map((row) => Math.round(row.baseAmount)),
    appliedRows: cloneAdjustmentState(source.rows),
    lastResetSnapshot: null,
    lastResetTimerId: null,
    lastResetDismissHandler: null
  };

  applyRepartoChanges({ markDirty: false });
  return repartoUIState;
}

function calculateDraftReparto() {
  if (!repartoUIState) return;
  return calculateEstimatedAmounts(repartoUIState.rows, repartoUIState.totalAmount);
}

function updateDraftRepartoState() {
  if (!repartoUIState) return;

  const calculation = calculateDraftReparto();
  repartoUIState.invalidReason = calculation.invalidReason;

  if (!calculation.isValid) {
    repartoUIState.dirty = hasPendingAdjustmentChanges(repartoUIState);
    return calculation;
  }

  repartoUIState.dirty = hasPendingAdjustmentChanges(repartoUIState);
  return calculation;
}

function applyRepartoChanges({ markDirty = true } = {}) {
  if (!repartoUIState) return;

  const calculation = calculateDraftReparto();
  repartoUIState.invalidReason = calculation.invalidReason;

  if (calculation.isValid) {
    repartoUIState.rows.forEach((row, index) => {
      row.estimatedAmount = calculation.amounts[index];
    });
    repartoUIState.previousValidAmounts = [...calculation.amounts];
  } else if (repartoUIState.previousValidAmounts.length === repartoUIState.rows.length) {
    repartoUIState.rows.forEach((row, index) => {
      row.estimatedAmount = repartoUIState.previousValidAmounts[index];
    });
  }

  repartoUIState.appliedRows = cloneAdjustmentState(repartoUIState.rows);
  repartoUIState.dirty = false;
  clearResetUndoState(repartoUIState);
}

function getSummaryPills(state) {
  const expenseCount = getCurrentSourceData().expenses.length;
  return [
    `${expenseCount} ${expenseCount === 1 ? 'gasto' : 'gastos'}`,
    `${state.rows.length} ${state.rows.length === 1 ? 'persona' : 'personas'}`
  ];
}

function getRowAdjustmentSnapshot(row) {
  return {
    id: row.id,
    weightMode: row.weightMode,
    weightValue: row.weightValue,
    customWeightInput: row.customWeightInput,
    limitInput: row.limitInput
  };
}

function snapshotHasAdjustment(snapshot) {
  if (!snapshot) return false;

  return !(
    snapshot.weightMode === 'preset' &&
    Number(snapshot.weightValue || 1) === 1 &&
    !String(snapshot.customWeightInput || '').trim() &&
    !String(snapshot.limitInput || '').trim()
  );
}

function getAppliedRowState(state, rowId) {
  return state.appliedRows.find((row) => row.id === rowId) || null;
}

function rowWasAdjusted(row, state) {
  return snapshotHasAdjustment(getAppliedRowState(state, row.id));
}

function rowHasPendingChange(row, state) {
  const appliedSnapshot = getAppliedRowState(state, row.id) || {
    id: row.id,
    weightMode: 'preset',
    weightValue: 1,
    customWeightInput: '',
    limitInput: ''
  };

  return JSON.stringify(getRowAdjustmentSnapshot(row)) !== JSON.stringify(appliedSnapshot);
}

function getPendingAdjustmentCount(state) {
  return state.rows.filter((row) => rowHasPendingChange(row, state)).length;
}

function getAdjustmentSummaryFromSnapshot(snapshot) {
  const pieces = [];
  if (!snapshot) return '';

  const weight = Number(snapshot.weightValue || 1);
  const hasLimit = Boolean(parseLimitValue(snapshot.limitInput));

  if (weight !== 1) {
    pieces.push(`Peso ${formatWeightLabel(weight)}`);
  }

  if (hasLimit) {
    pieces.push(`Tope ${formatCurrency(parseLimitValue(snapshot.limitInput))}`);
  }

  return pieces.join(' · ');
}

function getRowSummary(row) {
  const pieces = [];
  const weight = getEffectiveWeight(row);
  const hasLimit = Boolean(parseLimitValue(row.limitInput));

  if (weight !== 1) {
    pieces.push(`Peso ${formatWeightLabel(weight)}`);
  } else {
    pieces.push('1x');
  }

  if (hasLimit) {
    pieces.push(`Tope ${formatCurrency(parseLimitValue(row.limitInput))}`);
  } else {
    pieces.push('Sin tope');
  }

  return pieces.join(' · ');
}

function getWeightChipMarkup(row, value) {
  const isActive = row.weightMode === 'preset' && getEffectiveWeight(row) === value;
  return `
    <button
      type="button"
      data-reparto-action="set-weight"
      data-row-id="${escapeHtml(row.id)}"
      data-weight="${value}"
      class="reparto-weight-chip rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
        isActive
          ? 'border-primary-dark bg-primary-dark text-white'
          : 'border-neutral-light bg-white text-primary-dark hover:border-primary/25 hover:bg-primary-light'
      }">
      ${formatWeightLabel(value)}
    </button>
  `;
}

function getCustomWeightMarkup(row) {
  const isCustom = row.weightMode === 'custom';
  const customValue = isCustom ? row.customWeightInput : '';

  return `
    <div class="reparto-custom-weight-wrap mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
      <button
        type="button"
        data-reparto-action="activate-custom-weight"
        data-row-id="${escapeHtml(row.id)}"
        class="reparto-custom-weight-button rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
          isCustom
            ? 'border-secondary/40 bg-secondary/10 text-primary-dark'
            : 'border-neutral-light bg-white text-primary-dark hover:border-secondary/30 hover:bg-secondary/10'
        }">
        Otro peso
      </button>
      <input
        type="text"
        inputmode="decimal"
        data-row-id="${escapeHtml(row.id)}"
        data-reparto-action="custom-weight-input"
        value="${escapeHtml(customValue)}"
        placeholder="Ej. 1,25"
        class="reparto-custom-weight-input w-full rounded-xl border border-neutral-light px-3 py-2 text-sm text-primary-dark transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary-dark sm:max-w-[150px]"
      >
    </div>
  `;
}

function getRowEditorMarkup(row) {
  return `
    <div class="mt-4 rounded-2xl border border-neutral-light bg-primary-light/30 p-4">
      <div class="grid gap-4 lg:grid-cols-2">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-mid">Peso</p>
          <div class="mt-3 flex flex-wrap gap-2">
            ${REPARTO_PRESET_WEIGHTS.map((value) => getWeightChipMarkup(row, value)).join('')}
          </div>
          ${getCustomWeightMarkup(row)}
        </div>
        <label class="block">
          <span class="text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-mid">Tope m\u00e1ximo</span>
          <input
            type="text"
            inputmode="numeric"
            data-row-id="${escapeHtml(row.id)}"
            data-reparto-action="limit-input"
            value="${escapeHtml(row.limitInput)}"
            placeholder="Sin tope"
            class="mt-3 w-full rounded-xl border border-neutral-light px-3 py-2 text-sm text-primary-dark transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary-dark"
          >
        </label>
      </div>
      <div class="mt-4 flex flex-col gap-2 text-xs text-neutral-mid sm:flex-row sm:items-center sm:justify-between">
        <span></span>
        ${
          rowHasAdjustment(row)
            ? `
              <button
                type="button"
                data-reparto-action="reset-row"
                data-row-id="${escapeHtml(row.id)}"
                class="self-start font-medium text-primary-dark underline underline-offset-4 transition-colors duration-200 hover:text-secondary sm:self-auto">
                Limpiar
              </button>
            `
            : ''
        }
      </div>
    </div>
  `;
}

function getRowMarkup(row) {
  const isOpen = Boolean(row.open);
  const rowSummary = rowHasAdjustment(row) ? getRowSummary(row) : '';

  return `
    <article class="px-4 py-4 ${isOpen ? 'bg-primary-light/20' : 'bg-white'}">
      <div class="flex items-start justify-between gap-4">
        <div class="min-w-0">
          <p class="truncate text-sm font-semibold text-primary-dark">${escapeHtml(row.name)}</p>
          ${rowSummary ? `<p class="mt-1 text-xs text-neutral-mid">${escapeHtml(rowSummary)}</p>` : ''}
        </div>
        <div class="shrink-0 text-right">
          <p class="text-base font-semibold text-primary-dark">${formatCurrency(row.estimatedAmount)}</p>
          <button
            type="button"
            data-reparto-action="toggle-row"
            data-row-id="${escapeHtml(row.id)}"
            class="mt-2 inline-flex h-8 w-8 items-center justify-center rounded-full border border-neutral-light text-sm font-medium text-primary-dark transition-all duration-200 hover:border-primary/25 hover:bg-primary-light">
            ${isOpen ? '&#9652;' : '&#9662;'}
          </button>
        </div>
      </div>
      ${isOpen ? getRowEditorMarkup(row) : ''}
    </article>
  `;
}

function getEmptyStateMarkup(message) {
  return `
    <div class="px-4 py-10 text-center text-sm text-neutral-mid">
      ${escapeHtml(message)}
    </div>
  `;
}

function getRepartoResetControlState(adjustmentCount) {
  const isSingleException = adjustmentCount === 1;

  return {
    show: adjustmentCount > 0,
    desktopLabel: 'Restablecer excepciones',
    desktopAccessibleLabel: 'Restablecer excepciones y volver al reparto automático.',
    mobileLabel: isSingleException ? 'Quitar excepción' : 'Quitar excepciones',
    mobileAccessibleLabel: isSingleException
      ? 'Quitar esta excepción y volver al reparto automático.'
      : 'Quitar todas las excepciones y volver al reparto automático.',
  };
}

function syncRepartoResetControls(state, adjustmentCount) {
  const mobileActionWrap = document.getElementById('reparto-ajustes-mobile-action');
  const desktopButton = document.getElementById('btn-restablecer-reparto-desktop');
  const mobileButton = document.getElementById('btn-restablecer-reparto');
  const controlState = getRepartoResetControlState(adjustmentCount);
  const shouldShow = state.editorOpen && controlState.show;

  mobileActionWrap?.classList.toggle('hidden', !shouldShow);

  if (desktopButton) {
    desktopButton.classList.toggle('hidden', !shouldShow);
    desktopButton.textContent = controlState.desktopLabel;
    desktopButton.setAttribute('aria-label', controlState.desktopAccessibleLabel);
    desktopButton.setAttribute('title', controlState.desktopAccessibleLabel);
  }

  if (mobileButton) {
    mobileButton.classList.toggle('hidden', !shouldShow);
    mobileButton.textContent = controlState.mobileLabel;
    mobileButton.setAttribute('aria-label', controlState.mobileAccessibleLabel);
    mobileButton.setAttribute('title', controlState.mobileAccessibleLabel);
  }
}

function renderRepartoUILegacy() {
  const state = ensureRepartoState();
  const stepRoot = document.getElementById('step-reparto');
  const summaryNote = document.getElementById('reparto-summary-note');
  const statusChip = document.getElementById('reparto-status-chip');
  const summaryPills = document.getElementById('reparto-summary-pills');
  const dirtyBanner = document.getElementById('reparto-dirty-banner');
  const editorShell = document.getElementById('reparto-editor-shell');
  const ajustesSection = document.getElementById('reparto-ajustes-section');
  const ajustesCount = document.getElementById('reparto-ajustes-count');
  const ajustesList = document.getElementById('reparto-ajustes-list');
  const regularTitle = document.getElementById('reparto-regular-title');
  const regularNote = document.getElementById('reparto-regular-note');
  const regularList = document.getElementById('tabla-reparto');
  const footerNote = document.getElementById('reparto-footer-note');
  const totalDisplay = document.getElementById('reparto-total-display');
  const toggleButton = document.getElementById('btn-toggle-participantes');
  const personalizeButton = document.getElementById('btn-personalizar-reparto');
  const recalcButton = document.getElementById('btn-recalcular');
  const recalcMobileButton = document.getElementById('btn-recalcular-mobile');
  const continueButton = document.getElementById('go-to-step-4');
  const searchInput = document.getElementById('reparto-search-input');

  if (
    !stepRoot ||
    !summaryNote ||
    !statusChip ||
    !summaryPills ||
    !dirtyBanner ||
    !editorShell ||
    !ajustesSection ||
    !ajustesCount ||
    !ajustesList ||
    !regularTitle ||
    !regularNote ||
    !regularList ||
    !footerNote ||
    !totalDisplay ||
    !toggleButton ||
    !personalizeButton ||
    !recalcButton ||
    !recalcMobileButton ||
    !continueButton ||
    !searchInput
  ) {
    return;
  }

  const adjustmentCount = getAdjustmentCount(state.rows);
  const normalizedSearch = normalizeSearchText(state.searchQuery);
  const matchingRows = normalizedSearch
    ? state.rows.filter((row) => normalizeSearchText(row.name).includes(normalizedSearch))
    : [...state.rows];
  const adjustedRows = matchingRows.filter((row) => rowHasAdjustment(row));
  const regularRows = matchingRows.filter((row) => !rowHasAdjustment(row));
  const previewCount = adjustmentCount > 0 ? 0 : Math.min(4, regularRows.length);
  const hideRegularRows =
    state.editorOpen &&
    !normalizedSearch &&
    regularRows.length > previewCount &&
    !state.showRegularParticipants;
  const visibleRows = hideRegularRows
    ? regularRows.slice(0, previewCount)
    : regularRows;

  summaryNote.textContent = '';
  summaryNote.textContent = state.editorOpen
    ? 'Ajusta solo a quienes necesiten un reparto distinto.'
    : 'Se calcula autom\u00e1ticamente seg\u00fan los gastos registrados.';
  summaryNote.classList.remove('hidden');

  statusChip.className =
    'reparto-status-chip inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ' +
    (state.invalidReason || state.dirty
      ? 'bg-secondary/10 text-primary-dark'
      : 'bg-primary-light text-primary-dark');
  if (state.invalidReason) {
    statusChip.textContent = 'Revisa topes';
    statusChip.classList.remove('hidden');
  } else if (state.dirty) {
    statusChip.textContent = 'Pendiente';
    statusChip.classList.remove('hidden');
  } else if (adjustmentCount) {
    statusChip.textContent = 'Ajustado';
    statusChip.classList.remove('hidden');
  } else {
    statusChip.textContent = '';
    statusChip.classList.add('hidden');
  }

  summaryPills.innerHTML = getSummaryPills(state)
    .filter((pill, index) => index < 2 || adjustmentCount > 0)
    .map(
      (pill) => `
        <span class="inline-flex items-center rounded-full border border-neutral-light bg-white px-3 py-1 text-xs font-medium text-primary-dark">
          ${escapeHtml(pill)}
        </span>
      `
    )
    .join('');

  dirtyBanner.className = 'hidden mt-5 rounded-2xl border border-secondary/20 bg-secondary/10 px-4 py-3 text-sm text-primary-dark';
  dirtyBanner.textContent = '';

  editorShell.classList.toggle('hidden', !state.editorOpen);
  searchInput.value = state.searchQuery;
  searchInput.parentElement?.classList.toggle(
    'hidden',
    !state.editorOpen || state.rows.length <= REPARTO_COLLAPSE_THRESHOLD
  );

  ajustesSection.classList.toggle('hidden', !state.editorOpen || adjustedRows.length === 0);
  ajustesCount.textContent = adjustedRows.length ? `${adjustedRows.length}` : '';
  ajustesList.innerHTML = adjustedRows.length
    ? adjustedRows.map((row) => getRowMarkup(row)).join('')
    : '';

  regularTitle.textContent = adjustedRows.length ? 'Resto del grupo' : 'Participantes';
  regularNote.textContent = '';
  regularNote.classList.add('hidden');

  if (visibleRows.length) {
    regularList.innerHTML = visibleRows.map((row) => getRowMarkup(row)).join('');
  } else {
    regularList.innerHTML = getEmptyStateMarkup(
      normalizedSearch
        ? 'No hay coincidencias.'
        : adjustedRows.length
          ? 'El resto del grupo sigue igual.'
          : 'Sin participantes.'
    );
  }

  toggleButton.classList.toggle(
    'hidden',
    !state.editorOpen ||
      normalizedSearch ||
      regularRows.length <= previewCount ||
      (adjustedRows.length > 0 && regularRows.length === 0)
  );
  toggleButton.textContent = hideRegularRows ? 'Ver todos' : 'Ver menos';

  if (resetButton) {
    resetButton.classList.toggle('hidden', !state.editorOpen || adjustmentCount === 0);
  }

  personalizeButton.textContent = state.editorOpen ? 'Cerrar ajustes' : 'Ajustar reparto';

  recalcButton.classList.toggle('hidden', !state.dirty);
  recalcButton.disabled = Boolean(state.invalidReason);
  recalcMobileButton.classList.toggle('hidden', !state.dirty);
  recalcMobileButton.disabled = Boolean(state.invalidReason);

  continueButton.disabled = Boolean(state.invalidReason || state.dirty);
  footerNote.textContent = state.invalidReason
    ? 'Revisa los topes.'
    : state.dirty
      ? 'Aplica los cambios para continuar.'
    : '';
  footerNote.classList.toggle('hidden', !footerNote.textContent);
  totalDisplay.textContent = formatCurrency(state.totalAmount);

  bindRepartoEvents();
}

function bindRepartoEventsLegacy() {
  const state = repartoUIState;
  if (!state) return;

  const personalizeButton = document.getElementById('btn-personalizar-reparto');
  const resetButtons = Array.from(document.querySelectorAll('[data-reparto-reset]'));
  const toggleButton = document.getElementById('btn-toggle-participantes');
  const recalcButton = document.getElementById('btn-recalcular');
  const recalcMobileButton = document.getElementById('btn-recalcular-mobile');
  const searchInput = document.getElementById('reparto-search-input');
  const stepRoot = document.getElementById('step-reparto');

  if (personalizeButton) {
    personalizeButton.onclick = () => {
      state.editorOpen = !state.editorOpen;
      if (!state.editorOpen) {
        state.rows.forEach((row) => {
          row.open = false;
        });
      }
      renderRepartoUI();
    };
  }

  if (resetButtons.length) {
    const handleReset = () => {
      state.rows.forEach((row) => {
        resetRowAdjustments(row);
        row.open = false;
      });
      updateDraftRepartoState();
      renderRepartoUI();
    };

    resetButtons.forEach((button) => {
      button.onclick = handleReset;
    });
  }

  if (toggleButton) {
    toggleButton.onclick = () => {
      state.showRegularParticipants = !state.showRegularParticipants;
      renderRepartoUI();
    };
  }

  if (recalcButton) {
    recalcButton.onclick = () => {
      applyRepartoChanges();
      renderRepartoUI();
    };
  }

  if (recalcMobileButton) {
    recalcMobileButton.onclick = () => {
      applyRepartoChanges();
      renderRepartoUI();
    };
  }

  if (searchInput) {
    searchInput.oninput = (event) => {
      state.searchQuery = event.currentTarget.value;
      if (state.searchQuery.trim()) {
        state.showRegularParticipants = true;
      } else {
        state.showRegularParticipants = false;
      }
      renderRepartoUI();
    };

    searchInput.onkeydown = (event) => {
      if (event.key !== 'ArrowDown' || !state.searchQuery.trim()) return;

      const firstEditButton = document.querySelector(
        '#step-reparto [data-reparto-action="toggle-row"]'
      );

      if (firstEditButton instanceof HTMLElement) {
        event.preventDefault();
        firstEditButton.focus();
      }
    };
  }

  if (!stepRoot) return;

  stepRoot.querySelectorAll('[data-reparto-action="toggle-row"]').forEach((button) => {
    button.addEventListener('click', () => {
      const row = state.rows.find((item) => item.id === button.dataset.rowId);
      if (!row) return;

      const nextOpenState = !row.open;
      state.rows.forEach((item) => {
        item.open = false;
      });
      row.open = nextOpenState;
      state.editorOpen = true;
      state.showRegularParticipants = true;
      renderRepartoUI();
    });
  });

  stepRoot.querySelectorAll('[data-reparto-action="set-weight"]').forEach((button) => {
    button.addEventListener('click', () => {
      const row = state.rows.find((item) => item.id === button.dataset.rowId);
      const nextWeight = Number(button.dataset.weight);
      if (!row || !Number.isFinite(nextWeight) || nextWeight <= 0) return;

      row.weightMode = 'preset';
      row.weightValue = nextWeight;
      row.customWeightInput = '';
      updateDraftRepartoState();
      renderRepartoUI();
    });
  });

  stepRoot.querySelectorAll('[data-reparto-action="activate-custom-weight"]').forEach((button) => {
    button.addEventListener('click', () => {
      const row = state.rows.find((item) => item.id === button.dataset.rowId);
      if (!row) return;

      row.weightMode = 'custom';
      if (!row.customWeightInput) {
        const nextDefaultWeight = getEffectiveWeight(row) === 1 ? '1,25' : String(getEffectiveWeight(row)).replace('.', ',');
        row.customWeightInput = nextDefaultWeight;
      }
      updateDraftRepartoState();
      renderRepartoUI();
    });
  });

  stepRoot.querySelectorAll('[data-reparto-action="custom-weight-input"]').forEach((input) => {
    input.addEventListener('input', () => {
      const row = state.rows.find((item) => item.id === input.dataset.rowId);
      if (!row) return;

      row.weightMode = 'custom';
      row.customWeightInput = String(input.value || '').replace(/[^0-9,.\s]/g, '').trim();
      const parsedWeight = parsePositiveNumber(row.customWeightInput);
      row.weightValue = parsedWeight === null ? 1 : Number(parsedWeight.toFixed(2));

      updateDraftRepartoState();
    });

    input.addEventListener('blur', () => {
      renderRepartoUI();
    });
  });

  stepRoot.querySelectorAll('[data-reparto-action="limit-input"]').forEach((input) => {
    input.addEventListener('input', () => {
      const row = state.rows.find((item) => item.id === input.dataset.rowId);
      if (!row) return;

      row.limitInput = String(input.value || '').replace(/\D/g, '');
      updateDraftRepartoState();
    });

    input.addEventListener('blur', () => {
      renderRepartoUI();
    });
  });

  stepRoot.querySelectorAll('[data-reparto-action="reset-row"]').forEach((button) => {
    button.addEventListener('click', () => {
      const row = state.rows.find((item) => item.id === button.dataset.rowId);
      if (!row) return;

      resetRowAdjustments(row);
      updateDraftRepartoState();
      renderRepartoUI();
    });
  });
}

function initializePasoRepartoViewLegacy(force = false) {
  ensureRepartoState(force);
  renderRepartoUI();
}

function getCurrentAdjustmentSummary(row) {
  const pieces = [];
  const weight = getEffectiveWeight(row);
  const limit = parseLimitValue(row.limitInput);

  if (weight !== 1) {
    pieces.push(`Peso ${formatWeightLabel(weight)}`);
  }

  if (limit !== null) {
    pieces.push(`Tope ${formatCurrency(limit)}`);
  }

  return pieces.join(' · ');
}

function getAppliedAdjustmentSnapshotV2(state, rowId) {
  return state.appliedRows.find((row) => row.id === rowId) || null;
}

function snapshotHasAdjustmentV2(snapshot) {
  if (!snapshot) return false;

  return !(
    snapshot.weightMode === 'preset' &&
    Number(snapshot.weightValue || 1) === 1 &&
    !String(snapshot.customWeightInput || '').trim() &&
    !String(snapshot.limitInput || '').trim()
  );
}

function rowWasAdjustedV2(row, state) {
  return snapshotHasAdjustmentV2(getAppliedAdjustmentSnapshotV2(state, row.id));
}

function rowHasPendingChangeV2(row, state) {
  const appliedSnapshot = getAppliedAdjustmentSnapshotV2(state, row.id) || {
    id: row.id,
    weightMode: 'preset',
    weightValue: 1,
    customWeightInput: '',
    limitInput: ''
  };

  return JSON.stringify(getRowAdjustmentSnapshot(row)) !== JSON.stringify(appliedSnapshot);
}

function getPendingCountV2(state) {
  return state.rows.filter((row) => rowHasPendingChangeV2(row, state)).length;
}

function getFocusedRowV2(state) {
  return state.rows.find((row) => row.open) || null;
}

function setFocusedRowV2(state, rowId = null) {
  state.rows.forEach((row) => {
    row.open = row.id === rowId;
  });
}

function shouldOptimizeAccessChipLayout() {
  return document.body?.classList.contains('reparto-mobile-active') && window.innerWidth < 640;
}

function getAccessChipMeasureElement() {
  let measureEl = document.getElementById('reparto-access-chip-measure');
  if (measureEl) return measureEl;

  measureEl = document.createElement('span');
  measureEl.id = 'reparto-access-chip-measure';
  measureEl.setAttribute('aria-hidden', 'true');
  measureEl.style.position = 'absolute';
  measureEl.style.visibility = 'hidden';
  measureEl.style.pointerEvents = 'none';
  measureEl.style.whiteSpace = 'nowrap';
  measureEl.style.fontSize = '0.75rem';
  measureEl.style.fontWeight = '500';
  measureEl.style.lineHeight = '1';
  measureEl.style.padding = '0.35rem 0.75rem';
  measureEl.style.border = '1px solid transparent';
  measureEl.style.boxSizing = 'border-box';
  measureEl.style.fontFamily = 'Poppins, sans-serif';
  document.body.appendChild(measureEl);
  return measureEl;
}

function measureAccessChipWidth(label) {
  const safeLabel = String(label || '').trim();
  if (!safeLabel) return 0;

  const measureEl = getAccessChipMeasureElement();
  measureEl.textContent = safeLabel;
  return Math.ceil(measureEl.getBoundingClientRect().width);
}

function getOptimizedAccessRows(rows, containerWidth) {
  if (!shouldOptimizeAccessChipLayout() || rows.length <= 2 || !Number.isFinite(containerWidth) || containerWidth <= 0) {
    return rows;
  }

  const gap = 8;
  const items = rows.map((row, index) => ({
    row,
    index,
    width: measureAccessChipWidth(row.name)
  }));

  const sortedItems = [...items].sort((a, b) => b.width - a.width || a.index - b.index);
  const packedRows = [];

  sortedItems.forEach((item) => {
    let bestRow = null;
    let smallestRemainingWidth = Infinity;

    packedRows.forEach((candidate) => {
      const projectedWidth = candidate.usedWidth + (candidate.items.length ? gap : 0) + item.width;
      const remainingWidth = containerWidth - projectedWidth;

      if (remainingWidth >= 0 && remainingWidth < smallestRemainingWidth) {
        bestRow = candidate;
        smallestRemainingWidth = remainingWidth;
      }
    });

    if (!bestRow) {
      packedRows.push({
        items: [item],
        usedWidth: item.width
      });
      return;
    }

    bestRow.usedWidth += (bestRow.items.length ? gap : 0) + item.width;
    bestRow.items.push(item);
  });

  return packedRows.flatMap((packedRow) => packedRow.items.map((item) => item.row));
}

function getAccessChipMarkupV2(row, isActive = false) {
  return `
    <button
      type="button"
      data-reparto-action="focus-row"
      data-row-id="${escapeHtml(row.id)}"
      class="reparto-access-chip rounded-full border px-3 py-2 text-sm font-medium transition-all duration-200 ${
        isActive
          ? 'border-primary-dark bg-primary-dark text-white'
          : 'border-neutral-light bg-white text-primary-dark hover:border-primary/20 hover:bg-primary-light'
      }">
      ${escapeHtml(row.name)}
    </button>
  `;
}

function getAppliedSummaryV2(row, state) {
  const snapshot = getAppliedAdjustmentSnapshotV2(state, row.id);
  if (!snapshot) return '';

  const pieces = [];
  const weight = Number(snapshot.weightValue || 1);
  const limit = parseLimitValue(snapshot.limitInput);

  if (weight !== 1) {
    pieces.push(`Peso ${formatWeightLabel(weight)}`);
  }

  if (limit !== null) {
    pieces.push(`Tope ${formatCurrency(limit)}`);
  }

  return pieces.join(' · ');
}

function getFocusCardMarkupV2(row, state) {
  if (!row) {
    return `
      <div class="reparto-empty-focus rounded-2xl border border-dashed border-neutral-light bg-white px-5 py-7 text-sm text-neutral-mid">
        Selecciona a alguien para ajustar su reparto.
      </div>
    `;
  }

  const pending = rowHasPendingChangeV2(row, state);
  const currentSummary = getCurrentAdjustmentSummary(row);
  const appliedSummary = getAppliedSummaryV2(row, state);
  const summary = currentSummary || (pending && appliedSummary ? 'Se quitará esta excepción al aplicar cambios.' : '');
  const activeMode = getActiveExceptionMode(row);

  return `
    <section class="reparto-focus-card-shell rounded-2xl border border-neutral-light ${pending ? 'bg-secondary/10' : 'bg-white'} p-5 shadow-sm transition-all duration-200">
      <div class="reparto-focus-header flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <p class="text-lg font-semibold text-primary-dark">Ajustando a ${escapeHtml(row.name)}</p>
            ${
              pending
                ? '<span class="inline-flex items-center rounded-full bg-secondary/15 px-2.5 py-1 text-[11px] font-semibold text-primary-dark">Pendiente</span>'
                : ''
            }
          </div>
          <p class="mt-2 text-sm text-neutral-mid">Actualmente figura con ${formatCurrency(row.estimatedAmount)}</p>
          ${summary ? `<p class="reparto-focus-summary mt-3 text-sm font-medium text-primary-dark">${escapeHtml(summary)}</p>` : ''}
        </div>
        ${
          rowHasAdjustment(row) || rowWasAdjustedV2(row, state)
            ? `
              <button
                type="button"
                data-reparto-action="reset-row"
                data-row-id="${escapeHtml(row.id)}"
                class="reparto-focus-reset-desktop inline-flex items-center justify-center rounded-full border border-neutral-light px-3 py-2 text-xs font-medium text-primary-dark transition-all duration-200 hover:border-secondary/30 hover:bg-secondary/10 hover:text-secondary">
                Quitar ajuste
              </button>
            `
            : ''
        }
      </div>
      <div class="reparto-focus-controls mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div class="reparto-focus-control-group">
          <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-mid">Peso</p>
          <div class="mt-3 flex flex-wrap gap-2">
            ${REPARTO_PRESET_WEIGHTS.map((value) => getWeightChipMarkup(row, value)).join('')}
          </div>
          ${getCustomWeightMarkup(row)}
          ${
            activeMode === 'limit'
              ? '<p class="reparto-focus-note mt-2 text-xs text-neutral-mid">Si eliges un peso, el tope se quitará.</p>'
              : ''
          }
        </div>
        <label class="reparto-focus-control-group block">
          <span class="text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-mid">Tope máximo</span>
          <input
            type="text"
            inputmode="numeric"
            data-row-id="${escapeHtml(row.id)}"
            data-reparto-action="limit-input"
            value="${escapeHtml(row.limitInput)}"
            placeholder="Sin tope"
            class="reparto-limit-input mt-3 w-full rounded-xl border border-neutral-light px-3 py-2 text-sm text-primary-dark transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary-dark"
          >
          ${
            activeMode === 'weight'
              ? '<p class="reparto-focus-note mt-2 text-xs text-neutral-mid">Si agregas un tope, el peso volverá a 1x.</p>'
              : ''
          }
        </label>
        ${
          rowHasAdjustment(row) || rowWasAdjustedV2(row, state)
            ? `
              <div class="reparto-focus-reset-wrap hidden">
                <button
                  type="button"
                  data-reparto-action="reset-row"
                  data-row-id="${escapeHtml(row.id)}"
                  class="reparto-focus-reset inline-flex items-center justify-center rounded-full border border-neutral-light px-3 py-2 text-xs font-medium text-primary-dark transition-all duration-200 hover:border-secondary/30 hover:bg-secondary/10 hover:text-secondary">
                  Quitar ajuste
                </button>
              </div>
            `
            : ''
        }
      </div>
    </section>
  `;
}

function getExceptionItemMarkupV2(row, state) {
  const pending = rowHasPendingChangeV2(row, state);
  const currentSummary = getCurrentAdjustmentSummary(row);
  const appliedSummary = getAppliedSummaryV2(row, state);
  const summary = currentSummary || (pending && appliedSummary ? 'Se quitará esta excepción.' : appliedSummary || 'Sin cambios visibles.');

  return `
    <article class="reparto-exception-item bg-white px-4 py-4">
      <div class="reparto-exception-row flex items-start justify-between gap-4">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <p class="truncate text-sm font-semibold text-primary-dark">${escapeHtml(row.name)}</p>
            ${
              pending
                ? '<span class="inline-flex items-center rounded-full bg-secondary/15 px-2 py-0.5 text-[10px] font-semibold text-primary-dark">Pendiente</span>'
                : ''
            }
          </div>
          <p class="mt-1 text-xs text-neutral-mid">${escapeHtml(summary)}</p>
        </div>
        <div class="reparto-exception-side shrink-0 text-right">
          <p class="text-sm font-semibold text-primary-dark">${formatCurrency(row.estimatedAmount)}</p>
          <button
            type="button"
            data-reparto-action="focus-row"
            data-row-id="${escapeHtml(row.id)}"
            class="reparto-exception-edit mt-2 inline-flex items-center justify-center rounded-full border border-neutral-light px-3 py-1.5 text-xs font-medium text-primary-dark transition-all duration-200 hover:border-primary/25 hover:bg-primary-light">
            Editar
          </button>
        </div>
      </div>
    </article>
  `;
}

function getRestRowMarkupV2(row) {
  return `
    <article class="bg-white px-4 py-4">
      <div class="flex items-center justify-between gap-4">
        <div class="min-w-0">
          <p class="truncate text-sm font-semibold text-primary-dark">${escapeHtml(row.name)}</p>
          <p class="mt-1 text-xs text-neutral-mid">Actualmente figura con ${formatCurrency(row.estimatedAmount)}</p>
        </div>
        <button
          type="button"
          data-reparto-action="focus-row"
          data-row-id="${escapeHtml(row.id)}"
          class="inline-flex items-center justify-center rounded-full border border-neutral-light px-3 py-1.5 text-xs font-medium text-primary-dark transition-all duration-200 hover:border-primary/25 hover:bg-primary-light">
          Ajustar
        </button>
      </div>
    </article>
  `;
}

function showRepartoFloatingBarV2(bar, panel) {
  if (!bar || !panel || bar.dataset.visible === 'true') return;

  if (bar.dataset.hideTimer) {
    window.clearTimeout(Number(bar.dataset.hideTimer));
    bar.dataset.hideTimer = '';
  }

  bar.classList.remove('hidden');
  bar.classList.add('flex');
  bar.dataset.visible = 'true';
  panel.classList.remove('reparto-floating-exit', 'reparto-floating-pulse');
  void panel.offsetWidth;
  panel.classList.add('reparto-floating-enter');
}

function hideRepartoFloatingBarV2(bar, panel) {
  if (!bar || !panel || bar.dataset.visible !== 'true') return;

  bar.dataset.visible = 'false';
  panel.classList.remove('reparto-floating-enter', 'reparto-floating-pulse');
  panel.classList.add('reparto-floating-exit');

  const timer = window.setTimeout(() => {
    if (bar.dataset.visible === 'true') return;
    bar.classList.add('hidden');
    bar.classList.remove('flex');
    panel.classList.remove('reparto-floating-exit');
  }, 260);

  bar.dataset.hideTimer = String(timer);
}

function pulseRepartoFloatingBar(noteText = 'Primero aplica los cambios.') {
  const bar = document.getElementById('reparto-floating-bar');
  const panel = document.getElementById('reparto-floating-panel');
  const note = document.getElementById('reparto-floating-note');
  if (!bar || !panel || !note || bar.dataset.visible !== 'true') return;

  note.textContent = noteText;
  panel.classList.remove('reparto-floating-pulse');
  void panel.offsetWidth;
  panel.classList.add('reparto-floating-pulse');
}

function notifyInvalidRepartoState(message = 'Los topes actuales no alcanzan para repartir el total.') {
  renderRepartoUI();
  pulseRepartoFloatingBar(message);
  showRepartoWarningToast(message);
}

function revealRepartoSection(elementId, offset = 20) {
  const targetSection = document.getElementById(elementId);
  if (!targetSection || targetSection.classList.contains('hidden')) return;

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      smoothScrollElementIntoView(targetSection, offset);
    });
  });
}

function renderRepartoUI() {
  const state = ensureRepartoState();
  const summaryNote = document.getElementById('reparto-summary-note');
  const statusChip = document.getElementById('reparto-status-chip');
  const summaryPills = document.getElementById('reparto-summary-pills');
  const dirtyBanner = document.getElementById('reparto-dirty-banner');
  const editorShell = document.getElementById('reparto-editor-shell');
  const accessList = document.getElementById('reparto-access-list');
  const focusCard = document.getElementById('reparto-focus-card');
  const ajustesSection = document.getElementById('reparto-ajustes-section');
  const ajustesCount = document.getElementById('reparto-ajustes-count');
  const ajustesList = document.getElementById('reparto-ajustes-list');
  const restShell = document.getElementById('reparto-rest-shell');
  const regularTitle = document.getElementById('reparto-regular-title');
  const regularNote = document.getElementById('reparto-regular-note');
  const regularList = document.getElementById('tabla-reparto');
  const footerNote = document.getElementById('reparto-footer-note');
  const totalDisplay = document.getElementById('reparto-total-display');
  const personalizeButton = document.getElementById('btn-personalizar-reparto');
  const recalcButton = document.getElementById('btn-recalcular');
  const continueButton = document.getElementById('go-to-step-4');
  const floatingBar = document.getElementById('reparto-floating-bar');
  const floatingCount = document.getElementById('reparto-floating-count');
  const floatingNote = document.getElementById('reparto-floating-note');
  const floatingPanel = document.getElementById('reparto-floating-panel');

  if (
    !summaryNote ||
    !statusChip ||
    !summaryPills ||
    !dirtyBanner ||
    !editorShell ||
    !accessList ||
    !focusCard ||
    !ajustesSection ||
    !ajustesCount ||
    !ajustesList ||
    !restShell ||
    !regularTitle ||
    !regularNote ||
    !regularList ||
    !footerNote ||
    !totalDisplay ||
    !personalizeButton ||
    !recalcButton ||
    !continueButton ||
    !floatingBar ||
    !floatingCount ||
    !floatingNote ||
    !floatingPanel
  ) {
    return;
  }

  const adjustmentRows = state.rows.filter((row) => rowHasAdjustment(row) || rowWasAdjustedV2(row, state));
  const adjustmentCount = adjustmentRows.length;
  const pendingCount = getPendingCountV2(state);
  const accessRows = [...state.rows];
  const regularRows = state.rows.filter((row) => !adjustmentRows.some((item) => item.id === row.id));
  const focusedRow = getFocusedRowV2(state);

  summaryNote.textContent = state.editorOpen
    ? 'Haz excepciones si alguien debe asumir más, menos o tiene un tope.'
    : 'Se calcula autom\u00e1ticamente seg\u00fan los gastos registrados.';

  statusChip.className =
    'reparto-status-chip inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ' +
    (state.invalidReason || pendingCount
      ? 'bg-secondary/10 text-primary-dark'
      : 'bg-primary-light text-primary-dark');

  if (state.invalidReason) {
    statusChip.textContent = 'Revisa topes';
    statusChip.classList.remove('hidden');
  } else if (pendingCount) {
    statusChip.textContent = 'Pendiente';
    statusChip.classList.remove('hidden');
  } else if (adjustmentCount) {
    statusChip.textContent = 'Ajustado';
    statusChip.classList.remove('hidden');
  } else {
    statusChip.textContent = '';
    statusChip.classList.add('hidden');
  }

  summaryPills.innerHTML = getSummaryPills(state)
    .map(
      (pill) => `
        <span class="inline-flex items-center rounded-full border border-neutral-light bg-white px-3 py-1 text-xs font-medium text-primary-dark">
          ${escapeHtml(pill)}
        </span>
      `
    )
    .join('');

  dirtyBanner.className = 'hidden';
  dirtyBanner.textContent = '';
  dirtyBanner.innerHTML = '';

  editorShell.classList.toggle('hidden', !state.editorOpen);
  const accessRowsForDisplay = getOptimizedAccessRows(
    accessRows,
    accessList.clientWidth || accessList.parentElement?.clientWidth || 0
  );
  accessList.innerHTML = accessRows.length
    ? accessRowsForDisplay.map((row) => getAccessChipMarkupV2(row, focusedRow?.id === row.id)).join('')
    : '<p class="text-sm text-neutral-mid">No hay participantes para ajustar.</p>';
  focusCard.innerHTML =
    state.editorOpen && (focusedRow || !state.hideIdleFocusCard)
      ? getFocusCardMarkupV2(focusedRow, state)
      : '';

  ajustesSection.classList.toggle('hidden', !state.editorOpen || adjustmentRows.length === 0);
  ajustesCount.textContent = adjustmentRows.length ? `${adjustmentRows.length}` : '';
  ajustesList.innerHTML = adjustmentRows.length
    ? adjustmentRows.map((row) => getExceptionItemMarkupV2(row, state)).join('')
    : '';

  restShell.classList.add('hidden');
  regularTitle.textContent = 'Resto del grupo';
  regularNote.textContent = '';
  regularNote.classList.add('hidden');
  regularList.innerHTML = '';

  syncRepartoResetControls(state, adjustmentCount);

  personalizeButton.textContent = state.editorOpen ? 'Cerrar ajustes' : 'Cambiar reparto';

  if (state.lastResetSnapshot) {
    floatingCount.textContent = 'Excepciones restablecidas';
    floatingNote.textContent = 'Puedes deshacer esta acción.';
    recalcButton.textContent = 'Deshacer';
    recalcButton.disabled = false;
    showRepartoFloatingBarV2(floatingBar, floatingPanel);
  } else if (pendingCount > 0) {
    floatingCount.textContent = `${pendingCount} ${pendingCount === 1 ? 'cambio pendiente' : 'cambios pendientes'}`;
    floatingNote.textContent = state.invalidReason
      ? 'Revisa los topes antes de aplicar.'
      : 'Confírmalo antes de continuar.';
    recalcButton.textContent = state.invalidReason ? 'Revisar topes' : 'Aplicar cambios';
    showRepartoFloatingBarV2(floatingBar, floatingPanel);
  } else {
    hideRepartoFloatingBarV2(floatingBar, floatingPanel);
  }

  recalcButton.disabled = false;
  continueButton.disabled = false;
  footerNote.textContent = state.invalidReason ? state.invalidReason : '';
  footerNote.classList.toggle('hidden', !footerNote.textContent);
  totalDisplay.textContent = formatCurrency(state.totalAmount);

  bindRepartoEvents();
}

function bindRepartoEvents() {
  const state = repartoUIState;
  if (!state) return;

  const personalizeButton = document.getElementById('btn-personalizar-reparto');
  const resetButtons = Array.from(document.querySelectorAll('[data-reparto-reset]'));
  const recalcButton = document.getElementById('btn-recalcular');
  const stepRoot = document.getElementById('step-reparto');

  if (personalizeButton) {
    personalizeButton.onclick = () => {
      state.editorOpen = !state.editorOpen;
      state.hideIdleFocusCard = false;
      if (!state.editorOpen) {
        setFocusedRowV2(state, null);
      }
      renderRepartoUI();
    };
  }

  if (resetButtons.length) {
    const handleReset = () => {
      const hasSomethingToRestore = state.rows.some((row) => rowHasAdjustment(row) || rowWasAdjustedV2(row, state));
      if (hasSomethingToRestore) {
        clearResetUndoState(state);
        state.lastResetSnapshot = createResetUndoSnapshot(state);
        scheduleResetUndoExpiry(state);
      }

      state.rows.forEach((row) => {
        resetRowAdjustments(row);
      });
      updateDraftRepartoState();
      renderRepartoUI();
    };

    resetButtons.forEach((button) => {
      button.onclick = handleReset;
    });
  }

  if (recalcButton) {
    recalcButton.onclick = () => {
      if (state.lastResetSnapshot) {
        restoreResetUndoSnapshot(state);
        renderRepartoUI();
        return;
      }

      if (state.invalidReason) {
        notifyInvalidRepartoState(state.invalidReason);
        return;
      }

      applyRepartoChanges();
      setFocusedRowV2(state, null);
      state.hideIdleFocusCard = true;
      renderRepartoUI();
      revealRepartoSection('reparto-access-shell', 18);
    };
  }

  if (!stepRoot) return;

  stepRoot.querySelectorAll('[data-reparto-action="focus-row"]').forEach((button) => {
    button.addEventListener('click', () => {
      const row = state.rows.find((item) => item.id === button.dataset.rowId);
      if (!row) return;

      state.editorOpen = true;
      state.hideIdleFocusCard = false;
      setFocusedRowV2(state, row.id);
      renderRepartoUI();
      revealRepartoSection('reparto-focus-card', 18);
    });
  });

  stepRoot.querySelectorAll('[data-reparto-action="set-weight"]').forEach((button) => {
    button.addEventListener('click', () => {
      const row = state.rows.find((item) => item.id === button.dataset.rowId);
      const nextWeight = Number(button.dataset.weight);
      if (!row || !Number.isFinite(nextWeight) || nextWeight <= 0) return;

      row.weightMode = 'preset';
      row.weightValue = nextWeight;
      row.customWeightInput = '';
      row.limitInput = '';
      clearResetUndoState(state);
      state.hideIdleFocusCard = false;
      setFocusedRowV2(state, row.id);
      updateDraftRepartoState();
      renderRepartoUI();
    });
  });

  stepRoot.querySelectorAll('[data-reparto-action="activate-custom-weight"]').forEach((button) => {
    button.addEventListener('click', () => {
      const row = state.rows.find((item) => item.id === button.dataset.rowId);
      if (!row) return;

      row.weightMode = 'custom';
      row.limitInput = '';
      clearResetUndoState(state);
      if (!row.customWeightInput) {
        const nextDefaultWeight = getEffectiveWeight(row) === 1 ? '1,25' : String(getEffectiveWeight(row)).replace('.', ',');
        row.customWeightInput = nextDefaultWeight;
      }
      state.hideIdleFocusCard = false;
      setFocusedRowV2(state, row.id);
      updateDraftRepartoState();
      renderRepartoUI();
    });
  });

  stepRoot.querySelectorAll('[data-reparto-action="custom-weight-input"]').forEach((input) => {
    input.addEventListener('input', () => {
      const row = state.rows.find((item) => item.id === input.dataset.rowId);
      if (!row) return;

      row.weightMode = 'custom';
      row.limitInput = '';
      row.customWeightInput = String(input.value || '').replace(/[^0-9,.\s]/g, '').trim();
      const parsedWeight = parsePositiveNumber(row.customWeightInput);
      row.weightValue = parsedWeight === null ? 1 : Number(parsedWeight.toFixed(2));
      clearResetUndoState(state);
      state.hideIdleFocusCard = false;
      setFocusedRowV2(state, row.id);
      updateDraftRepartoState();
    });

    input.addEventListener('blur', () => {
      renderRepartoUI();
    });
  });

  stepRoot.querySelectorAll('[data-reparto-action="limit-input"]').forEach((input) => {
    input.addEventListener('input', () => {
      const row = state.rows.find((item) => item.id === input.dataset.rowId);
      if (!row) return;

      row.limitInput = String(input.value || '').replace(/\D/g, '');
      if (row.limitInput) {
        row.weightMode = 'preset';
        row.weightValue = 1;
        row.customWeightInput = '';
      }
      clearResetUndoState(state);
      state.hideIdleFocusCard = false;
      setFocusedRowV2(state, row.id);
      updateDraftRepartoState();
    });

    input.addEventListener('blur', () => {
      renderRepartoUI();
    });
  });

  stepRoot.querySelectorAll('[data-reparto-action="reset-row"]').forEach((button) => {
    button.addEventListener('click', () => {
      const row = state.rows.find((item) => item.id === button.dataset.rowId);
      if (!row) return;

      resetRowAdjustments(row);
      clearResetUndoState(state);
      state.hideIdleFocusCard = false;
      setFocusedRowV2(state, row.id);
      updateDraftRepartoState();
      renderRepartoUI();
    });
  });
}

function initializePasoRepartoView(force = false) {
  ensureRepartoState(force);
  renderRepartoUI();
}

export function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
}

export function isInViewport(element) {
  if (!element) return false;

  const rect = element.getBoundingClientRect();
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
  return rect.bottom > 0 && rect.right > 0 && rect.top < viewportHeight && rect.left < viewportWidth;
}

export function restartAnimationClass(element, className) {
  if (!element) return;

  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

function smoothScrollElementIntoView(element, offset = 24) {
  if (!element) return;

  const rect = element.getBoundingClientRect();
  const targetTop = Math.max(window.scrollY + rect.top - offset, 0);

  if (Math.abs(window.scrollY - targetTop) <= 8) return;

  window.scrollTo({
    top: targetTop,
    behavior: 'smooth'
  });
}

function smoothScrollToTopSlow(duration = 720) {
  const startY = window.scrollY;
  if (startY <= 0) return;

  const startTime = performance.now();

  const easeOutCubic = (progress) => 1 - Math.pow(1 - progress, 3);

  const step = (currentTime) => {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const easedProgress = easeOutCubic(progress);
    const nextY = Math.round(startY * (1 - easedProgress));

    window.scrollTo(0, nextY);

    if (progress < 1) {
      window.requestAnimationFrame(step);
    }
  };

  window.requestAnimationFrame(step);
}

export function ensureRecalcNudgeStyles() {
  if (document.getElementById('recalc-nudge-styles')) return;

  const style = document.createElement('style');
  style.id = 'recalc-nudge-styles';
  style.textContent = `
    @media (prefers-reduced-motion: reduce) {
      .recalc-attn, .recalc-ping, .recalc-pill { animation: none !important; transition: none !important; }
    }

    @keyframes recalcFlash {
      0%   { box-shadow: 0 0 0 0 rgba(36,115,188,.00); transform: translateY(0); }
      15%  { box-shadow: 0 0 0 6px rgba(36,115,188,.18); }
      35%  { box-shadow: 0 0 0 10px rgba(36,115,188,.10); }
      100% { box-shadow: 0 0 0 0 rgba(36,115,188,.00); transform: translateY(0); }
    }

    .recalc-attn {
      color: rgb(0, 91, 159);
      text-decoration: underline;
      animation: recalcFlash 900ms ease-out 1;
    }

    .recalc-pill {
      position: fixed;
      left: 50%;
      bottom: 16px;
      transform: translateX(-50%);
      z-index: 50;
      display: none;
      gap: 8px;
      align-items: center;
      padding: 10px 12px;
      border-radius: 9999px;
      background: rgba(255,255,255,.92);
      border: 1px solid rgba(0,0,0,.08);
      box-shadow: 0 10px 30px rgba(0,0,0,.10);
      font-size: 13px;
      color: rgba(0,0,0,.72);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      user-select: none;
    }

    .recalc-pill strong { color: rgb(0, 91, 159); font-weight: 700; }

    @keyframes pillPulse {
      0%   { box-shadow: 0 10px 30px rgba(0,0,0,.10); }
      50%  { box-shadow: 0 12px 34px rgba(36,115,188,.20); }
      100% { box-shadow: 0 10px 30px rgba(0,0,0,.10); }
    }

    .recalc-pill.recalc-ping { animation: pillPulse 1.1s ease-in-out 1; }
  `;
  document.head.appendChild(style);
}

export function createRecalcPill({
  text = 'Cambios sin aplicar · <strong>Recalcular</strong>',
  ariaLive = 'polite'
} = {}) {
  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'recalc-pill';
  pill.setAttribute('aria-live', ariaLive);
  pill.innerHTML = text;
  document.body.appendChild(pill);
  return pill;
}

export function setupRecalcNudge({
  stepEl,
  recalcButtons = [],
  watchSelector = 'input, select',
  nudgeEveryMs = 6000,
  demoDirtyEveryMs = 0
} = {}) {
  if (!stepEl) return () => {};

  ensureRecalcNudgeStyles();

  const watched = Array.from(stepEl.querySelectorAll(watchSelector)).filter(
    (element) => element.dataset.ignoreDirty !== 'true'
  );
  const buttons = recalcButtons.filter(Boolean);
  const pill = createRecalcPill();

  let dirty = false;
  let nudgeTimer = null;
  let demoTimer = null;

  const flashButton = (button) => {
    if (!button) return;
    restartAnimationClass(button, 'recalc-attn');
    window.setTimeout(() => button.classList.remove('recalc-attn'), 1000);
  };

  const pingPill = () => {
    restartAnimationClass(pill, 'recalc-ping');
    window.setTimeout(() => pill.classList.remove('recalc-ping'), 1200);
  };

  const updateAffordance = () => {
    if (!dirty) {
      pill.style.display = 'none';
      return;
    }

    const visibleButton = buttons.find(isInViewport);

    if (visibleButton) {
      pill.style.display = 'none';
      flashButton(visibleButton);
      return;
    }

    pill.style.display = 'inline-flex';
    pingPill();
  };

  const setDirty = (value) => {
    dirty = Boolean(value);
    updateAffordance();

    if (dirty && !nudgeTimer) {
      nudgeTimer = window.setInterval(updateAffordance, nudgeEveryMs);
    }

    if (!dirty && nudgeTimer) {
      window.clearInterval(nudgeTimer);
      nudgeTimer = null;
    }
  };

  const onChange = () => setDirty(true);
  watched.forEach((element) => {
    element.addEventListener('input', onChange, { passive: true });
    element.addEventListener('change', onChange, { passive: true });
  });

  const onRecalc = () => setDirty(false);
  buttons.forEach((button) => button.addEventListener('click', onRecalc));

  const onViewportChange = () => {
    if (dirty) updateAffordance();
  };
  window.addEventListener('scroll', onViewportChange, { passive: true });
  window.addEventListener('resize', onViewportChange, { passive: true });

  pill.addEventListener('click', () => {
    const target = buttons.find(Boolean);
    if (!target) return;

    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => flashButton(target), 350);
  });

  if (demoDirtyEveryMs > 0) {
    demoTimer = window.setInterval(() => setDirty(true), demoDirtyEveryMs);
  }

  return function cleanup() {
    watched.forEach((element) => {
      element.removeEventListener('input', onChange);
      element.removeEventListener('change', onChange);
    });
    buttons.forEach((button) => button.removeEventListener('click', onRecalc));
    window.removeEventListener('scroll', onViewportChange);
    window.removeEventListener('resize', onViewportChange);

    if (nudgeTimer) window.clearInterval(nudgeTimer);
    if (demoTimer) window.clearInterval(demoTimer);

    pill.remove();
  };
}
