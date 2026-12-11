import { useEffect, useRef, useState } from 'react';
import { Globe2, MapPin } from 'lucide-react';
import { CENTRO, SECTORES_CONOCIDOS, mismoSector, ubicacionDeSector } from './sectores';
import './map.css';

// Mapa de los sectores donde hay ayuda registrada.
//
// Por omisión dibuja un esquema en SVG: no pide nada a la red, funciona sin
// conexión y no depende de que un servicio externo siga en pie el día de la
// demostración. Es un esquema a escala con anillos de distancia, no una
// fotografía de la ciudad, y así se anuncia en pantalla.
//
// Si el equipo configura VITE_CESIUM_TOKEN en .env aparece además un botón que
// carga CesiumJS desde su CDN y muestra el mapa satelital. Se carga solo
// cuando alguien lo pide, porque son varios megabytes, y si falla la descarga
// el esquema sigue ahí. El token nunca se escribe en el código: vive en .env,
// que está en .gitignore.

const LADO = 400;
const PX_POR_KM = 40;
const GRADOS_LAT_POR_KM = 1 / 110.57;
const GRADOS_LNG_POR_KM = 1 / 111.32;

const proyectar = (lat: number, lng: number) => ({
  x: LADO / 2 + ((lng - CENTRO.lng) / GRADOS_LNG_POR_KM) * PX_POR_KM,
  y: LADO / 2 - ((lat - CENTRO.lat) / GRADOS_LAT_POR_KM) * PX_POR_KM,
});

const CESIUM_VERSION = '1.120';
const CESIUM_BASE = `https://cesium.com/downloads/cesiumjs/releases/${CESIUM_VERSION}/Build/Cesium/`;

type CesiumGlobal = { Ion: { defaultAccessToken: string }; Viewer: new (el: HTMLElement, opciones: Record<string, unknown>) => {
  entities: { add: (entidad: Record<string, unknown>) => unknown }; zoomTo: (objetivo: unknown) => void; destroy: () => void;
}; Cartesian3: { fromDegrees: (lng: number, lat: number, alt?: number) => unknown }; Color: Record<string, unknown>;
  LabelStyle: Record<string, unknown>; VerticalOrigin: Record<string, unknown>; Cartesian2: new (x: number, y: number) => unknown };

let cesiumPendiente: Promise<CesiumGlobal> | null = null;

const cargarCesium = () => {
  const yaCargado = (window as unknown as { Cesium?: CesiumGlobal }).Cesium;
  if (yaCargado) return Promise.resolve(yaCargado);
  if (cesiumPendiente) return cesiumPendiente;
  cesiumPendiente = new Promise<CesiumGlobal>((resolver, rechazar) => {
    (window as unknown as { CESIUM_BASE_URL: string }).CESIUM_BASE_URL = CESIUM_BASE;
    const hoja = document.createElement('link');
    hoja.rel = 'stylesheet';
    hoja.href = `${CESIUM_BASE}Widgets/widgets.css`;
    document.head.append(hoja);
    const guion = document.createElement('script');
    guion.src = `${CESIUM_BASE}Cesium.js`;
    guion.async = true;
    guion.onload = () => {
      const cesium = (window as unknown as { Cesium?: CesiumGlobal }).Cesium;
      if (cesium) resolver(cesium);
      else rechazar(new Error('El archivo de Cesium se descargó incompleto.'));
    };
    guion.onerror = () => rechazar(new Error('No se pudo descargar CesiumJS.'));
    document.head.append(guion);
  });
  // Un fallo no debe dejar la promesa en caché: así el botón «Reintentar» vuelve
  // a intentar la descarga en vez de repetir el mismo error para siempre.
  cesiumPendiente.catch(() => { cesiumPendiente = null; });
  return cesiumPendiente;
};

type Props = { sectors: string[]; selected: string; onSelect: (sector: string) => void };

