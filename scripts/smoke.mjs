import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createApp } from '../server/app.mjs';
import { testFetch as fetch } from '../tests/http-client.mjs';

// Ensayo completo con SQLite temporal. No toca data/, cuentas reales ni servicios externos.
if (!existsSync(resolve('dist/index.html'))) throw new Error('Primero ejecuta npm run build.');
const temporaryRoot = resolve(tmpdir());
const directory = mkdtempSync(join(temporaryRoot, 'huella-integration-'));
const databasePath = join(directory, 'smoke.sqlite');
let runtime;
let server;
let origin;
async function start() {
  runtime = createApp({ databasePath, seed: false });
  server = runtime.app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = `http://127.0.0.1:${server.address().port}`;
}
async function stop() {
  if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); server = undefined; }
  if (runtime) { runtime.close(); runtime = undefined; }
}
function client() {
  let cookie = '';
  return async (path, method = 'GET', body) => {
    const response = await fetch(`${origin}/api${path}`, {
      method, headers: { ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: response.status, data: await response.json() };
  };
}
try {
  await start();
  const home = await fetch(origin);
  assert.equal(home.status, 200);
  const html = await home.text();
  assert.match(html, /id="root"/);
  const entry = html.match(/src="([^\"]+\.js)"/);
  assert.ok(entry, 'La página debe referenciar el bundle compilado.');
  const bundle = await fetch(new URL(entry[1], origin));
  assert.equal(bundle.status, 200);
  assert.match(bundle.headers.get('content-type') || '', /javascript/);
  console.log('OK · La aplicación compilada y su JavaScript se sirven desde Express.');

  const owner = client(); const otherOwner = client(); const finder = client();
  const login = { email: 'integracion@example.test', password: 'Huella-prueba-temporal-2026' };
  assert.equal((await owner('/register', 'POST', { ...login, name: 'Familia de integración' })).status, 201);
  assert.equal((await otherOwner('/register', 'POST', { name: 'Otra familia', email: 'otra@example.test', password: login.password })).status, 201);
  const input = { name: 'Luna integración', species: 'Perro', sex: 'Hembra', photo: '/images/luna.jpg', neighborhood: 'Barrio de ejemplo', status: 'home', privateNotes: 'PRIVADO-SMOKE', microchip: 'NO-PUBLICAR' };
  const created = await owner('/pets', 'POST', input);
  assert.equal(created.status, 201);
  const pet = created.data;
  const notice = { status: 'lost', lostDate: '2020-01-10', neighborhood: input.neighborhood, lastSeen: 'Parque de ejemplo', publishCommunity: true };
  assert.equal((await owner(`/pets/${pet.id}/lost-notice`, 'PATCH', notice)).status, 200);
  // El aviso, su fecha y la publicación sobreviven a un reinicio de SQLite.
  await stop(); await start();
  assert.equal((await owner('/dashboard')).data.pets[0].lostDate, notice.lostDate);
  const page = await fetch(`${origin}/p/${pet.publicToken}`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /id="root"/);
  const profile = await finder(`/public/pets/${pet.publicToken}`);
  assert.equal(profile.status, 200);
  assert.equal(profile.data.lostDate, notice.lostDate);
  assert.ok(!JSON.stringify(profile.data).includes('PRIVADO-SMOKE'));
  assert.ok(!JSON.stringify(profile.data).includes('NO-PUBLICAR'));
  assert.equal((await finder('/community')).data.length, 1);
  assert.equal((await finder(`/public/pets/${pet.publicToken}/reports`, 'POST', { location: 'Parque de ejemplo', note: 'Avistamiento ficticio para integración.' })).status, 201);
  const dashboard = await owner('/dashboard');
  assert.equal(dashboard.data.reports.length, 1);
  assert.equal(dashboard.data.reports[0].petId, pet.id);
  assert.equal((await otherOwner('/dashboard')).data.reports.length, 0);
  assert.equal((await otherOwner(`/pets/${pet.id}`, 'PUT', input)).status, 404);
  console.log('OK · Ficha pública, comunidad, avistamiento y bandeja privada de su propietario.');

  const reminder = await owner('/reminders', 'POST', { petId: pet.id, title: 'Cuidado de ejemplo', kind: 'Otro', date: '2027-01-10' });
  assert.equal(reminder.status, 201);
  assert.equal((await owner(`/reminders/${reminder.data.id}`, 'PATCH', { done: true })).status, 200);
  const returnedHome = await owner(`/pets/${pet.id}/lost-notice`, 'PATCH', { status: 'home' });
  assert.equal(returnedHome.status, 200);
  assert.equal(returnedHome.data.lostDate, '');
  assert.equal((await finder('/community')).data.length, 0);
  const renewed = await owner(`/pets/${pet.id}/rotate-token`, 'POST');
  assert.equal(renewed.status, 200);
  assert.equal((await finder(`/public/pets/${pet.publicToken}`)).status, 404);
  console.log('OK · Cuidados completados, regreso a casa y revocación del QR anterior.');

  await stop();
  await start();
  const returnedOwner = client();
  assert.equal((await returnedOwner('/login', 'POST', login)).status, 200);
  const restored = (await returnedOwner('/dashboard')).data;
  assert.equal(restored.pets[0].publicToken, renewed.data.publicToken);
  assert.equal(restored.pets[0].status, 'home');
  assert.equal(restored.reports.length, 1);
  assert.equal(restored.reminders[0].done, true);
  console.log('OK · La información persiste al reiniciar el servidor y volver a entrar.');
  console.log('Ensayo de integración completado. No sustituye la revisión visual ni una prueba en teléfono.');
} finally {
  await stop();
  const target = resolve(directory);
  if (dirname(target) !== temporaryRoot || !basename(target).startsWith('huella-integration-')) throw new Error('Directorio temporal inesperado; se conserva para revisión.');
  rmSync(target, { recursive: true, force: true });
}
