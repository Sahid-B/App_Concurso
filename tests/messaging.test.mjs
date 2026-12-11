import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../server/app.mjs';
import { testFetch as fetch } from './http-client.mjs';

const password = 'Mensajeria-prueba-2026';
const input = { name: 'Luna', species: 'Perro', sex: 'Hembra', photo: '/images/luna.jpg', privateNotes: 'SOLO-PRIVADO', microchip: 'NO-PUBLICAR' };

async function fixture(t, databasePath = ':memory:') {
  let runtime; let server; let base;
  const aborters = [];
  async function start() {
    runtime = createApp({ databasePath, seed: false });
    server = runtime.app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    base = `http://127.0.0.1:${server.address().port}/api`;
  }
  async function stop() {
    for (const controller of aborters.splice(0)) controller.abort();
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); server = undefined; }
    if (runtime) { runtime.close(); runtime = undefined; }
  }
  await start(); t.after(stop);
  function client() {
    let cookie = '';
    const request = async (path, method = 'GET', body) => {
      const response = await fetch(base + path, {
        method,
        headers: { ...(cookie ? {cookie} : {}), ...(body === undefined ? {} : {'Content-Type': 'application/json'}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const nextCookie = response.headers.get('set-cookie');
      if (nextCookie) cookie = nextCookie.split(';')[0];
      return {status: response.status, data: await response.json()};
    };
    request.stream = async path => {
      const controller = new AbortController(); aborters.push(controller);
      const response = await fetch(base + path, { headers: cookie ? { cookie } : {}, signal: controller.signal });
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
      return { status: response.status, abort: () => controller.abort(), async next() {
        let timeout;
        try {
          return await Promise.race([(async () => {
            while (true) {
              const split = buffer.indexOf('\n\n');
              if (split !== -1) {
                const frame = buffer.slice(0, split); buffer = buffer.slice(split + 2);
                const event = frame.match(/^event: (.+)$/m)?.[1]; const data = frame.match(/^data: (.+)$/m)?.[1];
                if (event && data) return { event, data: JSON.parse(data) };
              } else {
                const chunk = await reader.read();
                if (chunk.done) return { event: 'closed', data: {} };
                buffer += decoder.decode(chunk.value, { stream: true });
              }
            }
          })(), new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('No llegó el evento SSE esperado.')), 7_000); })]);
        } finally { clearTimeout(timeout); }
      } };
    };
    return request;
  }
  async function register(email, name = 'Familia de prueba') {
    const request = client(); const result = await request('/register', 'POST', { name, email, password });
    assert.equal(result.status, 201); request.user = result.data; return request;
  }
  return { client, register, start, stop, get db() { return runtime.db; } };
}

async function conversation(owner, title = 'Reencuentro de Luna') {
  const created = await owner('/pets', 'POST', input); assert.equal(created.status, 201);
  const result = await owner('/conversations', 'POST', { petId: created.data.id, title }); assert.equal(result.status, 201);
  return { pet: created.data, group: result.data };
}

