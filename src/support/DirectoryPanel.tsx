import { useEffect, useState } from 'react';
import { BookOpen, MapPin, Phone } from 'lucide-react';
import { EmptyState, FormError } from '../components';
import { lostDateLabel } from '../api';
import { supportApi } from '../support-api';
import SectorMap from './SectorMap';
import type { Directory } from '../support-types';

export default function DirectoryPanel() {
  const [data, setData] = useState<Directory>({items: [], sectors: []});
  const [sector, setSector] = useState(''); const [kind, setKind] = useState(''); const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [revision, setRevision] = useState(0);
  // Escribir disparaba una consulta por tecla. Además de cargar la red sin
  // necesidad, una respuesta lenta anterior podía llegar después de otra más
  // reciente y mostrar resultados que ya no corresponden a lo escrito. La
  // espera agrupa las pulsaciones y «active» descarta las respuestas vencidas.
  useEffect(() => {
    let active = true;
    const consultar = () => {
      setLoading(true); setError('');
      supportApi.directory({sector, kind, q}).then(result => { if (active) setData(result); })
        .catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    };
    if (!q) { consultar(); return () => { active = false; }; }
    const espera = setTimeout(consultar, 250);
    return () => { active = false; clearTimeout(espera); };
  }, [sector, kind, q, revision]);
  return <>
    <div className="support-heading"><h2>Ayuda cerca de tu sector</h2><p>Veterinarias y puntos de apoyo con procedencia visible. Confirma directamente disponibilidad y atención antes de desplazarte.</p></div>
    <SectorMap sectors={data.sectors} selected={sector} onSelect={setSector} />
    <div className="form-stack support-filters">
      <label>Buscar por nombre o servicio<input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Veterinaria, fauna urbana…" /></label>
      <label>Sector<select value={sector} onChange={e => setSector(e.target.value)}><option value="">Todos los sectores</option>{data.sectors.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Tipo de apoyo<select value={kind} onChange={e => setKind(e.target.value)}><option value="">Todos</option><option value="vet">Veterinaria</option><option value="support">Punto de apoyo</option></select></label>
    </div>
    {loading ? <p role="status" className="support-loading">Consultando el directorio…</p> : error ? <><FormError message={error} /><button className="button button-secondary" onClick={() => setRevision(v => v + 1)}>Reintentar consulta</button></> : data.items.length ?
      <div className="support-grid">{data.items.map(item => <article key={item.id} className="support-card">
        <span className="eyebrow"><BookOpen size={14} /> {item.demo ? 'EJEMPLO FICTICIO' : item.kind === 'vet' ? 'VETERINARIA' : 'PUNTO DE APOYO'}</span>
        <h3>{item.name}</h3><p>{item.description}</p><p className="location"><MapPin size={15} />{item.sector}</p>
        {item.address && <p>{item.address}</p>}
        {item.phone && <a className="button button-secondary" href={`tel:${item.phone.replace(/[^0-9+]/g, '')}`}><Phone size={16} />Llamar</a>}
        <footer className="support-source"><a href={item.sourceUrl} target="_blank" rel="noreferrer">Fuente: {item.sourceName}</a><span>Datos consultados el {lostDateLabel(item.updatedAt.slice(0, 10))}</span></footer>
      </article>)}</div> : <EmptyState title="Sin coincidencias en este sector" action={<button className="button button-secondary" onClick={() => { setQ(''); setSector(''); setKind(''); }}>Limpiar filtros</button>}>Prueba otro sector o tipo de servicio. El directorio no representa todos los establecimientos de la ciudad.</EmptyState>}
  </>;
}
