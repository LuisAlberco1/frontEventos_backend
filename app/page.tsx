'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Categoria, Evento, Pagina } from '../lib/tipos';

export default function Eventos() {
  const { usuario } = useAuth();
  const [pagina, setPagina] = useState<Pagina<Evento> | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  const [buscar, setBuscar] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState('');
  const [orden, setOrden] = useState('titulo');
  const [soloMios, setSoloMios] = useState(false);
  const [numero, setNumero] = useState(1);

  useEffect(() => {
    api<Categoria[]>('/categorias/').then(setCategorias).catch(() => undefined);
  }, []);

  useEffect(() => {
    let vigente = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCargando(true);
    api<Pagina<Evento>>('/eventos/', {
      consulta: { page: numero, search: busqueda, categoria, ordering: orden, mios: soloMios && usuario ? 1 : undefined },
    })
      .then((p) => {
        if (!vigente) return;
        setPagina(p);
        setError(null);
      })
      .catch((e: unknown) => {
        if (!vigente) return;
        setPagina(null);
        setError(e instanceof ApiError ? e.message : 'Error inesperado.');
      })
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
  }, [numero, busqueda, categoria, orden, soloMios, usuario]);

  function aplicarBusqueda(e: React.FormEvent) {
    e.preventDefault();
    setNumero(1);
    setBusqueda(buscar.trim());
  }

  return (
    <>
      <div className="fila" style={{ justifyContent: 'space-between' }}>
        <div>
          <h1>Eventos</h1>
          <p className="sub">Lista pública. Para crear, editar o eliminar necesitas iniciar sesión.</p>
        </div>
        {usuario && <Link className="boton primario" href="/eventos/nuevo">Nuevo evento</Link>}
      </div>

      <form className="filtros" onSubmit={aplicarBusqueda}>
        <div>
          <label htmlFor="buscar">Buscar</label>
          <input id="buscar" placeholder="Título, descripción o lugar" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        </div>
        <div>
          <label htmlFor="filtro-categoria">Categoría</label>
          <select id="filtro-categoria" value={categoria} onChange={(e) => { setNumero(1); setCategoria(e.target.value); }}>
            <option value="">Todas</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="orden">Orden</label>
          <select id="orden" value={orden} onChange={(e) => { setNumero(1); setOrden(e.target.value); }}>
            <option value="titulo">Título (A-Z)</option>
            <option value="-titulo">Título (Z-A)</option>
            <option value="-id">Más recientes</option>
            <option value="id">Más antiguos</option>
          </select>
        </div>
        <button className="primario">Buscar</button>
      </form>
      {usuario && (
        <label style={{ fontWeight: 400, marginBottom: 14 }}>
          <input type="checkbox" style={{ width: 'auto', marginRight: 6 }} checked={soloMios} onChange={(e) => { setNumero(1); setSoloMios(e.target.checked); }} />
          Solo mis eventos
        </label>
      )}

      {error && <div className="aviso error">{error}</div>}
      {cargando && !pagina && <p className="meta">Cargando…</p>}

      {pagina && (
        <>
          <p className="meta">{pagina.count} evento{pagina.count === 1 ? '' : 's'}</p>
          {pagina.results.length === 0 && <div className="aviso info">No hay eventos para mostrar.</div>}
          <div className="tarjetas">
            {pagina.results.map((e) => (
              <article className="tarjeta" key={e.id}>
                <h3><Link href={`/eventos/${e.id}`}>{e.titulo}</Link></h3>
                <p>{e.descripcion.length > 110 ? e.descripcion.slice(0, 110) + '…' : e.descripcion}</p>
                <div>
                  {e.categoria_detalle && <span className="chip cat">{e.categoria_detalle.nombre}</span>}
                  {e.etiquetas_detalle.map((t) => <span className="chip" key={t.id}>{t.nombre}</span>)}
                </div>
                <div className="meta">📍 {e.lugar} · por {e.organizador}</div>
              </article>
            ))}
          </div>
          <div className="paginacion">
            <button disabled={!pagina.previous || cargando} onClick={() => setNumero((n) => n - 1)}>← Anterior</button>
            <span className="meta">Página {numero}</span>
            <button disabled={!pagina.next || cargando} onClick={() => setNumero((n) => n + 1)}>Siguiente →</button>
          </div>
        </>
      )}
    </>
  );
}
