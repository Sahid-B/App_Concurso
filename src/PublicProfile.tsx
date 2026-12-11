import { useEffect, useState, type FormEvent } from 'react';
import { Check, Heart, MapPin, MessageCircle, Navigation, Phone, ShieldCheck, PawPrint } from 'lucide-react';
import { toast } from 'sonner';
import { lostDateLabel, huellaApi } from './api';
import type { PublicPet, SightingInput } from './types';
import { Brand, EmptyState, FormError, Modal, SubmitButton } from './components';

export function PetPublicCard({ pet, onReport }: { pet: PublicPet; onReport?: () => void }) {
  const phone = pet.contactPhone.replace(/[^0-9+]/g, '');
  const whatsapp = phone.replace(/^\+/, '').replace(/^0/, '593');
  return <><div className="public-photo"><img src={pet.photo} alt={pet.name} /><span className={`status-badge ${pet.status === 'lost' ? 'status-lost' : ''}`}>{pet.status === 'lost' ? 'Mi familia me está buscando' : 'Ficha de identificación'}</span></div><div className="public-info"><span className="eyebrow">UNA HUELLA QUE NOS CONECTA</span><h1>Hola, soy {pet.name}<Heart size={25} /></h1><p className="muted">{pet.breed || pet.species} · {pet.sex}{pet.color ? ` · ${pet.color}` : ''}</p><p className="location"><MapPin size={16} />{pet.neighborhood ? `${pet.neighborhood}, Santo Domingo` : 'Santo Domingo de los Tsáchilas'}</p>{pet.publicNotes && <div className="pet-note"><PawPrint size={20} /><p>{pet.publicNotes}</p></div>}{pet.status === 'lost' && (pet.lastSeen || pet.lostDate) && <div className="last-seen">{pet.lostDate && <p><strong>Se perdió el <time dateTime={pet.lostDate}>{lostDateLabel(pet.lostDate)}</time></strong></p>}{pet.lastSeen && <><strong>Última referencia compartida</strong><p>{pet.lastSeen}</p></>}</div>}<h3>Ayúdame a volver con mi familia</h3><p className="muted">{pet.contactName || 'Mi familia'} puede recibir tu aviso de forma privada.</p><div className="public-actions">{onReport && <button className="button button-primary" onClick={onReport}><MapPin size={18} />La vi o la encontré</button>}{phone ? <><a className={`button ${onReport ? 'button-outline' : 'button-primary'}`} href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hola, encontré la ficha de ${pet.name} en Huella SD y quiero comunicarme contigo.`)}`} target="_blank" rel="noreferrer"><MessageCircle size={18} />Escribir por WhatsApp</a><a className="button button-secondary" href={`tel:${phone}`}><Phone size={18} />Llamar</a></> : <p className="small muted">La familia no publicó un teléfono. El aviso es la forma de contactarla.</p>}</div><p className="privacy-note"><ShieldCheck size={15} />Tu reporte y ubicación solo los recibe la familia.</p></div></>;
}
export default function PublicProfile({ token }: { token: string }) {
  const [pet, setPet] = useState<PublicPet | null>(null); const [error, setError] = useState(''); const [reporting, setReporting] = useState(false); const [sent, setSent] = useState(false);
  useEffect(() => { huellaApi.publicPet(token).then(setPet).catch(e => setError(e.message)); }, [token]);
  return <div className="public-page"><header className="public-header"><a href="/" aria-label="Ir a Huella SD"><Brand /></a><span>Un pequeño gesto puede reunir una familia.</span></header><main className="public-shell">{error ? <EmptyState title="No encontramos esta ficha" action={<a className="button button-primary" href="/">Ir al inicio</a>}>{error}</EmptyState> : pet ? <><div className="public-card">{pet.demo && <div className="demo-ribbon">Ficha de demostración · mascota y datos de ejemplo</div>}<PetPublicCard pet={pet} onReport={() => setReporting(true)} />{sent && <p className="success-note" role="status"><Check size={18} /><span><strong>Tu aviso llegó.</strong> Queda en la bandeja privada de su familia; lo verá al abrir su cuenta. Si puedes, quédate cerca de {pet.name}.</span></p>}</div><p className="public-footer">Hecho para conectar mascotas y personas en Santo Domingo.</p></> : <div className="loading-page"><PawPrint className="spin" />Buscando su huella…</div>}</main>{reporting && pet && <ReportForm pet={pet} onClose={() => setReporting(false)} onSent={() => { setReporting(false); setSent(true); }} />}</div>;
}
function ReportForm({ pet, onClose, onSent }: { pet: PublicPet; onClose: () => void; onSent: () => void }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number }>(); const [locating, setLocating] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setBusy(true); setError(''); const form = new FormData(event.currentTarget); const text = (field: string) => String(form.get(field) ?? '').trim(); const sighting: SightingInput = { location: text('location'), note: text('note'), name: text('name'), contact: text('contact'), coordinates }; try { await huellaApi.reportSighting(pet.publicToken, sighting); onSent(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  function locate() { if (!navigator.geolocation) return toast.error('Este navegador no permite compartir ubicación. Escribe una referencia.'); setLocating(true); navigator.geolocation.getCurrentPosition(position => { setCoordinates({ latitude: position.coords.latitude, longitude: position.coords.longitude }); setLocating(false); }, () => { setLocating(false); toast.error('No se pudo obtener tu ubicación. Puedes escribir una referencia.'); }, { timeout: 10_000, maximumAge: 0 }); }
  return <Modal title={`Gracias por ayudar a ${pet.name}`} description="Solo su familia recibe este aviso. No se publica en la comunidad ni se comparte con nadie más." onClose={onClose}><form onSubmit={submit} className="form-stack report-form">
    <label>¿Dónde la viste? <span className="req">obligatorio</span><input name="location" required minLength={3} maxLength={200} placeholder="Barrio, calle o una referencia cercana" /></label>
    <label>Cuéntanos qué pasó <span className="req">obligatorio</span><textarea name="note" required minLength={5} maxLength={600} placeholder="Por ejemplo: está conmigo, lleva un collar verde y se ve tranquila." rows={3} /><small className="field-help">Si está contigo, dilo aquí: es el dato más útil para su familia.</small></label>
    <div className="form-grid">
      <label>Tu nombre <span className="opt">opcional</span><input name="name" maxLength={60} autoComplete="name" /></label>
      <label>Cómo contactarte <span className="opt">opcional</span><input name="contact" maxLength={100} placeholder="Teléfono o correo" /></label>
    </div>
    <div className="locate-row">
      <button type="button" className="button button-secondary" onClick={locate} disabled={locating}><Navigation size={17} />{coordinates ? 'Actualizar mi ubicación' : locating ? 'Obteniendo ubicación…' : 'Compartir mi ubicación'}</button>
      <small className="field-help" role="status" aria-live="polite">{coordinates ? 'Ubicación incluida. Solo la verá su familia en su bandeja privada.' : 'Opcional. Ayuda a ubicar el punto exacto; sin ella basta la referencia escrita.'}</small>
      {coordinates && <button type="button" className="text-button" onClick={() => setCoordinates(undefined)}>Quitar ubicación</button>}
    </div>
    <FormError message={error} />
    <SubmitButton busy={busy}>Enviar aviso a su familia</SubmitButton>
  </form></Modal>;
}
