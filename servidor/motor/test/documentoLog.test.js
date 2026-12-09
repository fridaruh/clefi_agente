import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ocultarDocumento } from '../src/flujo/motor.js';

test('ocultarDocumento deja solo los 4 últimos dígitos', () => {
  assert.equal(ocultarDocumento('C.C. 1012345678'), 'C.C. •••••5678');
  assert.equal(ocultarDocumento('cc 1.012.345.678'), 'cc •••••5678');
  assert.equal(ocultarDocumento('Cédula de ciudadanía'), 'Cédula de ciudadanía');
});
