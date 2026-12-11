import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Check,
  Heart,
  House,
  MapPin,
  PawPrint,
  Pencil,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Users,
  LogOut,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  api, ApiError, dateLabel, fullDateLabel, lostDateLabel, publicUrl, todayInEcuador,
} from './api';
import { Brand, EmptyState, Modal, QrDialog } from './components';
import PublicProfile from './PublicProfile';
import Welcome, { AuthForm } from './Auth';
import PetEditor from './PetEditor';
import PetForm from './PetForm';
import LostNoticeForm from './LostNoticeForm';
import type { Dashboard, Pet, PublicPet } from './types';
import FeatureBoundary from './FeatureBoundary';
import { useChatAvailability } from './useChatAvailability';
import './navigation.css';
const SupportHub = lazy(() => import('./SupportHub'));

// Compara sin tildes: en Santo Domingo los sectores se escriben «Bombolí» o
// «Río Verde», y nadie los teclea con tilde en un buscador.
const plainText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es');

type SpeciesFilter = 'Todas' | 'Perro' | 'Gato';
type DateFilter = 'Cualquiera' | 'Semana' | 'Mes' | 'SinFecha';
const DATE_FILTERS: { value: DateFilter; label: string }[] = [
  { value: 'Cualquiera', label: 'Cualquier fecha' },
  { value: 'Semana', label: 'Últimos 7 días' },
  { value: 'Mes', label: 'Últimos 30 días' },
  { value: 'SinFecha', label: 'Sin fecha registrada' },
];

// La fecha de pérdida es un día de calendario en Ecuador, no un instante: se
// compara como texto «YYYY-MM-DD» para no desplazar el día por zona horaria.
const daysBeforeToday = (days: number) => {
  const today = new Date(`${todayInEcuador()}T12:00:00-05:00`);
  today.setDate(today.getDate() - days);
  return today.toISOString().slice(0, 10);
};
const SPECIES_FILTERS: { value: SpeciesFilter; label: string }[] = [
  { value: 'Todas', label: 'Todas' },
  { value: 'Perro', label: 'Perros' },
  { value: 'Gato', label: 'Gatos' },
];

