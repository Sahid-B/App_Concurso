import { useEffect, useRef, useState } from 'react';
import { Github, LoaderCircle } from 'lucide-react';
import { api } from './api';

type GoogleIdentity = {
  initialize: (options: {
    client_id: string;
    nonce: string;
    callback: (response: { credential: string }) => void;
    auto_select: boolean;
  }) => void;
  renderButton: (element: HTMLElement, options: Record<string, string | number>) => void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentity } };
  }
}

let sdk: Promise<void> | undefined;
function loadGoogle() {
  if (window.google?.accounts.id) return Promise.resolve();
  if (!sdk) {
    sdk = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      const timeout = window.setTimeout(() => fail(), 15_000);
      function fail() {
        window.clearTimeout(timeout);
        script.remove();
        sdk = undefined;
        reject(new Error('No pudimos cargar Google. Revisa tu conexión o usa otro método.'));
      }
      script.onload = () => {
        window.clearTimeout(timeout);
        if (window.google?.accounts.id) resolve();
        else fail();
      };
      script.onerror = fail;
      document.head.append(script);
    });
  }
  return sdk;
}

export function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65Z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.78-4.59l-7.98-6.19A23.87 23.87 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
      />
    </svg>
  );
}

type Props = {
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onError: (error: string) => void;
  onAuthenticated: () => Promise<void>;
};

export default function SocialSignIn(props: Props) {
  const callbacks = useRef(props);
  callbacks.current = props;
  const googleContainer = useRef<HTMLDivElement>(null);
  const [config, setConfig] = useState<{ googleClientId: string; githubEnabled: boolean }>();
  const [googleState, setGoogleState] = useState<'loading' | 'ready' | 'error' | 'disabled'>(
    'loading',
  );
  const [attempt, setAttempt] = useState(0);
  const [configError, setConfigError] = useState(false);

  useEffect(() => {
    let active = true;
    const abort = new AbortController();
    setGoogleState('loading');
    setConfigError(false);
    async function setup() {
      let configured;
      try {
        configured = await api<{ googleClientId: string; githubEnabled: boolean }>(
          '/auth/config',
          'GET',
          undefined,
          { signal: abort.signal },
        );
        if (!active) return;
        setConfig(configured);
      } catch (error) {
        if (!active) return;
        setConfigError(true);
        setGoogleState('error');
        callbacks.current.onError(
          error instanceof Error ? error.message : 'No pudimos cargar los métodos de acceso.',
        );
        return;
      }
      if (!configured.googleClientId) {
        setGoogleState('disabled');
        return;
      }
      try {
        await loadGoogle();
        if (!active) return;
        const { nonce } = await api<{ nonce: string }>(
          '/auth/google/start',
          'POST',
          {},
          { signal: abort.signal },
        );
        if (!active || !googleContainer.current) return;
        window.google!.accounts.id.initialize({
          client_id: configured.googleClientId,
          nonce,
          auto_select: false,
          callback: async ({ credential }) => {
            if (!active || callbacks.current.busy) return;
            callbacks.current.onBusy(true);
            callbacks.current.onError('');
            try {
              await api('/auth/google', 'POST', { credential });
              if (active) await callbacks.current.onAuthenticated();
            } catch (error) {
              if (active) {
                callbacks.current.onError(
                  error instanceof Error ? error.message : 'No pudimos entrar con Google.',
                );
                setAttempt((value) => value + 1);
              }
            } finally {
              if (active) callbacks.current.onBusy(false);
            }
          },
        });
        googleContainer.current.replaceChildren();
        window.google!.accounts.id.renderButton(googleContainer.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          locale: 'es',
          width: Math.min(400, Math.floor(googleContainer.current.parentElement!.clientWidth)),
        });
        setGoogleState('ready');
      } catch (error) {
        if (!active) return;
        setGoogleState('error');
        callbacks.current.onError(
          error instanceof Error ? error.message : 'No pudimos cargar Google.',
        );
      }
    }
    void setup();
    return () => {
      active = false;
      abort.abort();
    };
  }, [attempt]);

  return (
    <div className="social-access">
      <div
        className="google-access"
        aria-busy={props.busy || googleState === 'loading'}
        inert={props.busy}
      >
        <div ref={googleContainer} className="google-official" hidden={googleState !== 'ready'} />
        {googleState !== 'ready' && (
          <button
            type="button"
            className="button social-button"
            disabled={googleState !== 'error' || props.busy}
            onClick={() => setAttempt((value) => value + 1)}
          >
            {googleState === 'loading' ? (
              <LoaderCircle size={20} className="spin" />
            ) : (
              <GoogleMark />
            )}
            {googleState === 'loading'
              ? 'Cargando Google…'
              : googleState === 'error'
                ? 'Reintentar Google'
                : 'Continuar con Google'}
          </button>
        )}
      </div>
      <button
        type="button"
        className="button social-button github-button"
        disabled={!config?.githubEnabled || props.busy}
        onClick={() => {
          window.location.assign('/api/auth/github/start');
        }}
      >
        <Github size={20} aria-hidden="true" />
        Continuar con GitHub
      </button>
      {config && (!config.googleClientId || !config.githubEnabled) && !configError && (
        <p className="field-help">
          Los métodos deshabilitados aún no están configurados. Puedes usar tu correo.
        </p>
      )}
    </div>
  );
}