export default function SectorMap({ sectors, selected, onSelect }: Props) {
  const token = import.meta.env.VITE_CESIUM_TOKEN as string | undefined;
  const [satelital, setSatelital] = useState(false);
  const [errorCesium, setErrorCesium] = useState('');
  const contenedor = useRef<HTMLDivElement>(null);

  // Se dibuja la ciudad entera, no solo los sectores con fichas: con dos
  // puntos sueltos el mapa no se entiende. Los sectores sin ayuda registrada
  // salen apagados y no se pueden pulsar, así nadie cree que hay algo ahí.
  const conAyuda = (sector: string) => sectors.some((valor) => mismoSector(valor, sector));
  const extras = sectors
    .filter((sector) => ubicacionDeSector(sector) && !SECTORES_CONOCIDOS.some((c) => mismoSector(c.sector, sector)))
    .map((sector) => ({ sector, punto: ubicacionDeSector(sector)! }));
  const ubicados = [...SECTORES_CONOCIDOS, ...extras];
  const sinUbicacion = sectors.filter((sector) => !ubicacionDeSector(sector));

  useEffect(() => {
    if (!satelital || !token || !contenedor.current) return;
    let vivo = true;
    let visor: { destroy: () => void } | null = null;
    cargarCesium().then((Cesium) => {
      if (!vivo || !contenedor.current) return;
      Cesium.Ion.defaultAccessToken = token;
      const nuevo = new Cesium.Viewer(contenedor.current, {
        animation: false, timeline: false, geocoder: false, homeButton: false,
        sceneModePicker: false, navigationHelpButton: false, baseLayerPicker: false, infoBox: false,
        selectionIndicator: false, fullscreenButton: false,
      });
      visor = nuevo;
      for (const { sector, punto } of ubicados) {
        nuevo.entities.add({
          position: Cesium.Cartesian3.fromDegrees(punto.lng, punto.lat),
          point: { pixelSize: 14, color: Cesium.Color.SEAGREEN, outlineColor: Cesium.Color.WHITE, outlineWidth: 2 },
          label: {
            text: sector, font: '14px sans-serif', fillColor: Cesium.Color.WHITE,
            outlineColor: Cesium.Color.BLACK, outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM, pixelOffset: new Cesium.Cartesian2(0, -16),
          },
        });
      }
      nuevo.zoomTo(Cesium.Cartesian3.fromDegrees(CENTRO.lng, CENTRO.lat, 18000));
    }).catch((fallo: Error) => {
      if (!vivo) return;
      setErrorCesium(fallo.message);
      setSatelital(false);
    });
    return () => { vivo = false; visor?.destroy(); };
    // `ubicados` se recalcula en cada render; la lista de sectores es la que
    // de verdad cambia, así que es la que vigilamos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [satelital, token, sectors.join('|')]);

  const alternar = (sector: string) => onSelect(selected === sector ? '' : sector);

  return (
    <section className="sector-map" aria-labelledby="sector-map-titulo">
      <h3 id="sector-map-titulo" className="visually-hidden">Mapa de sectores con ayuda registrada</h3>
      <div className="sector-map-frame">
        {satelital && token ? (
          <div className="sector-map-globe" ref={contenedor} />
        ) : (
          <svg viewBox={`0 0 ${LADO} ${LADO}`} role="group" aria-label="Esquema de los sectores con ayuda registrada en Santo Domingo">
            {[1, 2, 3, 4].map((parte) => (
              <g key={parte} className="sector-map-grid">
                <line x1={(LADO / 5) * parte} y1={0} x2={(LADO / 5) * parte} y2={LADO} />
                <line x1={0} y1={(LADO / 5) * parte} x2={LADO} y2={(LADO / 5) * parte} />
              </g>
            ))}
            {[1, 3, 5].map((km) => (
              <g key={km}>
                <circle className="sector-map-ring" cx={LADO / 2} cy={LADO / 2} r={km * PX_POR_KM} />
                <text className="sector-map-ring-label" x={LADO / 2 + 4} y={LADO / 2 - km * PX_POR_KM + 13}>{km} km</text>
              </g>
            ))}
            <g className="sector-map-center">
              <circle cx={LADO / 2} cy={LADO / 2} r={4} />
              <text x={LADO / 2} y={LADO / 2 + 18} textAnchor="middle">Centro de la ciudad</text>
            </g>
            {ubicados.map(({ sector, punto }) => {
              const { x, y } = proyectar(punto.lat, punto.lng);
              const alaIzquierda = x > LADO * 0.7;
              const hayAyuda = conAyuda(sector);
              const activo = Boolean(selected) && mismoSector(selected, sector);
              if (!hayAyuda) {
                return (
                  <g key={sector} className="sector-map-pin sector-map-pin-vacio" aria-hidden="true">
                    <circle cx={x} cy={y} r={5} />
                    <text x={alaIzquierda ? x - 11 : x + 11} y={y + 4} textAnchor={alaIzquierda ? 'end' : 'start'}>{sector}</text>
                  </g>
                );
              }
              return (
                <g
                  key={sector}
                  className="sector-map-pin"
                  role="button"
                  tabIndex={0}
                  aria-pressed={activo}
                  aria-label={`Sector ${sector}, con ayuda registrada${activo ? '. Filtro activo, se quitará' : '. Filtrar el directorio por este sector'}`}
                  onClick={() => alternar(sector)}
                  onKeyDown={(evento) => {
                    if (evento.key === 'Enter' || evento.key === ' ') { evento.preventDefault(); alternar(sector); }
                  }}
                >
                  <circle cx={x} cy={y} r={8} />
                  <text x={alaIzquierda ? x - 13 : x + 13} y={y + 4} textAnchor={alaIzquierda ? 'end' : 'start'}>{sector}</text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      <div className="sector-map-actions">
        {token && !satelital && (
          <button type="button" className="button button-secondary" onClick={() => { setErrorCesium(''); setSatelital(true); }}>
            <Globe2 size={16} />Ver mapa satelital
          </button>
        )}
        {token && satelital && (
          <button type="button" className="button button-secondary" onClick={() => setSatelital(false)}>
            <MapPin size={16} />Volver al esquema
          </button>
        )}
        {selected && (
          <button type="button" className="text-button" onClick={() => onSelect('')}>Ver todos los sectores</button>
        )}
      </div>

      {errorCesium && (
        <p className="sector-map-status" role="status">
          No se pudo abrir el mapa satelital ({errorCesium}) Se mantiene el esquema, que no necesita conexión.
        </p>
      )}
      <p className="sector-map-note">
        Los puntos marcan el centro aproximado de cada sector, no la dirección exacta del establecimiento.
        Los sectores en verde tienen ayuda registrada y filtran la lista al pulsarlos; los apagados todavía no.
        La dirección verificable y su fuente están en cada ficha de abajo.
        {sinUbicacion.length > 0 && ` Sin ubicación de referencia todavía: ${sinUbicacion.join(', ')}.`}
      </p>
    </section>
  );
}
