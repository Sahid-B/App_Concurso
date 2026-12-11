import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { z } from 'zod';
import { installSocialAuth } from './social-auth.mjs';
import { installDirectory } from './directory.mjs';
import { installFamily } from './family.mjs';
import { installMessaging } from './messaging.mjs';

const token = () => randomBytes(24).toString('base64url');
const now = () => new Date().toISOString();
const hash = value => createHash('sha256').update(value).digest('hex');
function passwordHash(value, salt = randomBytes(16).toString('hex')) { return `${salt}:${scryptSync(value, salt, 64).toString('hex')}`; }
function passwordMatches(value, stored) {
  const [salt, expected] = stored.split(':');
  const actual = scryptSync(value, salt, 64);
  return timingSafeEqual(actual, Buffer.from(expected, 'hex'));
}
const phone = z.string().trim().max(22).refine(v => !v || (/^\+?[0-9 ()-]+$/.test(v) && /^[0-9]{7,15}$/.test(v.replace(/\D/g, ''))), 'Escribe un teléfono válido de 7 a 15 dígitos.');
const optionalText = length => z.string().trim().max(length).default('');
const todayInEcuador = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const lostDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Elige una fecha de pérdida válida.')
  .refine(value => !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, 'La fecha de pérdida no existe.')
  .refine(value => value <= todayInEcuador(), 'La fecha de pérdida no puede estar en el futuro.');
const lostNoticeSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('home') }),
  z.object({
    status: z.literal('lost'), lostDate: lostDateSchema,
    neighborhood: z.string().trim().min(1, 'Indica el sector de pérdida.').max(80),
    lastSeen: z.string().trim().min(3, 'Indica la última referencia.').max(200),
    publishCommunity: z.boolean(),
  }),
]);
const photoSchema = z.string().max(3_000_000).refine(value => {
  if (['/images/luna.jpg', '/images/milo.jpg', '/images/rocky.jpg', '/images/nala.jpg'].includes(value)) return true;
  const match = value.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return false;
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length > 2_000_000) return false;
  return (match[1] === 'jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    || (match[1] === 'png' && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    || (match[1] === 'webp' && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP');
}, 'La foto debe ser JPG, PNG o WebP y pesar menos de 2 MB.');
const petSchema = z.object({
  name: z.string().trim().min(1, 'Escribe su nombre.').max(40),
  species: z.enum(['Perro', 'Gato']), breed: optionalText(60), age: optionalText(30),
  sex: z.enum(['Hembra', 'Macho']), color: optionalText(60),
  photo: photoSchema, status: z.enum(['home', 'lost']).default('home'),
  neighborhood: optionalText(80), lastSeen: optionalText(200),
  lostDate: z.union([z.literal(''), lostDateSchema]).default(''),
  publicNotes: optionalText(400), privateNotes: optionalText(1000),
  microchip: optionalText(80), contactPhone: phone.default(''),
  contactName: optionalText(60), showPhone: z.boolean().default(false),
  publishCommunity: z.boolean().default(false),
}).transform(data => data.status === 'home'
  ? { ...data, publishCommunity: false, lostDate: '', lastSeen: '' }
  : data);
const signupSchema = z.object({ name: z.string().trim().min(2).max(80), email: z.string().trim().email().max(254).transform(v => v.toLowerCase()), password: z.string().min(10, 'Usa al menos 10 caracteres.').max(128) });
const reminderSchema = z.object({
  petId: z.string().uuid(), title: z.string().trim().min(2).max(100),
  kind: z.enum(['Cita veterinaria', 'Vacunación indicada', 'Cuidado diario', 'Otro']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v),
  done: z.boolean().default(false),
});

