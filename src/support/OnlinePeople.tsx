import { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { FormError } from '../components';
import { supportApi } from '../support-api';
import type { ChatAvailability, Conversation, OnlineUser } from '../support-types';

export default function OnlinePeople({ demo, availability, revision, onConversation }: {
  demo: boolean;
  availability: ChatAvailability;
  revision: number;
  onConversation: (conversation: Conversation) => void;
}) {
  const [people, setPeople] = useState<OnlineUser[]>();
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [opening, setOpening] = useState('');

  useEffect(() => {
    if (demo) return;
    let active = true;
    let timer: number;
    async function refresh() {
      try {
        const result = await supportApi.onlineUsers();
        if (active) { setPeople(result); setLoadError(''); }
      } catch {
        if (active) { setPeople(undefined); setLoadError('No se pudo comprobar quién está en línea.'); }
      } finally {
        if (active) timer = window.setTimeout(refresh, 5_000);
      }
    }
    void refresh();
    return () => { active = false; window.clearTimeout(timer); };
  }, [demo, revision]);

  async function toggle() {
    setActionError('');
    try {
      await availability.setVisible(!availability.visible);
    } catch (error) {
      setActionError((error as Error).message);
    }
  }

  async function open(userId: string) {
    if (opening) return;
    setOpening(userId);
    setActionError('');
    try {
      onConversation(await supportApi.directConversation(userId));
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      setOpening('');
    }
  }

  return <section className="support-card support-online" aria-labelledby="online-people-heading">
    <div className="support-heading-actions">
      <div>
        <h3 id="online-people-heading">Personas en línea</h3>
        {demo ? <p>Entra con una cuenta propia para chatear con otras personas.</p> :
          <p>{availability.visible ? 'Tu nombre está visible mientras tienes la app abierta.' : 'Activa tu estado para que otros puedan encontrarte y empezar un chat privado.'}</p>}
      </div>
      {!demo && <button type="button" className="button button-secondary" disabled={availability.busy} onClick={() => void toggle()}>
        {availability.busy ? 'Guardando…' : availability.visible ? 'Ocultarme' : 'Aparecer en línea'}
      </button>}
    </div>
    {!demo && (loadError ? <p role="status">{loadError}</p> : people === undefined ? <p role="status">Buscando personas en línea…</p> :
      people.length ? <ul className="support-list support-online-list">
        {people.map(person => <li key={person.id}>
          <span><span className="support-online-dot" aria-hidden="true" /><strong>{person.name}</strong></span>
          <button type="button" className="button button-secondary" aria-label={`Conversar con ${person.name}`} disabled={!availability.visible || Boolean(opening)} onClick={() => void open(person.id)}>
            <MessageCircle size={16} aria-hidden="true" />{opening === person.id ? 'Abriendo…' : 'Conversar'}
          </button>
        </li>)}
      </ul> : <p role="status">Por ahora no hay otras personas en línea.</p>)}
    <FormError message={actionError} />
  </section>;
}
