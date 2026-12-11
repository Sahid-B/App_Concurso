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