export function createApp({ databasePath = './data/huella.sqlite', appUrl = 'http://localhost:5173', production = false, seed = true, social = {} } = {}) {
  if (databasePath !== ':memory:') mkdirSync(dirname(resolve(databasePath)), { recursive: true });
  const db = new DatabaseSync(databasePath);
  db.exec(`PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE, password TEXT, demo INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS pets (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, public_token TEXT UNIQUE NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE, data TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS reminders (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS interests (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, plan TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS pets_owner ON pets(owner_id);
    CREATE INDEX IF NOT EXISTS reports_pet ON reports(pet_id);`);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '4mb' }));
  const allowedOrigin = new URL(appUrl).origin;
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': production ? 'strict-origin-when-cross-origin' : 'no-referrer-when-downgrade', 'X-Frame-Options': 'DENY' });
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin) {
      const origin = req.headers.origin;
      const ownOrigin = `${req.protocol}://${req.headers.host}`;
      if (origin !== allowedOrigin && origin !== ownOrigin && !( !production && ['http://localhost:5173', 'http://127.0.0.1:5173'].includes(origin))) return res.status(403).json({ error: 'Origen no permitido.' });
    }
    next();
  });
  const limits = new Map();
  function limit(scope, max, duration = 60_000) { return (req, res, next) => {
    const key = `${scope}:${req.ip}`; const time = Date.now();
    let item = limits.get(key);
    if (!item || item.reset <= time) { item = { count: 0, reset: time + duration }; limits.set(key, item); }
    if (++item.count > max) return res.status(429).json({ error: 'Has realizado varios intentos. Espera un momento y vuelve a intentar.' });
    if (limits.size > 5000) for (const [k, v] of limits) if (v.reset <= time) limits.delete(k);
    next();
  }; }
  function sessionId(req) {
    const cookie = req.headers.cookie?.split(';').map(v => v.trim()).find(v => v.startsWith('huella_session='))?.slice(15);
    return cookie && /^[A-Za-z0-9_-]{32}$/.test(cookie) ? hash(cookie) : null;
  }
  function getUser(req) {
    const id = sessionId(req);
    if (!id) return null;
    return db.prepare('SELECT u.* FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.id=? AND s.expires_at>?').get(id, Date.now()) ?? null;
  }
  function session(req, res, userId) {
    const value = randomBytes(24).toString('base64url');
    db.prepare('DELETE FROM sessions WHERE expires_at<?').run(Date.now());
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(value), userId, Date.now() + 7 * 86_400_000);
    res.cookie('huella_session', value, { httpOnly: true, sameSite: 'strict', secure: production, maxAge: 7 * 86_400_000, path: '/' });
  }
  const safeUser = user => ({ id: user.id, name: user.name, email: user.email, demo: Boolean(user.demo) });
  installSocialAuth(app, { db, session, safeUser, limit, appUrl, production, ...social });
  function auth(req, res, next) { const user = getUser(req); if (!user) return res.status(401).json({ error: 'Inicia sesión para continuar.' }); req.user = user; next(); }
  const pet = row => ({ lostDate: '', ...JSON.parse(row.data), id: row.id, publicToken: row.public_token, createdAt: row.created_at });
  function ownedPet(id, userId) { return db.prepare('SELECT * FROM pets WHERE id=? AND owner_id=?').get(id, userId); }
  function insertPet(ownerId, data) {
    const id = randomUUID();
    db.prepare('INSERT INTO pets VALUES(?,?,?,?,?)').run(id, ownerId, token(), JSON.stringify(petSchema.parse(data)), now());
    return pet(db.prepare('SELECT * FROM pets WHERE id=?').get(id));
  }
  function publicPet(row) {
    const data = pet(row);
    return { name: data.name, species: data.species, breed: data.breed, sex: data.sex, color: data.color, photo: data.photo,
      status: data.status, publicNotes: data.publicNotes, neighborhood: data.neighborhood,
      lastSeen: data.status === 'lost' ? data.lastSeen : '', lostDate: data.status === 'lost' ? data.lostDate : '', publicToken: data.publicToken,
      contactPhone: data.showPhone ? data.contactPhone : '', contactName: data.contactName,
      demo: Boolean(db.prepare('SELECT demo FROM users WHERE id=?').get(row.owner_id)?.demo) };
  }
  const luna = { name: 'Luna', species: 'Perro', breed: 'Golden retriever', age: '3 años', sex: 'Hembra', color: 'Dorado', photo: '/images/luna.jpg', neighborhood: 'Los Rosales', contactName: 'Familia de Luna', publicNotes: 'Soy muy cariñosa. Si me encuentras, acércate con calma y avisa a mi familia.', privateNotes: 'Ejemplo de nota privada: aquí puedes guardar información que solo verá tu cuenta.', microchip: 'EJEMPLO-001' };
  if (seed) {
    // Avisos de ejemplo de la comunidad. Dan contenido a la comunidad, a los
    // filtros por sector y por fecha y al mapa durante la demostración.
    // Cuelgan de la cuenta «community-demo», que tiene demo en 1, así que la
    // interfaz los rotula como ejemplo y nadie los toma por casos reales.
    // Las fechas son relativas al día de hoy para que los filtros de 7 y 30
    // días siempre tengan resultados, sin importar cuándo se haga la demo.
    // La siembra se hace mascota por mascota: en una base ya creada se añaden
    // solo las que falten, en vez de omitirlas todas porque la cuenta existe.
    if (!db.prepare("SELECT id FROM users WHERE id='community-demo'").get()) {
      db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run('community-demo', 'Comunidad de ejemplo', null, null, 1, now());
    }
    const diasAtras = dias => { const fecha = new Date(); fecha.setDate(fecha.getDate() - dias); return fecha.toISOString().slice(0, 10); };
    const avisosDeEjemplo = [
      { ...luna, name: 'Rocky', breed: 'Mestizo', photo: '/images/rocky.jpg', sex: 'Macho', neighborhood: 'Bombolí', status: 'lost', lostDate: diasAtras(1), lastSeen: 'Ejemplo: cerca del parque del sector.', publishCommunity: true },
      { ...luna, name: 'Nala', species: 'Gato', breed: 'Mestiza', photo: '/images/nala.jpg', color: 'Atigrado', neighborhood: 'Río Verde', status: 'lost', lostDate: diasAtras(3), lastSeen: 'Ejemplo: alrededor de la cancha del barrio.', publishCommunity: true },
      { ...luna, name: 'Canela', breed: 'Mestiza', photo: '/images/luna.jpg', sex: 'Hembra', color: 'Café claro', neighborhood: 'Santa Martha', status: 'lost', lostDate: diasAtras(6), lastSeen: 'Ejemplo: salió por la puerta de atrás y no volvió.', publishCommunity: true },
      { ...luna, name: 'Zeus', breed: 'Pastor mestizo', photo: '/images/rocky.jpg', sex: 'Macho', color: 'Negro con café', neighborhood: 'Zaracay', status: 'lost', lostDate: diasAtras(9), lastSeen: 'Ejemplo: se asustó con la pirotecnia y corrió hacia la avenida.', publishCommunity: true },
      { ...luna, name: 'Michi', species: 'Gato', breed: 'Mestizo', photo: '/images/nala.jpg', sex: 'Macho', color: 'Blanco y negro', neighborhood: 'Abraham Calazacón', status: 'lost', lostDate: diasAtras(18), lastSeen: 'Ejemplo: lo vieron sobre los techos de la cuadra.', publishCommunity: true },
      { ...luna, name: 'Pepa', species: 'Gato', breed: 'Europeo de pelo corto', photo: '/images/milo.jpg', sex: 'Hembra', color: 'Anaranjado', neighborhood: 'Chiguilpe', status: 'lost', lostDate: diasAtras(27), lastSeen: 'Ejemplo: desapareció después de la feria del sector.', publishCommunity: true },
    ];
    const yaSembrada = db.prepare("SELECT id FROM pets WHERE owner_id='community-demo' AND json_extract(data,'$.name')=?");
    for (const aviso of avisosDeEjemplo) if (!yaSembrada.get(aviso.name)) insertPet('community-demo', aviso);
  }
  const family = installFamily({ app, db, auth, limit, ownedPet, pet, now });
  installDirectory({ app, db, auth, limit, photoSchema, now, seed });
  const messaging = installMessaging({ app, db, auth, limit, getUser, sessionId, ownedPet, pet, now, accessPet: family.accessPet });
  app.get('/api/health', (_, res) => res.json({ ok: true }));
  app.get('/api/session', (req, res) => { const user = getUser(req); if (!user) return res.status(401).json({ error: 'Sin sesión.' }); res.json(safeUser(user)); });
  app.post('/api/demo', limit('demo', 20, 3_600_000), (req, res) => {
    const existing = getUser(req);
    if (existing) return res.json(safeUser(existing));
    const id = randomUUID();
    db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run(id, 'Familia de prueba', null, null, 1, now());
    const first = insertPet(id, luna);
    insertPet(id, { ...luna, name: 'Milo', species: 'Gato', breed: 'Europeo de pelo corto', age: '2 años', sex: 'Macho', color: 'Anaranjado', photo: '/images/milo.jpg', publicNotes: 'Soy curioso y algo tímido. Gracias por ayudarme a volver a casa.', microchip: 'EJEMPLO-002' });
    const date = new Date(); date.setDate(date.getDate() + 3);
    db.prepare('INSERT INTO reminders VALUES(?,?,?,?)').run(randomUUID(), id, first.id, JSON.stringify({ petId: first.id, title: 'Control veterinario de Luna', kind: 'Cita veterinaria', date: date.toISOString().slice(0, 10), done: false }));
    session(req, res, id); res.status(201).json(safeUser(db.prepare('SELECT * FROM users WHERE id=?').get(id)));
  });
  app.post('/api/register', limit('register', 10, 3_600_000), (req, res) => {
    const data = signupSchema.parse(req.body);
    if (db.prepare('SELECT id FROM users WHERE email=?').get(data.email)) return res.status(409).json({ error: 'Este correo ya tiene una cuenta. Inicia sesión.' });
    const id = randomUUID();
    db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run(id, data.name, data.email, passwordHash(data.password), 0, now());
    session(req, res, id); res.status(201).json(safeUser(db.prepare('SELECT * FROM users WHERE id=?').get(id)));
  });
  app.post('/api/login', limit('login', 15, 900_000), (req, res) => {
    const data = z.object({ email: z.string().email().max(254), password: z.string().max(128) }).parse(req.body);
    const user = db.prepare('SELECT * FROM users WHERE email=?').get(data.email.toLowerCase());
    if (!user?.password || !passwordMatches(data.password, user.password)) return res.status(401).json({ error: 'Revisa tu correo y contraseña.' });
    session(req, res, user.id); res.json(safeUser(user));
  });
  app.post('/api/logout', (req, res) => {
    const id = sessionId(req);
    if (id) db.prepare('DELETE FROM sessions WHERE id=?').run(id);
    res.clearCookie('huella_session', { path: '/' }); res.json({ ok: true });
  });
  app.get('/api/dashboard', auth, (req, res) => {
    const pets = db.prepare('SELECT * FROM pets WHERE owner_id=? ORDER BY created_at,id').all(req.user.id).map(pet);
    const reminders = db.prepare('SELECT * FROM reminders WHERE owner_id=?').all(req.user.id).map(r => ({ ...JSON.parse(r.data), id: r.id })).sort((a, b) => a.date.localeCompare(b.date));
    const reports = db.prepare('SELECT r.*,p.data AS pet_data FROM reports r JOIN pets p ON r.pet_id=p.id WHERE p.owner_id=? ORDER BY r.created_at DESC').all(req.user.id).map(r => ({ ...JSON.parse(r.data), id: r.id, petId: r.pet_id, petName: JSON.parse(r.pet_data).name, seen: Boolean(r.seen), createdAt: r.created_at }));
    const interest = db.prepare('SELECT plan FROM interests WHERE user_id=?').get(req.user.id)?.plan ?? null;
    res.json({ user: safeUser(req.user), pets, reminders, reports, interest });
  });
  app.post('/api/pets', auth, (req, res) => {
    if (db.prepare('SELECT COUNT(*) AS count FROM pets WHERE owner_id=?').get(req.user.id).count >= 20) return res.status(400).json({ error: 'Este prototipo admite hasta 20 mascotas por cuenta.' });
    const data = petSchema.parse(req.body);
    if (data.publishCommunity && data.status !== 'lost') data.publishCommunity = false;
    res.status(201).json(insertPet(req.user.id, data));
  });
  app.put('/api/pets/:id', auth, (req, res) => {
    const existing = ownedPet(req.params.id, req.user.id);
    if (!existing) return res.status(404).json({ error: 'Mascota no encontrada.' });
    const data = petSchema.parse(req.body);
    if (data.status === 'home') data.publishCommunity = false;
    db.prepare('UPDATE pets SET data=? WHERE id=? AND owner_id=?').run(JSON.stringify(data), req.params.id, req.user.id);
    if (JSON.parse(existing.data).status !== data.status) messaging.recordCaseEvent(existing.id, req.user.id, data.status, data.status === 'home' ? 'Regreso a casa confirmado.' : 'Se activó el aviso de pérdida.');
    res.json(pet(ownedPet(req.params.id, req.user.id)));
  });
  app.post('/api/pets/:id/rotate-token', auth, (req, res) => {
    if (!ownedPet(req.params.id, req.user.id)) return res.status(404).json({ error: 'Mascota no encontrada.' });
    db.prepare('UPDATE pets SET public_token=? WHERE id=? AND owner_id=?').run(token(), req.params.id, req.user.id);
    res.json(pet(ownedPet(req.params.id, req.user.id)));
  });
  app.patch('/api/pets/:id/lost-notice', auth, (req, res) => {
    const row = ownedPet(req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'Mascota no encontrada.' });
    const notice = lostNoticeSchema.parse(req.body);
    // Modifica solo el aviso: conserva foto, contacto, permisos y notas de la ficha.
    const data = petSchema.parse({ ...JSON.parse(row.data), ...notice });
    db.prepare('UPDATE pets SET data=? WHERE id=? AND owner_id=?').run(JSON.stringify(data), row.id, req.user.id);
    messaging.recordCaseEvent(row.id, req.user.id, data.status === 'lost' ? 'lost' : 'home', data.status === 'lost' ? 'Aviso de pérdida actualizado.' : 'Regreso a casa confirmado.');
    res.json(pet(ownedPet(row.id, req.user.id)));
  });
  app.delete('/api/pets/:id', auth, (req, res) => {
    if (!ownedPet(req.params.id, req.user.id)) return res.status(404).json({ error: 'Mascota no encontrada.' });
    db.prepare('DELETE FROM pets WHERE id=? AND owner_id=?').run(req.params.id, req.user.id); res.json({ ok: true });
  });
  app.get('/api/public/pets/:token', (req, res) => {
    const row = db.prepare('SELECT * FROM pets WHERE public_token=?').get(req.params.token);
    if (!row) return res.status(404).json({ error: 'Esta ficha no existe o su enlace fue renovado.' });
    res.json(publicPet(row));
  });
  app.get('/api/community', (_, res) => {
    const rows = db.prepare('SELECT * FROM pets ORDER BY created_at DESC').all();
    res.json(rows.filter(r => { const d = JSON.parse(r.data); return d.status === 'lost' && d.publishCommunity; }).map(publicPet));
  });
  app.post('/api/public/pets/:token/reports', limit('report', 6, 3_600_000), (req, res) => {
    const row = db.prepare('SELECT * FROM pets WHERE public_token=?').get(req.params.token);
    if (!row) return res.status(404).json({ error: 'Ficha no encontrada.' });
    const data = z.object({ name: optionalText(60), contact: optionalText(100), location: z.string().trim().min(3, 'Indica dónde la viste.').max(200), note: z.string().trim().min(5, 'Cuéntanos un poco más.').max(600), coordinates: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }).optional() }).parse(req.body);
    db.prepare('INSERT INTO reports VALUES(?,?,?,?,?)').run(randomUUID(), row.id, JSON.stringify(data), 0, now());
    messaging.recordCaseEvent(row.id, null, 'sighting', 'Se recibió un avistamiento privado.');
    res.status(201).json({ ok: true });
  });
  app.patch('/api/reports/:id', auth, (req, res) => {
    const row = db.prepare('SELECT r.id FROM reports r JOIN pets p ON r.pet_id=p.id WHERE r.id=? AND p.owner_id=?').get(req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'Reporte no encontrado.' });
    db.prepare('UPDATE reports SET seen=1 WHERE id=?').run(row.id); res.json({ ok: true });
  });
  app.post('/api/reminders', auth, (req, res) => {
    const data = reminderSchema.parse(req.body);
    if (!ownedPet(data.petId, req.user.id)) return res.status(404).json({ error: 'Mascota no encontrada.' });
    const id = randomUUID();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('INSERT INTO reminders VALUES(?,?,?,?)').run(id, req.user.id, data.petId, JSON.stringify(data));
      family.recordReminderChange(data.petId, req.user.id, data.title, `Recordatorio para ${data.date}.`, 'reminder-created');
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    res.status(201).json({ ...data, id });
  });
  app.patch('/api/reminders/:id', auth, (req, res) => {
    const row = db.prepare('SELECT * FROM reminders WHERE id=? AND owner_id=?').get(req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'Recordatorio no encontrado.' });
    const { done } = z.object({ done: z.boolean() }).parse(req.body);
    const before = JSON.parse(row.data);
    const data = { ...before, done };
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE reminders SET data=? WHERE id=?').run(JSON.stringify(data), row.id);
      if (before.done !== done) family.recordReminderChange(row.pet_id, req.user.id, data.title, done ? 'Marcado como realizado.' : 'Se volvió a marcar como pendiente.', done ? 'reminder-completed' : 'reminder-reopened');
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    res.json({ ...data, id: row.id });
  });
  app.delete('/api/reminders/:id', auth, (req, res) => {
    const reminder = db.prepare('SELECT * FROM reminders WHERE id=? AND owner_id=?').get(req.params.id, req.user.id);
    if (!reminder) return res.status(404).json({ error: 'Recordatorio no encontrado.' });
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM reminders WHERE id=? AND owner_id=?').run(req.params.id, req.user.id);
      family.recordReminderChange(reminder.pet_id, req.user.id, JSON.parse(reminder.data).title, 'Recordatorio eliminado.', 'reminder-deleted');
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    res.json({ ok: true });
  });
  app.post('/api/plan-interest', auth, (req, res) => {
    const { plan } = z.object({ plan: z.enum(['Familiar', 'Comunidad']) }).parse(req.body);
    db.prepare('INSERT INTO interests VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET plan=excluded.plan,created_at=excluded.created_at').run(req.user.id, plan, now());
    res.json({ ok: true, message: 'Interés registrado. No se ha realizado ningún cobro.' });
  });
  if (existsSync(resolve('dist/index.html'))) {
    app.use(express.static(resolve('dist')));
    app.get('/{*path}', (req, res, next) => req.path.startsWith('/api/') ? next() : res.sendFile(resolve('dist/index.html')));
  }
  app.use('/api', (_, res) => res.status(404).json({ error: 'Recurso no encontrado.' }));
  app.use((error, req, res, next) => {
    if (error instanceof z.ZodError) return res.status(400).json({ error: error.issues[0]?.message ?? 'Revisa los datos.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'La imagen o solicitud es demasiado grande.' });
    if (error instanceof SyntaxError && 'body' in error) return res.status(400).json({ error: 'Solicitud JSON no válida.' });
    console.error('Error de servidor:', error.message); res.status(500).json({ error: 'No pudimos completar la solicitud. Vuelve a intentar.' });
  });
  return { app, db, close: () => { messaging.close(); db.close(); } };
}
