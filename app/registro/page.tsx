'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import Campo, { ErrorGeneral } from '../../components/Campo';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';

export default function Registro() {
  const { ingresar } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ username: '', email: '', password: '', password2: '' });
  const [error, setError] = useState<unknown>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api('/auth/register/', { metodo: 'POST', cuerpo: f, auth: false });
      await ingresar(f.username, f.password);
      router.push('/');
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  const campo = (k: keyof typeof f) => ({ id: k, value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }) });

  return (
    <>
      <h1>Crear cuenta</h1>
      <p className="sub">Al registrarte iniciarás sesión automáticamente.</p>
      <form className="formulario" onSubmit={enviar}>
        <ErrorGeneral error={error} camposMostrados={['username', 'email', 'password', 'password2']} />
        <Campo etiqueta="Usuario" nombre="username" error={error}><input {...campo('username')} autoComplete="username" /></Campo>
        <Campo etiqueta="Correo (opcional)" nombre="email" error={error}><input {...campo('email')} type="email" autoComplete="email" /></Campo>
        <Campo etiqueta="Contraseña" nombre="password" error={error}><input {...campo('password')} type="password" autoComplete="new-password" /></Campo>
        <Campo etiqueta="Repetir contraseña" nombre="password2" error={error}><input {...campo('password2')} type="password" autoComplete="new-password" /></Campo>
        <button className="primario" disabled={enviando}>{enviando ? 'Creando…' : 'Registrarme'}</button>
      </form>
    </>
  );
}
