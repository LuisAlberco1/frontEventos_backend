'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import Campo, { ErrorGeneral } from '../../components/Campo';
import { useAuth } from '../../lib/auth';

export default function Login() {
  const { ingresar } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await ingresar(username, password);
      router.push('/');
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <h1>Ingresar</h1>
      <p className="sub">¿No tienes cuenta? <Link href="/registro">Regístrate</Link>.</p>
      <form className="formulario" onSubmit={enviar}>
        <ErrorGeneral error={error} camposMostrados={['username', 'password']} />
        <Campo etiqueta="Usuario" nombre="username" error={error}>
          <input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
        </Campo>
        <Campo etiqueta="Contraseña" nombre="password" error={error}>
          <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Campo>
        <button className="primario" disabled={enviando}>{enviando ? 'Ingresando…' : 'Ingresar'}</button>
      </form>
    </>
  );
}
