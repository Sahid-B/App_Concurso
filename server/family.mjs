import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const DAY = 86_400_000;
const roles = z.enum(['viewer', 'editor', 'caregiver']);
const validDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Elige una fecha válida.')
  .refine(value => !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, 'La fecha no existe.');
const reminderInput = z.object({
  title: z.string().trim().min(2, 'Escribe el cuidado pendiente.').max(100),
  kind: z.enum(['Cita veterinaria', 'Vacunación indicada', 'Cuidado diario', 'Otro']),
  date: validDate,
});
const memberInput = z.object({
  email: z.string().trim().email('Escribe el correo de una cuenta existente.').max(254).transform(value => value.toLowerCase()),
  role: roles,
  expiresAt: z.string().datetime({ offset: true }).optional(),
}).superRefine((data, ctx) => {
  if (data.role === 'caregiver' && !data.expiresAt) ctx.addIssue({ code: 'custom', path: ['expiresAt'], message: 'El cuidador temporal necesita una fecha de vencimiento.' });
  if (data.expiresAt) {
    const time = Date.parse(data.expiresAt);
    if (time <= Date.now()) ctx.addIssue({ code: 'custom', path: ['expiresAt'], message: 'El vencimiento debe estar en el futuro.' });
    if (time > Date.now() + 30 * DAY) ctx.addIssue({ code: 'custom', path: ['expiresAt'], message: 'El acceso temporal puede durar como máximo 30 días.' });
  }
});
const careInput = z.object({
  title: z.string().trim().min(2, 'Escribe el cuidado realizado.').max(100),
  note: z.string().trim().max(1000).default(''),
  occurredAt: z.string().datetime({ offset: true }).optional()
    .refine(value => !value || Date.parse(value) <= Date.now(), 'Un cuidado realizado no puede tener fecha futura.'),
});

