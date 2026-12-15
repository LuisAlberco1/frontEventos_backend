'use client';

import Link from 'next/link';
import { useAuth } from '../../lib/auth';

export default function Perfil() {
  const { usuario, cargando } = useAuth();
  if (cargando) return <p className="meta">Cargando…</p>;
  if (!usuario) return <div className="aviso info">Debes <Link href="/login">iniciar sesión</Link> para ver tu perfil.</div>;
  return (
    <>
      <h1>Mi perfil</h1>
      <p className="sub">Datos entregados por <code>/auth/profile/</code>.</p>
      <table style={{ maxWidth: 420 }}>
        <tbody>
          <tr><th>Id</th><td>{usuario.id}</td></tr>
          <tr><th>Usuario</th><td>{usuario.username}</td></tr>
          <tr><th>Correo</th><td>{usuario.email || <span className="meta">(sin correo)</span>}</td></tr>
        </tbody>
      </table>
      <p><Link href="/">Ir a los eventos</Link></p>
    </>
  );
}
