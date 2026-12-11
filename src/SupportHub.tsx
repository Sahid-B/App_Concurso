import { useEffect, useState, type ReactNode } from 'react';
import { BookOpen, HeartHandshake, MessageCircle, Search } from 'lucide-react';
import { FormError } from './components';
import type { Report, User } from './types';
import { supportApi } from './support-api';
import type { ChatAvailability, FamilyPet } from './support-types';
import DirectoryPanel from './support/DirectoryPanel';
import FoundPanel from './support/FoundPanel';
import FamilyPanel from './support/FamilyPanel';
import MessagesPanel from './support/MessagesPanel';
import './support.css';

export function LoadingState({ children = 'Cargando información…' }: {children?: ReactNode}) {
  return <p className="support-loading" role="status">{children}</p>;
}

export default function SupportHub({ user, reports, chatAvailability, onChanged }: { user: User; reports: Report[]; chatAvailability: ChatAvailability; onChanged: () => void }) {
  const [section, setSection] = useState('Directorio');
  const [pets, setPets] = useState<FamilyPet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [conversationId, setConversationId] = useState('');
  useEffect(() => {
    let active = true;
    if (revision === 0) setLoading(true);
    setError('');
    supportApi.familyPets().then(value => { if (active) setPets(value); })
      .catch(e => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);
  const sections = [
    {name: 'Directorio', icon: BookOpen}, {name: 'Encontradas sin QR', icon: Search},
    {name: 'Mensajes y casos', icon: MessageCircle}, {name: 'Familia y cuidados', icon: HeartHandshake},
  ];
  return <section className="support-hub" aria-label="Red de apoyo">
    <nav className="support-navigation" aria-label="Secciones de la red de apoyo">
      {sections.map(({name, icon: Icon}) => <button key={name} className={`button ${section === name ? 'button-primary' : 'button-secondary'}`} aria-current={section === name ? 'page' : undefined} onClick={() => setSection(name)}><Icon size={17} />{name}</button>)}
    </nav>
    {section === 'Directorio' && <DirectoryPanel />}
    {section === 'Encontradas sin QR' && <FoundPanel onConversation={id => { setConversationId(id); setSection('Mensajes y casos'); }} />}
    {(section === 'Mensajes y casos' || section === 'Familia y cuidados') && <>
      {loading ? <LoadingState /> : error ? <><FormError message={error} /><button className="button button-secondary" onClick={() => setRevision(v => v + 1)}>Volver a intentar</button></> :
        section === 'Familia y cuidados' ? <FamilyPanel pets={pets} onRefresh={() => { setRevision(v => v + 1); onChanged(); }} /> : <MessagesPanel user={user} pets={pets} reports={reports} chatAvailability={chatAvailability} initialConversationId={conversationId} />}
    </>}
  </section>;
}
