import { useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, LoaderCircle, Save } from 'lucide-react';
import { api } from './api';
import { FormError, Modal } from './components';
import type { Pet, PetInput } from './types';

function initialValues(pet?: Pet): PetInput {
  if (pet) {
    const { id, publicToken, createdAt, ...input } = pet;
    return input;
  }
  return {
    name: '',
    species: 'Perro',
    breed: '',
    age: '',
    sex: 'Hembra',
    color: '',
    photo: '',
    status: 'home',
    neighborhood: '',
    lastSeen: '',
    lostDate: '',
    publicNotes: '',
    privateNotes: '',
    microchip: '',
    contactPhone: '',
    contactName: '',
    showPhone: false,
    publishCommunity: false,
  };
}

async function readPhoto(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Elige una fotografía JPG, PNG o WebP.');
  }
  if (file.size > 2_000_000) throw new Error('La fotografía debe pesar como máximo 2 MB.');
  const value = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No pudimos leer la fotografía. Intenta con otra.'));
    reader.readAsDataURL(file);
  });
  const image = new Image();
  image.src = value;
  try {
    await image.decode();
  } catch {
    throw new Error('La fotografía no se puede abrir. Elige otro archivo.');
  }
  return value;
}

export default function PetEditor({
  pet,
  onSaved,
  onClose,
}: {
  pet?: Pet;
  onSaved: (pet: Pet) => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState<PetInput>(() => initialValues(pet));
  const [busy, setBusy] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [error, setError] = useState('');
  const [photoError, setPhotoError] = useState('');

  function change(event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = event.currentTarget;
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setPhotoError('');
    setReadingPhoto(true);
    try {
      const photo = await readPhoto(file);
      setValues((current) => ({ ...current, photo }));
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'No pudimos abrir la fotografía.');
    } finally {
      setReadingPhoto(false);
      input.value = '';
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || readingPhoto) return;
    if (!values.name.trim()) {
      setError('Escribe el nombre de tu mascota.');
      return;
    }
    if (!values.photo) {
      setError('Añade una fotografía para reconocer a tu mascota.');
      return;
    }
    if (values.showPhone && !values.contactPhone.trim()) {
      setError('Añade un teléfono o desactiva su publicación en la ficha.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const saved = await api<Pet>(pet ? `/pets/${pet.id}` : '/pets', pet ? 'PUT' : 'POST', values);
      onSaved(saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos guardar la ficha. Vuelve a intentar.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={pet ? `Editar la ficha de ${pet.name}` : 'Una nueva huella en tu familia'}
      description="Elige qué información aparece en su ficha pública. Los campos marcados con * son obligatorios."
      onClose={onClose}
      locked={busy}
      wide
    >
      <form className="form-stack pet-editor" onSubmit={submit} aria-busy={busy}>
        <fieldset className="form-fields" disabled={busy}>
          <label className="photo-picker">
            {values.photo ? (
              <img
                src={values.photo}
                alt={`Fotografía de ${values.name || 'tu mascota'}`}
                width={88}
                height={88}
              />
            ) : (
              <span className="photo-picker-placeholder">
                <ImagePlus size={30} />
              </span>
            )}
            <span>
              <strong>
                {readingPhoto
                  ? 'Preparando fotografía…'
                  : values.photo
                    ? 'Cambiar fotografía'
                    : 'Añadir fotografía *'}
              </strong>
              <small>JPG, PNG o WebP · hasta 2 MB</small>
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Fotografía de la mascota"
              onChange={choosePhoto}
              disabled={readingPhoto}
              aria-describedby="photo-error"
            />
          </label>
          <span id="photo-error">
            <FormError message={photoError} />
          </span>
          <div className="form-grid">
            <label>
              Nombre *
              <input
                name="name"
                value={values.name}
                onChange={change}
                required
                maxLength={40}
                placeholder="¿Cómo se llama?"
              />
            </label>
            <label>
              Especie *
              <select name="species" value={values.species} onChange={change}>
                <option>Perro</option>
                <option>Gato</option>
              </select>
            </label>
            <label>
              Sexo *
              <select name="sex" value={values.sex} onChange={change}>
                <option>Hembra</option>
                <option>Macho</option>
              </select>
            </label>
            <label>
              Raza o tipo
              <input
                name="breed"
                value={values.breed}
                onChange={change}
                maxLength={60}
                placeholder="Por ejemplo, mestizo"
              />
            </label>
            <label>
              Edad aproximada
              <input
                name="age"
                value={values.age}
                onChange={change}
                maxLength={30}
                placeholder="Por ejemplo, 2 años"
              />
            </label>
            <label>
              Color
              <input
                name="color"
                value={values.color}
                onChange={change}
                maxLength={60}
                placeholder="Color y marcas distintivas"
              />
            </label>
          </div>
          <label>
            Sector o barrio
            <input
              name="neighborhood"
              value={values.neighborhood}
              onChange={change}
              maxLength={80}
              placeholder="Por ejemplo, Los Rosales"
            />
          </label>
          <label>
            Descripción pública
            <textarea
              name="publicNotes"
              value={values.publicNotes}
              onChange={change}
              maxLength={400}
              rows={3}
              placeholder="Cómo reconocerla y cómo acercarse a ella"
            />
          </label>
          <div className="form-grid">
            <label>
              Nombre de contacto
              <input
                name="contactName"
                value={values.contactName}
                onChange={change}
                maxLength={60}
                placeholder="Nombre que verá quien abra la ficha"
              />
            </label>
            <label>
              Teléfono de contacto
              <input
                name="contactPhone"
                value={values.contactPhone}
                onChange={change}
                type="tel"
                maxLength={22}
                autoComplete="tel"
                placeholder="099 123 4567"
              />
            </label>
          </div>
          <label className="check-field">
            <input
              type="checkbox"
              name="showPhone"
              checked={values.showPhone}
              onChange={(event) =>
                setValues((current) => ({ ...current, showPhone: event.target.checked }))
              }
            />
            <span>
              Autorizo mostrar este teléfono en la ficha pública para recibir llamadas y mensajes.
            </span>
          </label>
          <details className="private-fields">
            <summary>Información privada para mi cuenta</summary>
            <div className="form-fields">
              <label>
                Microchip
                <input name="microchip" value={values.microchip} onChange={change} maxLength={80} />
              </label>
              <label>
                Notas privadas
                <textarea
                  name="privateNotes"
                  value={values.privateNotes}
                  onChange={change}
                  maxLength={1000}
                  rows={3}
                />
              </label>
              <p className="field-help">
                Estos campos permanecen en tu cuenta y se excluyen de la ficha pública.
              </p>
            </div>
          </details>
        </fieldset>
        <FormError message={error} />
        <div className="form-actions">
          <button
            type="button"
            className="button button-secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </button>
          <button type="submit" className="button button-primary" disabled={busy || readingPhoto}>
            {busy || readingPhoto ? (
              <LoaderCircle size={18} className="spin" />
            ) : (
              <Save size={18} />
            )}
            {busy ? 'Guardando…' : readingPhoto ? 'Preparando foto…' : 'Guardar mascota'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
