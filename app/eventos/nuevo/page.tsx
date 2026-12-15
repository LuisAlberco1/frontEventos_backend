'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import EventoForm from '../../../components/EventoForm';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import type { Evento } from '../../../lib/tipos';

export default function NuevoEvento() {
  const { usuario, cargando } = useAuth();
  const router = useRouter();
  if (cargando) return <p className="meta">Cargando…</p>;
  if (!usuario) return <div className="aviso info">Debes <Link href="/login">iniciar sesión</Link> para crear eventos.</div>;
  return (
    <>
      <h1>Nuevo evento</h1>
      <EventoForm
        textoBoton="Crear evento"
        alEnviar={async (datos) => {
          const creado = await api<Evento>('/eventos/', { metodo: 'POST', cuerpo: datos });
          router.push(`/eventos/${creado.id}`);
        }}
      />
    </>
  );
}
