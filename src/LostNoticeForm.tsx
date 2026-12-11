import { useState, type FormEvent } from 'react';
import { House } from 'lucide-react';
import { huellaApi, todayInEcuador } from './api';
import { FormError, Modal, SubmitButton } from './components';
import type { LostNoticeInput, Pet } from './types';

export function LostNoticeFields({ pet, includeSector = true }: {
  pet?: Pick<Pet, 'lostDate' | 'neighborhood' | 'lastSeen' | 'publishCommunity'>;
  includeSector?: boolean;
}) {
  return <>
    <label>Fecha de pérdida <span className="req">obligatoria</span>
      <input name="lostDate" type="date" required max={todayInEcuador()} defaultValue={pet?.lostDate || ''} />
      <small className="field-help">El día en que se perdió, aunque registres el aviso después.</small>
    </label>
    {includeSector && <label>Sector o barrio de pérdida <span className="req">obligatorio</span>
      <input name="neighborhood" required maxLength={80} defaultValue={pet?.neighborhood || ''} placeholder="Por ejemplo, Los Rosales" />
    </label>}
    <label>Última referencia <span className="req">obligatoria</span>
      <input name="lastSeen" required minLength={3} maxLength={200} defaultValue={pet?.lastSeen || ''} placeholder="Cerca del parque del sector" />
      <small className="field-help">Se ve en la ficha pública. Comparte un lugar de referencia y evita tu dirección de casa.</small>
    </label>
    <label className="check-field">
      <input name="publishCommunity" type="checkbox" defaultChecked={pet?.publishCommunity ?? false} />
      <span>Autorizo publicar este aviso en la comunidad de Huella SD.
        <small className="field-help">Sin marcarlo, la ficha del QR indica la pérdida, pero el aviso no aparece en la comunidad. Se retira al confirmar que volvió a casa.</small>
      </span>
    </label>
  </>;
}

export default function LostNoticeForm({ pet, onSaved, onClose }: {
  pet: Pet; onSaved: (pet: Pet) => void; onClose: () => void;
}) {
  const [pending, setPending] = useState<'lost' | 'home' | null>(null);
  const [error, setError] = useState('');

  async function save(input: LostNoticeInput) {
    if (pending) return;
    setPending(input.status);
    setError('');
    try { onSaved(await huellaApi.updateLostNotice(pet.id, input)); }
    catch (e) { setError(e instanceof Error ? e.message : 'No pudimos guardar el aviso.'); }
    finally { setPending(null); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    void save({ status: 'lost', lostDate: text('lostDate'), neighborhood: text('neighborhood'), lastSeen: text('lastSeen'), publishCommunity: form.get('publishCommunity') === 'on' });
  }

  return <Modal title={pet.status === 'lost' ? `Aviso de pérdida de ${pet.name}` : `Activar aviso para ${pet.name}`}
    description="Completa cuándo y dónde se perdió. Tú decides si pides ayuda a la comunidad. No se envían mensajes ni notificaciones externas."
    onClose={onClose} locked={pending !== null}>
    <form className="form-stack" onSubmit={submit} aria-busy={pending !== null}>
      <fieldset className="form-fields" disabled={pending !== null}>
        <LostNoticeFields pet={pet} />
      </fieldset>
      <p className="field-help">El permiso para mostrar tu teléfono se cambia en «Editar ficha» y se mantiene como lo configuraste.</p>
      <FormError message={error} />
      <div className="form-actions">
        <button type="button" className="button button-secondary" disabled={pending !== null} onClick={onClose}>Cancelar</button>
        <SubmitButton busy={pending !== null}>{pet.status === 'lost' ? 'Guardar aviso' : 'Activar aviso'}</SubmitButton>
      </div>
      {pet.status === 'lost' && <div className="return-home">
        <strong>¿Ya volvió con su familia?</strong>
        <p className="field-help">Al confirmarlo, retiramos el aviso de la comunidad y borramos la fecha y referencia de pérdida. Su QR sigue funcionando.</p>
        <button type="button" className="button button-secondary button-block" disabled={pending !== null} onClick={() => void save({ status: 'home' })}>
          <House size={17} />{pending === 'home' ? 'Guardando…' : 'Confirmar que volvió a casa'}
        </button>
      </div>}
    </form>
  </Modal>;
}