test('la presencia voluntaria permite un chat privado único, en vivo y sin acceso para terceros', async t => {
  const f = await fixture(t);
  const ana = await f.register('direct-ana@example.test', 'Ana');
  const beto = await f.register('direct-beto@example.test', 'Beto');
  const other = await f.register('direct-other@example.test', 'Cora');
  const anonymous = f.client();
  assert.equal((await anonymous('/chat-presence')).status, 401);
  assert.deepEqual((await ana('/chat-presence')).data, []);
  assert.equal((await beto('/chat-presence', 'PUT', {visible: true})).status, 200);
  assert.deepEqual((await ana('/chat-presence')).data, [{id: beto.user.id, name: 'Beto'}]);
  assert.equal((await ana('/conversations/direct', 'POST', {userId: beto.user.id})).status, 409);
  assert.equal((await ana('/chat-presence', 'PUT', {visible: true})).status, 200);
  assert.deepEqual((await beto('/chat-presence')).data, [{id: ana.user.id, name: 'Ana'}]);
  const created = await ana('/conversations/direct', 'POST', {userId: beto.user.id});
  assert.equal(created.status, 201);
  assert.equal(created.data.direct, true);
  assert.equal(created.data.title, 'Beto');
  const id = created.data.id;
  const reverse = await beto('/conversations/direct', 'POST', {userId: ana.user.id});
  assert.equal(reverse.status, 200);
  assert.equal(reverse.data.id, id);
  assert.equal((await beto('/conversations')).data[0].title, 'Ana');
  assert.equal((await other(`/conversations/${id}`)).status, 404);
  assert.equal((await ana(`/conversations/${id}/participants`, 'POST', {email: other.user.email})).status, 404);
  assert.equal((await ana(`/conversations/${id}/participants/${beto.user.id}`, 'DELETE')).status, 404);
  const stream = await beto.stream(`/conversations/${id}/events`);
  assert.equal((await stream.next()).event, 'ready');
  const message = await ana(`/conversations/${id}/messages`, 'POST', {body: 'Hola, ¿puedes ayudar con la búsqueda?'});
  assert.equal(message.status, 201);
  assert.equal((await stream.next()).data.id, message.data.id);
  await beto('/chat-presence', 'PUT', {visible: false});
  assert.deepEqual((await ana('/chat-presence')).data, []);
  assert.equal((await beto(`/conversations/${id}`)).data.messages[0].id, message.data.id);
  await beto('/chat-presence', 'PUT', {visible: true});
  await beto('/blocks', 'POST', {userId: ana.user.id});
  assert.equal((await stream.next()).event, 'access-revoked');
  assert.deepEqual((await ana('/chat-presence')).data, []);
  assert.deepEqual((await beto('/chat-presence')).data, []);
  assert.equal((await ana('/conversations/direct', 'POST', {userId: beto.user.id})).status, 404);
  assert.equal((await ana(`/conversations/${id}/messages`, 'POST', {body: 'Mensaje tras bloqueo'})).status, 404);
  await beto('/logout', 'POST');
  assert.deepEqual((await other('/chat-presence')).data, [{id: ana.user.id, name: 'Ana'}]);
  f.db.prepare('UPDATE chat_presence SET last_seen=?').run(Date.now() - 61_000);
  assert.deepEqual((await other('/chat-presence')).data, []);
});

test('solo el dueño crea grupos e invita y los mensajes privados no se filtran entre grupos o cuentas', async t => {
  const f = await fixture(t); const owner = await f.register('chat-owner@example.test', 'Ana');
  const member = await f.register('chat-member@example.test', 'Beto'); const other = await f.register('chat-other@example.test');
  const { pet, group } = await conversation(owner);
  assert.equal((await other('/conversations', 'POST', { petId: pet.id, title: 'Grupo ajeno' })).status, 404);
  assert.equal((await f.client()('/conversations')).status, 401);
  assert.equal((await other(`/conversations/${group.id}`)).status, 404);
  assert.equal((await member(`/conversations/${group.id}/participants`, 'POST', { email: 'chat-other@example.test' })).status, 404);
  assert.equal((await owner(`/conversations/${group.id}/participants`, 'POST', { email: 'chat-member@example.test' })).status, 201);
  const sent = await member(`/conversations/${group.id}/messages`, 'POST', { body: 'La encontré junto al parque.' });
  assert.equal(sent.status, 201); assert.equal(sent.data.senderName, 'Beto');
  assert.equal((await member(`/conversations/${group.id}/messages`, 'POST', { body: '   ' })).status, 400);
  const detail = (await owner(`/conversations/${group.id}`)).data;
  assert.equal(detail.messages.length, 1); assert.equal(detail.participants.length, 2);
  assert.equal(detail.messages[0].body, sent.data.body);
  assert.equal(JSON.stringify(detail).includes('chat-member@example.test'), false);
  assert.equal(JSON.stringify(detail).includes(input.privateNotes), false);
  assert.equal((await other('/conversations')).data.length, 0);
  const second = await conversation(other, 'Otro caso');
  assert.equal((await owner(`/conversations/${second.group.id}/messages`, 'POST', { body: 'Intrusión' })).status, 404);
  assert.equal((await other(`/conversations/${second.group.id}`)).data.messages.length, 0);
});

