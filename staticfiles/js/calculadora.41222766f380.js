// calculadora.js
// Calculadora para escribir montos como "12000 + 8500" o "45000 / 3".
// Se abre desde cualquier botón con la clase .calculator-trigger y
// data-calculator-target="<id del campo de monto>".
import { digitosMonto } from "./format.a12041e29037.js";
import { mostrarAviso, enfocarCampo } from "./ui.c4c69c8d18ea.js";
import { abrirModal, cerrarModal } from "./animaciones.51980973b5ef.js";

const showToast = (texto) => mostrarAviso(texto);
const normalizeAmountValue = (valor) => digitosMonto(valor);

const calculatorState = {
  targetInputId: null,
  expression: ''
};

const CALCULATOR_OPERATORS = new Set(['+', '-', '*', '/']);

function getCurrentCalculatorToken(expression) {
  return expression.split(/[+\-*/]/).pop() || '';
}

function countCalculatorChar(expression, targetChar) {
  return Array.from(expression || '').filter((char) => char === targetChar).length;
}

function sanitizeCalculatorExpression(rawValue) {
  return String(rawValue ?? '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/[^0-9.+\-*/()\s]/g, '');
}

function formatCalculatorExpression(expression) {
  return String(expression || '0')
    .replace(/\*/g, '×')
    .replace(/\//g, '÷')
    .replace(/-/g, '−');
}

function normalizeCalculatorExpressionValue(result) {
  if (!Number.isFinite(result)) return '';
  return Number.parseFloat(result.toFixed(10)).toString();
}

function formatCalculatorResult(result) {
  if (!Number.isFinite(result)) return '';
  return new Intl.NumberFormat('es-CL', {
    maximumFractionDigits: 4
  }).format(result);
}

function evaluateCalculatorExpression(expression) {
  const sanitizedExpression = sanitizeCalculatorExpression(expression).trim();

  if (!sanitizedExpression) {
    return {
      valid: false,
      reason: 'empty'
    };
  }

  if (/[*+/(.\-]$/.test(sanitizedExpression) && sanitizedExpression !== '-') {
    return {
      valid: false,
      reason: 'incomplete'
    };
  }

  try {
    const result = Function(`"use strict"; return (${sanitizedExpression});`)();
    if (!Number.isFinite(result)) {
      return {
        valid: false,
        reason: 'invalid'
      };
    }

    return {
      valid: true,
      result
    };
  } catch (error) {
    return {
      valid: false,
      reason: 'invalid'
    };
  }
}

function getCalculatorElements() {
  return {
    modal: document.getElementById('calculatorModal'),
    expression: document.getElementById('calculatorExpression'),
    display: document.getElementById('calculatorDisplay'),
    applyButton: document.getElementById('applyCalculatorResult'),
    closeButton: document.getElementById('closeCalculatorModal'),
    cancelButton: document.getElementById('cancelCalculator')
  };
}

function isCalculatorModalOpen() {
  const { modal } = getCalculatorElements();
  return Boolean(modal && !modal.classList.contains('hidden'));
}

function renderCalculatorDisplay() {
  const {
    expression,
    display
  } = getCalculatorElements();
  if (!display) return;

  const rawExpression = calculatorState.expression || '0';
  const sanitizedExpression = sanitizeCalculatorExpression(calculatorState.expression).trim();
  let previewEvaluation = null;
  let directEvaluation = null;
  let usedFallbackEvaluation = false;

  if (sanitizedExpression) {
    directEvaluation = evaluateCalculatorExpression(sanitizedExpression);
    if (directEvaluation.valid) {
      previewEvaluation = directEvaluation;
    } else {
      const fallbackExpression = sanitizedExpression.replace(/[+\-*/(\s]+$/, '').trim();
      const fallbackEvaluation = fallbackExpression && fallbackExpression !== sanitizedExpression
        ? evaluateCalculatorExpression(fallbackExpression)
        : null;
      if (fallbackEvaluation?.valid) {
        previewEvaluation = fallbackEvaluation;
        usedFallbackEvaluation = true;
      }
    }
  }

  if (expression) {
    expression.textContent = formatCalculatorExpression(rawExpression);
  }

  if (!calculatorState.expression) {
    display.textContent = '0';
    return;
  }

  if (!previewEvaluation) {
    display.textContent = directEvaluation && !directEvaluation.valid && !usedFallbackEvaluation
      ? 'Error'
      : '0';
    return;
  }

  display.textContent = formatCalculatorResult(previewEvaluation.result);
}

function updateCalculatorPreview() {
  const {
    applyButton
  } = getCalculatorElements();

  if (!applyButton) return;

  renderCalculatorDisplay();

  const evaluation = evaluateCalculatorExpression(calculatorState.expression);

  if (!evaluation.valid) {
    applyButton.disabled = true;
    return;
  }

   if (evaluation.result <= 0) {
    applyButton.disabled = true;
    return;
  }

  applyButton.disabled = false;
}

function closeCalculatorModal() {
  const { modal } = getCalculatorElements();
  if (!modal) return;

  cerrarModal(modal, modal.firstElementChild);
  calculatorState.targetInputId = null;
  calculatorState.expression = '';
}

function openCalculatorModal(targetInputId) {
  const {
    modal
  } = getCalculatorElements();
  const targetInput = document.getElementById(targetInputId);

  if (!modal || !targetInput) return;

  calculatorState.targetInputId = targetInputId;
  // El campo muestra "30.000": a la calculadora se le pasan solo los dígitos.
  calculatorState.expression = normalizeAmountValue(targetInput.value || '');
  abrirModal(modal, modal.firstElementChild, { alCancelar: closeCalculatorModal });
  modal.focus();
  updateCalculatorPreview();
}

function applyCalculatorResult() {
  const targetInput = document.getElementById(calculatorState.targetInputId);
  if (!targetInput) return;

  const evaluation = evaluateCalculatorExpression(calculatorState.expression);
  if (!evaluation.valid || evaluation.result <= 0) return;

  const roundedResult = Math.round(evaluation.result);
  const exactFormatted = formatCalculatorResult(evaluation.result);
  const roundedChanged = Math.abs(evaluation.result - roundedResult) > 1e-9;
  const roundedUp = roundedResult > evaluation.result;

  targetInput.value = String(roundedResult);
  targetInput.dispatchEvent(new Event('input', { bubbles: true }));
  closeCalculatorModal();
  enfocarCampo(targetInput);

  if (roundedChanged) {
    const roundedFormatted = roundedResult.toLocaleString('es-CL');
    showToast(
      roundedUp
        ? `Se aproximó hacia arriba de ${exactFormatted} a ${roundedFormatted}.`
        : `Se aproximó de ${exactFormatted} a ${roundedFormatted}.`
    );
  }
}

function appendCalculatorValue(value) {
  if (/^\d+$/.test(value)) {
    if (!calculatorState.expression) {
      calculatorState.expression = value === '00' ? '0' : value;
    } else {
      const lastChar = calculatorState.expression.slice(-1);
      if (lastChar === ')') {
        updateCalculatorPreview();
        return;
      }

      const currentToken = getCurrentCalculatorToken(calculatorState.expression);

      if (CALCULATOR_OPERATORS.has(lastChar)) {
        calculatorState.expression += value === '00' ? '0' : value;
      } else if (currentToken === '0') {
        if (value !== '0' && value !== '00') {
          calculatorState.expression = `${calculatorState.expression.slice(0, -1)}${value}`;
        }
      } else if (currentToken === '') {
        calculatorState.expression += value === '00' ? '0' : value;
      } else {
        calculatorState.expression += value;
      }
    }
  } else if (value === '(') {
    const lastChar = calculatorState.expression.slice(-1);
    if (!calculatorState.expression || CALCULATOR_OPERATORS.has(lastChar) || lastChar === '(') {
      calculatorState.expression += value;
    }
  } else if (value === ')') {
    const lastChar = calculatorState.expression.slice(-1);
    const openParens = countCalculatorChar(calculatorState.expression, '(');
    const closeParens = countCalculatorChar(calculatorState.expression, ')');

    if (openParens > closeParens && (/\d/.test(lastChar) || lastChar === ')')) {
      calculatorState.expression += value;
    }
  } else if (CALCULATOR_OPERATORS.has(value)) {
    const lastChar = calculatorState.expression.slice(-1);

    if (!calculatorState.expression || (!/\d/.test(calculatorState.expression) && lastChar !== ')')) {
      updateCalculatorPreview();
      return;
    }

    if (CALCULATOR_OPERATORS.has(lastChar)) {
      calculatorState.expression = `${calculatorState.expression.slice(0, -1)}${value}`;
    } else {
      calculatorState.expression += value;
    }
  }

  updateCalculatorPreview();
}

function handleCalculatorKeyboardInput(event) {
  if (!isCalculatorModalOpen()) return;
  if (event.altKey || event.ctrlKey || event.metaKey) return;

  const { applyButton } = getCalculatorElements();
  const { key } = event;

  if (/^\d$/.test(key)) {
    event.preventDefault();
    appendCalculatorValue(key);
    return;
  }

  if (['+', '-', '/', '(', ')'].includes(key)) {
    event.preventDefault();
    appendCalculatorValue(key);
    return;
  }

  if (key === '*' || key.toLowerCase() === 'x') {
    event.preventDefault();
    appendCalculatorValue('*');
    return;
  }

  if (key === '=' || key === 'Enter') {
    event.preventDefault();
    if (key === 'Enter' && applyButton && !applyButton.disabled) {
      applyCalculatorResult();
      return;
    }
    handleCalculatorAction('equals');
    return;
  }

  if (key === 'Backspace') {
    event.preventDefault();
    handleCalculatorAction('backspace');
    return;
  }

  if (key === 'Delete') {
    event.preventDefault();
    handleCalculatorAction('clear');
    return;
  }

  if (key === 'Escape') {
    event.preventDefault();
    closeCalculatorModal();
  }
}

function handleCalculatorAction(action) {
  if (action === 'clear') {
    calculatorState.expression = '';
  } else if (action === 'backspace') {
    calculatorState.expression = calculatorState.expression.slice(0, -1);
  } else if (action === 'equals') {
    const evaluation = evaluateCalculatorExpression(calculatorState.expression);
    if (evaluation.valid) {
      calculatorState.expression = normalizeCalculatorExpressionValue(evaluation.result);
    }
  }

  updateCalculatorPreview();
}

export function initCalculadora() {
  const {
    modal,
    closeButton,
    cancelButton,
    applyButton
  } = getCalculatorElements();

  if (!modal || !applyButton) return;

  if (!modal.dataset.listenerAttached) {
    document.querySelectorAll('.calculator-trigger').forEach((button) => {
      button.addEventListener('click', () => openCalculatorModal(button.dataset.calculatorTarget));
    });

    modal.querySelectorAll('[data-calc-value]').forEach((button) => {
      button.addEventListener('click', () => appendCalculatorValue(button.dataset.calcValue));
    });

    modal.querySelectorAll('[data-calc-action]').forEach((button) => {
      button.addEventListener('click', () => handleCalculatorAction(button.dataset.calcAction));
    });

    closeButton?.addEventListener('click', closeCalculatorModal);
    cancelButton?.addEventListener('click', closeCalculatorModal);
    applyButton.addEventListener('click', applyCalculatorResult);

    modal.addEventListener('click', (event) => {
      if (event.target === modal) {
        closeCalculatorModal();
      }
    });

    document.addEventListener('keydown', handleCalculatorKeyboardInput);

    modal.dataset.listenerAttached = 'true';
  }

  updateCalculatorPreview();
}
