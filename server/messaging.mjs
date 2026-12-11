import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const text = (min, max, message) => z.string().trim().min(min, message).max(max);
const reviewSchema = z.object({ status: z.enum(['new', 'reviewing', 'confirmed', 'dismissed']) });
const PRESENCE_WINDOW_MS = 60_000;

// Todo acceso se comprueba contra SQLite y la sesión actual, también con SSE abierto.
export function installMessaging({ app, db, auth, limit, getUser, sessionId, ownedPet, now = () => new Date().toISOString(), accessPet }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY, pet_id TEXT REFERENCES pets(id) ON DELETE CASCADE,
      found_report_id TEXT REFERENCES found_reports(id) ON DELETE CASCADE,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS conversation_participants (
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL, PRIMARY KEY(conversation_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS user_blocks (
      blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL, PRIMARY KEY(blocker_id,blocked_id)
    );
    CREATE TABLE IF NOT EXISTS conversation_reports (
      id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sighting_reviews (
      report_id TEXT PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
      status TEXT NOT NULL, reviewer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS case_events (
      id TEXT PRIMARY KEY, pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      kind TEXT NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS conversations_pet ON conversations(pet_id);
    CREATE INDEX IF NOT EXISTS messages_conversation ON messages(conversation_id,created_at,id);
    CREATE INDEX IF NOT EXISTS case_events_pet ON case_events(pet_id,created_at,id);
  `);
  // Compatibilidad con la primera versión de este módulo creada durante desarrollo.
  const columns = db.prepare('PRAGMA table_info(conversations)').all();
  if (!columns.some(column => column.name === 'found_report_id') || columns.find(column => column.name === 'pet_id')?.notnull) {
    db.exec('PRAGMA foreign_keys=OFF; BEGIN IMMEDIATE;');
    try {
      db.exec(`CREATE TABLE conversations_migrating (
        id TEXT PRIMARY KEY, pet_id TEXT REFERENCES pets(id) ON DELETE CASCADE,
        found_report_id TEXT REFERENCES found_reports(id) ON DELETE CASCADE,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL, created_at TEXT NOT NULL
      );`);
      db.exec(`INSERT INTO conversations_migrating SELECT id,pet_id,${columns.some(column => column.name === 'found_report_id') ? 'found_report_id' : 'NULL'},owner_id,title,created_at FROM conversations;
        DROP TABLE conversations; ALTER TABLE conversations_migrating RENAME TO conversations;
        CREATE INDEX conversations_pet ON conversations(pet_id); COMMIT;`);
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    finally { db.exec('PRAGMA foreign_keys=ON'); }
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS chat_presence (
      session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
      last_seen INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS chat_presence_last_seen ON chat_presence(last_seen);
    CREATE TABLE IF NOT EXISTS direct_conversations (
      conversation_id TEXT PRIMARY KEY REFERENCES conversations(id) ON DELETE CASCADE,
      first_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      second_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(first_user_id, second_user_id)
    );
  `);
  const streams = new Set();
  const isDirect = row => row.pet_id === null && row.found_report_id === null;
  function conversation(row, userId) {
    const direct = isDirect(row);
    const peer = direct && db.prepare(`SELECT u.name FROM direct_conversations d
      JOIN users u ON u.id=CASE WHEN d.first_user_id=? THEN d.second_user_id ELSE d.first_user_id END
      WHERE d.conversation_id=?`).get(userId, row.id);
    return { id: row.id, petId: row.pet_id, foundReportId: row.found_report_id ?? null, ownerId: row.owner_id, title: peer?.name ?? row.title, createdAt: row.created_at, direct };
  }
  const message = row => ({ id: row.id, conversationId: row.conversation_id, senderId: row.sender_id, senderName: row.sender_name, body: row.body, createdAt: row.created_at });
  const findConversation = id => db.prepare('SELECT * FROM conversations WHERE id=?').get(id);
  const blocked = (a, b) => Boolean(db.prepare('SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)').get(a, b, b, a));
  const explicitParticipants = id => db.prepare('SELECT user_id FROM conversation_participants WHERE conversation_id=?').all(id).map(row => row.user_id);
  function permitted(row, userId) {
    if (!row) return false;
    const members = explicitParticipants(row.id);
    const membership = row.owner_id === userId || members.includes(userId) || Boolean(row.pet_id && accessPet?.(row.pet_id, userId, 'chat'));
    // Un bloqueo no entrega el historial ni abre un canal alternativo por un grupo.
    return membership && ![row.owner_id, ...members].some(id => id !== userId && blocked(userId, id));
  }
  function allowed(req, res) {
    const row = findConversation(req.params.id);
    if (!permitted(row, req.user.id)) { res.status(404).json({ error: 'Conversación no disponible para tu cuenta.' }); return null; }
    return row;
  }
  function managed(req, res) {
    const row = findConversation(req.params.id);
    if (!row || isDirect(row) || row.owner_id !== req.user.id || (row.pet_id && !ownedPet(row.pet_id, req.user.id))) { res.status(404).json({ error: 'Grupo no encontrado.' }); return null; }
    return row;
  }
  function endStream(stream, notify = true) {
    if (!streams.delete(stream)) return;
    if (!stream.response.destroyed && !stream.response.writableEnded) {
      if (notify) stream.response.write('event: access-revoked\ndata: {}\n\n');
      stream.response.end();
    }
  }
  function streamAllowed(stream) {
    const current = getUser(stream.request);
    return current?.id === stream.userId && permitted(findConversation(stream.conversationId), stream.userId);
  }
  function checkStreams() { for (const stream of streams) if (!streamAllowed(stream)) endStream(stream); }
  function broadcast(id, data) {
    for (const stream of streams) {
      if (stream.conversationId !== id) continue;
      if (!streamAllowed(stream)) { endStream(stream); continue; }
      if (blocked(stream.userId, data.senderId)) continue;
      stream.response.write(`event: message\ndata: ${JSON.stringify(data)}\n\n`);
    }
  }
  const heartbeat = setInterval(() => {
    checkStreams();
    for (const stream of streams) stream.response.write(': keepalive\n\n');
  }, 2_000);
  heartbeat.unref();

  function recordCaseEvent(petId, actorId, kind, note) {
    const id = randomUUID(); const createdAt = now();
    db.prepare('INSERT INTO case_events VALUES(?,?,?,?,?,?)').run(id, petId, actorId || null, kind, note, createdAt);
    return { id, kind, note, actorName: actorId ? db.prepare('SELECT name FROM users WHERE id=?').get(actorId)?.name ?? 'Cuenta anterior' : 'Sistema', createdAt };
  }

  const onlineAt = db.prepare(`SELECT 1 FROM chat_presence p JOIN sessions s ON s.id=p.session_id
    WHERE s.user_id=? AND p.last_seen>? AND s.expires_at>? LIMIT 1`);
  app.put('/api/chat-presence', auth, limit('chat-presence', 180), (req, res) => {
    if (req.user.demo) return res.status(403).json({ error: 'Inicia sesión con una cuenta propia para aparecer en línea.' });
    const { visible } = z.object({ visible: z.boolean() }).parse(req.body);
    const time = Date.now();
    if (visible) {
      db.prepare('DELETE FROM chat_presence WHERE last_seen<=?').run(time - PRESENCE_WINDOW_MS);
      db.prepare(`INSERT INTO chat_presence VALUES(?,?)
        ON CONFLICT(session_id) DO UPDATE SET last_seen=excluded.last_seen`).run(sessionId(req), time);
    } else {
      db.prepare('DELETE FROM chat_presence WHERE session_id=?').run(sessionId(req));
    }
    res.json({ visible });
  });
  app.get('/api/chat-presence', auth, (req, res) => {
    if (req.user.demo) return res.json([]);
    const time = Date.now();
    res.json(db.prepare(`SELECT DISTINCT u.id,u.name FROM chat_presence p
      JOIN sessions s ON s.id=p.session_id JOIN users u ON u.id=s.user_id
      WHERE p.last_seen>? AND s.expires_at>? AND u.demo=0 AND u.id<>?
      AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
        (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocked_id=? AND b.blocker_id=u.id))
      ORDER BY u.name COLLATE NOCASE,u.id LIMIT 100`).all(time - PRESENCE_WINDOW_MS, time, req.user.id, req.user.id, req.user.id));
  });
  app.get('/api/conversations', auth, (req, res) => {
    const rows = db.prepare('SELECT * FROM conversations ORDER BY created_at DESC,id DESC').all();
    res.json(rows.filter(row => permitted(row, req.user.id)).map(row => conversation(row, req.user.id)));
  });
  app.post('/api/conversations/direct', auth, limit('chat-direct', 20), (req, res) => {
    const { userId } = z.object({ userId: z.string().uuid() }).parse(req.body);
    const actor = req.user.id;
    const unavailable = () => res.status(404).json({ error: 'Esta persona no está disponible para conversar.' });
    if (req.user.demo || userId === actor || blocked(actor, userId)) return unavailable();
    const pair = [actor, userId].sort();
    const existing = db.prepare(`SELECT c.* FROM direct_conversations d JOIN conversations c ON c.id=d.conversation_id
      WHERE d.first_user_id=? AND d.second_user_id=?`).get(...pair);
    if (existing) return res.json(conversation(existing, actor));
    const time = Date.now();
    if (!onlineAt.get(actor, time - PRESENCE_WINDOW_MS, time)) {
      return res.status(409).json({ error: 'Activa tu estado en línea para iniciar un chat nuevo.' });
    }
    if (!onlineAt.get(userId, time - PRESENCE_WINDOW_MS, time)) return unavailable();
    const id = randomUUID();
    const createdAt = now();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`INSERT INTO conversations(id,pet_id,found_report_id,owner_id,title,created_at)
        VALUES(?,NULL,NULL,?,'Chat directo',?)`).run(id, actor, createdAt);
      db.prepare('INSERT INTO conversation_participants VALUES(?,?,?)').run(id, userId, createdAt);
      db.prepare('INSERT INTO direct_conversations VALUES(?,?,?)').run(id, ...pair);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.status(201).json(conversation(findConversation(id), actor));
  });
  app.post('/api/conversations', auth, limit('chat-create', 20), (req, res) => {
    const data = z.object({ petId: z.string().uuid().optional(), foundReportId: z.string().uuid().optional(), title: text(2, 80, 'Escribe un nombre para este grupo.') })
      .refine(value => Boolean(value.petId) !== Boolean(value.foundReportId), 'Elige una mascota o un reporte encontrado.').parse(req.body);
    let ownerId = req.user.id;
    if (data.petId) {
      if (!ownedPet(data.petId, req.user.id)) return res.status(404).json({ error: 'Mascota no encontrada.' });
      if (db.prepare('SELECT COUNT(*) AS count FROM conversations WHERE pet_id=?').get(data.petId).count >= 5) return res.status(400).json({ error: 'Esta mascota ya tiene cinco grupos. Usa uno de los existentes.' });
    } else {
      const found = db.prepare('SELECT * FROM found_reports WHERE id=?').get(data.foundReportId);
      if (!found || (found.author_id !== req.user.id && (found.status !== 'open' || !found.publish_community)) || blocked(req.user.id, found.author_id)) return res.status(404).json({ error: 'Este reporte no está disponible para iniciar una conversación.' });
      ownerId = found.author_id;
      const existing = db.prepare(`SELECT c.* FROM conversations c WHERE c.found_report_id=? AND
        (c.owner_id=? OR EXISTS(SELECT 1 FROM conversation_participants p WHERE p.conversation_id=c.id AND p.user_id=?)) ORDER BY c.created_at LIMIT 1`).get(data.foundReportId, req.user.id, req.user.id);
      if (existing && permitted(existing, req.user.id)) return res.json(conversation(existing));
      if (db.prepare('SELECT COUNT(*) AS count FROM conversations WHERE found_report_id=?').get(data.foundReportId).count >= 20) return res.status(400).json({ error: 'Este reporte ya tiene veinte conversaciones. Revisa los grupos existentes.' });
    }
    const id = randomUUID();
    db.prepare('INSERT INTO conversations(id,pet_id,found_report_id,owner_id,title,created_at) VALUES(?,?,?,?,?,?)').run(id, data.petId ?? null, data.foundReportId ?? null, ownerId, data.title, now());
    if (req.user.id !== ownerId) db.prepare('INSERT INTO conversation_participants VALUES(?,?,?)').run(id, req.user.id, now());
    if (data.petId) recordCaseEvent(data.petId, req.user.id, 'conversation-created', `Se abrió el grupo «${data.title}».`);
    res.status(201).json(conversation(findConversation(id)));
  });
  app.get('/api/conversations/:id', auth, (req, res) => {
    const row = allowed(req, res); if (!row) return;
    const people = db.prepare(`SELECT u.id,u.name FROM users u WHERE u.id=? OR u.id IN
      (SELECT user_id FROM conversation_participants WHERE conversation_id=?) ORDER BY u.name,u.id`).all(row.owner_id, row.id);
    if (!people.some(person => person.id === req.user.id)) people.push({ id: req.user.id, name: req.user.name });
    const members = explicitParticipants(row.id);
    const participants = people.map(person => ({ ...person, role: !isDirect(row) && person.id === row.owner_id ? 'owner' : isDirect(row) || members.includes(person.id) ? 'participant' : 'family' }));
    const messages = db.prepare(`SELECT m.*,u.name AS sender_name FROM messages m JOIN users u ON u.id=m.sender_id
      WHERE conversation_id=? ORDER BY m.created_at DESC,m.rowid DESC LIMIT 200`).all(row.id).reverse().filter(item => !blocked(req.user.id, item.sender_id)).map(message);
    res.json({ conversation: conversation(row, req.user.id), participants, messages });
  });
  app.post('/api/conversations/:id/messages', auth, limit('chat-message', 60), (req, res) => {
    const row = allowed(req, res); if (!row) return;
    const { body } = z.object({ body: text(1, 2000, 'Escribe un mensaje antes de enviarlo.') }).parse(req.body);
    const id = randomUUID(); const createdAt = now();
    db.prepare('INSERT INTO messages VALUES(?,?,?,?,?)').run(id, row.id, req.user.id, body, createdAt);
    const data = { id, conversationId: row.id, senderId: req.user.id, senderName: req.user.name, body, createdAt };
    broadcast(row.id, data); res.status(201).json(data);
  });
  app.post('/api/conversations/:id/participants', auth, limit('chat-invite', 20), (req, res) => {
    const row = managed(req, res); if (!row) return;
    const { email } = z.object({ email: z.string().trim().email().max(254).transform(v => v.toLowerCase()) }).parse(req.body);
    const user = db.prepare('SELECT id,name FROM users WHERE email=?').get(email);
    if (!user || user.id === req.user.id) return res.status(400).json({ error: 'Pide a esa persona que cree su cuenta y comprueba su correo.' });
    if ([row.owner_id, ...explicitParticipants(row.id)].some(id => blocked(id, user.id))) return res.status(409).json({ error: 'Un bloqueo impide incorporar a esta persona al grupo.' });
    if (explicitParticipants(row.id).length >= 20) return res.status(400).json({ error: 'Este grupo admite hasta veinte personas invitadas.' });
    db.prepare('INSERT OR IGNORE INTO conversation_participants VALUES(?,?,?)').run(row.id, user.id, now());
    res.status(201).json({ ...user, role: 'participant' });
  });
  app.delete('/api/conversations/:id/participants/:userId', auth, (req, res) => {
    const row = managed(req, res); if (!row) return;
    db.prepare('DELETE FROM conversation_participants WHERE conversation_id=? AND user_id=?').run(row.id, req.params.userId);
    checkStreams(); res.json({ ok: true });
  });
  app.get('/api/conversations/:id/events', auth, limit('chat-events', 30), (req, res) => {
    const row = allowed(req, res); if (!row) return;
    if ([...streams].filter(stream => stream.userId === req.user.id).length >= 5) return res.status(429).json({ error: 'Ya hay cinco chats abiertos en tiempo real. Cierra una pestaña antes de abrir otra.' });
    res.status(200).set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write(`event: ready\ndata: ${JSON.stringify({ conversationId: row.id })}\n\n`);
    const stream = { request: req, response: res, conversationId: row.id, userId: req.user.id };
    streams.add(stream); res.on('close', () => streams.delete(stream));
  });
  app.get('/api/blocks', auth, (req, res) => {
    res.json(db.prepare(`SELECT b.blocked_id AS userId,u.name,b.created_at AS createdAt FROM user_blocks b
      JOIN users u ON u.id=b.blocked_id WHERE b.blocker_id=? ORDER BY b.created_at DESC`).all(req.user.id));
  });
  app.post('/api/blocks', auth, (req, res) => {
    const { userId } = z.object({ userId: z.string().uuid() }).parse(req.body);
    if (userId === req.user.id || !db.prepare('SELECT id FROM users WHERE id=?').get(userId)) return res.status(400).json({ error: 'Elige otra cuenta para bloquear.' });
    db.prepare('INSERT OR IGNORE INTO user_blocks VALUES(?,?,?)').run(req.user.id, userId, now());
    checkStreams(); res.status(201).json({ ok: true });
  });
  app.delete('/api/blocks/:userId', auth, (req, res) => {
    db.prepare('DELETE FROM user_blocks WHERE blocker_id=? AND blocked_id=?').run(req.user.id, req.params.userId);
    res.json({ ok: true });
  });
  app.post('/api/conversations/:id/report', auth, limit('chat-report', 5, 3_600_000), (req, res) => {
    const row = findConversation(req.params.id);
    // Poder reportar permanece disponible después de un bloqueo; no entrega mensajes.
    if (!row || !(row.owner_id === req.user.id || explicitParticipants(row.id).includes(req.user.id) || (row.pet_id && accessPet?.(row.pet_id, req.user.id, 'chat')))) return res.status(404).json({ error: 'Conversación no encontrada.' });
    const { reason } = z.object({ reason: text(5, 600, 'Describe el motivo del reporte con al menos cinco caracteres.') }).parse(req.body);
    const id = randomUUID(); const createdAt = now();
    db.prepare('INSERT INTO conversation_reports VALUES(?,?,?,?,?,?)').run(id, row.id, req.user.id, reason, 'pending', createdAt);
    res.status(201).json({ id, status: 'pending', createdAt, message: 'Reporte registrado. No hay atención inmediata ni moderación automática.' });
  });
  app.patch('/api/reports/:id/review', auth, (req, res) => {
    const row = db.prepare(`SELECT r.id,r.pet_id FROM reports r JOIN pets p ON p.id=r.pet_id WHERE r.id=? AND p.owner_id=?`).get(req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'Avistamiento no encontrado.' });
    const { status } = reviewSchema.parse(req.body); const updatedAt = now();
    db.prepare(`INSERT INTO sighting_reviews VALUES(?,?,?,?) ON CONFLICT(report_id)
      DO UPDATE SET status=excluded.status,reviewer_id=excluded.reviewer_id,updated_at=excluded.updated_at`).run(row.id, status, req.user.id, updatedAt);
    db.prepare('UPDATE reports SET seen=? WHERE id=?').run(status === 'new' ? 0 : 1, row.id);
    const labels = { new: 'nuevo', reviewing: 'en revisión', confirmed: 'confirmado', dismissed: 'descartado' };
    recordCaseEvent(row.pet_id, req.user.id, 'sighting-reviewed', `Avistamiento marcado como ${labels[status]}.`);
    res.json({ reportId: row.id, status, updatedAt });
  });
  const casePet = (petId, userId) => ownedPet(petId, userId) || accessPet?.(petId, userId, 'chat');
  app.get('/api/pets/:id/timeline', auth, (req, res) => {
    if (!casePet(req.params.id, req.user.id)) return res.status(404).json({ error: 'Caso no disponible para tu cuenta.' });
    const events = db.prepare(`SELECT e.id,e.kind,e.note,COALESCE(u.name,'Sistema') AS actorName,e.created_at AS createdAt
      FROM case_events e LEFT JOIN users u ON u.id=e.actor_id WHERE pet_id=? ORDER BY e.created_at DESC,e.rowid DESC LIMIT 200`).all(req.params.id);
    const reviews = db.prepare(`SELECT r.id AS reportId,COALESCE(v.status,CASE WHEN r.seen=1 THEN 'reviewing' ELSE 'new' END) AS status,
      COALESCE(v.updated_at,r.created_at) AS updatedAt FROM reports r LEFT JOIN sighting_reviews v ON v.report_id=r.id WHERE r.pet_id=? ORDER BY r.created_at DESC`).all(req.params.id);
    res.json({ events, reviews });
  });
  app.post('/api/pets/:id/timeline', auth, limit('case-note', 30), (req, res) => {
    if (!casePet(req.params.id, req.user.id)) return res.status(404).json({ error: 'Caso no disponible para tu cuenta.' });
    const { note } = z.object({ note: text(3, 600, 'Escribe una nota de al menos tres caracteres.') }).parse(req.body);
    res.status(201).json(recordCaseEvent(req.params.id, req.user.id, 'note', note));
  });
  return { recordCaseEvent, close() { clearInterval(heartbeat); for (const stream of streams) endStream(stream, false); } };
}
