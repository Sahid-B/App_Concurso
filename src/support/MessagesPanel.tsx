import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, Send, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, FormError, Modal, SubmitButton } from '../components';
import { fullDateLabel } from '../api';
import { supportApi } from '../support-api';
import type { Report, User } from '../types';
import type { BlockedUser, CaseTimeline, ChatAvailability, ChatMessage, Conversation, ConversationDetail, FamilyPet, ReviewStatus } from '../support-types';
import OnlinePeople from './OnlinePeople';

export default function MessagesPanel({user, pets, reports, initialConversationId, chatAvailability}: {user: User; pets: FamilyPet[]; reports: Report[]; initialConversationId?: string; chatAvailability: ChatAvailability}) {
  const [groups, setGroups] = useState<Conversation[]>([]); const [current, setCurrent] = useState(initialConversationId || '');
  const [blocks, setBlocks] = useState<BlockedUser[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const [revision, setRevision] = useState(0); const [creating, setCreating] = useState(false); const [busy, setBusy] = useState('');
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    const selectAvailable = (list: Conversation[]) => {
      setGroups(list);
      setCurrent(value => list.some(group => group.id === value) ? value : list[0]?.id || '');
    };
    let timer: number;
    async function refreshConversations() {
      try {
        const list = await supportApi.conversations();
        if (active) selectAvailable(list);
      } catch { /* El sondeo automático se recupera en la próxima consulta. */ }
      finally { if (active) timer = window.setTimeout(refreshConversations, 5_000); }
    }
    Promise.all([supportApi.conversations(), supportApi.blocks()]).then(([list, blocked]) => {
      if (active) { selectAvailable(list); setBlocks(blocked); }
    })
      .catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    timer = window.setTimeout(refreshConversations, 5_000);
    return () => { active = false; window.clearTimeout(timer); };
  }, [revision]);
  const owned = pets.filter(item => item.owner);
  return <>
    <div className="support-heading support-heading-actions"><div><h2>Coordinar el reencuentro</h2><p>Abre un chat privado o coordina la búsqueda en un grupo por mascota.</p></div>{owned.length > 0 && <button className="button button-primary" onClick={() => setCreating(true)}><MessageCircle size={17} />Crear grupo</button>}</div>
    <OnlinePeople demo={user.demo} availability={chatAvailability} revision={revision} onConversation={chat => {
      setGroups(list => [chat, ...list.filter(item => item.id !== chat.id)]);
      setCurrent(chat.id);
      setRevision(value => value + 1);
    }} />
    {loading ? <p role="status" className="support-loading">Cargando conversaciones…</p> : error ? <><FormError message={error} /><button className="button button-secondary" onClick={() => setRevision(v => v + 1)}>Reintentar</button></> : <>
      {groups.length > 0 ? <><label className="support-select">Conversación<select value={current} onChange={e => setCurrent(e.target.value)}><option value="" disabled>Elige una conversación</option>{groups.map(group => <option value={group.id} key={group.id}>{group.title}</option>)}</select></label>{current && <ConversationView key={current} conversationId={current} user={user} onChanged={() => setRevision(v => v + 1)} />}</> : <EmptyState title="Todavía no tienes conversaciones">Crea un grupo para una mascota propia, recibe una invitación o abre una conversación desde un reporte de encuentro.</EmptyState>}
      {blocks.length > 0 && <section className="support-card"><h3>Cuentas bloqueadas</h3><ul className="support-list">{blocks.map(item => <li key={item.userId}><strong>{item.name}</strong><button className="button button-secondary" disabled={Boolean(busy)} onClick={async () => { setBusy(item.userId); try { await supportApi.unblock(item.userId); setRevision(v => v + 1); toast.success('Bloqueo retirado.'); } catch (e) { toast.error((e as Error).message); } finally { setBusy(''); } }}>{busy === item.userId ? 'Guardando…' : 'Desbloquear'}</button></li>)}</ul></section>}
    </>}
    <CasePanel pets={pets.filter(item => item.role !== 'viewer')} reports={reports} />
    {creating && <CreateGroup pets={owned} onClose={() => setCreating(false)} onCreated={id => { setCreating(false); setCurrent(id); setRevision(v => v + 1); }} />}
  </>;
}

