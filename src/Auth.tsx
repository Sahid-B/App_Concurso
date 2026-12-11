import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Heart, LoaderCircle, Mail, PawPrint } from 'lucide-react';
import { api } from './api';
import { Brand, FormError } from './components';
import SocialSignIn from './SocialSignIn';

const authErrors: Record<string, string> = {
  state: 'El acceso venció o pertenece a otra sesión. Vuelve a intentar.',
  cancelled: 'Cancelaste el acceso con GitHub. Puedes elegir otro método.',
  verified: 'Necesitas un correo principal verificado en GitHub.',
  email: 'Este correo ya tiene una cuenta. Entra con el método con el que la creaste.',
  failed: 'No pudimos completar el acceso con GitHub. Vuelve a intentar.',
};

function initialError() {
  const url = new URL(window.location.href);
  const error = url.searchParams.get('auth_error');
  if (!error) return '';
  return authErrors[error] || authErrors.failed;
}

type AuthFormProps = {
  onAuthenticated: () => Promise<void>;
  allowDemo?: boolean;
};

export function AuthForm({ onAuthenticated, allowDemo = false }: AuthFormProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [localOpen, setLocalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const registering = mode === 'register';
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('auth_error')) return;
    url.searchParams.delete('auth_error');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api(registering ? '/register' : '/login', 'POST', {
        name: String(form.get('name') ?? '').trim(),
        email: String(form.get('email') ?? '').trim(),
        password: String(form.get('password') ?? ''),
      });
      await onAuthenticated();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos abrir tu cuenta. Vuelve a intentar.');
    } finally {
      setBusy(false);
    }
  }

  async function openDemo() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api('/demo', 'POST');
      await onAuthenticated();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos abrir la demostración.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-form">
      {!localOpen ? (
        <>
          <button
            className="button button-primary button-block"
            type="button"
            disabled={busy}
            onClick={() => {
              setLocalOpen(true);
              setMode('register');
              setError('');
            }}
          >
            <Mail size={18} /> Crear cuenta con correo
          </button>
          <SocialSignIn
            busy={busy}
            onBusy={setBusy}
            onError={setError}
            onAuthenticated={onAuthenticated}
          />
          <p className="auth-existing">
            ¿Ya tienes cuenta?{' '}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setLocalOpen(true);
                setMode('login');
                setError('');
              }}
            >
              Inicia sesión
            </button>
          </p>
          <FormError message={error} />
        </>
      ) : (
        <>
          <button
            type="button"
            className="auth-back"
            disabled={busy}
            onClick={() => {
              setLocalOpen(false);
              setError('');
            }}
          >
            <ArrowLeft size={16} /> Otras formas de acceso
          </button>
          <div className="auth-switch" aria-label="Acceso a tu cuenta">
            <button
              type="button"
              aria-pressed={!registering}
              disabled={busy}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              aria-pressed={registering}
              disabled={busy}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              Crear cuenta
            </button>
          </div>
          <form onSubmit={submit} className="form-stack" aria-busy={busy}>
            <fieldset disabled={busy} className="form-fields">
              {registering && (
                <label>
                  Tu nombre
                  <input
                    name="name"
                    required
                    minLength={2}
                    maxLength={80}
                    autoComplete="name"
                    placeholder="¿Cómo te llamas?"
                  />
                </label>
              )}
              <label>
                Correo electrónico
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="tu@correo.com"
                />
              </label>
              <label>
                Contraseña
                <input
                  key={mode}
                  name="password"
                  type="password"
                  required
                  minLength={registering ? 10 : 1}
                  maxLength={128}
                  autoComplete={registering ? 'new-password' : 'current-password'}
                  placeholder={registering ? 'Al menos 10 caracteres' : 'Tu contraseña'}
                  aria-describedby={registering ? 'password-help' : undefined}
                />
              </label>
              {registering && (
                <p className="field-help" id="password-help">
                  Usa al menos 10 caracteres.
                </p>
              )}
            </fieldset>
            <FormError message={error} />
            <button type="submit" className="button button-primary button-block" disabled={busy}>
              {busy ? <LoaderCircle size={18} className="spin" /> : <ArrowRight size={18} />}
              {busy
                ? 'Abriendo tu espacio…'
                : registering
                  ? 'Crear mi cuenta'
                  : 'Entrar a mi cuenta'}
            </button>
          </form>
        </>
      )}
      {allowDemo && (
        <div className="demo-access">
          <span>¿Quieres conocer la aplicación?</span>
          <button
            className="button button-secondary button-block"
            type="button"
            onClick={openDemo}
            disabled={busy}
          >
            <PawPrint size={18} />
            Explorar una demo
          </button>
          <p>La demo usa mascotas y datos ficticios.</p>
        </div>
      )}
    </div>
  );
}

export default function Welcome({ onAuthenticated }: AuthFormProps) {
  return (
    <div className="welcome-page">
      <header className="welcome-header">
        <Brand />
        <span>Santo Domingo de los Tsáchilas</span>
      </header>
      <main className="welcome-layout">
        <section className="welcome-story">
          <span className="eyebrow">SIEMPRE PARTE DE LA FAMILIA</span>
          <h1>
            Su lugar favorito
            <br />
            siempre será <em>contigo.</em>
          </h1>
          <p>
            Guarda su ficha, prepara su identificación QR y mantén cerca la información para volver
            a encontrarse.
          </p>
          <div className="welcome-photo">
            <img
              src="/images/luna.jpg"
              alt="Un golden retriever al aire libre"
              width={900}
              height={900}
            />
            <span>
              <Heart size={18} />
              Cada huella importa.
            </span>
          </div>
        </section>
        <section className="welcome-card" aria-labelledby="welcome-heading">
          <h2 id="welcome-heading">Un espacio para su pequeña familia.</h2>
          <p className="muted">Entra a tu cuenta o crea una para guardar sus fichas.</p>
          <AuthForm onAuthenticated={onAuthenticated} allowDemo />
        </section>
      </main>
    </div>
  );
}