test('SSE entrega mensajes del grupo correcto y revoca inmediatamente a un participante eliminado', async t => {
  const f = await fixture(t); const owner = await f.register('sse-owner@example.test'); const member = await f.register('sse-member@example.test');
  const { group } = await conversation(owner);
  await owner(`/conversations/${group.id}/participants`, 'POST', { email: 'sse-member@example.test' });
  const stream = await member.stream(`/conversations/${group.id}/events`); assert.equal(stream.status, 200);
  assert.equal((await stream.next()).event, 'ready');
  const second = await conversation(owner, 'Otro grupo de la familia');
  await owner(`/conversations/${second.group.id}/messages`, 'POST', { body: 'NO debe llegar al primer grupo' });
  const sent = await owner(`/conversations/${group.id}/messages`, 'POST', { body: 'Mensaje correcto en tiempo real' });
  const delivered = await stream.next(); assert.equal(delivered.event, 'message'); assert.equal(delivered.data.id, sent.data.id);
  assert.equal((await owner(`/conversations/${group.id}/participants/${member.user.id}`, 'DELETE')).status, 200);
  assert.equal((await stream.next()).event, 'access-revoked');
  assert.equal((await member(`/conversations/${group.id}`)).status, 404);
  assert.equal((await member(`/conversations/${group.id}/messages`, 'POST', { body: 'Ya sin acceso' })).status, 404);
  assert.equal((await owner(`/conversations/${group.id}`)).data.messages.length, 1);
});

test('bloquear corta SSE y acceso bidireccional; el reporte queda pendiente y privado, y desbloquear restaura el grupo', async t => {
  const f = await fixture(t); const owner = await f.register('block-owner@example.test'); const member = await f.register('block-member@example.test'); const other = await f.register('block-other@example.test');
  const { group } = await conversation(owner);
  await owner(`/conversations/${group.id}/participants`, 'POST', { email: 'block-member@example.test' });
  const stream = await member.stream(`/conversations/${group.id}/events`); await stream.next();
  assert.equal((await member('/blocks', 'POST', { userId: owner.user.id })).status, 201);
  assert.equal((await stream.next()).event, 'access-revoked');
  for (const user of [owner, member]) {
    assert.equal((await user(`/conversations/${group.id}`)).status, 404);
    assert.equal((await user(`/conversations/${group.id}/messages`, 'POST', { body: 'Mensaje bloqueado' })).status, 404);
  }
  assert.equal((await owner(`/conversations/${group.id}/participants`, 'POST', { email: 'block-member@example.test' })).status, 409);
  const blocks = (await member('/blocks')).data; assert.equal(blocks.length, 1); assert.equal(blocks[0].userId, owner.user.id);
  assert.equal((await owner('/blocks')).data.length, 0);
  const report = await member(`/conversations/${group.id}/report`, 'POST', { reason: 'Contenido inapropiado en este grupo.' });
  assert.equal(report.status, 201); assert.equal(report.data.status, 'pending');
  assert.equal(f.db.prepare('SELECT reason FROM conversation_reports WHERE id=?').get(report.data.id).reason, 'Contenido inapropiado en este grupo.');
  assert.equal((await other(`/conversations/${group.id}/report`, 'POST', { reason: 'No pertenezco al grupo' })).status, 404);
  assert.equal((await member(`/blocks/${owner.user.id}`, 'DELETE')).status, 200);
  assert.equal((await member(`/conversations/${group.id}`)).status, 200);
});

test('un canal abierto deja de recibir al expirar su sesión en el servidor', async t => {
  const f = await fixture(t); const owner = await f.register('expiry-owner@example.test');
  const { group } = await conversation(owner); const stream = await owner.stream(`/conversations/${group.id}/events`); await stream.next();
  f.db.prepare('UPDATE sessions SET expires_at=0 WHERE user_id=?').run(owner.user.id);
  assert.equal((await stream.next()).event, 'access-revoked');
  assert.equal((await owner(`/conversations/${group.id}`)).status, 401);
});

