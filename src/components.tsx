import { useEffect, useState, type ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { PawPrint, X, LoaderCircle, CheckCircle2, HeartHandshake, Download } from 'lucide-react';
import QRCode from 'qrcode';
import { publicUrl } from './api';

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
export function QrImage({
  token,
  size = 180,
  downloadName,
}: {
  token: string;
  size?: number;
  downloadName?: string;
}) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setSrc('');
    setFailed(false);
    QRCode.toDataURL(publicUrl(token), {
      width: size * 4,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#153f38', light: '#ffffff' },
    })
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
  if (!src)
    return (
      <span
        style={{ width: size, height: size }}
        className="qr-placeholder"
        role="status"
        aria-label="Preparando código QR"
      />
    );
  const filename = (downloadName || 'mascota').replace(/[^\p{L}\p{N}_-]+/gu, '-');
  return (
    <div className="qr-download">
      <img
        src={src}
        width={size}
        height={size}
        alt="Código QR para abrir la ficha pública de la mascota"
        className="qr-image"
      />
      {downloadName && (
        <a href={src} download={`huella-${filename}.png`} className="button button-secondary">
          <Download size={18} />
          Descargar QR
        </a>
      )}
    </div>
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
