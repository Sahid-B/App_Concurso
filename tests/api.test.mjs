import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { testFetch as fetch } from './http-client.mjs';

const password = 'Prueba-segura-2026';
const petData = {
  name: 'Luna de prueba', species: 'Perro', sex: 'Hembra',
  photo: '/images/luna.jpg', breed: 'Mestiza', neighborhood: 'Bombolí',
  privateNotes: 'NOTA PRIVADA DEL PROPIETARIO', microchip: 'CHIP-PRIVADO-123',
  contactName: 'Familia de prueba', contactPhone: '+593 999 123 456',
  showPhone: false, publishCommunity: false, status: 'home',
};

async function fixture(t) {
  const runtime = createApp({ databasePath: ':memory:', seed: false });
  const server = runtime.app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    runtime.close();
  });
  const client = () => {
    let cookie = '';
    return async (path, method = 'GET', body, headers = {}) => {
      const response = await fetch(base + path, {
        method,
        headers: { ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const setCookie = response.headers.get('set-cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      return { status: response.status, data: await response.json(), headers: response.headers };
    };
  };
  async function register(email) {
    const request = client();
    const result = await request('/register', 'POST', { name: 'Cuenta de prueba', email, password });
    assert.equal(result.status, 201);
    return request;
  }
  return { client, register };
}

test('registro, sesión, cierre y reingreso conservan la cuenta sin exponer credenciales', async t => {
  const { client } = await fixture(t); const request = client();
  assert.equal((await request('/dashboard')).status, 401);
  const registered = await request('/register', 'POST', { name: 'Ana Prueba', email: 'Ana@example.com', password });
  assert.equal(registered.status, 201);
  assert.equal(registered.data.email, 'ana@example.com');
  assert.equal('password' in registered.data, false);
  assert.match(registered.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(registered.headers.get('set-cookie'), /SameSite=Strict/i);
  const firstId = registered.data.id;
  assert.equal((await request('/session')).data.id, firstId);
  assert.equal((await request('/logout', 'POST')).status, 200);
  assert.equal((await request('/dashboard')).status, 401);
  assert.equal((await request('/login', 'POST', { email: 'ana@example.com', password: 'contraseña incorrecta' })).status, 401);
  assert.equal((await request('/login', 'POST', { email: 'ana@example.com', password })).status, 200);
  assert.equal((await request('/session')).data.id, firstId);
});

test('otro propietario no puede editar, eliminar, renovar QR ni agregar cuidados a una mascota ajena', async t => {
  const { register } = await fixture(t);
  const owner = await register('owner@example.com'); const stranger = await register('stranger@example.com');
  const created = await owner('/pets', 'POST', petData); assert.equal(created.status, 201);
  const id = created.data.id;
  assert.equal((await stranger(`/pets/${id}`, 'PUT', { ...petData, name: 'Nombre ajeno' })).status, 404);
  assert.equal((await stranger(`/pets/${id}/rotate-token`, 'POST')).status, 404);
  assert.equal((await stranger(`/pets/${id}`, 'DELETE')).status, 404);
  assert.equal((await stranger('/reminders', 'POST', { petId: id, title: 'Ajeno', date: '2026-12-20', kind: 'Otro' })).status, 404);
  assert.equal((await stranger('/dashboard')).data.pets.length, 0);
  assert.equal((await owner('/dashboard')).data.pets[0].name, petData.name);
});

test('la ficha pública oculta notas privadas, microchip y contacto sin autorización', async t => {
  const { register, client } = await fixture(t); const owner = await register('privacy@example.com'); const publicRequest = client();
  const { data: created } = await owner('/pets', 'POST', petData);
  const profile = await publicRequest(`/public/pets/${created.publicToken}`);
  assert.equal(profile.status, 200); assert.equal(profile.data.contactPhone, '');
  for (const key of ['privateNotes', 'microchip', 'ownerId', 'owner_id', 'email', 'password', 'id']) assert.equal(key in profile.data, false, `${key} es privado`);
  assert.equal(JSON.stringify(profile.data).includes(petData.microchip), false);
  assert.equal(JSON.stringify(profile.data).includes(petData.privateNotes), false);
  await owner(`/pets/${created.id}`, 'PUT', { ...petData, showPhone: true });
  assert.equal((await publicRequest(`/public/pets/${created.publicToken}`)).data.contactPhone, petData.contactPhone);
  await owner(`/pets/${created.id}`, 'PUT', { ...petData, showPhone: false });
  assert.equal((await publicRequest(`/public/pets/${created.publicToken}`)).data.contactPhone, '');
});

test('renovar el QR invalida el enlace anterior y eliminar la mascota revoca el nuevo', async t => {
  const { register, client } = await fixture(t); const owner = await register('qr@example.com'); const publicRequest = client();
  const { data: created } = await owner('/pets', 'POST', petData);
  const rotated = await owner(`/pets/${created.id}/rotate-token`, 'POST');
  assert.equal(rotated.status, 200); assert.notEqual(rotated.data.publicToken, created.publicToken);
  assert.equal((await publicRequest(`/public/pets/${created.publicToken}`)).status, 404);
  assert.equal((await publicRequest(`/public/pets/${rotated.data.publicToken}`)).status, 200);
  assert.equal((await owner(`/pets/${created.id}`, 'DELETE')).status, 200);
  assert.equal((await publicRequest(`/public/pets/${rotated.data.publicToken}`)).status, 404);
});

test('los avistamientos y coordenadas son privados y solo el dueño puede marcarlos leídos', async t => {
  const { register, client } = await fixture(t);
  const owner = await register('reports@example.com'); const other = await register('other@example.com'); const finder = client();
  const { data: created } = await owner('/pets', 'POST', petData);
  const data = { name: 'Persona que ayuda', contact: 'contacto de prueba', location: 'Parque de prueba', note: 'La mascota está conmigo.', coordinates: { latitude: -0.25, longitude: -79.17 } };
  assert.equal((await finder(`/public/pets/${created.publicToken}/reports`, 'POST', data)).status, 201);
  const reports = (await owner('/dashboard')).data.reports;
  assert.equal(reports.length, 1); assert.deepEqual(reports[0].coordinates, data.coordinates); assert.equal(reports[0].seen, false);
  assert.equal((await other('/dashboard')).data.reports.length, 0);
  assert.equal((await other(`/reports/${reports[0].id}`, 'PATCH', {})).status, 404);
  assert.equal((await owner(`/reports/${reports[0].id}`, 'PATCH', {})).status, 200);
  assert.equal((await owner('/dashboard')).data.reports[0].seen, true);
  const publicData = (await finder(`/public/pets/${created.publicToken}`)).data;
  assert.equal('reports' in publicData, false); assert.equal('coordinates' in publicData, false);
  assert.equal((await finder(`/public/pets/${created.publicToken}/reports`, 'POST', { ...data, coordinates: { latitude: 150, longitude: 0 } })).status, 400);
});

test('la comunidad exige extravío y consentimiento y retira la publicación al volver a casa', async t => {
  const { register, client } = await fixture(t); const owner = await register('community@example.com'); const publicRequest = client();
  const { data: created } = await owner('/pets', 'POST', { ...petData, publishCommunity: true });
  assert.equal((await publicRequest('/community')).data.length, 0);
  await owner(`/pets/${created.id}`, 'PUT', { ...petData, status: 'lost', publishCommunity: false });
  assert.equal((await publicRequest('/community')).data.length, 0);
  await owner(`/pets/${created.id}`, 'PUT', { ...petData, status: 'lost', publishCommunity: true, lastSeen: 'Referencia pública de prueba' });
  assert.equal((await publicRequest('/community')).data.length, 1);
  await owner(`/pets/${created.id}`, 'PUT', { ...petData, status: 'home', publishCommunity: true });
  assert.equal((await publicRequest('/community')).data.length, 0);
  assert.equal((await owner('/dashboard')).data.pets[0].publishCommunity, false);
});

test('los recordatorios persisten, se completan y están aislados entre cuentas', async t => {
  const { register } = await fixture(t); const owner = await register('care@example.com'); const other = await register('care-other@example.com');
  const { data: created } = await owner('/pets', 'POST', petData);
  const data = { petId: created.id, title: 'Control de prueba', kind: 'Cita veterinaria', date: '2026-12-20' };
  const reminder = await owner('/reminders', 'POST', data); assert.equal(reminder.status, 201);
  assert.equal((await owner(`/pets/${created.id}/care`)).data.history[0].action, 'reminder-created');
  assert.equal((await owner('/dashboard')).data.reminders[0].done, false);
  assert.equal((await other(`/reminders/${reminder.data.id}`, 'PATCH', { done: true })).status, 404);
  assert.equal((await owner(`/reminders/${reminder.data.id}`, 'PATCH', { done: true })).status, 200);
  assert.equal((await owner(`/reminders/${reminder.data.id}`, 'PATCH', { done: true })).status, 200);
  assert.equal((await owner(`/pets/${created.id}/care`)).data.history.filter(item => item.action === 'reminder-completed').length, 1);
  assert.equal((await owner('/dashboard')).data.reminders[0].done, true);
  assert.equal((await owner('/reminders', 'POST', { ...data, date: '2026-02-30' })).status, 400);
  assert.equal((await owner(`/reminders/${reminder.data.id}`, 'PATCH', { done: 'true' })).status, 400);
  assert.equal((await other(`/reminders/${reminder.data.id}`, 'DELETE')).status, 404);
  assert.equal((await owner(`/reminders/${reminder.data.id}`, 'DELETE')).status, 200);
  assert.equal((await owner(`/pets/${created.id}/care`)).data.history[0].action, 'reminder-deleted');
  assert.equal((await owner('/dashboard')).data.reminders.length, 0);
});

test('el servidor rechaza datos inválidos y mutaciones desde otro origen', async t => {
  const { register } = await fixture(t); const owner = await register('validation@example.com');
  for (const invalid of [{ ...petData, name: '' }, { ...petData, contactPhone: 'not-a-phone' }, { ...petData, contactPhone: '-------' }, { ...petData, photo: 'data:image/svg+xml;base64,PHN2Zz4=' }, { ...petData, photo: 'https://tracker.example.com/photo.jpg' }, { ...petData, showPhone: 'true' }]) {
    assert.equal((await owner('/pets', 'POST', invalid)).status, 400);
  }
  assert.equal((await owner('/pets', 'POST', petData, { Origin: 'https://otro-sitio.example.com' })).status, 403);
  assert.equal((await owner('/dashboard')).data.pets.length, 0);
});

test('activar, actualizar y cerrar un aviso respeta propiedad, consentimiento y datos de la ficha', async t => {
  const { register, client } = await fixture(t);
  const owner = await register('lost-owner@example.com');
  const stranger = await register('lost-other@example.com'); const publicRequest = client();
  const { data: created } = await owner('/pets', 'POST', petData);
  const path = `/pets/${created.id}/lost-notice`;
  const notice = { status: 'lost', lostDate: '2020-01-10', neighborhood: 'Los Rosales', lastSeen: 'Frente al parque del barrio', publishCommunity: false };
  assert.equal((await publicRequest(path, 'PATCH', notice)).status, 401);
  assert.equal((await stranger(path, 'PATCH', notice)).status, 404);
  const activated = await owner(path, 'PATCH', { ...notice, showPhone: true, name: 'Nombre inyectado', privateNotes: 'Otra nota' });
  assert.equal(activated.status, 200);
  for (const key of ['name', 'photo', 'privateNotes', 'microchip', 'contactPhone', 'showPhone', 'publicToken']) assert.equal(activated.data[key], created[key], `${key} se conserva`);
  assert.equal(activated.data.lostDate, notice.lostDate);
  const profile = (await publicRequest(`/public/pets/${created.publicToken}`)).data;
  assert.equal(profile.status, 'lost'); assert.equal(profile.lostDate, notice.lostDate);
  assert.equal(profile.contactPhone, ''); assert.equal('privateNotes' in profile, false);
  assert.equal((await publicRequest('/community')).data.length, 0);

  assert.equal((await owner(path, 'PATCH', { ...notice, publishCommunity: true })).status, 200);
  const community = (await publicRequest('/community')).data;
  assert.equal(community.length, 1); assert.equal(community[0].lostDate, notice.lostDate);
  assert.equal(community[0].contactPhone, '');
  await owner(path, 'PATCH', { ...notice, lostDate: '2020-01-09', publishCommunity: false });
  assert.equal((await publicRequest('/community')).data.length, 0);
  assert.equal((await owner('/dashboard')).data.pets[0].lostDate, '2020-01-09');

  const returned = await owner(path, 'PATCH', { status: 'home', publishCommunity: true });
  assert.equal(returned.status, 200);
  assert.equal(returned.data.status, 'home'); assert.equal(returned.data.publishCommunity, false);
  assert.equal(returned.data.lostDate, ''); assert.equal(returned.data.lastSeen, '');
  assert.equal(returned.data.publicToken, created.publicToken);
  const homeProfile = (await publicRequest(`/public/pets/${created.publicToken}`)).data;
  assert.equal(homeProfile.lostDate, ''); assert.equal(homeProfile.lastSeen, '');
  assert.equal((await publicRequest('/community')).data.length, 0);
});

test('el aviso exige fecha real no futura, sector, referencia y consentimiento explícito sin alterar el estado ante errores', async t => {
  const { register } = await fixture(t); const owner = await register('lost-validation@example.com');
  const { data: created } = await owner('/pets', 'POST', petData);
  const notice = { status: 'lost', lostDate: '2020-01-10', neighborhood: 'Bombolí', lastSeen: 'Junto al parque', publishCommunity: true };
  for (const invalid of [
    { ...notice, lostDate: '' }, { ...notice, lostDate: '2026-02-30' },
    { ...notice, lostDate: '9999-12-31' }, { ...notice, lostDate: 'ayer' },
    { ...notice, neighborhood: '  ' }, { ...notice, lastSeen: '' },
    { ...notice, publishCommunity: 'true' }, { ...notice, publishCommunity: undefined },
    { ...notice, status: 'unknown' },
  ]) assert.equal((await owner(`/pets/${created.id}/lost-notice`, 'PATCH', invalid)).status, 400);
  for (const lostDate of ['2026-02-30', '9999-12-31', 'ayer']) {
    assert.equal((await owner('/pets', 'POST', { ...petData, status: 'lost', lostDate })).status, 400);
    assert.equal((await owner(`/pets/${created.id}`, 'PUT', { ...petData, status: 'lost', lostDate })).status, 400);
  }
  const unchanged = (await owner('/dashboard')).data.pets;
  assert.equal(unchanged.length, 1); assert.equal(unchanged[0].status, 'home');
  assert.equal(unchanged[0].lostDate, '');
});
