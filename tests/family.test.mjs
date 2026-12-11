import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createApp } from '../server/app.mjs';
import { testFetch as fetch } from './http-client.mjs';

const petInput = {
  name: 'Luna familia', species: 'Perro', sex: 'Hembra', photo: '/images/luna.jpg',
  privateNotes: 'SECRETO DE LA FICHA', microchip: 'CHIP PRIVADO',
  contactPhone: '+593 999 123 456', showPhone: false,
};
const password = 'Acceso-familiar-prueba-2026';
const future = days => new Date(Date.now() + days * 86_400_000).toISOString();

async function fixture(t, persistent = false) {
  const parent = resolve(tmpdir());
  const directory = persistent ? mkdtempSync(join(parent, 'huella-family-')) : null;
  const databasePath = directory ? join(directory, 'family.sqlite') : ':memory:';
  let runtime, server, base;
  async function start() {
    runtime = createApp({ databasePath, seed: false });
    server = runtime.app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}/api`;
  }
  async function stop() {
    if (server) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
      server = null;
    }
    runtime?.close(); runtime = null;
  }
  t.after(async () => {
    await stop();
    if (directory) {
      const target = resolve(directory);
      assert.equal(dirname(target), parent);
      assert.ok(basename(target).startsWith('huella-family-'));
      rmSync(target, { recursive: true, force: true });
    }
  });
  await start();
  function client() {
    let cookie = '';
    return async (path, method = 'GET', body) => {
      const response = await fetch(base + path, {
        method, headers: { ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const setCookie = response.headers.get('set-cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      return { status: response.status, data: await response.json() };
    };
  }
  async function account(email, name = 'Familia de prueba') {
    const request = client();
    const result = await request('/register', 'POST', { name, email, password });
    assert.equal(result.status, 201);
    return { request, user: result.data, email };
  }
  return { client, account, db: () => runtime.db, restart: async () => { await stop(); await start(); } };
}

test('familia distingue propietario, lector y editor; no filtra notas privadas ni da permiso para cambiar la ficha', async t => {
  const { account, client } = await fixture(t);
  const owner = await account('owner@example.test'); const viewer = await account('viewer@example.test', 'Lector');
  const outsider = await account('outsider@example.test');
  const { data: pet } = await owner.request('/pets', 'POST', petInput);
  assert.equal((await client()('/family/pets')).status, 401);
  assert.equal((await owner.request(`/pets/${pet.id}/members`, 'POST', { email: viewer.email, role: 'viewer' })).status, 201);
  const shared = await viewer.request('/family/pets');
  assert.equal(shared.data.length, 1); assert.equal(shared.data[0].role, 'viewer'); assert.equal(shared.data[0].owner, false);
  assert.equal(shared.data[0].pet.privateNotes, ''); assert.equal(shared.data[0].pet.microchip, ''); assert.equal(shared.data[0].pet.contactPhone, '');
  assert.equal(JSON.stringify(shared.data).includes(petInput.privateNotes), false);
  assert.equal(JSON.stringify(shared.data).includes(petInput.microchip), false);
  assert.equal((await outsider.request('/family/pets')).data.length, 0);
  const own = (await owner.request('/family/pets')).data[0];
  assert.equal(own.role, 'owner'); assert.equal(own.owner, true); assert.equal(own.pet.privateNotes, petInput.privateNotes);
  assert.equal((await viewer.request(`/pets/${pet.id}/care`)).status, 200);
  assert.equal((await viewer.request(`/pets/${pet.id}/care`, 'POST', { title: 'Sin permiso', note: '' })).status, 404);
  assert.equal((await viewer.request(`/pets/${pet.id}/members`)).status, 404);
  assert.equal((await viewer.request(`/pets/${pet.id}/members`, 'POST', { email: outsider.email, role: 'editor' })).status, 404);
  assert.equal((await viewer.request(`/pets/${pet.id}`, 'PUT', { ...petInput, name: 'Cambio ajeno' })).status, 404);
  assert.equal((await viewer.request(`/pets/${pet.id}`, 'DELETE')).status, 404);
  const members = await owner.request(`/pets/${pet.id}/members`);
  assert.equal(members.data[0].name, 'Lector'); assert.equal('email' in members.data[0], false);
});

test('cuidador temporal exige vencimiento válido y queda fuera al vencer sin depender de la interfaz', async t => {
  const { account, db } = await fixture(t);
  const owner = await account('owner@example.test'); const caregiver = await account('caregiver@example.test');
  const { data: pet } = await owner.request('/pets', 'POST', petInput);
  const route = `/pets/${pet.id}/members`;
  for (const body of [
    { email: caregiver.email, role: 'caregiver' },
    { email: caregiver.email, role: 'caregiver', expiresAt: 'ayer' },
    { email: caregiver.email, role: 'caregiver', expiresAt: future(-1) },
    { email: caregiver.email, role: 'caregiver', expiresAt: future(31) },
    { email: caregiver.email, role: 'owner' },
  ]) assert.equal((await owner.request(route, 'POST', body)).status, 400);
  const added = await owner.request(route, 'POST', { email: caregiver.email, role: 'caregiver', expiresAt: future(1) });
  assert.equal(added.status, 201);
  assert.equal((await caregiver.request(`/pets/${pet.id}/care`, 'POST', { title: 'Paseo realizado', note: 'Solo un ejemplo' })).status, 201);
  const reminder = await caregiver.request(`/pets/${pet.id}/care/reminders`, 'POST', { title: 'Revisar agua', kind: 'Cuidado diario', date: '2027-01-10' });
  assert.equal(reminder.status, 201);
  db().prepare('UPDATE family_members SET expires_at=? WHERE id=?').run(future(-1), added.data.id);
  assert.equal((await caregiver.request('/family/pets')).data.length, 0);
  assert.equal((await caregiver.request(`/pets/${pet.id}/care`)).status, 404);
  assert.equal((await caregiver.request(`/pets/${pet.id}/care`, 'POST', { title: 'Fuera de plazo' })).status, 404);
  assert.equal((await caregiver.request(`/pets/${pet.id}/care/reminders`, 'POST', { title: 'Fuera de plazo', kind: 'Otro', date: '2027-01-10' })).status, 404);
  assert.equal((await caregiver.request(`/pets/${pet.id}/care/reminders/${reminder.data.id}`, 'PATCH', { done: true })).status, 404);
  assert.equal((await owner.request(`/pets/${pet.id}/care`)).data.history.length, 2);
  assert.equal((await owner.request(`/pets/${pet.id}/care`)).data.reminders[0].done, false);
});

test('revocar es inmediato para lectura y escritura y no revoca otra mascota o miembro', async t => {
  const { account } = await fixture(t);
  const owner = await account('owner@example.test'); const editor = await account('editor@example.test');
  const other = await account('other@example.test');
  const { data: pet } = await owner.request('/pets', 'POST', petInput);
  const { data: secondPet } = await owner.request('/pets', 'POST', { ...petInput, name: 'Milo' });
  const { data: firstAccess } = await owner.request(`/pets/${pet.id}/members`, 'POST', { email: editor.email, role: 'editor' });
  const { data: secondAccess } = await owner.request(`/pets/${secondPet.id}/members`, 'POST', { email: editor.email, role: 'editor' });
  assert.equal((await other.request(`/pets/${pet.id}/members/${firstAccess.id}`, 'DELETE')).status, 404);
  assert.equal((await owner.request(`/pets/${secondPet.id}/members/${firstAccess.id}`, 'DELETE')).status, 404);
  assert.equal((await owner.request(`/pets/${pet.id}/members/${firstAccess.id}`, 'DELETE')).status, 200);
  assert.equal((await editor.request(`/pets/${pet.id}/care`)).status, 404);
  assert.equal((await editor.request(`/pets/${pet.id}/care`, 'POST', { title: 'Ya revocado' })).status, 404);
  const remaining = (await editor.request('/family/pets')).data;
  assert.equal(remaining.length, 1); assert.equal(remaining[0].pet.id, secondPet.id);
  assert.equal((await editor.request(`/pets/${secondPet.id}/care`)).status, 200);
  const listed = (await owner.request(`/pets/${pet.id}/members`)).data;
  assert.ok(listed[0].revokedAt);
  assert.equal((await owner.request(`/pets/${secondPet.id}/members`)).data[0].id, secondAccess.id);
});

test('cuidados y recordatorios conservan actor, límites entre mascotas y persistencia después de reiniciar', async t => {
  const { account, restart } = await fixture(t, true);
  const owner = await account('owner@example.test', 'Propietario'); const editor = await account('editor@example.test', 'Cuidadora de prueba');
  const { data: pet } = await owner.request('/pets', 'POST', petInput);
  const { data: otherPet } = await owner.request('/pets', 'POST', { ...petInput, name: 'Milo' });
  await owner.request(`/pets/${pet.id}/members`, 'POST', { email: editor.email, role: 'editor' });
  const entry = await editor.request(`/pets/${pet.id}/care`, 'POST', { title: 'Paseo', note: 'Referencia de cuidado ficticia', occurredAt: '2020-01-10T12:00:00Z' });
  assert.equal(entry.status, 201); assert.equal(entry.data.actorId, editor.user.id);
  assert.equal(entry.data.actorName, 'Cuidadora de prueba');
  const reminder = await editor.request(`/pets/${pet.id}/care/reminders`, 'POST', { title: 'Revisar agua', kind: 'Cuidado diario', date: '2027-01-10' });
  assert.equal(reminder.status, 201);
  assert.equal((await owner.request('/dashboard')).data.reminders[0].id, reminder.data.id);
  assert.equal((await editor.request(`/pets/${pet.id}/care/reminders`, 'POST', { title: 'Fecha inválida', kind: 'Otro', date: '2026-02-30' })).status, 400);
  assert.equal((await editor.request(`/pets/${pet.id}/care`, 'POST', { title: 'En el futuro', occurredAt: future(1) })).status, 400);
  assert.equal((await owner.request(`/pets/${otherPet.id}/care/reminders/${reminder.data.id}`, 'PATCH', { done: true })).status, 404);
  assert.equal((await editor.request(`/pets/${pet.id}/care/reminders/${reminder.data.id}`, 'PATCH', { done: true })).status, 200);
  await editor.request(`/pets/${pet.id}/care/reminders/${reminder.data.id}`, 'PATCH', { done: true });
  let care = (await owner.request(`/pets/${pet.id}/care`)).data;
  assert.equal(care.history.length, 3, 'Repetir la misma confirmación no duplica la bitácora.');
  assert.equal(care.history[0].action, 'reminder-completed'); assert.equal(care.history[0].actorId, editor.user.id);
  assert.equal(care.reminders[0].done, true);
  await restart();
  care = (await editor.request(`/pets/${pet.id}/care`)).data;
  assert.equal(care.history.length, 3); assert.equal(care.reminders[0].done, true);
  assert.equal(care.history.find(row => row.action === 'care').note, 'Referencia de cuidado ficticia');
  assert.equal((await editor.request('/family/pets')).data[0].role, 'editor');
});
