import { useEffect, useMemo, useRef, useState } from 'react';
import { Globe2, MapPin } from 'lucide-react';
import { CENTRO, SECTORES_CONOCIDOS, mismoSector, ubicacionDeSector } from './sectores';
import './map.css';

// Mapa de los sectores donde hay ayuda registrada.
//
// Cesium se carga al abrir el directorio. El esquema local sigue disponible
// si falta configuración, conexión o compatibilidad con WebGL.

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

type CesiumViewer = {
  entities: { add: (entity: Record<string, unknown>) => unknown; removeAll: () => void };
  camera: { setView: (options: { destination: unknown }) => void };
  scene: { pick: (position: unknown) => { id?: { id: string } } | undefined; requestRender: () => void };
  screenSpaceEventHandler: { setInputAction: (callback: (event: { position: unknown }) => void, event: number) => void };
  destroy: () => void;
};
type CesiumGlobal = {
  Ion: { defaultAccessToken: string };
  IonImageryProvider: { fromAssetId: (assetId: number) => Promise<unknown> };
  ImageryLayer: new (provider: unknown) => unknown;
  Viewer: new (element: HTMLElement, options: Record<string, unknown>) => CesiumViewer;
  Cartesian3: { fromDegrees: (lng: number, lat: number, alt?: number) => unknown };
  Color: Record<string, unknown>;
  LabelStyle: Record<string, unknown>;
  VerticalOrigin: Record<string, unknown>;
  ScreenSpaceEventType: { LEFT_CLICK: number };
  Cartesian2: new (x: number, y: number) => unknown;
};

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
    const timeout = window.setTimeout(() => fallar(), 15_000);
    function fallar() {
      window.clearTimeout(timeout);
      guion.remove();
      hoja.remove();
      rechazar(new Error('No se pudo cargar CesiumJS.'));
    }
    guion.onload = () => {
      window.clearTimeout(timeout);
      const cesium = (window as unknown as { Cesium?: CesiumGlobal }).Cesium;
      if (cesium) resolver(cesium);
      else fallar();
    };
    guion.onerror = fallar;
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
  const [satelital, setSatelital] = useState(Boolean(token));
  const [errorCesium, setErrorCesium] = useState(false);
  const [mapa, setMapa] = useState<{ visor: CesiumViewer; cesium: CesiumGlobal }>();
  const contenedor = useRef<HTMLDivElement>(null);
  const seleccionActual = useRef({ selected, onSelect });

  useEffect(() => { seleccionActual.current = { selected, onSelect }; }, [selected, onSelect]);

  // Se dibuja la ciudad entera, no solo los sectores con fichas: con dos
  // puntos sueltos el mapa no se entiende. Los sectores sin ayuda registrada
  // salen apagados y no se pueden pulsar, así nadie cree que hay algo ahí.
  const ubicados = useMemo(() => {
    const conocidos = SECTORES_CONOCIDOS.map(({ sector, punto }) => ({
      sector, punto, filtro: sectors.find(valor => mismoSector(valor, sector)),
    }));
    const extras = sectors.flatMap(sector => {
      const punto = ubicacionDeSector(sector);
      if (!punto || conocidos.some(c => mismoSector(c.sector, sector))) return [];
      return [{ sector, punto, filtro: sector }];
    });
    return [...conocidos, ...extras];
  }, [sectors]);
  const sinUbicacion = sectors.filter((sector) => !ubicacionDeSector(sector));

  useEffect(() => {
    if (!satelital || !token || !contenedor.current) return;
    let vivo = true;
    let visor: CesiumViewer | undefined;
    // Cesium llena de nodos propios el elemento que se le entrega y los borra
    // al destruirse. Si ese elemento es el <div> del JSX, React y Cesium se
    // disputan los mismos hijos y el render acaba en «Failed to execute
    // removeChild», que deja la pantalla en blanco. Por eso Cesium recibe un
    // nodo creado a mano, del que React no sabe nada: cada uno limpia el suyo.
    const anfitrion = document.createElement('div');
    anfitrion.style.width = '100%';
    anfitrion.style.height = '100%';
    contenedor.current.append(anfitrion);
    const timeout = window.setTimeout(() => {
      if (vivo) { setErrorCesium(true); setSatelital(false); }
    }, 22_000);
    setMapa(undefined);
    cargarCesium().then(async (Cesium) => {
      if (!vivo || !contenedor.current) return;
      Cesium.Ion.defaultAccessToken = token;
      const provider = await Cesium.IonImageryProvider.fromAssetId(2);
      if (!vivo || !contenedor.current) return;
      visor = new Cesium.Viewer(anfitrion, {
        animation: false, timeline: false, geocoder: false, homeButton: false,
        sceneModePicker: false, navigationHelpButton: false, baseLayerPicker: false, infoBox: false,
        selectionIndicator: false, fullscreenButton: false,
        baseLayer: new Cesium.ImageryLayer(provider), requestRenderMode: true,
      });
      const current = visor;
      current.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(CENTRO.lng, CENTRO.lat, 18_000) });
      current.screenSpaceEventHandler.setInputAction(({ position }) => {
        const id = current.scene.pick(position)?.id?.id;
        if (typeof id !== 'string' || !id.startsWith('sector:')) return;
        const sector = id.slice('sector:'.length);
        const { selected, onSelect } = seleccionActual.current;
        onSelect(selected === sector ? '' : sector);
      }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
      setMapa({ visor: current, cesium: Cesium });
    }).catch(() => {
      if (!vivo) return;
      setErrorCesium(true);
      setSatelital(false);
    }).finally(() => window.clearTimeout(timeout));
    return () => { vivo = false; window.clearTimeout(timeout); visor?.destroy(); anfitrion.remove(); };
  }, [satelital, token]);

  useEffect(() => {
    if (!satelital || !mapa) return;
    const { visor, cesium } = mapa;
    visor.entities.removeAll();
    for (const { sector, punto, filtro } of ubicados) {
      const active = filtro && selected === filtro;
      visor.entities.add({
        id: filtro ? `sector:${filtro}` : `referencia:${sector}`,
        position: cesium.Cartesian3.fromDegrees(punto.lng, punto.lat),
        point: { pixelSize: active ? 18 : filtro ? 14 : 7, color: active ? cesium.Color.SANDYBROWN : filtro ? cesium.Color.SEAGREEN : cesium.Color.GRAY, outlineColor: cesium.Color.WHITE, outlineWidth: filtro ? 2 : 1 },
        label: {
          text: sector, font: filtro ? '14px sans-serif' : '12px sans-serif', fillColor: filtro ? cesium.Color.WHITE : cesium.Color.LIGHTGRAY,
          outlineColor: cesium.Color.BLACK, outlineWidth: 3, style: cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: cesium.VerticalOrigin.BOTTOM, pixelOffset: new cesium.Cartesian2(0, -16),
        },
      });
    }
    visor.scene.requestRender();
  }, [mapa, satelital, ubicados, selected]);

  const alternar = (sector: string) => onSelect(selected === sector ? '' : sector);

  return (
    <section className="sector-map" aria-labelledby="sector-map-titulo">
      <h3 id="sector-map-titulo" className="visually-hidden">Mapa de sectores con ayuda registrada</h3>
      <div className="sector-map-frame">
        {satelital && token ? (
          <>
            <div className="sector-map-globe" ref={contenedor} aria-label="Mapa satelital de Santo Domingo" />
            {!mapa && <p className="sector-map-loading" role="status">Cargando mapa satelital…</p>}
          </>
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
            {ubicados.map(({ sector, punto, filtro }) => {
              const { x, y } = proyectar(punto.lat, punto.lng);
              const alaIzquierda = x > LADO * 0.7;
              const activo = selected === filtro;
              if (!filtro) {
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
                  onClick={() => alternar(filtro)}
                  onKeyDown={(evento) => {
                    if (evento.key === 'Enter' || evento.key === ' ') { evento.preventDefault(); alternar(filtro); }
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
          <button type="button" className="button button-secondary" onClick={() => { setMapa(undefined); setErrorCesium(false); setSatelital(true); }}>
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
          No se pudo abrir el mapa satelital. Puedes seguir usando el esquema de sectores.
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
