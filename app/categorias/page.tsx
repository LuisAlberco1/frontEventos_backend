'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Campo, { ErrorGeneral } from '../../components/Campo';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { Categoria, Etiqueta } from '../../lib/tipos';

export default function Categorias() {
  const { usuario } = useAuth();
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([]);
  const [nuevaCat, setNuevaCat] = useState('');
  const [nuevaTag, setNuevaTag] = useState('');
  const [editando, setEditando] = useState<{ id: number; nombre: string } | null>(null);
  const [errCat, setErrCat] = useState<unknown>(null);
  const [errTag, setErrTag] = useState<unknown>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setCategorias(await api<Categoria[]>('/categorias/'));
      setEtiquetas(await api<Etiqueta[]>('/etiquetas/'));
    } catch (e) {
      setErrCat(e);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void cargar();
  }, [cargar]);

  async function crearCategoria(e: FormEvent) {
    e.preventDefault();
    setErrCat(null);
    try {
      await api('/categorias/', { metodo: 'POST', cuerpo: { nombre: nuevaCat } });
      setNuevaCat('');
      await cargar();
    } catch (err) {
      setErrCat(err);
    }
  }

  async function crearEtiqueta(e: FormEvent) {
    e.preventDefault();
    setErrTag(null);
    try {
      await api('/etiquetas/', { metodo: 'POST', cuerpo: { nombre: nuevaTag } });
      setNuevaTag('');
      await cargar();
    } catch (err) {
      setErrTag(err);
    }
  }

  async function guardarEdicion() {
    if (!editando) return;
    setErrCat(null);
    try {
      await api(`/categorias/${editando.id}/`, { metodo: 'PATCH', cuerpo: { nombre: editando.nombre } });
      setEditando(null);
      await cargar();
    } catch (err) {
      setErrCat(err);
    }
  }

  async function eliminar(c: Categoria) {
    if (!window.confirm(`¿Eliminar la categoría "${c.nombre}"?`)) return;
    setErrCat(null);
    setMensaje(null);
    try {
      await api(`/categorias/${c.id}/`, { metodo: 'DELETE' });
      setMensaje(`Categoría "${c.nombre}" eliminada.`);
      await cargar();
    } catch (err) {
      setErrCat(err instanceof ApiError ? err : null);
    }
  }

  return (
    <>
      <h1>Categorías y etiquetas</h1>
      <p className="sub">
        {usuario ? 'Puedes crear, renombrar y eliminar categorías, y crear etiquetas.' : <>Para modificar necesitas <Link href="/login">iniciar sesión</Link>.</>}
      </p>

      <h2>Categorías</h2>
      <ErrorGeneral error={errCat} camposMostrados={['nombre']} />
      {mensaje && <div className="aviso ok">{mensaje}</div>}
      <table>
        <tbody>
          {categorias.map((c) => (
            <tr key={c.id}>
              <td className="num">{c.id}</td>
              <td>
                {editando?.id === c.id ? (
                  <input value={editando.nombre} onChange={(e) => setEditando({ id: c.id, nombre: e.target.value })} />
                ) : (
                  c.nombre
                )}
              </td>
              <td className="num">
                {usuario && (editando?.id === c.id ? (
                  <span className="fila" style={{ justifyContent: 'flex-end' }}>
                    <button className="primario" onClick={guardarEdicion}>Guardar</button>
                    <button onClick={() => setEditando(null)}>Cancelar</button>
                  </span>
                ) : (
                  <span className="fila" style={{ justifyContent: 'flex-end' }}>
                    <button onClick={() => setEditando({ id: c.id, nombre: c.nombre })}>Renombrar</button>
                    <button className="peligro" onClick={() => eliminar(c)}>Eliminar</button>
                  </span>
                ))}
              </td>
            </tr>
          ))}
          {categorias.length === 0 && <tr><td className="meta">No hay categorías.</td></tr>}
        </tbody>
      </table>
      {usuario && (
        <form className="formulario" onSubmit={crearCategoria} style={{ marginTop: 16 }}>
          <Campo etiqueta="Nueva categoría" nombre="nombre" error={errCat}>
            <input id="nombre" value={nuevaCat} onChange={(e) => setNuevaCat(e.target.value)} />
          </Campo>
          <button className="primario">Crear categoría</button>
        </form>
      )}

      <h2>Etiquetas</h2>
      <div>{etiquetas.map((t) => <span className="chip" key={t.id}>{t.nombre}</span>)}{etiquetas.length === 0 && <span className="meta">No hay etiquetas.</span>}</div>
      {usuario && (
        <form className="formulario" onSubmit={crearEtiqueta} style={{ marginTop: 16 }}>
          <ErrorGeneral error={errTag} camposMostrados={['nombre']} />
          <Campo etiqueta="Nueva etiqueta" nombre="nombre" error={errTag}>
            <input id="nombre-etiqueta" value={nuevaTag} onChange={(e) => setNuevaTag(e.target.value)} />
          </Campo>
          <button className="primario">Crear etiqueta</button>
        </form>
      )}
    </>
  );
}