test('revisiones y bitácora son privadas, conservan el historial de cambios y rechazan estados inválidos', async t => {
  const f = await fixture(t); const owner = await f.register('case-owner@example.test'); const other = await f.register('case-other@example.test');
  const { pet } = await conversation(owner); const finder = f.client();
  assert.equal((await finder(`/public/pets/${pet.publicToken}/reports`, 'POST', { location: 'Parque de prueba', note: 'La mascota pasó cerca de aquí.' })).status, 201);
  const reportId = (await owner('/dashboard')).data.reports[0].id;
  assert.equal((await other(`/reports/${reportId}/review`, 'PATCH', { status: 'confirmed' })).status, 404);
  assert.equal((await owner(`/reports/${reportId}/review`, 'PATCH', { status: 'unknown' })).status, 400);
  for (const status of ['reviewing', 'confirmed', 'dismissed', 'new']) {
    const result = await owner(`/reports/${reportId}/review`, 'PATCH', { status }); assert.equal(result.status, 200); assert.equal(result.data.status, status);
  }
  assert.equal((await owner('/dashboard')).data.reports[0].seen, false);
  assert.equal((await owner(`/pets/${pet.id}/timeline`, 'POST', { note: 'Visitaremos el parque por la tarde.' })).status, 201);
  assert.equal((await other(`/pets/${pet.id}/timeline`)).status, 404);
  assert.equal((await finder(`/pets/${pet.id}/timeline`)).status, 401);
  const timeline = (await owner(`/pets/${pet.id}/timeline`)).data;
  assert.equal(timeline.reviews[0].status, 'new');
  assert.equal(timeline.events.filter(event => event.kind === 'sighting-reviewed').length, 4);
  assert.equal(timeline.events.some(event => event.note === 'Visitaremos el parque por la tarde.'), true);
  assert.equal(JSON.stringify((await finder(`/public/pets/${pet.publicToken}`)).data).includes('Visitaremos'), false);
});

test('conversaciones, mensajes, participantes, bloqueos y bitácora persisten al reiniciar SQLite', async t => {
  const tempRoot = resolve(tmpdir()); const directory = mkdtempSync(join(tempRoot, 'huella-messaging-'));
  const f = await fixture(t, join(directory, 'messaging.sqlite'));
  t.after(async () => { await f.stop(); const target = resolve(directory); assert.equal(dirname(target), tempRoot); assert.ok(basename(target).startsWith('huella-messaging-')); rmSync(target, { recursive: true, force: true }); });
  const owner = await f.register('persist-chat-owner@example.test'); const member = await f.register('persist-chat-member@example.test'); const other = await f.register('persist-chat-other@example.test');
  const { pet, group } = await conversation(owner);
  await owner(`/conversations/${group.id}/participants`, 'POST', { email: 'persist-chat-member@example.test' });
  await member(`/conversations/${group.id}/messages`, 'POST', { body: 'Mensaje que debe permanecer.' });
  await member('/blocks', 'POST', { userId: other.user.id });
  await owner(`/pets/${pet.id}/timeline`, 'POST', { note: 'Nota persistente del caso.' });
  await f.stop();
  // Simula una instalación de la primera versión del módulo con pet_id obligatorio.
  const previous = new DatabaseSync(join(directory, 'messaging.sqlite'));
  previous.exec(`PRAGMA foreign_keys=OFF;
    CREATE TABLE conversations_previous (id TEXT PRIMARY KEY,pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,created_at TEXT NOT NULL);
    INSERT INTO conversations_previous SELECT id,pet_id,owner_id,title,created_at FROM conversations;
    DROP TABLE conversations; ALTER TABLE conversations_previous RENAME TO conversations;`);
  previous.close();
  await f.start();
  assert.deepEqual(f.db.prepare('PRAGMA foreign_key_check').all(), []);
  const detail = await member(`/conversations/${group.id}`); assert.equal(detail.status, 200);
  assert.equal(detail.data.messages[0].body, 'Mensaje que debe permanecer.');
  assert.equal(detail.data.participants.some(item => item.id === member.user.id), true);
  assert.equal((await member('/blocks')).data[0].userId, other.user.id);
  assert.equal((await owner(`/pets/${pet.id}/timeline`)).data.events.some(item => item.note === 'Nota persistente del caso.'), true);
});

