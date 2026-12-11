import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, Check, Lock, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, FormError, Modal, SubmitButton } from '../components';
import { fullDateLabel, lostDateLabel } from '../api';
import { supportApi } from '../support-api';
import type { FamilyMember, FamilyPet, FamilyRole, PetCare } from '../support-types';
import type { ReminderKind } from '../types';

const roleLabel = {owner: 'Propietario', viewer: 'Solo lectura', editor: 'Colaborador de cuidados', caregiver: 'Cuidador temporal'};

export default function FamilyPanel({pets, onRefresh}: {pets: FamilyPet[]; onRefresh: () => void}) {
  const [selected, setSelected] = useState(pets[0]?.pet.id || '');
  const item = pets.find(entry => entry.pet.id === selected) ?? pets[0];
  return <>
    <div className="support-heading"><h2>Una familia que se organiza</h2><p>Comparte acceso con cuentas registradas. Solo el propietario administra permisos y modifica la ficha.</p></div>
    {!item ? <EmptyState title="Aún no tienes mascotas propias ni compartidas">Registra una mascota en «Mis mascotas» o pide a su propietario que comparta el acceso con el correo de tu cuenta.</EmptyState> : <>
      <label className="support-select">Mascota<select value={item.pet.id} onChange={e => setSelected(e.target.value)}>{pets.map(entry => <option key={entry.pet.id} value={entry.pet.id}>{entry.pet.name} · {roleLabel[entry.role]}</option>)}</select></label>
      <FamilyDetails key={`${item.pet.id}-${item.role}-${item.expiresAt}`} item={item} onRefresh={onRefresh} />
    </>}
  </>;
}

function FamilyDetails({item, onRefresh}: {item: FamilyPet; onRefresh: () => void}) {
  const [care, setCare] = useState<PetCare>({history: [], reminders: []}); const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [revision, setRevision] = useState(0);
  const [sharing, setSharing] = useState(false); const [adding, setAdding] = useState<'care' | 'reminder' | null>(null); const [busy, setBusy] = useState('');
  const canCare = item.role !== 'viewer';
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    Promise.all([supportApi.care(item.pet.id), item.owner ? supportApi.members(item.pet.id) : Promise.resolve([])]).then(([value, list]) => { if (active) { setCare(value); setMembers(list); } })
      .catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [item.pet.id, item.owner, revision]);
  async function action(id: string, run: () => Promise<unknown>) {
    if (busy) return; setBusy(id);
    try { await run(); setRevision(v => v + 1); onRefresh(); toast.success('Cambio guardado.'); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(''); }
  }
  function saved() { setAdding(null); setSharing(false); setRevision(v => v + 1); onRefresh(); toast.success('Guardado en la cuenta de la familia.'); }
  return <>
    <p className="support-permission"><Lock size={16} />{roleLabel[item.role]}{item.expiresAt && ` · Vence el ${fullDateLabel(item.expiresAt)}`}. Los accesos se comprueban en el servidor.</p>
    {!item.owner && <article className="support-card"><h3>{item.pet.name}</h3><p>{item.pet.species} · {item.pet.breed || 'Raza sin registrar'} · {item.pet.neighborhood || 'Sector sin registrar'}</p><p>{item.pet.publicNotes || 'Sin descripción pública.'}</p><p className="field-help">Las notas privadas y el microchip del propietario permanecen ocultos.</p></article>}
    {loading ? <p role="status" className="support-loading">Cargando accesos y cuidados…</p> : error ? <><FormError message={error} /><button className="button button-secondary" onClick={() => { setRevision(v => v + 1); onRefresh(); }}>Actualizar mi acceso</button></> : <>
      {item.owner && <section className="support-card"><div className="support-heading-actions"><h3>Quién puede acompañar a {item.pet.name}</h3><button className="button button-secondary" onClick={() => setSharing(true)}><UserPlus size={16} />Compartir acceso</button></div>
        <p className="field-help">Compartir no envía un correo. La persona verá la mascota al entrar a «Familia y cuidados» con su cuenta.</p>
        {!members.length ? <p>No has concedido accesos familiares.</p> : <ul className="support-list">{members.map(member => {
          const inactive = Boolean(member.revokedAt || (member.expiresAt && Date.parse(member.expiresAt) <= Date.now()));
          return <li key={member.id}><div><strong>{member.name}</strong><p>{roleLabel[member.role]} · {member.revokedAt ? 'Revocado' : inactive ? 'Vencido' : 'Activo'}</p>{member.expiresAt && <small>Vence: {fullDateLabel(member.expiresAt)}</small>}</div>{!inactive && <button className="button button-secondary" disabled={Boolean(busy)} onClick={() => void action(member.id, () => supportApi.revokeMember(item.pet.id, member.id))}>{busy === member.id ? 'Revocando…' : 'Revocar acceso'}</button>}</li>;
        })}</ul>}
      </section>}
      <section className="support-card"><div className="support-heading-actions"><h3>Recordatorios internos</h3>{canCare && <button className="button button-secondary" onClick={() => setAdding('reminder')}><CalendarDays size={16} />Añadir recordatorio</button>}</div><p className="field-help">Se consultan dentro de Huella SD; no generan mensajes externos.</p>
        {!care.reminders.length ? <p>No hay cuidados pendientes registrados para esta mascota.</p> : <ul className="support-list">{care.reminders.map(reminder => <li key={reminder.id}><div><strong>{reminder.title}</strong><p>{reminder.kind} · {lostDateLabel(reminder.date)} · {reminder.done ? 'Realizado' : 'Pendiente'}</p></div>{canCare && <button className="button button-secondary" disabled={Boolean(busy)} onClick={() => void action(reminder.id, () => supportApi.completeReminder(item.pet.id, reminder.id, !reminder.done))}><Check size={16} />{busy === reminder.id ? 'Guardando…' : reminder.done ? 'Volver a pendiente' : 'Marcar realizado'}</button>}</li>)}</ul>}
      </section>
      <section className="support-card"><div className="support-heading-actions"><h3>Historial de cuidados</h3>{canCare && <button className="button button-primary" onClick={() => setAdding('care')}>Registrar cuidado</button>}</div><p className="field-help">Los miembros autorizados pueden leer este historial. Registra lo que hicieron, sin incluir credenciales ni información privada de personas.</p>
        {!care.history.length ? <p>El primer cuidado que registres aparecerá aquí con su autor y fecha.</p> : <ol className="support-timeline">{care.history.map(entry => <li key={entry.id}><strong>{entry.title}</strong>{entry.note && <p>{entry.note}</p>}<small>{entry.actorName} · <time dateTime={entry.occurredAt}>{fullDateLabel(entry.occurredAt)}</time></small></li>)}</ol>}
      </section>
    </>}
    {sharing && <ShareForm petId={item.pet.id} onClose={() => setSharing(false)} onSaved={saved} />}
    {adding && <CareForm petId={item.pet.id} kind={adding} onClose={() => setAdding(null)} onSaved={saved} />}
  </>;
}

