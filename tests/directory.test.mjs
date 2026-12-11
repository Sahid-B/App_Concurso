import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createApp } from '../server/app.mjs';
import { testFetch as fetch } from './http-client.mjs';

const foundInput = {
  species: 'Perro', description: 'Perro mestizo de pelaje claro, con collar azul.',
  sector: 'Bombolí', reference: 'Cerca del parque del barrio', foundDate: '2020-01-10',
};

async function fixture(t, { seed = false, persistent = false } = {}) {
  const temporaryRoot = resolve(tmpdir());
  const directory = persistent ? mkdtempSync(join(temporaryRoot, 'huella-directory-')) : null;
  const databasePath = directory ? join(directory, 'directory.sqlite') : ':memory:';
  let runtime; let server; let base;
  async function start() {
    runtime = createApp({ databasePath, seed });
    server = runtime.app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    base = `http://127.0.0.1:${server.address().port}/api`;
  }
  async function stop() {
    if (server) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve)); server = undefined;
    }
    if (runtime) { runtime.close(); runtime = undefined; }
  }
  await start();
  t.after(async () => {
    await stop();
    if (directory) {
      const target = resolve(directory);
      assert.equal(dirname(target), temporaryRoot);
      assert.ok(basename(target).startsWith('huella-directory-'));
      rmSync(target, { recursive: true, force: true });
    }
  });
  function client() {
    let cookie = '';
    return async (path, method = 'GET', body) => {
      const response = await fetch(base + path, {
        method,
        headers: { ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const setCookie = response.headers.get('set-cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      return { status: response.status, data: await response.json() };
    };
  }
  async function register(email) {
    const request = client();
    assert.equal((await request('/register', 'POST', { name: 'Familia de prueba', email, password: 'Prueba-directorio-2026' })).status, 201);
    return request;
  }
  return { client, register, restart: async () => { await stop(); await start(); } };
}

test('el directorio filtra por tipo, sector y texto y conserva procedencia verificable', async t => {
  const { client } = await fixture(t, { seed: true }); const request = client();
  const all = await request('/directory'); assert.equal(all.status, 200);
  assert.ok(all.data.items.length >= 3);
  assert.ok(all.data.sectors.includes('Santa Martha'));
  for (const entry of all.data.items) {
    assert.equal(entry.updatedAt, '2026-12-11'); assert.equal(entry.demo, false);
    assert.match(entry.sourceUrl, /^https:\/\/(hosvetsantamartha\.com|www\.gob\.ec)\//);
    assert.ok(entry.sourceName.length > 5);
  }
  const vets = await request('/directory?kind=vet&sector=santa%20martha&q=atencion');
  assert.equal(vets.data.items.length, 1); assert.equal(vets.data.items[0].id, 'hospital-santa-martha');
  const support = await request('/directory?kind=support&sector=Av.%20Quito');
  assert.equal(support.data.items.length, 2);
  assert.equal((await request('/directory?q=inexistente')).data.items.length, 0);
  assert.equal((await request('/directory?kind=otro')).status, 400);
  assert.equal((await request('/directory?sector=a&sector=b')).status, 400);
});

test('el reporte sin QR exige sesión, no publica por defecto y protege autoría y datos privados', async t => {
  const { client, register } = await fixture(t);
  const owner = await register('finder@example.test'); const other = await register('outsider@example.test'); const anonymous = client();
  assert.equal((await anonymous('/found-reports', 'POST', foundInput)).status, 401);
  assert.equal((await anonymous('/found-reports/mine')).status, 401);
  const created = await owner('/found-reports', 'POST', {
    ...foundInput, author_id: 'otro-usuario', email: 'privado@example.test', contactPhone: '0999999999', coordinates: { latitude: 0, longitude: 0 },
  });
  assert.equal(created.status, 201); assert.equal(created.data.publishCommunity, false);
  assert.equal((await owner('/found-reports/mine')).data.length, 1);
  assert.equal((await other('/found-reports/mine')).data.length, 0);
  assert.equal((await anonymous('/found-reports')).data.length, 0);
  assert.equal((await other(`/found-reports/${created.data.id}`, 'PATCH', { status: 'resolved' })).status, 404);
  assert.equal((await anonymous(`/found-reports/${created.data.id}`, 'PATCH', { status: 'resolved' })).status, 401);
  assert.equal((await owner(`/found-reports/${created.data.id}`, 'PATCH', { status: 'open', publishCommunity: true })).status, 200);
  const publicReports = (await anonymous('/found-reports')).data;
  assert.equal(publicReports.length, 1);
  for (const field of ['author_id', 'ownerId', 'email', 'contactPhone', 'coordinates', 'publishCommunity']) assert.equal(field in publicReports[0], false, field);
  assert.equal(JSON.stringify(publicReports).includes('privado@example.test'), false);
});

test('los encontrados filtran por sector/especie y resolver o revocar consentimiento retira el aviso', async t => {
  const { client, register } = await fixture(t); const owner = await register('filter@example.test'); const publicRequest = client();
  const dog = (await owner('/found-reports', 'POST', { ...foundInput, publishCommunity: true })).data;
  await owner('/found-reports', 'POST', { ...foundInput, species: 'Gato', sector: 'Río Verde', publishCommunity: true });
  await owner('/found-reports', 'POST', { ...foundInput, species: 'Gato', publishCommunity: false });
  assert.equal((await publicRequest('/found-reports')).data.length, 2);
  assert.equal((await publicRequest('/found-reports?sector=bomboli&species=Perro')).data.length, 1);
  assert.equal((await publicRequest('/found-reports?sector=rio%20verde&species=Gato')).data.length, 1);
  assert.equal((await publicRequest('/found-reports?species=Ave')).status, 400);
  await owner(`/found-reports/${dog.id}`, 'PATCH', { status: 'open', publishCommunity: false });
  assert.equal((await publicRequest('/found-reports?species=Perro')).data.length, 0);
  await owner(`/found-reports/${dog.id}`, 'PATCH', { status: 'open', publishCommunity: true });
  const resolved = await owner(`/found-reports/${dog.id}`, 'PATCH', { status: 'resolved', publishCommunity: true });
  assert.equal(resolved.data.status, 'resolved'); assert.equal(resolved.data.publishCommunity, false);
  assert.equal((await publicRequest('/found-reports?species=Perro')).data.length, 0);
  const reopened = await owner(`/found-reports/${dog.id}`, 'PATCH', { status: 'open' });
  assert.equal(reopened.data.publishCommunity, false);
  assert.equal((await publicRequest('/found-reports?species=Perro')).data.length, 0);
});

test('el reporte encontrado rechaza fechas imposibles/futuras, fotos no permitidas y permisos de texto', async t => {
  const { register } = await fixture(t); const owner = await register('validation-found@example.test');
  for (const invalid of [
    { ...foundInput, foundDate: '2026-02-30' }, { ...foundInput, foundDate: '9999-01-01' },
    { ...foundInput, foundDate: 'ayer' }, { ...foundInput, sector: ' ' },
    { ...foundInput, reference: '' }, { ...foundInput, species: 'Ave' },
    { ...foundInput, photo: 'https://tracker.example.test/photo.jpg' },
    { ...foundInput, photo: 'data:image/svg+xml;base64,PHN2Zz4=' },
    { ...foundInput, publishCommunity: 'true' },
  ]) assert.equal((await owner('/found-reports', 'POST', invalid)).status, 400);
  assert.equal((await owner('/found-reports/mine')).data.length, 0);
});

test('reportes, publicación y procedencia persisten tras reiniciar y la siembra es idempotente', async t => {
  const { register, client, restart } = await fixture(t, { seed: true, persistent: true });
  const owner = await register('persistence-found@example.test'); const publicRequest = client();
  const count = (await publicRequest('/directory')).data.items.length;
  const created = await owner('/found-reports', 'POST', { ...foundInput, photo: '/images/luna.jpg', publishCommunity: true });
  assert.equal(created.status, 201);
  await restart();
  const restored = (await owner('/found-reports/mine')).data;
  assert.equal(restored.length, 1); assert.equal(restored[0].id, created.data.id);
  assert.equal(restored[0].foundDate, foundInput.foundDate); assert.equal(restored[0].publishCommunity, true);
  assert.equal((await publicRequest('/found-reports')).data[0].id, created.data.id);
  const directory = (await publicRequest('/directory')).data.items;
  assert.equal(directory.length, count); assert.equal(directory[0].updatedAt, '2026-12-11');
});
