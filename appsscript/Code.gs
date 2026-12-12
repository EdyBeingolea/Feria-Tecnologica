const SHEET_ID = '1UKeGdxrG68_iK1QkU2gdBffziWQ0He0K-keRp6KMEFI';
const HEADERS = [
  'ID',
  'FECHA REGISTRO',
  'NOMBRES COMPLETOS',
  'APELLIDOS COMPLETOS',
  'NOMBRE USUARIO',
  'LUGARES RECORRIDOS'
];
function doPost(event) {
  try {
    const request = JSON.parse(event.postData.contents);
    const expectedToken = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
    if (!expectedToken || request.token !== expectedToken) {
      return jsonOutput({ ok: false, status: 401, error: 'Servicio no autorizado.' });
    }

    return jsonOutput(handleRequest(request.action, request.payload || {}));
  } catch (error) {
    console.error(error);
    return jsonOutput({
      ok: false,
      status: error.status || 500,
      error: error.status ? error.message : 'No se pudo completar la operación en la hoja.'
    });
  }
}

function handleRequest(action, payload) {
  switch (action) {
    case 'register':
      return withSheetLock(function () {
        return registerUser(payload);
      });
    case 'login':
      return findUser(payload.username);
    case 'profile':
      return findUser(payload.username);
    case 'visit':
      return withSheetLock(function () {
        return recordVisit(payload);
      });
    default:
      throw apiError('Operación no válida.', 400);
  }
}

function registerUser(payload) {
  const firstNames = requiredText(payload.firstNames, 'Ingresa tus nombres.', 80);
  const lastNames = requiredText(payload.lastNames, 'Ingresa tus apellidos.', 80);
  const username = normalizeUsername(payload.username);
  const sheet = getDataSheet();

  if (findUsernameRow(sheet, username)) {
    throw apiError('Ese nombre de usuario ya está registrado.', 409);
  }

  const id = Utilities.getUuid();
  const registeredAt = new Date();
  const rowNumber = sheet.getLastRow() + 1;
  sheet.getRange(rowNumber, 3, 1, 3).setNumberFormat('@');
  sheet.getRange(rowNumber, 1, 1, HEADERS.length)
    .setValues([[id, registeredAt, firstNames, lastNames, username, JSON.stringify([])]]);
  return {
    ok: true,
    user: makeUser(id, registeredAt, firstNames, lastNames, username, [])
  };
}

function findUser(usernameValue) {
  const username = normalizeUsername(usernameValue);
  const sheet = getDataSheet();
  const rowNumber = findUsernameRow(sheet, username);
  if (!rowNumber) {
    throw apiError('No encontramos ese nombre de usuario.', 404);
  }

  return { ok: true, user: makeUserFromRow(sheet, rowNumber) };
}

function recordVisit(payload) {
  const username = normalizeUsername(payload.username);
  const projectCode = requiredQrContent(
    payload.projectCode !== undefined ? payload.projectCode : payload.qrContent
  );

  const sheet = getDataSheet();
  const rowNumber = findUsernameRow(sheet, username);
  if (!rowNumber) {
    throw apiError('No encontramos ese nombre de usuario.', 404);
  }

  const row = sheet.getRange(rowNumber, 1, 1, HEADERS.length).getValues()[0];
  const places = parsePlaces(row[5]);
  const alreadyVisited = places.some(function (place) {
    return place.code === projectCode;
  });

  if (!alreadyVisited) {
    places.push({
      code: projectCode,
      name: projectCode,
      visitedAt: new Date().toISOString()
    });
    sheet.getRange(rowNumber, 6).setNumberFormat('@');
    sheet.getRange(rowNumber, 6).setValue(JSON.stringify(places));
  }

  return {
    ok: true,
    alreadyVisited: alreadyVisited,
    projectCode: projectCode,
    user: makeUser(row[0], row[1], row[2], row[3], row[4], places)
  };
}

function makeUserFromRow(sheet, rowNumber) {
  const row = sheet.getRange(rowNumber, 1, 1, HEADERS.length).getValues()[0];
  return makeUser(row[0], row[1], row[2], row[3], row[4], parsePlaces(row[5]));
}

function makeUser(id, registeredAt, firstNames, lastNames, username, places) {
  return {
    id: String(id),
    registeredAt: registeredAt instanceof Date ? registeredAt.toISOString() : String(registeredAt),
    firstNames: String(firstNames),
    lastNames: String(lastNames),
    username: String(username),
    places: places,
  };
}

function requiredQrContent(value) {
  if (typeof value !== 'string' || value.trim().length < 3) {
    throw apiError('El código del QR debe tener al menos 3 caracteres.', 400);
  }
  return value;
}

function parsePlaces(value) {
  if (!value) {
    return [];
  }
  const places = JSON.parse(String(value));
  if (!Array.isArray(places)) {
    throw new Error('El formato de lugares recorridos no es válido.');
  }
  return places;
}

function getDataSheet() {
  const spreadsheet = SpreadsheetApp.openById(SHEET_ID);
  const sheets = spreadsheet.getSheets();
  if (!sheets.length) {
    throw new Error('La hoja de cálculo no contiene pestañas.');
  }

  const sheet = sheets[0];
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    return sheet;
  }

  const headers = sheet.getRange(1, 1, 1, HEADERS.length).getDisplayValues()[0]
    .map(function (value) { return value.trim(); });
  if (HEADERS.some(function (header, index) { return headers[index] !== header; })) {
    throw new Error('La primera fila no coincide con las seis columnas configuradas.');
  }
  return sheet;
}

function findUsernameRow(sheet, username) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return 0;
  }
  const usernames = sheet.getRange(2, 5, lastRow - 1, 1).getDisplayValues();
  const index = usernames.findIndex(function (row) {
    return row[0].trim().toLowerCase() === username;
  });
  return index < 0 ? 0 : index + 2;
}

function normalizeUsername(value) {
  const username = requiredText(value, 'Ingresa tu nombre de usuario.', 30).toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
    throw apiError('Usa de 3 a 30 caracteres: letras, números, punto, guion o guion bajo.', 400);
  }
  return username;
}

function requiredText(value, message, maxLength) {
  if (typeof value !== 'string') {
    throw apiError(message, 400);
  }
  const text = value.trim().replace(/\s+/g, ' ');
  if (!text || text.length > maxLength) {
    throw apiError(message, 400);
  }
  return text;
}

function withSheetLock(callback) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

function apiError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function jsonOutput(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
