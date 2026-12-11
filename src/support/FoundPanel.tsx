import { useEffect, useState, type FormEvent } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, FormError, Modal, SubmitButton } from '../components';
import { lostDateLabel, todayInEcuador } from '../api';
import { supportApi } from '../support-api';
import type { FoundReport } from '../support-types';

export default function FoundPanel({onConversation}: {onConversation: (id: string) => void}) {
  const [mine, setMine] = useState(false); const [sector, setSector] = useState(''); const [species, setSpecies] = useState('');
  const [reports, setReports] = useState<FoundReport[]>([]); const [loading, setLoading] = useState(true);
  const [error, setError] = useState(''); const [revision, setRevision] = useState(0); const [creating, setCreating] = useState(false); const [busy, setBusy] = useState('');
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    (mine ? supportApi.myFound() : supportApi.found({sector, species})).then(value => { if (active) setReports(value); })
      .catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mine, sector, species, revision]);
  async function update(report: FoundReport, resolved: boolean) {
    if (busy) return; setBusy(report.id);
    try { await supportApi.updateFound(report.id, {status: resolved ? 'resolved' : 'open', publishCommunity: !resolved}); setRevision(v => v + 1); toast.success(resolved ? 'Reporte cerrado y retirado de la comunidad.' : 'Reporte publicado con tu autorización.'); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(''); }
  }
  async function contact(report: FoundReport) {
    if (busy) return; setBusy(report.id);
    try { const group = await supportApi.contactFinder(report.id); onConversation(group.id); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(''); }
  }
  return <>
    <div className="support-heading support-heading-actions"><div><h2>Encontré una mascota sin QR</h2><p>Registra una referencia y el día del encuentro. Tu correo y teléfono no se publican.</p></div><button className="button button-primary" onClick={() => setCreating(true)}><Plus size={17} />Nuevo reporte</button></div>
    <div className="support-actions"><button className={`button ${!mine ? 'button-primary' : 'button-secondary'}`} aria-pressed={!mine} onClick={() => setMine(false)}>Reportes publicados</button><button className={`button ${mine ? 'button-primary' : 'button-secondary'}`} aria-pressed={mine} onClick={() => setMine(true)}>Mis reportes</button></div>
    {!mine && <form className="form-stack support-filters" onSubmit={e => { e.preventDefault(); setRevision(v => v + 1); }}>
      <label>Sector exacto<input value={sector} onChange={e => setSector(e.target.value)} placeholder="Por ejemplo, Bombolí" /></label>
      <label>Especie<select value={species} onChange={e => setSpecies(e.target.value)}><option value="">Todas</option><option>Perro</option><option>Gato</option></select></label>
      <button className="button button-secondary" type="submit"><Search size={16} />Consultar</button>
    </form>}
    {loading ? <p role="status" className="support-loading">Consultando reportes…</p> : error ? <><FormError message={error} /><button className="button button-secondary" onClick={() => setRevision(v => v + 1)}>Volver a intentar</button></> : reports.length ? <div className="support-grid">{reports.map(report => <article key={report.id} className="support-card">
      {report.photo && <img className="support-found-photo" src={report.photo} alt={`Mascota encontrada: ${report.description}`} />}
      <span className="eyebrow">{report.demo ? 'REPORTE DE DEMOSTRACIÓN' : report.status === 'resolved' ? 'CASO CERRADO' : 'MASCOTA ENCONTRADA'}</span>
      <h3>{report.species} · {report.sector}</h3><p>{report.description}</p><p>Referencia: {report.reference}</p><p>Encontrada el <time dateTime={report.foundDate}>{lostDateLabel(report.foundDate)}</time></p>
      {mine && <><p className="field-help">{report.publishCommunity && report.status === 'open' ? 'Publicado en la comunidad.' : 'Sin publicación comunitaria.'}</p><div className="support-actions">
        {!report.publishCommunity && <button className="button button-secondary" disabled={Boolean(busy)} onClick={() => void update(report, false)}>{busy === report.id ? 'Guardando…' : report.status === 'resolved' ? 'Reabrir y publicar' : 'Autorizar y publicar'}</button>}
        {report.status === 'open' && <button className="button button-secondary" disabled={Boolean(busy)} onClick={() => void update(report, true)}><Check size={16} />{busy === report.id ? 'Guardando…' : 'Cerrar reporte'}</button>}
      </div></>}
      {!mine && <button className="button button-primary" disabled={Boolean(busy)} onClick={() => void contact(report)}>{busy === report.id ? 'Abriendo…' : 'Contactar por chat privado'}</button>}
    </article>)}</div> : <EmptyState title={mine ? 'Aún no registras encuentros' : 'No hay encuentros publicados con estos filtros'}>Los reportes aparecen aquí cuando su autor autoriza publicarlos y el caso sigue abierto.</EmptyState>}
    {creating && <FoundForm onClose={() => setCreating(false)} onSaved={() => { setCreating(false); setMine(true); setRevision(v => v + 1); toast.success('Encuentro registrado.'); }} />}
  </>;
}

function FoundForm({onClose, onSaved}: {onClose: () => void; onSaved: () => void}) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setError('');
    const form = new FormData(event.currentTarget); const text = (name: string) => String(form.get(name) ?? '').trim();
    try { await supportApi.createFound({species: text('species') as 'Perro' | 'Gato', description: text('description'), sector: text('sector'), reference: text('reference'), foundDate: text('foundDate'), publishCommunity: form.get('publish') === 'on'}); onSaved(); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return <Modal title="Registrar una mascota encontrada" description="Comparte referencias generales para reconocerla. Evita nombres, teléfonos y direcciones particulares dentro de la descripción pública." onClose={onClose} locked={busy}>
    <form className="form-stack" onSubmit={submit} aria-busy={busy}><fieldset className="form-fields" disabled={busy}>
      <label>Especie<select name="species"><option>Perro</option><option>Gato</option></select></label>
      <label>¿Cómo es? *<textarea name="description" required minLength={10} maxLength={600} rows={3} placeholder="Color, tamaño y marcas para reconocerla" /></label>
      <label>Sector *<input name="sector" required maxLength={80} /></label><label>Referencia del encuentro *<input name="reference" required minLength={3} maxLength={200} placeholder="Cerca del parque, sin dirección particular" /></label>
      <label>Fecha del encuentro *<input name="foundDate" type="date" required max={todayInEcuador()} /></label>
      <label className="check-field"><input name="publish" type="checkbox" /><span>Autorizo publicar este reporte en la comunidad de Huella SD.</span></label>
    </fieldset><FormError message={error} /><div className="form-actions"><button type="button" className="button button-secondary" onClick={onClose} disabled={busy}>Cancelar</button><SubmitButton busy={busy}>Guardar encuentro</SubmitButton></div></form>
  </Modal>;
}
