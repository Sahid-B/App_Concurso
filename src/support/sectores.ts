// Ubicaciones de referencia de los sectores de Santo Domingo de los Tsáchilas.
//
// Son centroides APROXIMADOS del sector, no la dirección exacta de ningún
// establecimiento. Sirven para orientar a quien busca ayuda («queda al
// noroeste del centro»), no para navegar hasta una puerta. La dirección
// verificable y su fuente siguen viniendo del directorio del servidor; aquí
// solo añadimos dónde cae el sector en el mapa. Si un sector no figura en esta
// tabla la ficha se muestra igual, solo que sin punto en el mapa.
export type Punto = { lat: number; lng: number };

export const CENTRO: Punto = { lat: -0.2533, lng: -79.1753 };

const SECTORES: Record<string, Punto> = {
  'av. quito': CENTRO,
  'centro': CENTRO,
  'santa martha': { lat: -0.2440, lng: -79.1890 },
  'zaracay': { lat: -0.2480, lng: -79.1650 },
  'abraham calazacon': { lat: -0.2420, lng: -79.1570 },
  'rio verde': { lat: -0.2300, lng: -79.1420 },
  'bomboli': { lat: -0.2600, lng: -79.1950 },
  'chiguilpe': { lat: -0.2866, lng: -79.1899 },
  'rio toachi': { lat: -0.2700, lng: -79.1600 },
};

// El directorio escribe «Río Verde» y quien busca escribe «rio verde»: la
// comparación ignora tildes y mayúsculas, igual que el filtro del servidor.
const plano = (texto: string) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

export const ubicacionDeSector = (sector: string): Punto | null =>
  SECTORES[plano(sector)] ?? null;

// Todos los sectores conocidos, para dibujar la ciudad completa aunque hoy
// solo unos pocos tengan ayuda registrada. Los que no la tienen se muestran
// apagados: el mapa se entiende y no inventamos establecimientos.
export const SECTORES_CONOCIDOS: { sector: string; punto: Punto }[] = [
  { sector: 'Av. Quito', punto: SECTORES['av. quito'] },
  { sector: 'Santa Martha', punto: SECTORES['santa martha'] },
  { sector: 'Zaracay', punto: SECTORES['zaracay'] },
  { sector: 'Abraham Calazacón', punto: SECTORES['abraham calazacon'] },
  { sector: 'Río Verde', punto: SECTORES['rio verde'] },
  { sector: 'Bombolí', punto: SECTORES['bomboli'] },
  { sector: 'Chiguilpe', punto: SECTORES['chiguilpe'] },
  { sector: 'Río Toachi', punto: SECTORES['rio toachi'] },
];

export const mismoSector = (a: string, b: string) => plano(a) === plano(b);
