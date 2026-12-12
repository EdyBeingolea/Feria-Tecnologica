const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

function createAppsScript() {
  const rows = [
    ['ID', 'FECHA REGISTRO', 'NOMBRES COMPLETOS', 'APELLIDOS COMPLETOS', 'NOMBRE USUARIO', 'LUGARES RECORRIDOS'],
    ['user-id', '2026-12-12T00:00:00.000Z', 'Ana', 'Valle', 'ana', '[]']
  ];

  const sheet = {
    getLastRow: () => rows.length,
    getRange(row, column, rowCount = 1, columnCount = 1) {
      return {
        getValues() {
          return rows.slice(row - 1, row - 1 + rowCount).map((cells) =>
            cells.slice(column - 1, column - 1 + columnCount)
          );
        },
        getDisplayValues() {
          return this.getValues().map((cells) => cells.map((value) => String(value ?? '')));
        },
        setNumberFormat() {
          return this;
        },
        setValue(value) {
          rows[row - 1][column - 1] = value;
          return this;
        }
      };
    }
  };

  const context = {
    console: { error() {} },
    Date,
    JSON,
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: () => 'test-token' })
    },
    SpreadsheetApp: {
      openById: () => ({ getSheets: () => [sheet] })
    },
    LockService: {
      getScriptLock: () => ({ waitLock() {}, releaseLock() {} })
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(text) {
        return {
          text,
          setMimeType() {
            return this;
          }
        };
      }
    }
  };

  vm.createContext(context);
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, '..', 'appsscript', 'Code.gs'), 'utf8'),
    context
  );
  return { doPost: context.doPost, rows };
}

function submitVisit(doPost, projectCode, propertyName = 'projectCode') {
  const response = doPost({
    postData: {
      contents: JSON.stringify({
        token: 'test-token',
        action: 'visit',
        payload: { username: 'ana', [propertyName]: projectCode }
      })
    }
  });
  return JSON.parse(response.text);
}

test('stores arbitrary QR content and ignores duplicate scans', () => {
  const { doPost, rows } = createAppsScript();
  const qrContent = 'https://vallegrande.edu.pe/proyectos?id=robotica&grupo=3';

  const firstScan = submitVisit(doPost, qrContent);
  assert.equal(firstScan.ok, true);
  assert.equal(firstScan.projectCode, qrContent);
  assert.equal(firstScan.user.places[0].name, qrContent);

  const secondScan = submitVisit(doPost, qrContent);
  assert.equal(secondScan.alreadyVisited, true);
  assert.equal(secondScan.user.places.length, 1);
  assert.equal(JSON.parse(rows[1][5])[0].code, qrContent);
});

test('requires at least three QR characters without a 2048-character cap', () => {
  const { doPost } = createAppsScript();

  assert.equal(submitVisit(doPost, ' ').status, 400);
  assert.equal(submitVisit(doPost, 'ab').status, 400);
  assert.equal(submitVisit(doPost, 'abc').ok, true);
  assert.equal(submitVisit(doPost, 'x'.repeat(2049)).ok, true);
});

test('accepts projectCode and the earlier qrContent field', () => {
  const { doPost } = createAppsScript();

  assert.equal(submitVisit(doPost, 'demo').projectCode, 'demo');
  assert.equal(submitVisit(doPost, 'prueba libre', 'qrContent').projectCode, 'prueba libre');
});