test('el cuidador entra por el permiso familiar vigente y pierde chat y SSE al vencer, sin participación permanente', async t => {
  const f = await fixture(t); const owner = await f.register('family-chat-owner@example.test'); const caregiver = await f.register('family-chat-caregiver@example.test');
  const { pet, group } = await conversation(owner);
  const granted = await owner(`/pets/${pet.id}/members`, 'POST', { email: 'family-chat-caregiver@example.test', role: 'caregiver', expiresAt: new Date(Date.now() + 3_600_000).toISOString() });
  assert.equal(granted.status, 201);
  assert.equal((await caregiver(`/conversations/${group.id}`)).status, 200);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS total FROM conversation_participants WHERE conversation_id=?').get(group.id).total, 0);
  const stream = await caregiver.stream(`/conversations/${group.id}/events`); await stream.next();
  f.db.prepare('UPDATE family_members SET expires_at=? WHERE pet_id=? AND user_id=?').run('2020-01-01T00:00:00.000Z', pet.id, caregiver.user.id);
  assert.equal((await stream.next()).event, 'access-revoked');
  assert.equal((await caregiver(`/conversations/${group.id}`)).status, 404);
  assert.equal((await caregiver(`/conversations/${group.id}/messages`, 'POST', { body: 'Acceso vencido' })).status, 404);
  assert.equal((await caregiver(`/pets/${pet.id}/timeline`)).status, 404);
});

test('un encontrado sin QR permite coordinar en privado solo con consentimiento y sin entregar correos públicos', async t => {
  const f = await fixture(t); const finder = await f.register('found-finder@example.test', 'Persona que encontró'); const family = await f.register('found-family@example.test', 'Familia que busca'); const other = await f.register('found-other@example.test');
  const input = { species: 'Perro', description: 'Perro de color dorado encontrado.', sector: 'Los Rosales', reference: 'Parque del barrio', foundDate: '2020-01-10', publishCommunity: false };
  const found = await finder('/found-reports', 'POST', input); assert.equal(found.status, 201);
  const create = { foundReportId: found.data.id, title: 'Consulta por mascota encontrada' };
  assert.equal((await family('/conversations', 'POST', create)).status, 404);
  await finder(`/found-reports/${found.data.id}`, 'PATCH', { status: 'open', publishCommunity: true });
  const published = (await f.client()('/found-reports')).data;
  assert.equal(published.length, 1); assert.equal('authorId' in published[0], false);
  assert.equal(JSON.stringify(published).includes('found-finder@example.test'), false);
  const started = await family('/conversations', 'POST', create); assert.equal(started.status, 201);
  const group = started.data; assert.equal(group.petId, null); assert.equal(group.foundReportId, found.data.id);
  const reused = await family('/conversations', 'POST', create); assert.equal(reused.status, 200); assert.equal(reused.data.id, group.id);
  assert.equal((await family(`/conversations/${group.id}/messages`, 'POST', { body: 'Creo que es mi mascota, ¿podemos comparar detalles?' })).status, 201);
  assert.equal((await finder(`/conversations/${group.id}`)).data.messages.length, 1);
  assert.equal((await other(`/conversations/${group.id}`)).status, 404);
  assert.equal((await family(`/conversations/${group.id}/participants`, 'POST', { email: 'found-other@example.test' })).status, 404);
  await finder(`/found-reports/${found.data.id}`, 'PATCH', { status: 'resolved' });
  assert.equal((await other('/conversations', 'POST', create)).status, 404);
  assert.equal((await family(`/conversations/${group.id}`)).status, 200, 'Los participantes conservan su coordinación privada tras resolver el aviso.');
});