export function installFamily({ app, db, auth, limit, ownedPet, pet, now }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS family_members (
      id TEXT PRIMARY KEY,
      pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('viewer','editor','caregiver')),
      expires_at TEXT,
      revoked_at TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(pet_id,user_id)
    );
    CREATE INDEX IF NOT EXISTS family_members_user ON family_members(user_id,pet_id);
    CREATE TABLE IF NOT EXISTS care_history (
      id TEXT PRIMARY KEY,
      pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      title TEXT NOT NULL,
      note TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS care_history_pet ON care_history(pet_id,occurred_at);
  `);

  function activeMember(petId, userId) {
    const row = db.prepare('SELECT * FROM family_members WHERE pet_id=? AND user_id=? AND revoked_at IS NULL').get(petId, userId);
    if (!row || (row.expires_at && Date.parse(row.expires_at) <= Date.now())) return null;
    // An invalid or missing caregiver expiration fails closed, including old records.
    if (row.expires_at && !Number.isFinite(Date.parse(row.expires_at))) return null;
    if (row.role === 'caregiver' && !row.expires_at) return null;
    return row;
  }

  function accessPet(petId, userId, capability = 'read') {
    if (!['read', 'care', 'chat'].includes(capability)) return null;
    const owned = ownedPet(petId, userId);
    if (owned) return owned;
    const member = activeMember(petId, userId);
    if (!member || (capability !== 'read' && !['editor', 'caregiver'].includes(member.role))) return null;
    return db.prepare('SELECT * FROM pets WHERE id=?').get(petId) ?? null;
  }

  function sharedPet(row) {
    const data = pet(row);
    return {
      id: data.id, publicToken: data.publicToken, createdAt: data.createdAt,
      name: data.name, species: data.species, breed: data.breed, age: data.age,
      sex: data.sex, color: data.color, photo: data.photo, status: data.status,
      neighborhood: data.neighborhood, lastSeen: data.status === 'lost' ? data.lastSeen : '',
      lostDate: data.status === 'lost' ? data.lostDate : '', publicNotes: data.publicNotes,
      privateNotes: '', microchip: '', contactPhone: data.showPhone ? data.contactPhone : '',
      contactName: data.contactName, showPhone: Boolean(data.showPhone), publishCommunity: Boolean(data.publishCommunity),
    };
  }

  function memberView(row) {
    return { id: row.id, userId: row.user_id, name: row.name, role: row.role, expiresAt: row.expires_at, revokedAt: row.revoked_at };
  }
  function addHistory(petId, actorId, action, title, note = '', occurredAt = now()) {
    const id = randomUUID();
    db.prepare('INSERT INTO care_history VALUES(?,?,?,?,?,?,?,?)').run(id, petId, actorId, action, title, note, occurredAt, now());
    return historyView(db.prepare('SELECT h.*,u.name AS actor_name FROM care_history h LEFT JOIN users u ON u.id=h.actor_id WHERE h.id=?').get(id));
  }
  function historyView(row) {
    return { id: row.id, petId: row.pet_id, actorId: row.actor_id, actorName: row.actor_name || 'Cuenta eliminada', action: row.action, title: row.title, note: row.note, occurredAt: row.occurred_at, createdAt: row.created_at };
  }
  function recordReminderChange(petId, actorId, title, note = '', action = 'reminder-completed') {
    if (!['reminder-created', 'reminder-completed', 'reminder-reopened', 'reminder-deleted'].includes(action)) throw new Error('Acción de recordatorio no válida.');
    return addHistory(petId, actorId, action, title, note);
  }
  function remindersFor(petId) {
    return db.prepare('SELECT * FROM reminders WHERE pet_id=?').all(petId)
      .map(row => ({ ...JSON.parse(row.data), id: row.id, petId: row.pet_id }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  }
  const missing = res => res.status(404).json({ error: 'La mascota no está disponible o tu acceso venció.' });

  app.get('/api/family/pets', auth, (req, res) => {
    const rows = db.prepare(`SELECT DISTINCT p.* FROM pets p LEFT JOIN family_members m ON m.pet_id=p.id
      WHERE p.owner_id=? OR m.user_id=? ORDER BY p.created_at,p.id`).all(req.user.id, req.user.id);
    const result = [];
    for (const row of rows) {
      if (row.owner_id === req.user.id) result.push({ pet: pet(row), role: 'owner', expiresAt: null, owner: true });
      else {
        const member = activeMember(row.id, req.user.id);
        if (member) result.push({ pet: sharedPet(row), role: member.role, expiresAt: member.expires_at, owner: false });
      }
    }
    res.json(result);
  });

  app.get('/api/pets/:id/members', auth, (req, res) => {
    if (!ownedPet(req.params.id, req.user.id)) return missing(res);
    res.json(db.prepare('SELECT m.*,u.name FROM family_members m JOIN users u ON u.id=m.user_id WHERE m.pet_id=? ORDER BY m.created_at,m.id').all(req.params.id).map(memberView));
  });
  app.post('/api/pets/:id/members', auth, limit('family-share', 30, 3_600_000), (req, res) => {
    if (!ownedPet(req.params.id, req.user.id)) return missing(res);
    const data = memberInput.parse(req.body);
    const user = db.prepare('SELECT id,name FROM users WHERE email=?').get(data.email);
    if (!user) return res.status(404).json({ error: 'No encontramos esa cuenta. Pídele que se registre primero.' });
    if (user.id === req.user.id) return res.status(400).json({ error: 'Ya eres la persona propietaria de esta mascota.' });
    const existing = db.prepare('SELECT id FROM family_members WHERE pet_id=? AND user_id=?').get(req.params.id, user.id);
    if (!existing && db.prepare('SELECT COUNT(*) AS count FROM family_members WHERE pet_id=? AND revoked_at IS NULL').get(req.params.id).count >= 20) return res.status(400).json({ error: 'Esta mascota admite hasta 20 accesos familiares.' });
    const id = existing?.id ?? randomUUID();
    const expiresAt = data.expiresAt ? new Date(data.expiresAt).toISOString() : null;
    db.prepare(`INSERT INTO family_members VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(pet_id,user_id) DO UPDATE SET role=excluded.role,expires_at=excluded.expires_at,revoked_at=NULL,created_at=excluded.created_at`)
      .run(id, req.params.id, user.id, data.role, expiresAt, null, now());
    const row = db.prepare('SELECT m.*,u.name FROM family_members m JOIN users u ON u.id=m.user_id WHERE m.id=?').get(id);
    res.status(existing ? 200 : 201).json(memberView(row));
  });
  app.delete('/api/pets/:id/members/:memberId', auth, (req, res) => {
    if (!ownedPet(req.params.id, req.user.id)) return missing(res);
    const member = db.prepare('SELECT id FROM family_members WHERE id=? AND pet_id=?').get(req.params.memberId, req.params.id);
    if (!member) return res.status(404).json({ error: 'Acceso familiar no encontrado.' });
    db.prepare('UPDATE family_members SET revoked_at=COALESCE(revoked_at,?) WHERE id=?').run(now(), member.id);
    res.json({ ok: true });
  });

  app.get('/api/pets/:id/care', auth, (req, res) => {
    if (!accessPet(req.params.id, req.user.id, 'read')) return missing(res);
    const history = db.prepare('SELECT h.*,u.name AS actor_name FROM care_history h LEFT JOIN users u ON u.id=h.actor_id WHERE h.pet_id=? ORDER BY h.occurred_at DESC,h.created_at DESC,h.id DESC LIMIT 200').all(req.params.id).map(historyView);
    res.json({ history, reminders: remindersFor(req.params.id) });
  });
  app.post('/api/pets/:id/care', auth, limit('family-care', 60, 3_600_000), (req, res) => {
    if (!accessPet(req.params.id, req.user.id, 'care')) return missing(res);
    const data = careInput.parse(req.body);
    const occurredAt = data.occurredAt ? new Date(data.occurredAt).toISOString() : now();
    res.status(201).json(addHistory(req.params.id, req.user.id, 'care', data.title, data.note, occurredAt));
  });
  app.post('/api/pets/:id/care/reminders', auth, limit('family-reminder', 60, 3_600_000), (req, res) => {
    const row = accessPet(req.params.id, req.user.id, 'care');
    if (!row) return missing(res);
    const data = reminderInput.parse(req.body);
    if (db.prepare('SELECT COUNT(*) AS count FROM reminders WHERE pet_id=?').get(row.id).count >= 200) return res.status(400).json({ error: 'Esta mascota admite hasta 200 recordatorios.' });
    const id = randomUUID();
    const record = { ...data, petId: row.id, done: false };
    db.exec('BEGIN');
    try {
      db.prepare('INSERT INTO reminders VALUES(?,?,?,?)').run(id, row.owner_id, row.id, JSON.stringify(record));
      recordReminderChange(row.id, req.user.id, record.title, '', 'reminder-created');
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    res.status(201).json({ ...record, id });
  });
  app.patch('/api/pets/:id/care/reminders/:reminderId', auth, (req, res) => {
    if (!accessPet(req.params.id, req.user.id, 'care')) return missing(res);
    const reminder = db.prepare('SELECT * FROM reminders WHERE id=? AND pet_id=?').get(req.params.reminderId, req.params.id);
    if (!reminder) return res.status(404).json({ error: 'Recordatorio no encontrado.' });
    const { done } = z.object({ done: z.boolean() }).parse(req.body);
    const record = { ...JSON.parse(reminder.data), petId: reminder.pet_id, done };
    const before = JSON.parse(reminder.data);
    // Both the state and the audit event must persist together.
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE reminders SET data=? WHERE id=?').run(JSON.stringify(record), reminder.id);
      if (Boolean(before.done) !== done) recordReminderChange(req.params.id, req.user.id, record.title, '', done ? 'reminder-completed' : 'reminder-reopened');
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    res.json({ ...record, id: reminder.id });
  });

  return { accessPet, recordReminderChange };
}
