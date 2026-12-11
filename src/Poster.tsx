import QRCode from 'qrcode';
import { lostDateLabel, publicUrl } from './api';
import type { Pet, PublicPet } from './types';

// Sirve tanto para la ficha privada del propietario como para la proyección
// pública que entrega la comunidad: ambas traen todo lo que el cartel imprime.
// `showPhone` solo existe en la ficha privada; en la pública el servidor ya
// excluye el teléfono cuando no hay autorización, así que su presencia basta.
export type PosterPet = Pick<
  PublicPet,
  'name' | 'species' | 'breed' | 'sex' | 'color' | 'photo' | 'status' |
  'neighborhood' | 'lastSeen' | 'lostDate' | 'publicNotes' | 'publicToken' |
  'contactPhone' | 'contactName'
> & Partial<Pick<Pet, 'showPhone'>>;

// Cartel imprimible en A4 a 150 ppp. Se dibuja en un canvas para no añadir
// dependencias. Solo usa datos que ya son públicos en la ficha: el microchip y
// las notas privadas nunca entran aquí, y el teléfono únicamente si el
// propietario autorizó mostrarlo.
const WIDTH = 1240;
const HEIGHT = 1754;
const MARGIN = 72;
const GREEN = '#174d43';
const INK = '#243d37';
const MUTED = '#6b7d74';
const LIME = '#d6edb8';
const CREAM = '#f1f5ec';

const slug = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'mascota';

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No pudimos cargar la fotografía de la ficha.'));
    image.src = src;
  });
}

// Recorta como object-fit: cover, para que la foto no salga deformada.
function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const scale = Math.max(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2.6, drawWidth, drawHeight);
  ctx.restore();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
      continue;
    }
    lines.push(current);
    current = word;
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && current) lines.push(current);
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    if (ctx.measureText(last).width > maxWidth) {
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
      lines[maxLines - 1] = `${last}…`;
    }
  }
  return lines;
}

function paragraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
) {
  const lines = wrap(ctx, text, maxWidth, maxLines);
  lines.forEach((line, index) => ctx.fillText(line, x, y + index * lineHeight));
  return y + lines.length * lineHeight;
}