export default function App() {
  const match = window.location.pathname.match(/^\/p\/([A-Za-z0-9_-]+)\/?$/);
  return match ? <PublicProfile token={match[1]} /> : <Workspace />;
}
function Workspace() {
  const [data, setData] = useState<Dashboard>();
  const chatAvailability = useChatAvailability(data?.user.demo ? undefined : data?.user.id);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [accountOpen, setAccountOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [editor, setEditor] = useState<{ pet?: Pet } | null>(null);
  const [lostNotice, setLostNotice] = useState<Pet | null>(null);
  const [page, setPage] = useState('Inicio');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Pet>();
  const [community, setCommunity] = useState<PublicPet[]>([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState('');
  const [species, setSpecies] = useState<SpeciesFilter>('Todas');
  const [lostWhen, setLostWhen] = useState<DateFilter>('Cualquiera');
  const [publicQr, setPublicQr] = useState<PublicPet | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  async function refresh() {
    setData(await api<Dashboard>('/dashboard'));
  }
  useEffect(() => {
    let active = true;
    api<Dashboard>('/dashboard')
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active && !(e instanceof ApiError && e.status === 401)) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function authenticated() {
    await refresh();
    setAccountOpen(false);
    setPage('Inicio');
    setSearch('');
    setSelected(undefined);
    setEditor(null);
    setLostNotice(null);
    setCommunity([]);
    setCommunityError('');
  }

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await api('/logout', 'POST');
      setData(undefined);
      setSelected(undefined);
      setEditor(null);
      setLostNotice(null);
      setAccountOpen(false);
      setPage('Inicio');
      setSearch('');
      setCommunity([]);
      setCommunityError('');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoggingOut(false);
    }
  }

  function applyPet(saved: Pet) {
    setData((current) => {
      if (!current) return current;
      const exists = current.pets.some((pet) => pet.id === saved.id);
      return {
        ...current,
        pets: exists
          ? current.pets.map((pet) => (pet.id === saved.id ? saved : pet))
          : [...current.pets, saved],
      };
    });
    setSelected((current) => (current?.id === saved.id ? saved : current));
  }

  function savedPet(saved: Pet) {
    applyPet(saved);
    setEditor(null);
    setPage('Mis mascotas');
    setSearch('');
    toast.success('La ficha de ' + saved.name + ' quedó guardada.');
  }

  // Cerrar el caso. El servidor retira la publicación comunitaria al pasar a
  // «home», así que no hace falta tocar publishCommunity aquí.
  async function markAtHome(pet: Pet) {
    if (pendingAction) return;
    const action = `home-${pet.id}`;
    setPendingAction(action);
    try {
      const { id: _id, publicToken: _token, createdAt: _createdAt, ...editable } = pet;
      const saved = await api<Pet>(`/pets/${pet.id}`, 'PUT', { ...editable, status: 'home' });
      applyPet(saved);
      toast.success(`${saved.name} ya está en casa. Retiramos su aviso de la comunidad.`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPendingAction(null);
    }
  }
  useEffect(() => {
    if (page !== 'Comunidad') return;
    let active = true;
    setCommunityLoading(true);
    setCommunityError('');
    api<PublicPet[]>('/community')
      .then((result) => {
        if (active) setCommunity(result);
      })
      .catch((e) => {
        if (active) setCommunityError(e.message);
      })
      .finally(() => {
        if (active) setCommunityLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page]);

  async function updateItem(path: string, method: string, body?: unknown) {
    if (pendingAction) return;
    setPendingAction(path);
    try {
      await api(path, method, body);
      await refresh();
      toast.success('Cambio guardado.');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPendingAction(null);
    }
  }
  if (error)
    return (
      <div className="loading-page">
        <Brand />
        <h1>No pudimos abrir tu espacio</h1>
        <p>{error}</p>
        <button className="button button-primary" onClick={() => location.reload()}>
          Volver a intentar
        </button>
      </div>
    );
  if (loading)
    return (
      <div className="loading-page" role="status">
        <Brand />
        <p>Preparando un lugar para sus huellas…</p>
      </div>
    );
  if (!data) return <Welcome onAuthenticated={authenticated} />;
  const pets = data.pets.filter((p) => plainText(p.name).includes(plainText(search)));
  const pending = data.reminders.filter((r) => !r.done);
  const communityMatches = community.filter((p) =>
    plainText(p.name + ' ' + p.neighborhood).includes(plainText(search)),
  );
  const matchesDate = (p: PublicPet, filter: DateFilter) => {
    if (filter === 'Cualquiera') return true;
    if (filter === 'SinFecha') return !p.lostDate;
    if (!p.lostDate) return false;
    return p.lostDate >= daysBeforeToday(filter === 'Semana' ? 7 : 30);
  };
  const bySpecies =
    species === 'Todas' ? communityMatches : communityMatches.filter((p) => p.species === species);
  // Primero el aviso más reciente. Los que aún no tienen fecha van al final:
  // no se inventa un día de pérdida para ordenarlos.
  const communityResults = bySpecies
    .filter((p) => matchesDate(p, lostWhen))
    .slice()
    .sort((a, b) => (b.lostDate || '').localeCompare(a.lostDate || ''));
  const speciesCounts: Record<SpeciesFilter, number> = {
    Todas: communityMatches.filter((p) => matchesDate(p, lostWhen)).length,
    Perro: communityMatches.filter((p) => p.species === 'Perro' && matchesDate(p, lostWhen)).length,
    Gato: communityMatches.filter((p) => p.species === 'Gato' && matchesDate(p, lostWhen)).length,
  };
  const dateCounts = Object.fromEntries(
    DATE_FILTERS.map(({ value }) => [value, bySpecies.filter((p) => matchesDate(p, value)).length]),
  ) as Record<DateFilter, number>;
  const filtersActive = Boolean(search) || species !== 'Todas' || lostWhen !== 'Cualquiera';
  function clearFilters() {
    setSearch('');
    setSpecies('Todas');
    setLostWhen('Cualquiera');
  }
  // «short» solo se muestra en la barra inferior de pantallas estrechas. El
  // nombre completo viaja en aria-label, así que no se pierde para quien use
  // un lector de pantalla.
  const nav = [
    { label: 'Inicio', short: 'Inicio', icon: House },
    { label: 'Mis mascotas', short: 'Mascotas', icon: PawPrint },
    { label: 'Cuidado y agenda', short: 'Cuidados', icon: CalendarDays },
    { label: 'Comunidad', short: 'Comunidad', icon: Users },
    { label: 'Avistamientos', short: 'Avisos', icon: Bell },
    { label: 'Red de apoyo', short: 'Apoyo', icon: Users },
  ];
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Saltar al contenido
      </a>
      <aside className="sidebar">
        <a href="/" className="brand-link">
          <Brand />
        </a>
        <p className="nav-caption">SU MUNDO, MÁS CERCA</p>
        <nav aria-label="Navegación principal">
          {nav.map(({ label, short, icon: Icon }) => (
            <button
              key={label}
              onClick={() => {
                setPage(label);
                setSearch('');
                setSpecies('Todas');
                setLostWhen('Cualquiera');
              }}
              className={`nav-item ${page === label ? 'active' : ''}`}
              aria-current={page === label ? 'page' : undefined}
              aria-label={label}
            >
              <Icon size={20} />
              <span className="nav-label">{label}</span>
              <span className="nav-label-short">{short}</span>
              {label === 'Mis mascotas' && <span className="nav-count">{data.pets.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-note">
          <Heart size={26} />
          <h3>
            Una pequeña huella.
            <br />
            Una gran conexión.
          </h3>
          <p>Cuidar también es estar preparados para volver a encontrarnos.</p>
          <span>Santo Domingo de los Tsáchilas</span>
        </div>
        <div className="user-card">
          <span className="avatar">{data.user.name.slice(0, 1)}</span>
          <div>
            <strong>{data.user.name}</strong>
            <small>{data.user.demo ? 'Espacio de demostración' : 'Mi cuenta'}</small>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <label className="search-box">
            <Search size={18} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                page === 'Comunidad' ? 'Nombre, sector o cooperativa…' : 'Buscar a tu compañero…'
              }
              aria-label={
                page === 'Comunidad'
                  ? 'Buscar mascota por nombre, sector o cooperativa'
                  : 'Buscar mascota por nombre'
              }
              type="search"
              autoComplete="off"
            />
          </label>
          <span className="top-location">
            <MapPin size={16} />
            Santo Domingo, EC
          </span>
          <button
            className="icon-button"
            aria-label="Abrir avistamientos"
            onClick={() => setPage('Avistamientos')}
          >
            <Bell size={21} />
          </button>
          <button
            className="icon-button account-trigger"
            aria-label="Abrir mi cuenta"
            onClick={() => setAccountOpen(true)}
          >
            <UserRound size={21} />
          </button>
        </header>
        <main id="main" tabIndex={-1}>
          <div className="page-heading">
            <div>
              <span className="eyebrow">HOLA, FAMILIA HUELLA</span>
              <h1>{page === 'Inicio' ? 'Su bienestar, tu tranquilidad.' : page}</h1>
              <p>Todo lo importante de quienes hacen tu vida más bonita.</p>
            </div>
            <span className="local-badge">
              <PawPrint size={16} />
              Hecho para Santo Domingo
            </span>
          </div>
          {data.user.demo && (
            <div className="demo-notice">
              <ShieldCheck size={16} />
              Estás explorando una cuenta de prueba. Las mascotas y sus datos son ejemplos.
              <button className="text-button" onClick={() => setAccountOpen(true)}>
                Usar mi cuenta
              </button>
            </div>
          )}
          {page === 'Inicio' && (
            <>
              <section className="hero">
                <div className="hero-copy">
                  <span className="hero-kicker">
                    <Heart size={15} />
                    EL AMOR SIEMPRE ENCUENTRA EL CAMINO
                  </span>
                  <h2>
                    Su lugar favorito
                    <br />
                    siempre será <em>contigo.</em>
                  </h2>
                  <p>
                    Una ficha digital y un QR pueden ser el comienzo de un reencuentro. Mantén su
                    información cerca.
                  </p>
                  <button
                    className="button button-lime"
                    onClick={() => {
                      setPage('Mis mascotas');
                      if (data.pets[0]) setSelected(data.pets[0]);
                      else setEditor({});
                    }}
                  >
                    <QrCode size={18} />
                    Ver su identificación
                  </button>
                  <span className="hero-footnote">
                    <ShieldCheck size={14} />
                    Tú decides qué información compartir
                  </span>
                </div>
                <div className="hero-picture">
                  <img
                    src="/images/luna.jpg"
                    alt="Un golden retriever disfrutando al aire libre"
                    width="900"
                    height="900"
                  />
                  <span className="hero-label">
                    <Heart size={17} fill="currentColor" />
                    Siempre parte de la familia
                  </span>
                </div>
              </section>
              <div className="stats-row">
                <div>
                  <span className="stat-icon">
                    <PawPrint />
                  </span>
                  <p>
                    <strong>{data.pets.length}</strong>
                    <span>Compañeros registrados</span>
                  </p>
                </div>
                <div>
                  <span className="stat-icon purple">
                    <QrCode />
                  </span>
                  <p>
                    <strong>{data.pets.length}</strong>
                    <span>Identificaciones digitales</span>
                  </p>
                </div>
                <div>
                  <span className="stat-icon peach">
                    <CalendarDays />
                  </span>
                  <p>
                    <strong>{pending.length}</strong>
                    <span>Cuidados pendientes</span>
                  </p>
                </div>
              </div>
            </>
          )}
          {(page === 'Inicio' || page === 'Mis mascotas') && (
            <section>
              <div className="section-heading">
                <div>
                  <h2>
                    Tus compañeros de vida <span className="count-pill">{data.pets.length}</span>
                  </h2>
                  <p>Sus datos al día, su familia más cerca.</p>
                </div>
                <button className="button button-primary" onClick={() => setEditor({})}>
                  <Plus size={17} />
                  Añadir mascota
                </button>
              </div>
              <div className="pets-grid">
                {pets.map((pet) => (
                  <article className="pet-card" key={pet.id}>
                    <div className="pet-photo">
                      <img src={pet.photo} alt={pet.name} width="600" height="400" />
                      <span
                        className={`status-badge ${pet.status === 'lost' ? 'status-lost' : ''}`}
                      >
                        <span />
                        {pet.status === 'lost' ? 'Buscando a su familia' : 'En casa'}
                      </span>
                      <button
                        className="pet-qr-button"
                        aria-label={`Ver QR de ${pet.name}`}
                        onClick={() => setSelected(pet)}
                      >
                        <QrCode size={20} />
                      </button>
                    </div>
                    <div className="pet-card-body">
                      <div className="pet-title">
                        <h3>{pet.name}</h3>
                        <span>{pet.sex === 'Hembra' ? '♀' : '♂'}</span>
                      </div>
                      <p>
                        {pet.breed || pet.species} · {pet.age || 'Edad sin registrar'}
                      </p>
                      <span className="location">
                        <MapPin size={14} />
                        {pet.neighborhood || 'Santo Domingo'}
                      </span>
                      {pet.status === 'lost' && <p>
                        {pet.lostDate ? <>Se perdió el <time dateTime={pet.lostDate}>{lostDateLabel(pet.lostDate)}</time>. </> : 'Fecha de pérdida sin registrar. '}
                        {pet.publishCommunity ? 'Aviso publicado en comunidad.' : 'Aviso sin publicar en comunidad.'}
                      </p>}
                      <div className="pet-card-actions">
                        <button
                          className="button button-secondary"
                          onClick={() => setSelected(pet)}
                        >
                          <QrCode size={16} />
                          Ver ficha y QR
                        </button>
                        <button
                          className="icon-button"
                          aria-label={`Editar a ${pet.name}`}
                          onClick={() => setEditor({ pet })}
                        >
                          <Pencil size={18} />
                        </button>
                      </div>
                      {pet.status === 'lost' && (
                        <button
                          className="button button-primary button-block at-home-button"
                          disabled={Boolean(pendingAction)}
                          aria-busy={pendingAction === `home-${pet.id}`}
                          onClick={() => markAtHome(pet)}
                        >
                          <House size={16} />
                          {pendingAction === `home-${pet.id}`
                            ? 'Guardando…'
                            : 'Ya está en casa'}
                        </button>
                      )}
                      <button className="button button-outline button-block lost-notice-button" onClick={() => setLostNotice(pet)}>
                        <MapPin size={16} />{pet.status === 'lost' ? 'Gestionar aviso de pérdida' : 'Activar aviso de pérdida'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              {!pets.length && (
                <EmptyState
                  title={search ? 'No encontramos ese nombre' : 'Aquí empieza su historia'}
                  action={
                    search ? (
                      <button className="button button-secondary" onClick={() => setSearch('')}>
                        Limpiar búsqueda
                      </button>
                    ) : (
                      <button className="button button-primary" onClick={() => setEditor({})}>
                        <Plus size={17} />
                        Registrar mi primera mascota
                      </button>
                    )
                  }
                >
                  {search
                    ? 'Prueba con otro nombre para encontrar a tu compañero.'
                    : 'Añade su fotografía y prepara la identificación que la acompaña.'}
                </EmptyState>
              )}
            </section>
          )}
          {(page === 'Inicio' || page === 'Cuidado y agenda') && (
            <section className="care-section">
              <div className="section-heading">
                <div>
                  <h2>Pequeños cuidados, grandes momentos.</h2>
                  <p>Tu agenda para acompañarles cada día.</p>
                </div>
                <CalendarDays size={22} />
              </div>
              {pending.length ? (
                pending.map((reminder) => (
                  <div className="reminder" key={reminder.id}>
                    <span className="date-box">{dateLabel(reminder.date)}</span>
                    <div>
                      <strong>{reminder.title}</strong>
                      <p>
                        {reminder.kind} · {data.pets.find((p) => p.id === reminder.petId)?.name}
                      </p>
                    </div>
                    <button
                      className="button button-secondary"
                      disabled={Boolean(pendingAction)}
                      aria-busy={pendingAction === `/reminders/${reminder.id}`}
                      onClick={() =>
                        updateItem(`/reminders/${reminder.id}`, 'PATCH', { done: true })
                      }
                    >
                      <Check size={17} />
                      {pendingAction === `/reminders/${reminder.id}` ? 'Guardando…' : 'Realizado'}
                    </button>
                  </div>
                ))
              ) : (
                <EmptyState title="Todo al día">
                  Tus próximos recordatorios aparecerán aquí.
                </EmptyState>
              )}
            </section>
          )}
          {page === 'Comunidad' && (
            <>
              {communityLoading && (
                <p className="inline-status" role="status">
                  Buscando las huellas de la comunidad…
                </p>
              )}
              {communityError && (
                <p className="form-error" role="alert">
                  {communityError}
                </p>
              )}
              <p className="community-intro">
                Una comunidad que ayuda a volver a casa. Las fichas identificadas como demostración
                contienen datos ficticios.
              </p>
              {!communityLoading && !communityError && community.length > 0 && (
                <div className="search-panel">
                <fieldset className="species-filter">
                  <legend className="visually-hidden">Filtrar avisos por especie</legend>
                  {SPECIES_FILTERS.map(({ value, label }) => (
                    <label
                      key={value}
                      className={`species-chip ${species === value ? 'selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="especie"
                        value={value}
                        checked={species === value}
                        onChange={() => setSpecies(value)}
                        className="visually-hidden"
                      />
                      <span>{label}</span>
                      <span className="count-pill">{speciesCounts[value]}</span>
                    </label>
                  ))}
                </fieldset>
                <fieldset className="species-filter date-filter">
                  <legend className="visually-hidden">Filtrar avisos por fecha de pérdida</legend>
                  {DATE_FILTERS.map(({ value, label }) => (
                    <label
                      key={value}
                      className={`species-chip ${lostWhen === value ? 'selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="perdida"
                        value={value}
                        checked={lostWhen === value}
                        onChange={() => setLostWhen(value)}
                        className="visually-hidden"
                      />
                      <span>{label}</span>
                      <span className="count-pill">{dateCounts[value]}</span>
                    </label>
                  ))}
                </fieldset>
                <p className="result-count" role="status" aria-live="polite">
                  {communityResults.length === 1
                    ? '1 aviso publicado coincide'
                    : `${communityResults.length} avisos publicados coinciden`}
                  {filtersActive && (
                    <button className="text-button" onClick={clearFilters}>
                      Quitar filtros
                    </button>
                  )}
                </p>
                </div>
              )}
              {!communityLoading && !communityError && !communityResults.length && (
                <EmptyState
                  title={
                    !community.length
                      ? 'Por ahora no hay avisos publicados'
                      : species !== 'Todas' && !search
                        ? `Ningún aviso de ${species === 'Perro' ? 'perros' : 'gatos'} ahora mismo`
                        : 'Sin coincidencias en la comunidad'
                  }
                  action={
                    filtersActive ? (
                      <button className="button button-secondary" onClick={clearFilters}>
                        Ver todos los avisos
                      </button>
                    ) : undefined
                  }
                >
                  {!community.length
                    ? 'Aquí aparecen las mascotas extraviadas que sus familias deciden publicar.'
                    : 'Prueba con otro nombre, otro sector, otra especie u otra fecha.'}
                </EmptyState>
              )}
              <div className="pets-grid">
                {!communityLoading &&
                  !communityError &&
                  communityResults.map((p) => (
                    <article className="pet-card" key={p.publicToken}>
                      <div className="pet-photo">
                        <img src={p.photo} alt={p.name} width="600" height="400" />
                        <span className="status-badge status-lost">
                          {p.demo ? 'Ejemplo de demostración' : 'Se busca'}
                        </span>
                      </div>
                      <div className="pet-card-body">
                        <h3>{p.name}</h3>
                        <p>{p.breed ? p.species + ' · ' + p.breed : p.species}</p>
                        <p className="location">
                          <MapPin size={15} />
                          {p.neighborhood}
                        </p>
                        {p.lostDate && <p>Se perdió el <time dateTime={p.lostDate}>{lostDateLabel(p.lostDate)}</time></p>}
                        <a
                          className="button button-primary button-block"
                          href={publicUrl(p.publicToken)}
                        >
                          Abrir ficha pública
                        </a>
                        <button
                          className="button button-outline button-block"
                          onClick={() => setPublicQr(p)}
                        >
                          <QrCode size={16} />
                          Ver QR y descargar afiche
                        </button>
                      </div>
                    </article>
                  ))}
              </div>
            </>
          )}
          {page === 'Avistamientos' &&
            (data.reports.length ? (
              <div className="reports-list">
                {data.reports.map((report) => (
                  <article className="report-card" key={report.id}>
                    <span className="eyebrow">
                      {report.petName} · {report.seen ? 'REVISADO' : 'NUEVO AVISO'}
                    </span>
                    <h3>{report.location}</h3>
                    <time className="report-date" dateTime={report.createdAt}>
                      <CalendarDays size={15} />
                      {fullDateLabel(report.createdAt)}
                    </time>
                    <p>{report.note}</p>
                    <p className="muted">
                      {report.name}
                      {report.contact ? ` · ${report.contact}` : ''}
                    </p>
                    {report.coordinates && (
                      <a
                        target="_blank"
                        rel="noreferrer"
                        href={`https://www.google.com/maps?q=${report.coordinates.latitude},${report.coordinates.longitude}`}
                      >
                        Consultar ubicación compartida
                      </a>
                    )}
                    {!report.seen && (
                      <button
                        className="button button-secondary"
                        disabled={Boolean(pendingAction)}
                        aria-busy={pendingAction === `/reports/${report.id}`}
                        onClick={() => updateItem(`/reports/${report.id}`, 'PATCH')}
                      >
                        {pendingAction === `/reports/${report.id}`
                          ? 'Guardando…'
                          : 'Marcar como revisado'}
                      </button>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState title="Tu bandeja está tranquila">
                Los avistamientos enviados desde una ficha pública llegarán aquí. Solo tú puedes
                verlos.
              </EmptyState>
            ))}
          {page === 'Red de apoyo' && <FeatureBoundary><Suspense fallback={<p role="status">Abriendo la red de apoyo…</p>}><SupportHub user={data.user} reports={data.reports} chatAvailability={chatAvailability} onChanged={() => { void refresh().catch(e => toast.error(e.message)); }} /></Suspense></FeatureBoundary>}
          <footer className="workspace-footer">
            <span>
              <PawPrint size={15} />
              Huella SD · Cerca de quienes quieres.
            </span>
            <span>Identificación QR · Cuidado · Comunidad</span>
          </footer>
        </main>
      </div>
      {selected && (
        <QrDialog
          pet={selected}
          demo={data.user.demo}
          onClose={() => setSelected(undefined)}
        />
      )}
      {editor &&
        (editor.pet ? (
          <PetEditor pet={editor.pet} onSaved={savedPet} onClose={() => setEditor(null)} />
        ) : (
          <PetForm
            onClose={() => setEditor(null)}
            onCreated={(pet) => {
              savedPet(pet);
              setSelected(pet);
            }}
          />
        ))}
      {publicQr && (
        <QrDialog pet={publicQr} demo={publicQr.demo} onClose={() => setPublicQr(null)} />
      )}
      {lostNotice && <LostNoticeForm pet={lostNotice} onClose={() => setLostNotice(null)} onSaved={(pet) => {
        savedPet(pet);
        setLostNotice(null);
      }} />}
      {accountOpen && (
        <Modal
          title={data.user.demo ? 'Tu familia, en tu propia cuenta' : 'Mi cuenta'}
          description={
            data.user.demo
              ? 'Accede o crea una cuenta propia. Las mascotas de demostración permanecen en su espacio de prueba.'
              : 'Administra el acceso a las fichas de tu familia.'
          }
          onClose={() => setAccountOpen(false)}
          locked={loggingOut}
        >
          {data.user.demo ? (
            <AuthForm onAuthenticated={authenticated} />
          ) : (
            <div className="account-summary">
              <span className="avatar">{data.user.name.slice(0, 1)}</span>
              <strong>{data.user.name}</strong>
              <p className="muted">{data.user.email}</p>
            </div>
          )}
          <button
            className="button button-secondary button-block logout-button"
            disabled={loggingOut}
            onClick={logout}
          >
            <LogOut size={18} />
            {loggingOut
              ? 'Cerrando sesión…'
              : data.user.demo
                ? 'Salir de la demo'
                : 'Cerrar sesión'}
          </button>
        </Modal>
      )}
    </div>
  );
}
