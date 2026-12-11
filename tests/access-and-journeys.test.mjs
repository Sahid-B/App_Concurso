import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createApp } from '../server/app.mjs';
import { testFetch as fetch } from './http-client.mjs';

const PASSWORD = 'Prueba-acceso-cruzado-2026';
const futureIso = days => new Date(Date.now() + days * 86_400_000).toISOString();

const basePet = {
  name: 'Toby Acceso',
  species: 'Perro',
  breed: 'Mestizo',
  age: '4 años',
  sex: 'Macho',
  color: 'Canela',
  photo: '/images/rocky.jpg',
  neighborhood: 'Bombolí',
  publicNotes: 'Lleva placa verde y es sociable.',
  privateNotes: 'NOTA-PRIVADA-SOLO-DUENO',
  microchip: 'CHIP-EXCLUSIVO-DUENO-777',
  contactName: 'Familia de Toby',
  contactPhone: '+593 99 888 7766',
  showPhone: false,
  status: 'home',
  publishCommunity: false,
};

async function fixture(t, persistent = false) {
  const parent = resolve(tmpdir());
  const directory = persistent ? mkdtempSync(join(parent, 'huella-access-')) : null;
  const databasePath = directory ? join(directory, 'access.sqlite') : ':memory:';
  const aborters = [];
  let runtime;
  let server;
  let base;

  async function start() {
    runtime = createApp({ databasePath, seed: true });
    server = runtime.app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}/api`;
  }

  async function stop() {
    for (const controller of aborters.splice(0)) controller.abort();
    if (server) {
      server.closeAllConnections();
      await new Promise(resolveStop => server.close(resolveStop));
      server = undefined;
    }
    if (runtime) {
      runtime.close();
      runtime = undefined;
    }
  }

  await start();
  t.after(async () => {
    await stop();
    if (directory) {
      const target = resolve(directory);
      assert.equal(dirname(target), parent);
      assert.ok(basename(target).startsWith('huella-access-'));
      rmSync(target, { recursive: true, force: true });
    }
  });

  function client() {
    let cookie = '';
    const request = async (path, method = 'GET', body, headers = {}) => {
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(cookie ? { cookie } : {}),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const setCookie = response.headers.get('set-cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      return { status: response.status, data: await response.json() };
    };
    request.stream = async path => {
      const controller = new AbortController();
      aborters.push(controller);
      const response = await fetch(base + path, {
        headers: cookie ? { cookie } : {},
        signal: controller.signal,
      });
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      return {
        status: response.status,
        abort: () => controller.abort(),
        async next() {
          let timeout;
          try {
            return await Promise.race([
              (async () => {
                while (true) {
                  const split = buffer.indexOf('\n\n');
                  if (split !== -1) {
                    const frame = buffer.slice(0, split);
                    buffer = buffer.slice(split + 2);
                    const event = frame.match(/^event: (.+)$/m)?.[1];
                    const data = frame.match(/^data: (.+)$/m)?.[1];
                    if (event && data) return { event, data: JSON.parse(data) };
                  } else {
                    const chunk = await reader.read();
                    if (chunk.done) return { event: 'closed', data: {} };
                    buffer += decoder.decode(chunk.value, { stream: true });
                  }
                }
              })(),
              new Promise((_, reject) => {
                timeout = setTimeout(() => reject(new Error('No llegó el evento SSE esperado.')), 7_000);
              }),
            ]);
          } finally {
            clearTimeout(timeout);
          }
        },
      };
    };
    return request;
  }

  async function register(email, name = 'Cuenta de prueba') {
    const request = client();
    const res = await request('/register', 'POST', { name, email, password: PASSWORD });
    assert.equal(res.status, 201);
    request.user = res.data;
    request.email = email;
    return request;
  }

  return { client, register, start, stop, db: () => runtime.db };
}

test('las coordenadas de avistamientos pertenecen exclusivamente al dueño frente a todos los roles y rutas', async t => {
  const f = await fixture(t);
  const owner = await f.register('owner-coords@example.test', 'Dueña Ana');
  const viewer = await f.register('viewer-coords@example.test', 'Familiar Lector');
  const editor = await f.register('editor-coords@example.test', 'Familiar Editor');
  const caregiver = await f.register('caregiver-coords@example.test', 'Cuidador Temporal');
  const participant = await f.register('participant-coords@example.test', 'Invitado Chat');
  const stranger = await f.register('stranger-coords@example.test', 'Cuenta Externa');
  const finder = f.client();

  const created = await owner('/pets', 'POST', basePet);
  assert.equal(created.status, 201);
  const pet = created.data;

  assert.equal((await owner(`/pets/${pet.id}/lost-notice`, 'PATCH', {
    status: 'lost',
    lostDate: '2026-12-10',
    neighborhood: 'Bombolí',
    lastSeen: 'Frente al Parque de la Juventud',
    publishCommunity: true,
  })).status, 200);

  assert.equal((await owner(`/pets/${pet.id}/members`, 'POST', { email: viewer.email, role: 'viewer' })).status, 201);
  assert.equal((await owner(`/pets/${pet.id}/members`, 'POST', { email: editor.email, role: 'editor' })).status, 201);
  assert.equal((await owner(`/pets/${pet.id}/members`, 'POST', { email: caregiver.email, role: 'caregiver', expiresAt: futureIso(2) })).status, 201);

  const groupRes = await owner('/conversations', 'POST', { petId: pet.id, title: 'Búsqueda en Bombolí' });
  assert.equal(groupRes.status, 201);
  const group = groupRes.data;
  assert.equal((await owner(`/conversations/${group.id}/participants`, 'POST', { email: participant.email })).status, 201);

  const coords = { latitude: -0.25305, longitude: -79.17536 };
  const sightingPayload = {
    name: 'Testigo Anónimo',
    contact: '0991112233-PRIVADO',
    location: 'Esquina Av. Quito y Abraham Calazacón',
    note: 'Lo vi caminando hacia el parque.',
    coordinates: coords,
  };
  assert.equal((await finder(`/public/pets/${pet.publicToken}/reports`, 'POST', sightingPayload)).status, 201);

  // El dueño recibe reporte y coordenadas exactas en su dashboard privado.
  const ownerDash = await owner('/dashboard');
  assert.equal(ownerDash.status, 200);
  assert.equal(ownerDash.data.reports.length, 1);
  const report = ownerDash.data.reports[0];
  assert.deepEqual(report.coordinates, coords);
  assert.equal(report.contact, sightingPayload.contact);

  // Ninguna otra cuenta ni ruta pública o colaborativa expone coordenadas, notas privadas, microchip o contacto del testigo.
  const forbiddenSecrets = [
    String(coords.latitude),
    String(coords.longitude),
    basePet.privateNotes,
    basePet.microchip,
    basePet.contactPhone,
    sightingPayload.contact,
  ];
  const serializedChecks = [
    JSON.stringify((await finder(`/public/pets/${pet.publicToken}`)).data),
    JSON.stringify((await finder('/community')).data),
    JSON.stringify((await finder('/found-reports')).data),
    JSON.stringify((await viewer('/dashboard')).data),
    JSON.stringify((await viewer('/family/pets')).data),
    JSON.stringify((await viewer(`/pets/${pet.id}/care`)).data),
    JSON.stringify((await editor('/dashboard')).data),
    JSON.stringify((await editor('/family/pets')).data),
    JSON.stringify((await editor(`/pets/${pet.id}/care`)).data),
    JSON.stringify((await editor(`/pets/${pet.id}/timeline`)).data),
    JSON.stringify((await editor(`/conversations/${group.id}`)).data),
    JSON.stringify((await caregiver('/dashboard')).data),
    JSON.stringify((await caregiver('/family/pets')).data),
    JSON.stringify((await caregiver(`/pets/${pet.id}/care`)).data),
    JSON.stringify((await caregiver(`/pets/${pet.id}/timeline`)).data),
    JSON.stringify((await caregiver(`/conversations/${group.id}`)).data),
    JSON.stringify((await participant('/dashboard')).data),
    JSON.stringify((await participant(`/conversations/${group.id}`)).data),
    JSON.stringify((await stranger('/dashboard')).data),
    JSON.stringify((await stranger('/family/pets')).data),
  ];

  for (const payload of serializedChecks) {
    assert.equal(payload.includes('coordinates'), false, `Se filtró campo coordinates en: ${payload.slice(0, 120)}`);
    for (const secret of forbiddenSecrets) {
      assert.equal(payload.includes(secret), false, `Se filtró dato privado "${secret}" en: ${payload.slice(0, 120)}`);
    }
  }

  // Solo el dueño puede marcar como visto o cambiar el estado de revisión del avistamiento.
  assert.equal((await finder(`/reports/${report.id}`, 'PATCH', {})).status, 401);
  assert.equal((await finder(`/reports/${report.id}/review`, 'PATCH', { status: 'confirmed' })).status, 401);
  for (const actor of [viewer, editor, caregiver, participant, stranger]) {
    assert.equal((await actor(`/reports/${report.id}`, 'PATCH', {})).status, 404);
    assert.equal((await actor(`/reports/${report.id}/review`, 'PATCH', { status: 'confirmed' })).status, 404);
  }
  assert.equal((await owner(`/reports/${report.id}/review`, 'PATCH', { status: 'confirmed' })).status, 200);
});

test('matriz completa de permisos por rol entre dueño, lector, editor, cuidador, invitado y extraño', async t => {
  const f = await fixture(t);
  const owner = await f.register('matrix-owner@example.test', 'Propietario');
  const viewer = await f.register('matrix-viewer@example.test', 'Lector');
  const editor = await f.register('matrix-editor@example.test', 'Editor');
  const caregiver = await f.register('matrix-caregiver@example.test', 'Cuidador');
  const participant = await f.register('matrix-participant@example.test', 'Invitado');
  const stranger = await f.register('matrix-stranger@example.test', 'Extraño');

  const pet = (await owner('/pets', 'POST', basePet)).data;
  const { data: viewerMember } = await owner(`/pets/${pet.id}/members`, 'POST', { email: viewer.email, role: 'viewer' });
  await owner(`/pets/${pet.id}/members`, 'POST', { email: editor.email, role: 'editor' });
  await owner(`/pets/${pet.id}/members`, 'POST', { email: caregiver.email, role: 'caregiver', expiresAt: futureIso(3) });
  const group = (await owner('/conversations', 'POST', { petId: pet.id, title: 'Coordinación familiar' })).data;
  await owner(`/conversations/${group.id}/participants`, 'POST', { email: participant.email });

  // Ningún rol no-propietario puede mutar la ficha, avisos, token QR, miembros ni administración del chat.
  for (const nonOwner of [viewer, editor, caregiver, participant, stranger]) {
    assert.equal((await nonOwner(`/pets/${pet.id}`, 'PUT', { ...basePet, name: 'Alterado' })).status, 404);
    assert.equal((await nonOwner(`/pets/${pet.id}/lost-notice`, 'PATCH', { status: 'lost', lostDate: '2026-12-10', neighborhood: 'Bombolí', lastSeen: 'Parque', publishCommunity: true })).status, 404);
    assert.equal((await nonOwner(`/pets/${pet.id}/rotate-token`, 'POST')).status, 404);
    assert.equal((await nonOwner(`/pets/${pet.id}`, 'DELETE')).status, 404);
    assert.equal((await nonOwner(`/pets/${pet.id}/members`)).status, 404);
    assert.equal((await nonOwner(`/pets/${pet.id}/members`, 'POST', { email: stranger.email, role: 'viewer' })).status, 404);
    assert.equal((await nonOwner(`/pets/${pet.id}/members/${viewerMember.id}`, 'DELETE')).status, 404);
    assert.equal((await nonOwner('/conversations', 'POST', { petId: pet.id, title: 'Grupo no autorizado' })).status, 404);
    assert.equal((await nonOwner(`/conversations/${group.id}/participants`, 'POST', { email: stranger.email })).status, 404);
    assert.equal((await nonOwner(`/conversations/${group.id}/participants/${participant.user.id}`, 'DELETE')).status, 404);
  }

  // El lector solo lee cuidados; no registra cuidados, recordatorios, chat ni bitácora.
  assert.equal((await viewer(`/pets/${pet.id}/care`)).status, 200);
  assert.equal((await viewer(`/pets/${pet.id}/care`, 'POST', { title: 'Paseo no permitido' })).status, 404);
  assert.equal((await viewer(`/pets/${pet.id}/care/reminders`, 'POST', { title: 'Agua', kind: 'Cuidado diario', date: '2026-12-20' })).status, 404);
  assert.equal((await viewer(`/pets/${pet.id}/timeline`)).status, 404);
  assert.equal((await viewer(`/pets/${pet.id}/timeline`, 'POST', { note: 'Nota no permitida' })).status, 404);
  assert.equal((await viewer(`/conversations/${group.id}`)).status, 404);
  assert.equal((await viewer(`/conversations/${group.id}/messages`, 'POST', { body: 'Chat no permitido' })).status, 404);

  // El invitado al chat participa en la conversación asignada, pero NO accede a cuidados ni bitácora de la mascota.
  assert.equal((await participant(`/conversations/${group.id}`)).status, 200);
  assert.equal((await participant(`/conversations/${group.id}/messages`, 'POST', { body: 'Puedo ayudar en el sector.' })).status, 201);
  assert.equal((await participant(`/pets/${pet.id}/care`)).status, 404);
  assert.equal((await participant(`/pets/${pet.id}/timeline`)).status, 404);
  assert.equal((await participant('/family/pets')).data.length, 0);

  // Editor y cuidador vigente registran cuidados, recordatorios, bitácora y chat.
  for (const collaborator of [editor, caregiver]) {
    assert.equal((await collaborator(`/pets/${pet.id}/care`, 'POST', { title: `Cuidado de ${collaborator.user.name}` })).status, 201);
    assert.equal((await collaborator(`/pets/${pet.id}/care/reminders`, 'POST', { title: 'Comida', kind: 'Cuidado diario', date: '2026-12-21' })).status, 201);
    assert.equal((await collaborator(`/pets/${pet.id}/timeline`, 'POST', { note: `Bitácora de ${collaborator.user.name}` })).status, 201);
    assert.equal((await collaborator(`/conversations/${group.id}/messages`, 'POST', { body: `Mensaje de ${collaborator.user.name}` })).status, 201);
  }
});

test('recorrido completo, persistencia al reiniciar SQLite, cierre de caso y revocación inmediata', async t => {
  const f = await fixture(t, true);
  const owner = await f.register('journey-owner@example.test', 'Ana Propietaria');
  const editor = await f.register('journey-editor@example.test', 'Carlos Familiar');
  const caregiver = await f.register('journey-caregiver@example.test', 'Lucía Cuidadora');
  const finderUser = await f.register('journey-finder@example.test', 'Marco Vecino');
  const visitor = f.client();

  // 1. Alta de mascota, aviso de pérdida y publicación comunitaria.
  const pet = (await owner('/pets', 'POST', basePet)).data;
  assert.equal((await owner(`/pets/${pet.id}/lost-notice`, 'PATCH', {
    status: 'lost',
    lostDate: '2026-12-10',
    neighborhood: 'Los Rosales',
    lastSeen: 'Cerca de la Av. Jacinto Cortéz',
    publishCommunity: true,
  })).status, 200);

  // 2. Visitante y persona que encuentra envían avistamiento con coordenadas.
  const communityBefore = (await visitor('/community')).data;
  assert.equal(communityBefore.some(item => item.publicToken === pet.publicToken), true);
  assert.equal((await visitor(`/public/pets/${pet.publicToken}`)).status, 200);
  assert.equal((await visitor(`/public/pets/${pet.publicToken}/reports`, 'POST', {
    name: 'Marco',
    location: 'Parque de Los Rosales',
    note: 'Está cerca de la tienda de la esquina.',
    coordinates: { latitude: -0.2491, longitude: -79.1682 },
  })).status, 201);

  // 3. Dueño revisa avistamiento, crea grupo y comparte con familiar y cuidador temporal.
  const sighting = (await owner('/dashboard')).data.reports[0];
  assert.equal((await owner(`/reports/${sighting.id}/review`, 'PATCH', { status: 'reviewing' })).status, 200);
  const editorAccess = (await owner(`/pets/${pet.id}/members`, 'POST', { email: editor.email, role: 'editor' })).data;
  const caregiverAccess = (await owner(`/pets/${pet.id}/members`, 'POST', { email: caregiver.email, role: 'caregiver', expiresAt: futureIso(2) })).data;
  const group = (await owner('/conversations', 'POST', { petId: pet.id, title: 'Reencuentro de Toby' })).data;

  await editor(`/pets/${pet.id}/care`, 'POST', { title: 'Agua y descanso', note: 'Registrado por familiar.' });
  const reminder = (await caregiver(`/pets/${pet.id}/care/reminders`, 'POST', { title: 'Revisar placa', kind: 'Cuidado diario', date: '2026-12-22' })).data;
  await caregiver(`/pets/${pet.id}/care/reminders/${reminder.id}`, 'PATCH', { done: true });
  await editor(`/conversations/${group.id}/messages`, 'POST', { body: 'Voy saliendo hacia Los Rosales.' });

  // 4. Reporte de mascota encontrada sin QR y coordinación privada.
  const foundReport = (await finderUser('/found-reports', 'POST', {
    species: 'Perro',
    description: 'Perro mediano color canela sin placa visible.',
    sector: 'Los Rosales',
    reference: 'Junto al parque central del sector',
    foundDate: '2026-12-10',
    publishCommunity: true,
  })).data;
  const foundChat = (await owner('/conversations', 'POST', { foundReportId: foundReport.id, title: 'Posible coincidencia con Toby' })).data;
  assert.equal((await owner(`/conversations/${foundChat.id}/messages`, 'POST', { body: '¿Tiene una mancha blanca en la pata?' })).status, 201);

  // 5. Reinicio de SQLite: todo debe persistir intacto.
  await f.stop();
  await f.start();

  const restoredOwnerDash = (await owner('/dashboard')).data;
  assert.equal(restoredOwnerDash.pets[0].status, 'lost');
  assert.equal(restoredOwnerDash.pets[0].lostDate, '2026-12-10');
  assert.deepEqual(restoredOwnerDash.reports[0].coordinates, { latitude: -0.2491, longitude: -79.1682 });
  assert.equal(restoredOwnerDash.reports[0].seen, true);
  assert.equal((await editor(`/pets/${pet.id}/care`)).data.history.length, 3);
  assert.equal((await editor(`/pets/${pet.id}/care`)).data.reminders[0].done, true);
  assert.equal((await caregiver(`/conversations/${group.id}`)).data.messages.length, 1);
  assert.equal((await finderUser(`/conversations/${foundChat.id}`)).data.messages.length, 1);

  // 6. Cierre del caso (vuelve a casa) y rotación de QR.
  const closedCase = await owner(`/pets/${pet.id}/lost-notice`, 'PATCH', { status: 'home' });
  assert.equal(closedCase.status, 200);
  assert.equal(closedCase.data.status, 'home');
  assert.equal(closedCase.data.publishCommunity, false);
  assert.equal(closedCase.data.lostDate, '');
  assert.equal(closedCase.data.publicToken, pet.publicToken);
  assert.equal((await visitor('/community')).data.some(item => item.publicToken === pet.publicToken), false);
  assert.equal((await visitor(`/public/pets/${pet.publicToken}`)).status, 200);

  const rotated = await owner(`/pets/${pet.id}/rotate-token`, 'POST');
  assert.equal(rotated.status, 200);
  assert.equal((await visitor(`/public/pets/${pet.publicToken}`)).status, 404);
  assert.equal((await visitor(`/public/pets/${rotated.data.publicToken}`)).status, 200);

  // Cierre del reporte sin QR: desaparece de la lista pública y bloquea nuevas conversaciones externas.
  assert.equal((await finderUser(`/found-reports/${foundReport.id}`, 'PATCH', { status: 'resolved' })).status, 200);
  assert.equal((await visitor('/found-reports')).data.some(item => item.id === foundReport.id), false);
  assert.equal((await editor('/conversations', 'POST', { foundReportId: foundReport.id, title: 'Tarde' })).status, 404);

  // 7. Revocación inmediata de familiar y vencimiento de cuidador temporal (incluyendo canal SSE abierto).
  const editorStream = await editor.stream(`/conversations/${group.id}/events`);
  assert.equal((await editorStream.next()).event, 'ready');
  const caregiverStream = await caregiver.stream(`/conversations/${group.id}/events`);
  assert.equal((await caregiverStream.next()).event, 'ready');

  assert.equal((await owner(`/pets/${pet.id}/members/${editorAccess.id}`, 'DELETE')).status, 200);
  assert.equal((await editorStream.next()).event, 'access-revoked');
  assert.equal((await editor('/family/pets')).data.length, 0);
  assert.equal((await editor(`/pets/${pet.id}/care`)).status, 404);
  assert.equal((await editor(`/pets/${pet.id}/timeline`)).status, 404);
  assert.equal((await editor(`/conversations/${group.id}`)).status, 404);

  f.db().prepare('UPDATE family_members SET expires_at=? WHERE id=?').run('2020-01-01T00:00:00.000Z', caregiverAccess.id);
  assert.equal((await caregiverStream.next()).event, 'access-revoked');
  assert.equal((await caregiver('/family/pets')).data.length, 0);
  assert.equal((await caregiver(`/pets/${pet.id}/care`)).status, 404);
  assert.equal((await caregiver(`/conversations/${group.id}`)).status, 404);

  // 8. Segundo reinicio de SQLite: revocaciones, cierres y nuevo token QR persisten.
  await f.stop();
  await f.start();

  assert.equal((await editor(`/pets/${pet.id}/care`)).status, 404);
  assert.equal((await caregiver(`/pets/${pet.id}/care`)).status, 404);
  assert.equal((await visitor(`/public/pets/${pet.publicToken}`)).status, 404);
  assert.equal((await visitor(`/public/pets/${rotated.data.publicToken}`)).status, 200);
  const timeline = (await owner(`/pets/${pet.id}/timeline`)).data;
  assert.equal(timeline.events.some(event => event.kind === 'home'), true);
});

test('validación de coordenadas inválidas, origen cruzado y contenido textual sin interpretación HTML', async t => {
  const f = await fixture(t);
  const owner = await f.register('edge-owner@example.test', 'Dueño');
  const editor = await f.register('edge-editor@example.test', 'Editor');
  const finder = f.client();

  const pet = (await owner('/pets', 'POST', basePet)).data;
  await owner(`/pets/${pet.id}/members`, 'POST', { email: editor.email, role: 'editor' });
  const group = (await owner('/conversations', 'POST', { petId: pet.id, title: 'Grupo' })).data;

  const literalScript = '<script>alert("xss")</script> referencia';
  assert.equal((await finder(`/public/pets/${pet.publicToken}/reports`, 'POST', {
    location: 'Sector 17 de Diciembre',
    note: literalScript,
  })).status, 201);

  // Límite de 6 envíos de avistamiento por IP; probamos 4 formatos inválidos dentro del cupo.
  for (const badCoords of [
    { latitude: 91, longitude: -79.17 },
    { latitude: -91, longitude: -79.17 },
    { latitude: -0.25, longitude: 181 },
    { latitude: '-0.25', longitude: -79.17 },
  ]) {
    const res = await finder(`/public/pets/${pet.publicToken}/reports`, 'POST', {
      location: 'Av. Quito',
      note: 'Prueba de validación',
      coordinates: badCoords,
    });
    assert.equal(res.status, 400);
  }

  assert.equal((await owner(`/pets/${pet.id}/lost-notice`, 'PATCH', { status: 'home' }, { Origin: 'https://malicioso.example.test' })).status, 403);

  assert.equal((await editor(`/pets/${pet.id}/care`, 'POST', { title: 'Control', note: literalScript })).status, 201);
  assert.equal((await editor(`/conversations/${group.id}/messages`, 'POST', { body: literalScript })).status, 201);

  assert.equal((await owner('/dashboard')).data.reports[0].note, literalScript);
  assert.equal((await editor(`/pets/${pet.id}/care`)).data.history[0].note, literalScript);
  assert.equal((await owner(`/conversations/${group.id}`)).data.messages[0].body, literalScript);
});

test('consultas sin resultados y recuperación de mensajes tras desconexión SSE', async t => {
  const f = await fixture(t);
  const owner = await f.register('reconnect-owner@example.test', 'Dueño');
  const editor = await f.register('reconnect-editor@example.test', 'Editor');
  const visitor = f.client();

  // Consultas sin coincidencias en directorio, comunidad y encontrados sin QR.
  const emptyDir = await visitor('/directory?sector=SectorInexistente&q=inexistente');
  assert.equal(emptyDir.status, 200);
  assert.deepEqual(emptyDir.data.items, []);
  assert.ok(emptyDir.data.sectors.includes('Santa Martha'));

  const emptyFound = await visitor('/found-reports?sector=SectorInexistente&species=Gato');
  assert.equal(emptyFound.status, 200);
  assert.deepEqual(emptyFound.data, []);

  const pet = (await owner('/pets', 'POST', basePet)).data;
  await owner(`/pets/${pet.id}/members`, 'POST', { email: editor.email, role: 'editor' });
  const group = (await owner('/conversations', 'POST', { petId: pet.id, title: 'Reconexión SSE' })).data;

  // Simular interrupción de SSE: el editor se desconecta, el dueño envía un mensaje y el editor reconecta.
  const firstStream = await editor.stream(`/conversations/${group.id}/events`);
  assert.equal((await firstStream.next()).event, 'ready');
  firstStream.abort();

  const missed = await owner(`/conversations/${group.id}/messages`, 'POST', {
    body: 'Mensaje enviado durante la desconexión.',
  });
  assert.equal(missed.status, 201);

  const reconnectedStream = await editor.stream(`/conversations/${group.id}/events`);
  assert.equal((await reconnectedStream.next()).event, 'ready');
  const syncedDetail = await editor(`/conversations/${group.id}`);
  assert.equal(syncedDetail.status, 200);
  assert.equal(syncedDetail.data.messages.some(m => m.id === missed.data.id), true);

  const liveAfterReconnect = await owner(`/conversations/${group.id}/messages`, 'POST', {
    body: 'Mensaje tras reconectar SSE.',
  });
  assert.equal(liveAfterReconnect.status, 201);
  const pushed = await reconnectedStream.next();
  assert.equal(pushed.event, 'message');
  assert.equal(pushed.data.id, liveAfterReconnect.data.id);
});
