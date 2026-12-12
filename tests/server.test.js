const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');
const { after, before, test } = require('node:test');

let app;
let mock;
let appUrl;
let receivedRequest;
let returnHtmlError = false;

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

async function waitForServer(url) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      return await fetch(url);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error('The app server did not start in time.');
}

before(async () => {
  mock = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    receivedRequest = JSON.parse(Buffer.concat(chunks).toString('utf8'));

    if (returnHtmlError) {
      response.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><title>No se encontró la página</title>');
      return;
    }

    response.writeHead(200, { 'Content-Type': 'application/json' });
    if (receivedRequest.payload.username === 'missing') {
      response.end(JSON.stringify({
        ok: false,
        status: 404,
        error: 'No encontramos ese nombre de usuario.'
      }));
      return;
    }
    response.end(JSON.stringify({
      ok: true,
      alreadyVisited: false,
      projectName: 'Robótica y automatización',
      user: {
        id: 'test-user-id',
        firstNames: receivedRequest.payload.firstNames || 'Ana',
        lastNames: receivedRequest.payload.lastNames || 'Valle',
        username: receivedRequest.payload.username || 'anavalle',
        places: [],
        totalPlaces: 3
      }
    }));
  });

  const mockPort = await listen(mock);
  const appPort = await new Promise((resolve, reject) => {
    const reservation = http.createServer();
    reservation.once('error', reject);
    reservation.listen(0, '127.0.0.1', () => {
      const port = reservation.address().port;
      reservation.close((error) => error ? reject(error) : resolve(port));
    });
  });

  appUrl = `http://127.0.0.1:${appPort}`;
  app = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], {
    env: {
      ...process.env,
      PORT: String(appPort),
      SHEETS_API_URL: `http://127.0.0.1:${mockPort}/exec`,
      SHEETS_API_TOKEN: 'test-only-token'
    },
    stdio: 'ignore'
  });

  const response = await waitForServer(`${appUrl}/api/health`);
  assert.equal(response.status, 200);
});

after(async () => {
  if (app && app.exitCode === null) {
    app.kill('SIGTERM');
    await new Promise((resolve) => app.once('exit', resolve));
  }
  if (mock) await close(mock);
});

test('serves the app and redirects the root to login', async () => {
  const rootResponse = await fetch(appUrl, { redirect: 'manual' });
  assert.equal(rootResponse.status, 302);
  assert.equal(rootResponse.headers.get('location'), '/pages/login.html');

  const pageResponse = await fetch(`${appUrl}/pages/login.html`);
  assert.equal(pageResponse.status, 200);
  assert.match(await pageResponse.text(), /Nombre de usuario/);
});

test('proxies registration to Apps Script with the token only server-side', async () => {
  const response = await fetch(`${appUrl}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      firstNames: 'Ana María',
      lastNames: 'Valle Cruz',
      username: 'anavalle'
    })
  });

  assert.equal(response.status, 200);
  assert.equal(receivedRequest.token, 'test-only-token');
  assert.equal(receivedRequest.action, 'register');
  assert.equal(receivedRequest.payload.firstNames, 'Ana María');
  const result = await response.json();
  assert.equal(result.user.username, 'anavalle');
  assert.equal('token' in result, false);
});

test('preserves Apps Script validation errors for the user', async () => {
  const response = await fetch(`${appUrl}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'missing' })
  });
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error, 'No encontramos ese nombre de usuario.');
});

test('explains HTML authentication and deployment errors from Apps Script', async () => {
  returnHtmlError = true;
  try {
    const response = await fetch(`${appUrl}/api/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'anavalle' })
    });
    const result = await response.json();
    assert.equal(response.status, 502);
    assert.match(result.error, /URL de Aplicación web.*\/exec/);
  } finally {
    returnHtmlError = false;
  }
});
