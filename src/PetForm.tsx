import { useRef, useState, type FormEvent } from 'react';
import { Check, Eye, ImagePlus, Lock, PawPrint, Users } from 'lucide-react';
import { huellaApi } from './api';
import { FormError, Modal, SubmitButton } from './components';
import type { Pet, PetInput } from './types';

const SAMPLE_PHOTOS = [
  { src: '/images/luna.jpg', label: 'Perra dorada' },
  { src: '/images/milo.jpg', label: 'Gato anaranjado' },
  { src: '/images/rocky.jpg', label: 'Perro mestizo' },
  { src: '/images/nala.jpg', label: 'Gata atigrada' },
];
const MAX_PHOTO_BYTES = 2_000_000;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No pudimos leer la imagen.'));
    reader.readAsDataURL(file);
  });
}

export default function PetForm({ onClose, onCreated }: { onClose: () => void; onCreated: (pet: Pet) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<'home' | 'lost'>('home');
  const [photoError, setPhotoError] = useState('');
  const [photo, setPhoto] = useState(SAMPLE_PHOTOS[0].src);
  const [ownPhoto, setOwnPhoto] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  async function pickFile(file: File | undefined) {
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) return setPhotoError('Esa foto no es JPG, PNG ni WebP. Elige otra.');
    if (file.size > MAX_PHOTO_BYTES) return setPhotoError('Esa foto pesa más de 2 MB. Elige una más ligera.');
    try {
      const dataUrl = await readAsDataUrl(file);
      setOwnPhoto(dataUrl);
      setPhoto(dataUrl);
      setPhotoError('');
    } catch (e) {
      setPhotoError((e as Error).message);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const text = (field: string) => String(form.get(field) ?? '').trim();
    const input: PetInput = {
      name: text('name'),
      species: text('species') === 'Gato' ? 'Gato' : 'Perro',
      breed: text('breed'),
      age: text('age'),
      sex: text('sex') === 'Macho' ? 'Macho' : 'Hembra',
      color: text('color'),
      photo,
      status,
      neighborhood: text('neighborhood'),
      lastSeen: status === 'lost' ? text('lastSeen') : '',
      publicNotes: text('publicNotes'),
      privateNotes: text('privateNotes'),
      microchip: text('microchip'),
      contactName: text('contactName'),
      contactPhone: text('contactPhone'),
      showPhone: form.get('showPhone') === 'on',
      publishCommunity: status === 'lost' && form.get('publishCommunity') === 'on',
    };
    try {
      onCreated(await huellaApi.createPet(input));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Registrar una mascota" description="Creamos su ficha y su QR. Tú eliges qué se ve en la ficha pública." onClose={onClose} wide>
      <form onSubmit={submit} className="form-stack pet-form" noValidate={false}>
        <fieldset className="form-section">
          <legend><Eye size={15} />Se ve en su ficha pública</legend>
          <div className="form-grid">
            <label>Su nombre <span className="req">obligatorio</span>
              <input name="name" required maxLength={40} autoComplete="off" placeholder="Luna" />
            </label>
            <label>Especie
              <select name="species" defaultValue="Perro">
                <option value="Perro">Perro</option>
                <option value="Gato">Gato</option>
              </select>
            </label>
          </div>
          <div className="form-grid">
            <label>Sexo
              <select name="sex" defaultValue="Hembra">
                <option value="Hembra">Hembra</option>
                <option value="Macho">Macho</option>
              </select>
            </label>
            <label>Raza <span className="opt">opcional</span>
              <input name="breed" maxLength={60} placeholder="Mestiza" />
            </label>
          </div>
          <div className="form-grid">
            <label>Edad <span className="opt">opcional</span>
              <input name="age" maxLength={30} placeholder="3 años" />
            </label>
            <label>Color <span className="opt">opcional</span>
              <input name="color" maxLength={60} placeholder="Dorado" />
            </label>
          </div>
          <label>Sector o barrio <span className="opt">opcional</span>
            <input name="neighborhood" maxLength={80} placeholder="Los Rosales" />
            <small className="field-help">Ayuda a quien la encuentre a ubicarse. No publicamos tu dirección exacta.</small>
          </label>
          <div className="field" role="group" aria-labelledby="photo-label">
            <span className="field-label" id="photo-label">Su foto</span>
            <div className="photo-picker">
              {SAMPLE_PHOTOS.map(sample => (
                <button
                  type="button"
                  key={sample.src}
                  className={`photo-option ${photo === sample.src ? 'selected' : ''}`}
                  aria-pressed={photo === sample.src}
                  onClick={() => setPhoto(sample.src)}
                >
                  <img src={sample.src} alt={`Imagen de ejemplo: ${sample.label}`} width="120" height="120" />
                  {photo === sample.src && <span className="photo-check"><Check size={14} /></span>}
                </button>
              ))}
              {ownPhoto && (
                <button
                  type="button"
                  className={`photo-option ${photo === ownPhoto ? 'selected' : ''}`}
                  aria-pressed={photo === ownPhoto}
                  onClick={() => setPhoto(ownPhoto)}
                >
                  <img src={ownPhoto} alt="La foto que subiste" width="120" height="120" />
                  {photo === ownPhoto && <span className="photo-check"><Check size={14} /></span>}
                </button>
              )}
              <button type="button" className="photo-option photo-upload" onClick={() => fileInput.current?.click()}>
                <ImagePlus size={20} />
                <span>Subir foto</span>
              </button>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="visually-hidden"
              aria-label="Subir una foto desde este dispositivo"
              onChange={event => { void pickFile(event.target.files?.[0]); event.target.value = ''; }}
            />
            <FormError message={photoError} />
            <small className="field-help">JPG, PNG o WebP de hasta 2 MB. Las cuatro primeras son imágenes de ejemplo.</small>
          </div>
          <label>Mensaje para quien la encuentre <span className="opt">opcional</span>
            <textarea name="publicNotes" maxLength={400} rows={3} placeholder="Soy cariñosa. Si me encuentras, acércate con calma y avisa a mi familia." />
          </label>
        </fieldset>

        <fieldset className="form-section">
          <legend><PawPrint size={15} />Cómo contactar a su familia</legend>
          <div className="form-grid">
            <label>Nombre de contacto <span className="opt">opcional</span>
              <input name="contactName" maxLength={60} placeholder="Familia de Luna" />
            </label>
            <label>Teléfono <span className="opt">opcional</span>
              <input name="contactPhone" maxLength={22} inputMode="tel" autoComplete="tel" placeholder="0999999999" />
            </label>
          </div>
          <label className="check-row">
            <input type="checkbox" name="showPhone" />
            <span>
              Mostrar el teléfono en su ficha pública
              <small className="field-help">Si lo dejas sin marcar, quien la encuentre solo podrá enviarte un avistamiento privado.</small>
            </span>
          </label>
        </fieldset>

        <fieldset className="form-section">
          <legend><Users size={15} />Su situación ahora</legend>
          <div className="status-choice">
            <label className={`status-option ${status === 'home' ? 'selected' : ''}`}>
              <input type="radio" name="status" value="home" checked={status === 'home'} onChange={() => setStatus('home')} />
              <span>
                <strong>En casa</strong>
                <small>Su ficha sirve como identificación.</small>
              </span>
            </label>
            <label className={`status-option ${status === 'lost' ? 'selected' : ''}`}>
              <input type="radio" name="status" value="lost" checked={status === 'lost'} onChange={() => setStatus('lost')} />
              <span>
                <strong>Está perdida</strong>
                <small>Puedes pedir ayuda a la comunidad.</small>
              </span>
            </label>
          </div>
          {status === 'lost' && (
            <div className="lost-extra">
              <label>Última referencia <span className="opt">opcional</span>
                <input name="lastSeen" maxLength={200} placeholder="Cerca del parque del sector, el martes por la tarde" />
              </label>
              <label className="check-row">
                <input type="checkbox" name="publishCommunity" />
                <span>
                  Publicarla en la comunidad de Huella SD
                  <small className="field-help">Se retira automáticamente cuando vuelva a casa.</small>
                </span>
              </label>
            </div>
          )}
        </fieldset>

        <fieldset className="form-section">
          <legend><Lock size={15} />Solo para ti</legend>
          <p className="field-help">Nada de esta sección aparece en la ficha pública ni en la comunidad.</p>
          <label>Microchip <span className="opt">opcional</span>
            <input name="microchip" maxLength={80} placeholder="Número o código" />
          </label>
          <label>Notas privadas <span className="opt">opcional</span>
            <textarea name="privateNotes" maxLength={1000} rows={3} placeholder="Veterinaria de siempre, alergias, costumbres…" />
          </label>
        </fieldset>

        <FormError message={error} />
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose} disabled={busy}>Cancelar</button>
          <SubmitButton busy={busy}>Registrar y ver su QR</SubmitButton>
        </div>
      </form>
    </Modal>
  );
}