function ConversationView({conversationId, user, onChanged}: {conversationId: string; user: User; onChanged: () => void}) {
  const messageList = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const [detail, setDetail] = useState<ConversationDetail | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const [connection, setConnection] = useState('Conectando…'); const [body, setBody] = useState(''); const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0); const [modal, setModal] = useState<'invite' | 'report' | null>(null); const [actionBusy, setActionBusy] = useState('');
  useEffect(() => {
    let active = true; let stream: EventSource | undefined; setLoading(true); setError(''); setDetail(null);
    supportApi.conversation(conversationId).then(value => {
      if (!active) return; setDetail(value);
      stream = new EventSource(`/api/conversations/${encodeURIComponent(conversationId)}/events`);
      stream.onopen = () => {
        if (!active) return;
        setConnection('Conectado en tiempo real');
        // Recupera mensajes recibidos durante una interrupción o entre GET y SSE.
        void supportApi.conversation(conversationId).then(fresh => {
          if (active) setDetail(current => {
            const messages = [...fresh.messages];
            for (const message of current?.messages ?? []) if (!messages.some(item => item.id === message.id)) messages.push(message);
            messages.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
            return {...fresh, messages: messages.slice(-200)};
          });
        }).catch(e => { if (active && (e.status === 401 || e.status === 404)) { stream?.close(); setDetail(null); setError(e.message); } });
      };
      stream.addEventListener('message', event => {
        try { const message = JSON.parse((event as MessageEvent).data) as ChatMessage;
          if (active) setDetail(current => current && !current.messages.some(item => item.id === message.id) ? {...current, messages: [...current.messages, message]} : current);
        } catch { if (active) setConnection('No se pudo leer una actualización. Recarga la conversación.'); }
      });
      stream.addEventListener('access-revoked', () => { stream?.close(); if (active) { setDetail(null); setError('Tu sesión o permiso para esta conversación dejó de estar activo.'); setConnection('Sin acceso'); } });
      stream.onerror = () => { if (active) { setConnection('Conexión interrumpida. Reintentando…');
        void supportApi.conversation(conversationId).catch(e => { if (active && (e.status === 401 || e.status === 404)) { stream?.close(); setDetail(null); setError(e.message); } });
      } };
    }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; stream?.close(); };
  }, [conversationId, revision]);
  useEffect(() => { if (atBottom.current && messageList.current) messageList.current.scrollTop = messageList.current.scrollHeight; }, [detail?.messages.length]);
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy || !body.trim()) return; setBusy(true);
    try { const message = await supportApi.send(conversationId, body.trim()); setBody(''); setDetail(current => current && !current.messages.some(item => item.id === message.id) ? {...current, messages: [...current.messages, message]} : current); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  async function participantAction(id: string, block: boolean) {
    if (actionBusy) return; setActionBusy(id);
    try { if (block) await supportApi.block(id); else await supportApi.removeParticipant(conversationId, id); setRevision(v => v + 1); onChanged(); toast.success(block ? 'Cuenta bloqueada. No se intercambiarán mensajes en grupos compartidos.' : 'Participante retirado.'); }
    catch (e) { toast.error((e as Error).message); } finally { setActionBusy(''); }
  }
  return <section className="support-card support-chat" aria-label="Conversación privada">
    {loading ? <p role="status">Abriendo conversación…</p> : error ? <><FormError message={error} /><button className="button button-secondary" onClick={() => setRevision(v => v + 1)}>Comprobar mi acceso</button></> : detail && <>
      <div className="support-heading-actions"><div><h3>{detail.conversation.title}</h3><p role="status" className="field-help">{connection}</p></div><div className="support-actions">{!detail.conversation.direct && detail.conversation.ownerId === user.id && <button className="button button-secondary" onClick={() => setModal('invite')}><UserPlus size={16} />Añadir persona</button>}<button className="button button-secondary" onClick={() => setModal('report')}>Reportar conversación</button></div></div>
      <p className="field-help">Se muestran hasta 200 mensajes recientes. Al reconectar se recupera el historial reciente.</p>
      <div ref={messageList} tabIndex={0} onScroll={event => { const el = event.currentTarget; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }} className="support-message-list" role="log" aria-label="Mensajes" aria-live="polite" aria-relevant="additions">
        {!detail.messages.length ? <p className="field-help">Aún no hay mensajes. Acuerda aquí cómo ayudar a esta mascota.</p> : detail.messages.map(message => <article key={message.id} className={`support-message ${message.senderId === user.id ? 'support-message-own' : ''}`}><strong>{message.senderName}{message.senderId === user.id ? ' · Tú' : ''}</strong><p>{message.body}</p><time dateTime={message.createdAt}>{fullDateLabel(message.createdAt)}</time></article>)}
      </div>
      <form className="form-stack support-composer" onSubmit={send} aria-busy={busy}><label>Mensaje<textarea value={body} onChange={e => setBody(e.target.value)} required maxLength={2000} rows={2} placeholder="Escribe a las personas de este grupo" disabled={busy} /></label><button type="submit" className="button button-primary" disabled={busy || !body.trim()}><Send size={17} />{busy ? 'Enviando…' : 'Enviar'}</button></form>
      <details className="support-participants"><summary>Personas con acceso</summary><ul className="support-list">{detail.participants.map(person => <li key={person.id}><span>{person.name}{person.id === user.id ? ' · Tú' : ''}{person.role === 'owner' ? ' · Administra el grupo' : ''}</span>{person.id !== user.id && <div className="support-actions"><button className="button button-secondary" disabled={Boolean(actionBusy)} onClick={() => void participantAction(person.id, true)}>Bloquear</button>{detail.conversation.ownerId === user.id && person.role === 'participant' && <button className="button button-secondary" disabled={Boolean(actionBusy)} onClick={() => void participantAction(person.id, false)}>Retirar</button>}</div>}</li>)}</ul></details>
    </>}
    {modal && <ConversationAction conversationId={conversationId} action={modal} onClose={() => setModal(null)} onSaved={() => { setModal(null); setRevision(v => v + 1); }} />}
  </section>;
}

