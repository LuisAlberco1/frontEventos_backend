'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import type { Categoria, Etiqueta, EventoEntrada } from '../lib/tipos';
import Campo, { ErrorGeneral } from './Campo';

const CAMPOS = ['titulo', 'descripcion', 'lugar', 'categoria', 'etiquetas'];

export default function EventoForm({
  inicial,
  textoBoton,
  alEnviar,
}: {
  inicial?: EventoEntrada;
  textoBoton: string;
  alEnviar: (datos: EventoEntrada) => Promise<void>;
}) {
  const [datos, setDatos] = useState<EventoEntrada>(inicial ?? { titulo: '', descripcion: '', lugar: '', categoria: null, etiquetas: [] });
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    api<Categoria[]>('/categorias/').then(setCategorias).catch(setError);
    api<Etiqueta[]>('/etiquetas/').then(setEtiquetas).catch(setError);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (inicial) setDatos(inicial);
  }, [inicial]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await alEnviar(datos);
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  function alternar(id: number) {
    setDatos((d) => ({ ...d, etiquetas: d.etiquetas.includes(id) ? d.etiquetas.filter((x) => x !== id) : [...d.etiquetas, id] }));
  }

  return (
    <form className="formulario" onSubmit={enviar} noValidate>
      <ErrorGeneral error={error} camposMostrados={CAMPOS} />
      <Campo etiqueta="Título" nombre="titulo" error={error}>
        <input id="titulo" value={datos.titulo} onChange={(e) => setDatos({ ...datos, titulo: e.target.value })} />
      </Campo>
      <Campo etiqueta="Descripción" nombre="descripcion" error={error}>
        <textarea id="descripcion" value={datos.descripcion} onChange={(e) => setDatos({ ...datos, descripcion: e.target.value })} />
      </Campo>
      <Campo etiqueta="Lugar" nombre="lugar" error={error}>
        <input id="lugar" value={datos.lugar} onChange={(e) => setDatos({ ...datos, lugar: e.target.value })} />
      </Campo>
      <Campo etiqueta="Categoría" nombre="categoria" error={error}>
        <select id="categoria" value={datos.categoria ?? ''} onChange={(e) => setDatos({ ...datos, categoria: e.target.value ? Number(e.target.value) : null })}>
          <option value="">Sin categoría</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>{c.nombre}</option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta="Etiquetas" nombre="etiquetas" error={error}>
        <div className="checks" id="etiquetas">
          {etiquetas.length === 0 && <span className="meta">Aún no hay etiquetas. Créalas en la sección Categorías.</span>}
          {etiquetas.map((t) => (
            <label key={t.id}>
              <input type="checkbox" checked={datos.etiquetas.includes(t.id)} onChange={() => alternar(t.id)} />
              {t.nombre}
            </label>
          ))}
        </div>
      </Campo>
      <button className="primario" disabled={enviando}>{enviando ? 'Guardando…' : textoBoton}</button>
    </form>
  );
}
