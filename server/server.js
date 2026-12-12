const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8080);
const MAX_BODY_BYTES = 16 * 1024;
const STATIC_DIRECTORIES = ['/pages/', '/styles/', '/services/'];
const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8'
};
const ACTIONS = new Set(['register', 'login', 'profile', 'visit']);

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(JSON.stringify(value));
}

async function readJsonBody(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > MAX_BODY_BYTES) {
      const error = new Error('La solicitud es demasiado grande.');
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('El formato de la solicitud no es válido.');
    error.status = 400;
    throw error;
  }
}

function resolveStaticFile(urlPath) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  for (const prefix of STATIC_DIRECTORIES) {
    if (!decodedPath.startsWith(prefix)) {
      continue;
    }
    const directory = path.resolve(ROOT, prefix.slice(1, -1));
    const filePath = path.resolve(directory, decodedPath.slice(prefix.length));
    if (filePath === directory || !filePath.startsWith(`${directory}${path.sep}`)) {
      return null;
    }
    return filePath;
  }
  return null;
}

async function callAppsScript(action, payload) {
  const endpoint = process.env.SHEETS_API_URL;
  const token = process.env.SHEETS_API_TOKEN;
  if (!endpoint || !token) {
    const error = new Error('El servicio de Google Sheets aún no está configurado.');
    error.status = 503;
    throw error;
  }

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, payload, token }),
      signal: AbortSignal.timeout(15000)
    });
  } catch (error) {
    console.error('Apps Script request failed:', error);
    const serviceError = new Error('No fue posible comunicarse con Google Sheets.');
    serviceError.status = 502;
    throw serviceError;
  }

  const contentType = response.headers.get('content-type') || '';
  const responseBody = await response.text();
  if (!contentType.toLowerCase().includes('application/json')) {
    const error = new Error(
      `Apps Script respondió HTTP ${response.status} con una página que no es JSON. ` +
      'Usa la URL de Aplicación web de Apps Script terminada en /exec y permite el acceso del servidor.'
    );
    error.status = 502;
    throw error;
  }

  let result;
  try {
    result = JSON.parse(responseBody);
  } catch (error) {
    console.error('Apps Script returned a non-JSON response:', error);
    const serviceError = new Error('Apps Script devolvió JSON mal formado.');
    serviceError.status = 502;
    throw serviceError;
  }

  if (!response.ok && result.ok) {
    const serviceError = new Error('Google Sheets no pudo completar la operación.');
    serviceError.status = 502;
    throw serviceError;
  }
  return result;
}

async function handleApi(request, response, action) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return sendJson(response, 405, { ok: false, error: 'Método no permitido.' });
  }

  try {
    const payload = await readJsonBody(request);
    const result = await callAppsScript(action, payload);
    return sendJson(response, result.ok ? 200 : (result.status || 400), result);
  } catch (error) {
    if (!error.status || error.status >= 500) {
      console.error(error);
    }
    return sendJson(response, error.status || 500, {
      ok: false,
      error: error.status ? error.message : 'Error interno del servidor.'
    });
  }
}

function serveStatic(urlPath, response) {
  const filePath = resolveStaticFile(urlPath);
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('No encontrado');
    return;
  }

  response.writeHead(200, {
    'Content-Type': CONTENT_TYPES[path.extname(filePath)] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
  });
  fs.createReadStream(filePath).pipe(response);
}

const server = http.createServer(async (request, response) => {
  let requestUrl;
  try {
    requestUrl = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  } catch {
    return sendJson(response, 400, { ok: false, error: 'Dirección de solicitud no válida.' });
  }

  if (requestUrl.pathname === '/api/health' && request.method === 'GET') {
    return sendJson(response, 200, {
      ok: true,
      sheetsConfigured: Boolean(process.env.SHEETS_API_URL && process.env.SHEETS_API_TOKEN)
    });
  }

  if (requestUrl.pathname.startsWith('/api/')) {
    const action = requestUrl.pathname.slice('/api/'.length);
    if (!ACTIONS.has(action)) {
      return sendJson(response, 404, { ok: false, error: 'Ruta API no encontrada.' });
    }
    return handleApi(request, response, action);
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    response.writeHead(405);
    return response.end();
  }

  if (requestUrl.pathname === '/') {
    response.writeHead(302, { Location: '/pages/login.html' });
    return response.end();
  }

  return serveStatic(requestUrl.pathname, response);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Vallegrande app listening on port ${PORT}`);
});