function CreateGroup({pets, onClose, onCreated}: {pets: FamilyPet[]; onClose: () => void; onCreated: (id: string) => void}) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (busy) return; setBusy(true); setError(''); const form = new FormData(event.currentTarget); try { const group = await supportApi.createConversation(String(form.get('petId')), String(form.get('title')).trim()); onCreated(group.id); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  return <Modal title="Crear un grupo por mascota" description="Solo su propietario administra las invitaciones. Los familiares con permiso de chat podrán acceder mientras su permiso siga activo." onClose={onClose} locked={busy}><form className="form-stack" onSubmit={submit}><fieldset className="form-fields" disabled={busy}><label>Mascota<select name="petId">{pets.map(item => <option key={item.pet.id} value={item.pet.id}>{item.pet.name}</option>)}</select></label><label>Nombre del grupo *<input name="title" required minLength={2} maxLength={80} placeholder="Buscar a Luna en Los Rosales" /></label></fieldset><FormError message={error} /><div className="form-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancelar</button><SubmitButton busy={busy}>Crear grupo</SubmitButton></div></form></Modal>;
}

function ConversationAction({conversationId, action, onClose, onSaved}: {conversationId: string; action: 'invite' | 'report'; onClose: () => void; onSaved: () => void}) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (busy) return; setBusy(true); setError(''); const form = new FormData(event.currentTarget); try { if (action === 'invite') { await supportApi.addParticipant(conversationId, String(form.get('email')).trim()); toast.success('Persona añadida al grupo.'); } else { await supportApi.reportConversation(conversationId, String(form.get('reason')).trim()); toast.success('Reporte registrado como pendiente. No hay atención inmediata.'); } onSaved(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  return <Modal title={action === 'invite' ? 'Añadir una persona' : 'Reportar conversación'} description={action === 'invite' ? 'Debe tener una cuenta registrada. No se envía un correo; verá el grupo dentro de la aplicación.' : 'El reporte quedará guardado para revisión. Esta versión no tiene moderación automática ni atención inmediata.'} onClose={onClose} locked={busy}><form className="form-stack" onSubmit={submit}><fieldset className="form-fields" disabled={busy}>{action === 'invite' ? <label>Correo de la cuenta *<input name="email" type="email" required maxLength={254} /></label> : <label>Motivo *<textarea name="reason" required minLength={5} maxLength={600} rows={3} /></label>}</fieldset><FormError message={error} /><div className="form-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancelar</button><SubmitButton busy={busy}>{action === 'invite' ? 'Añadir al grupo' : 'Registrar reporte'}</SubmitButton></div></form></Modal>;
}

const reviewLabels: Record<ReviewStatus, string> = {new: 'Nuevo', reviewing: 'En revisión', confirmed: 'Confirmado', dismissed: 'Descartado'};
function CasePanel({pets, reports}: {pets: FamilyPet[]; reports: Report[]}) {
  const [selected, setSelected] = useState(pets[0]?.pet.id || ''); const item = pets.find(value => value.pet.id === selected) ?? pets[0];
  const [data, setData] = useState<CaseTimeline>({events: [], reviews: []}); const [loading, setLoading] = useState(false); const [error, setError] = useState(''); const [revision, setRevision] = useState(0); const [note, setNote] = useState(''); const [busy, setBusy] = useState('');
  useEffect(() => {
    if (!item) return; let active = true; setLoading(true); setError(''); setData({events: [], reviews: []});
    supportApi.timeline(item.pet.id).then(value => { if (active) setData(value); }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [item?.pet.id, revision]);
  if (!item) return null;
  async function update(id: string, run: () => Promise<unknown>) { if (busy) return; setBusy(id); try { await run(); setNote(''); setRevision(v => v + 1); toast.success('Bitácora actualizada.'); } catch (e) { toast.error((e as Error).message); } finally { setBusy(''); } }
  return <section className="support-card"><h3>Bitácora del caso y revisión de avistamientos</h3><label className="support-select">Mascota del caso<select value={item.pet.id} onChange={e => setSelected(e.target.value)}>{pets.map(value => <option key={value.pet.id} value={value.pet.id}>{value.pet.name}</option>)}</select></label>
    {loading ? <p role="status">Cargando bitácora…</p> : error ? <><FormError message={error} /><button className="button button-secondary" onClick={() => setRevision(v => v + 1)}>Reintentar bitácora</button></> : <>
      {item.owner && reports.filter(report => report.petId === item.pet.id).map(report => <div key={report.id} className="support-review"><div><strong>{report.location}</strong><p>{report.note}</p></div><label>Revisión<select disabled={Boolean(busy)} value={data.reviews.find(review => review.reportId === report.id)?.status || 'new'} onChange={e => void update(report.id, () => supportApi.review(report.id, e.target.value as ReviewStatus))}>{Object.entries(reviewLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>)}
      {!data.events.length ? <p className="field-help">Aún no hay movimientos registrados en este caso.</p> : <ol className="support-timeline">{data.events.map(event => <li key={event.id}><p>{event.note}</p><small>{event.actorName || 'Aviso recibido'} · <time dateTime={event.createdAt}>{fullDateLabel(event.createdAt)}</time></small></li>)}</ol>}
      <form className="form-stack support-composer" onSubmit={e => { e.preventDefault(); void update('note', () => supportApi.addCaseNote(item.pet.id, note)); }}><label>Añadir nota al caso<textarea required minLength={3} maxLength={600} rows={2} value={note} onChange={e => setNote(e.target.value)} disabled={Boolean(busy)} /></label><button className="button button-secondary" disabled={Boolean(busy) || !note.trim()}>{busy === 'note' ? 'Guardando…' : 'Guardar nota'}</button></form>
    </>}
  </section>;
}
