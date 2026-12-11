import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const consultedAt = '2026-12-11';
// Datos consultados en fuentes primarias. La fecha indica la revisión de esta
// ficha, no una garantía de disponibilidad del establecimiento.
const initialDirectory = [
  {
    id: 'hospital-santa-martha', name: 'Hospital Veterinario Santa Martha', kind: 'vet',
    sector: 'Santa Martha', address: 'Av. Jacinto Cortéz Jhayya 184, Coop. Santa Martha, sector 3',
    phone: '+593963130108', sourceName: 'Sitio del Hospital Veterinario Santa Martha',
    sourceUrl: 'https://hosvetsantamartha.com/', updatedAt: consultedAt, demo: false,
    description: 'Atención clínica veterinaria. Confirma directamente la disponibilidad antes de acudir.',
  },
  {
    id: 'fauna-urbana-santo-domingo', name: 'Dirección de Gestión Ambiental y Fauna Urbana', kind: 'support',
    sector: 'Av. Quito', address: 'Av. Quito, ex Escuela 9 de Octubre, frente al Palacio de Justicia',
    phone: '023836320', sourceName: 'GAD Municipal de Santo Domingo / Gob.ec',
    sourceUrl: 'https://www.gob.ec/gadmsd/tramites/programacion-esterilizacion-perros-gatos',
    updatedAt: consultedAt, demo: false,
    description: 'Información y solicitudes para campañas de esterilización. La fuente publica la extensión 4142; confirma el trámite con la entidad.',
  },
  {
    id: 'cac-santo-domingo', name: 'Centro de Atención Ciudadana del Municipio', kind: 'support',
    sector: 'Av. Quito', address: 'Municipio de Santo Domingo, Av. Quito y Tulcán',
    phone: '023836320', sourceName: 'GAD Municipal de Santo Domingo / Gob.ec',
    sourceUrl: 'https://www.gob.ec/gadmsd/tramites/programacion-esterilizacion-perros-gatos',
    updatedAt: consultedAt, demo: false,
    description: 'Ingreso de solicitudes municipales relacionadas con campañas de esterilización. Consulta requisitos en la fuente oficial.',
  },
];

const plain = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
const dateInEcuador = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const foundDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Elige una fecha válida.')
  .refine(value => !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, 'La fecha indicada no existe.')
  .refine(value => value <= dateInEcuador(), 'La fecha del encuentro no puede estar en el futuro.');
const textQuery = z.string().trim().max(100).default('');

export function installDirectory({ app, db, auth, limit, photoSchema, now = () => new Date().toISOString(), seed = true }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS directory_entries (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS found_reports (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      data TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),
      publish_community INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS found_reports_author ON found_reports(author_id);
    CREATE INDEX IF NOT EXISTS found_reports_public ON found_reports(status,publish_community);
  `);
  if (seed) {
    const insert = db.prepare('INSERT OR IGNORE INTO directory_entries(id,data) VALUES(?,?)');
    for (const entry of initialDirectory) insert.run(entry.id, JSON.stringify(entry));
  }

  const reportInput = z.object({
    species: z.enum(['Perro', 'Gato']),
    description: z.string().trim().min(5, 'Describe cómo reconocer a la mascota.').max(600),
    sector: z.string().trim().min(1, 'Indica el sector del encuentro.').max(80),
    reference: z.string().trim().min(3, 'Indica una referencia del lugar.').max(200),
    foundDate: foundDateSchema,
    photo: z.union([z.literal(''), photoSchema]).default(''),
    publishCommunity: z.boolean().default(false),
  });
  const publicReport = row => {
    const data = JSON.parse(row.data);
    return {
      id: row.id, species: data.species, description: data.description,
      sector: data.sector, reference: data.reference, foundDate: data.foundDate,
      photo: data.photo, status: row.status, createdAt: row.created_at, updatedAt: row.updated_at,
      demo: Boolean(db.prepare('SELECT demo FROM users WHERE id=?').get(row.author_id)?.demo),
    };
  };
  const ownReport = row => ({ ...publicReport(row), publishCommunity: Boolean(row.publish_community) });

  app.get('/api/directory', (req, res) => {
    const query = z.object({ sector: textQuery, q: textQuery, kind: z.enum(['', 'vet', 'support']).default('') }).parse(req.query);
    const all = db.prepare('SELECT data FROM directory_entries ORDER BY id').all().map(row => JSON.parse(row.data));
    const items = all.filter(item => (!query.sector || plain(item.sector) === plain(query.sector))
      && (!query.kind || item.kind === query.kind)
      && (!query.q || plain(`${item.name} ${item.sector} ${item.address} ${item.description}`).includes(plain(query.q))));
    res.json({ items, sectors: [...new Set(all.map(item => item.sector))].sort((a, b) => a.localeCompare(b, 'es')) });
  });

  app.get('/api/found-reports/mine', auth, (req, res) => {
    const rows = db.prepare('SELECT * FROM found_reports WHERE author_id=? ORDER BY created_at DESC,id DESC').all(req.user.id);
    res.json(rows.map(ownReport));
  });
  app.get('/api/found-reports', (req, res) => {
    const query = z.object({ sector: textQuery, species: z.enum(['', 'Perro', 'Gato']).default('') }).parse(req.query);
    const rows = db.prepare("SELECT * FROM found_reports WHERE status='open' AND publish_community=1 ORDER BY created_at DESC,id DESC").all();
    res.json(rows.map(publicReport).filter(item => (!query.sector || plain(item.sector) === plain(query.sector))
      && (!query.species || item.species === query.species)).slice(0, 100));
  });
  app.post('/api/found-reports', auth, limit('found-report', 20, 3_600_000), (req, res) => {
    if (db.prepare('SELECT COUNT(*) AS total FROM found_reports WHERE author_id=?').get(req.user.id).total >= 100) {
      return res.status(400).json({ error: 'Este prototipo admite hasta 100 reportes por cuenta.' });
    }
    const { publishCommunity, ...data } = reportInput.parse(req.body);
    const id = randomUUID(); const timestamp = now();
    db.prepare('INSERT INTO found_reports(id,author_id,data,status,publish_community,created_at,updated_at) VALUES(?,?,?,?,?,?,?)')
      .run(id, req.user.id, JSON.stringify(data), 'open', Number(publishCommunity), timestamp, timestamp);
    res.status(201).json(ownReport(db.prepare('SELECT * FROM found_reports WHERE id=?').get(id)));
  });
  app.patch('/api/found-reports/:id', auth, (req, res) => {
    const row = db.prepare('SELECT * FROM found_reports WHERE id=? AND author_id=?').get(req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'Reporte no encontrado.' });
    const input = z.object({ status: z.enum(['open', 'resolved']), publishCommunity: z.boolean().optional() }).parse(req.body);
    // Al cerrar se retira el consentimiento. Reabrir exige volver a autorizarlo.
    const publish = input.status === 'open' && (input.publishCommunity ?? Boolean(row.publish_community));
    db.prepare('UPDATE found_reports SET status=?,publish_community=?,updated_at=? WHERE id=? AND author_id=?')
      .run(input.status, Number(publish), now(), row.id, req.user.id);
    res.json(ownReport(db.prepare('SELECT * FROM found_reports WHERE id=?').get(row.id)));
  });
}