export async function downloadPoster(pet: PosterPet, demo: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador no permite generar el cartel.');
  // Sin esperar las tipografías, el canvas dibujaría con la de reserva.
  if (document.fonts?.ready) await document.fonts.ready.catch(() => undefined);

  const lost = pet.status === 'lost';
  const link = publicUrl(pet.publicToken);
  const [photo, qr] = await Promise.all([
    loadImage(pet.photo),
    QRCode.toDataURL(link, {
      width: 600,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#153f38', light: '#ffffff' },
    }).then(loadImage),
  ]);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textBaseline = 'top';

  // Franja superior.
  const bandHeight = 168;
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, 0, WIDTH, bandHeight);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 92px Manrope, sans-serif';
  ctx.fillText(lost ? 'SE BUSCA' : 'MI IDENTIFICACIÓN', WIDTH / 2, 38);
  let y = bandHeight;

  if (demo) {
    ctx.fillStyle = LIME;
    ctx.fillRect(0, y, WIDTH, 54);
    ctx.fillStyle = '#44633a';
    ctx.font = '700 25px "DM Sans", sans-serif';
    ctx.fillText('CARTEL DE DEMOSTRACIÓN · DATOS FICTICIOS', WIDTH / 2, y + 15);
    y += 54;
  }

  // Fotografía.
  const photoHeight = 600;
  drawCover(ctx, photo, 0, y, WIDTH, photoHeight);
  y += photoHeight + 46;

  // Nombre y características.
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = '800 104px Manrope, sans-serif';
  ctx.fillText(pet.name, MARGIN, y);
  y += 124;

  const traits = [pet.species, pet.breed, pet.color, pet.sex].filter(Boolean).join(' · ');
  ctx.fillStyle = MUTED;
  ctx.font = '500 36px "DM Sans", sans-serif';
  ctx.fillText(traits, MARGIN, y);
  y += 52;

  const place = pet.neighborhood ? `${pet.neighborhood}, Santo Domingo` : 'Santo Domingo de los Tsáchilas';
  ctx.fillText(place, MARGIN, y);
  y += 52;

  if (lost && pet.lostDate) {
    ctx.fillText(`Se perdió el ${lostDateLabel(pet.lostDate)}`, MARGIN, y);
    y += 52;
  }
  y += 8;

  const textWidth = WIDTH - MARGIN * 2;
  if (lost && pet.lastSeen) {
    ctx.fillStyle = '#fff2e3';
    const boxTop = y;
    ctx.font = '500 32px "DM Sans", sans-serif';
    const lines = wrap(ctx, pet.lastSeen, textWidth - 56, 2);
    const boxHeight = 44 + lines.length * 44;
    ctx.fillRect(MARGIN, boxTop, textWidth, boxHeight);
    ctx.fillStyle = '#8e623a';
    ctx.font = '700 25px "DM Sans", sans-serif';
    ctx.fillText('ÚLTIMA REFERENCIA COMPARTIDA', MARGIN + 28, boxTop + 20);
    ctx.font = '500 32px "DM Sans", sans-serif';
    lines.forEach((line, index) => ctx.fillText(line, MARGIN + 28, boxTop + 58 + index * 44));
    y = boxTop + boxHeight + 34;
  }

  if (pet.publicNotes) {
    ctx.fillStyle = INK;
    ctx.font = '400 34px "DM Sans", sans-serif';
    y = paragraph(ctx, pet.publicNotes, MARGIN, y, textWidth, 48, 3) + 20;
  }

  // Bloque inferior: QR, enlace y contacto autorizado.
  const qrSize = 300;
  const blockTop = HEIGHT - MARGIN - qrSize - 96;
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, blockTop - 44, WIDTH, HEIGHT - blockTop + 44);
  ctx.drawImage(qr, MARGIN, blockTop, qrSize, qrSize);

  const infoX = MARGIN + qrSize + 44;
  const infoWidth = WIDTH - infoX - MARGIN;
  let infoY = blockTop + 6;
  ctx.fillStyle = GREEN;
  ctx.font = '800 44px Manrope, sans-serif';
  ctx.fillText(lost ? 'Si me ves, avisa' : 'Escanea mi código', infoX, infoY);
  infoY += 62;

  ctx.fillStyle = INK;
  ctx.font = '400 30px "DM Sans", sans-serif';
  infoY = paragraph(
    ctx,
    'Escanea el código con la cámara del celular para abrir mi ficha y enviar un aviso privado a mi familia.',
    infoX,
    infoY,
    infoWidth,
    40,
    3,
  );
  infoY += 14;

  ctx.fillStyle = MUTED;
  ctx.font = '500 25px "DM Sans", sans-serif';
  infoY = paragraph(ctx, link, infoX, infoY, infoWidth, 34, 2);

  if ((pet.showPhone ?? true) && pet.contactPhone) {
    infoY += 12;
    ctx.fillStyle = GREEN;
    ctx.font = '700 36px "DM Sans", sans-serif';
    ctx.fillText(
      `${pet.contactName || 'Mi familia'}: ${pet.contactPhone}`,
      infoX,
      Math.min(infoY, HEIGHT - MARGIN - 86),
    );
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = MUTED;
  ctx.font = '500 24px "DM Sans", sans-serif';
  ctx.fillText('Huella SD · Santo Domingo de los Tsáchilas', WIDTH / 2, HEIGHT - MARGIN - 28);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('No pudimos generar la imagen del cartel.');
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `cartel-huella-sd-${slug(pet.name)}.png`;
  anchor.click();
  URL.revokeObjectURL(url);
}
