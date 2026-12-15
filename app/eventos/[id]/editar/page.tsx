'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import EventoForm from '../../../../components/EventoForm';
import { api, ApiError } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth';
import type { Evento, EventoEntrada } from '../../../../lib/tipos';

export default function EditarEvento() {
  const { id } = useParams<{ id: string }>();
  const { usuario, cargando } = useAuth();
  const router = useRouter();
  const [inicial, setInicial] = useState<EventoEntrada | undefined>();
  const [dueno, setDueno] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Evento>(`/eventos/${id}/`)
      .then((e) => {
        setDueno(e.organizador);
        setInicial({ titulo: e.titulo, descripcion: e.descripcion, lugar: e.lugar, categoria: e.categoria, etiquetas: e.etiquetas });
      })
      .catch((e: unknown) => setError(e instanceof ApiError ? e.message : 'Error inesperado.'));
  }, [id]);

  if (cargando) return <p className="meta">Cargando…</p>;
  if (!usuario) return <div className="aviso info">Debes <Link href="/login">iniciar sesión</Link> para editar.</div>;
  if (error) return <div className="aviso error">{error}</div>;
  if (!inicial) return <p className="meta">Cargando…</p>;
  if (dueno !== usuario.username) return <div className="aviso error">Solo el organizador puede editar este evento.</div>;

  return (
    <>
      <h1>Editar evento</h1>
      <EventoForm
        inicial={inicial}
        textoBoton="Guardar cambios"
        alEnviar={async (datos) => {
          await api<Evento>(`/eventos/${id}/`, { metodo: 'PUT', cuerpo: datos });
          router.push(`/eventos/${id}`);
        }}
      />
    </>
  );
}
