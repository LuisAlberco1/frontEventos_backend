'use client';

import Link from 'next/link';
import { useAuth } from '../lib/auth';
import { API_URL } from '../lib/api';

export default function Nav() {
  const { usuario, salir, cargando } = useAuth();
  return (
    <nav className="nav">
      <Link href="/" className="marca">Agenda de Eventos</Link>
      <Link href="/">Eventos</Link>
      <Link href="/categorias">Categorías</Link>
      <Link href="/diagnostico">Diagnóstico</Link>
      <span className="espacio" title={`API: ${API_URL}`} />
      {!cargando && usuario ? (
        <>
          <Link href="/perfil">{usuario.username}</Link>
          <button onClick={salir}>Salir</button>
        </>
      ) : (
        !cargando && (
          <>
            <Link href="/login">Ingresar</Link>
            <Link href="/registro">Registrarse</Link>
          </>
        )
      )}
    </nav>
  );
}
