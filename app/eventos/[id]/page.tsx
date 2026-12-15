'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiError } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import type { Evento } from '../../../lib/tipos';

export default function DetalleEvento() {
  const { id } = useParams<{ id: string }>();
  const { usuario } = useAuth();
  const router = useRouter();
  const [evento, setEvento] = useState<Evento | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Evento>(`/eventos/${id}/`)
      .then(setEvento)
      .catch((e: unknown) => setError(e instanceof ApiError ? e.message : 'Error inesperado.'));
  }, [id]);

  async function eliminar() {
    if (!window.confirm('¿Eliminar este evento? Esta acción no se puede deshacer.')) return;
    try {
      await api(`/eventos/${id}/`, { metodo: 'DELETE' });
      router.push('/');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error inesperado.');
    }
  }

  if (error && !evento) return <div className="aviso error">{error}</div>;
  if (!evento) return <p className="meta">Cargando…</p>;

  const esDueno = usuario?.username === evento.organizador;
  return (
    <>
      <p><Link href="/">← Volver a los eventos</Link></p>
      <h1>{evento.titulo}</h1>
      <p className="meta">📍 {evento.lugar} · organiza {evento.organizador}</p>
      <div>
        {evento.categoria_detalle && <span className="chip cat">{evento.categoria_detalle.nombre}</span>}
        {evento.etiquetas_detalle.map((t) => <span className="chip" key={t.id}>{t.nombre}</span>)}
      </div>
      <p style={{ whiteSpace: 'pre-wrap' }}>{evento.descripcion}</p>
      {error && <div className="aviso error">{error}</div>}
      {esDueno && (
        <div className="fila">
          <Link className="boton" href={`/eventos/${evento.id}/editar`}>Editar</Link>
          <button className="peligro" onClick={eliminar}>Eliminar</button>
        </div>
      )}
    </>
  );
}