function ShareForm({petId, onClose, onSaved}: {petId: string; onClose: () => void; onSaved: () => void}) {
  const [role, setRole] = useState<FamilyRole>('viewer'); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(''); const form = new FormData(event.currentTarget);
    try { const expiry = String(form.get('expiresAt') || ''); await supportApi.addMember(petId, {email: String(form.get('email') || '').trim(), role, ...(expiry ? {expiresAt: new Date(expiry).toISOString()} : {})}); onSaved(); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return <Modal title="Compartir acceso a la mascota" description="Usa el correo de una cuenta ya registrada en Huella SD. Puedes revocar el acceso cuando lo necesites." onClose={onClose} locked={busy}><form className="form-stack" onSubmit={submit}><fieldset className="form-fields" disabled={busy}>
    <label>Correo de la cuenta *<input name="email" type="email" autoComplete="off" required maxLength={254} /></label>
    <label>Permiso<select value={role} onChange={e => setRole(e.target.value as FamilyRole)}><option value="viewer">Solo lectura</option><option value="editor">Colaborador de cuidados y chat</option><option value="caregiver">Cuidador temporal: cuidados y chat</option></select></label>
    <label>Vencimiento {role === 'caregiver' ? '*' : '(opcional)'}<input name="expiresAt" type="datetime-local" required={role === 'caregiver'} /><small className="field-help">Hora de este dispositivo. Si defines vencimiento, debe ser futuro y dentro de los próximos 30 días.</small></label>
  </fieldset><FormError message={error} /><div className="form-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancelar</button><SubmitButton busy={busy}>Conceder acceso</SubmitButton></div></form></Modal>;
}

function CareForm({petId, kind, onClose, onSaved}: {petId: string; kind: 'care' | 'reminder'; onClose: () => void; onSaved: () => void}) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(''); const form = new FormData(event.currentTarget); const text = (name: string) => String(form.get(name) ?? '').trim();
    try { if (kind === 'care') await supportApi.addCare(petId, {title: text('title'), note: text('note')}); else await supportApi.addReminder(petId, {title: text('title'), kind: text('kind') as ReminderKind, date: text('date')}); onSaved(); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return <Modal title={kind === 'care' ? 'Registrar un cuidado realizado' : 'Añadir recordatorio'} description={kind === 'care' ? 'Se guardará con tu nombre y la fecha actual en el historial compartido.' : 'Organiza un cuidado indicado por la familia o su veterinaria.'} onClose={onClose} locked={busy}>
    <form className="form-stack" onSubmit={submit}><fieldset className="form-fields" disabled={busy}><label>Descripción breve *<input name="title" required minLength={2} maxLength={100} /></label>
      {kind === 'care' ? <label>Detalle (opcional)<textarea name="note" rows={3} maxLength={1000} /></label> : <><label>Tipo<select name="kind"><option>Cita veterinaria</option><option>Vacunación indicada</option><option>Cuidado diario</option><option>Otro</option></select></label><label>Fecha *<input name="date" type="date" required /></label></>}
    </fieldset><FormError message={error} /><div className="form-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancelar</button><SubmitButton busy={busy}>Guardar</SubmitButton></div></form>
  </Modal>;
}
