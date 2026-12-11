import { useEffect, useState, type ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import {
  PawPrint,
  X,
  LoaderCircle,
  CheckCircle2,
  HeartHandshake,
  Download,
  Copy,
  ExternalLink,
  Info,
  Printer,
} from 'lucide-react';
import QRCode from 'qrcode';
import { publicUrl } from './api';
import { toast } from 'sonner';
import type { PosterPet } from './Poster';

const QR_STYLE = {
  margin: 2,
  errorCorrectionLevel: 'M' as const,
  color: { dark: '#153f38', light: '#ffffff' },
};
const fileSlug = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'mascota';
function isLocalOrigin() {
  const host = window.location.hostname;
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.local') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  );
}

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <span className={`brand ${light ? 'brand-light' : ''}`}>
      <span className="brand-mark">
        <PawPrint size={25} strokeWidth={2.3} />
      </span>
      <span>
        huella<span className="brand-dot">.</span>
        <small>SANTO DOMINGO</small>
      </span>
    </span>
  );
}
export function Modal({
  title,
  description,
  children,
  onClose,
  wide = false,
  locked = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  locked?: boolean;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !locked) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="modal-backdrop" />
        <Dialog.Viewport className="modal-viewport">
          <Dialog.Popup className={`modal ${wide ? 'modal-wide' : ''}`}>
            <div className="modal-heading">
              <div>
                <Dialog.Title>{title}</Dialog.Title>
                <Dialog.Description>
                  {description || 'Tu información, siempre a mano.'}
                </Dialog.Description>
              </div>
              <Dialog.Close className="icon-button" aria-label="Cerrar ventana" disabled={locked}>
                <X size={21} />
              </Dialog.Close>
            </div>
            {children}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function QrImage({ token, size = 180 }: { token: string; size?: number }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setSrc('');
    setFailed(false);
    QRCode.toDataURL(publicUrl(token), { width: size * 2, ...QR_STYLE })
      .then((value) => {
        if (active) setSrc(value);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [token, size]);
  if (failed)
    return (
      <p className="form-error" role="alert">
        No se pudo generar el QR. Puedes abrir o copiar el enlace de la ficha.
      </p>
    );
  return src ? (
    <img
      src={src}
      width={size}
      height={size}
      alt="Código QR para abrir la ficha pública de la mascota"
      className="qr-image"
    />
  ) : (
    <span
      style={{ width: size, height: size }}
      className="qr-placeholder"
      role="status"
      aria-label="Preparando código QR"
    />
  );
}
export function QrDialog({
  pet,
  demo = false,
  onClose,
}: {
  // Acepta la ficha privada y también la proyección pública de la comunidad.
  pet: PosterPet;
  demo?: boolean;
  onClose: () => void;
}) {
  const { name, publicToken: token } = pet;
  const [poster, setPoster] = useState(false);
  const link = publicUrl(token);
  const local = isLocalOrigin();
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Enlace copiado.');
    } catch {
      toast.error('No se pudo copiar. Selecciona el enlace y cópialo a mano.');
    }
  }
  async function download() {
    try {
      const image = await QRCode.toDataURL(link, { width: 1024, ...QR_STYLE });
      const anchor = document.createElement('a');
      anchor.href = image;
      anchor.download = `huella-sd-${fileSlug(name)}.png`;
      anchor.click();
      toast.success('QR preparado para descargar.');
    } catch {
      toast.error('No pudimos generar la imagen del QR.');
    }
  }
  return (
    <Modal
      title={`La huella de ${name}`}
      description="Este QR abre su ficha pública. Las notas privadas, el microchip y los avistamientos quedan en tu cuenta."
      onClose={onClose}
    >
      <div className="qr-dialog">
        <QrImage token={token} />
        <p className="small muted">Apunta la cámara del celular al código, o comparte el enlace.</p>
        <p className="qr-link" title={link}>
          {link}
        </p>
        <div className="qr-actions">
          <a className="button button-primary" href={link} target="_blank" rel="noreferrer">
            <ExternalLink size={17} />
            Abrir ficha
          </a>
          <button className="button button-secondary" onClick={copy}>
            <Copy size={17} />
            Copiar enlace
          </button>
          <button className="button button-secondary" onClick={download}>
            <Download size={17} />
            Descargar QR
          </button>
          <button
            className="button button-secondary"
            onClick={async () => {
              setPoster(true);
              try {
                const { downloadPoster } = await import('./Poster');
                await downloadPoster(pet, demo);
                toast.success('Cartel listo para imprimir.');
              } catch (e) {
                toast.error((e as Error).message);
              } finally {
                setPoster(false);
              }
            }}
            disabled={poster}
            aria-busy={poster}
          >
            <Printer size={17} />
            {poster ? 'Preparando…' : 'Descargar cartel'}
          </button>
        </div>
        <p className="qr-hint">
          <Info size={15} />
          {local
            ? 'Esta dirección pertenece a tu computadora o a tu red local: otro celular solo podrá abrirla si está en la misma red. Para usarla fuera de casa hace falta publicar la aplicación en una dirección de internet.'
            : 'Para imprimirla en su placa o collar, descarga el PNG y comprueba antes que el enlace abra su ficha desde otro dispositivo.'}
        </p>
      </div>
    </Modal>
  );
}
export function SubmitButton({
  busy,
  children,
  className = 'button button-primary',
}: {
  busy: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button className={className} type="submit" disabled={busy}>
      {busy ? <LoaderCircle size={18} className="spin" /> : <CheckCircle2 size={18} />}
      {busy ? 'Guardando…' : children}
    </button>
  );
}
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <HeartHandshake size={32} />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}
export function FormError({ message }: { message: string }) {
  return message ? (
    <p className="form-error" role="alert">
      {message}
    </p>
  ) : null;
}
