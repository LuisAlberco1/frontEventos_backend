import type { ReactNode } from 'react';
import { ApiError } from '../lib/api';

/** Un campo de formulario con sus mensajes de error (clave del campo en el cuerpo 400). */
export default function Campo({ etiqueta, nombre, error, children }: { etiqueta: string; nombre: string; error: unknown; children: ReactNode }) {
  const mensajes = error instanceof ApiError ? error.campo(nombre) : [];
  return (
    <div className="campo">
      <label htmlFor={nombre}>{etiqueta}</label>
      {children}
      {mensajes.map((m, i) => (
        <div key={i} className="error-campo">{m}</div>
      ))}
    </div>
  );
}

/** Errores generales del formulario: clave "detail" o errores de campos que el formulario no muestra. */
export function ErrorGeneral({ error, camposMostrados = [] }: { error: unknown; camposMostrados?: string[] }) {
  if (!error) return null;
  if (!(error instanceof ApiError)) return <div className="aviso error">Ocurrió un error inesperado.</div>;
  const otros = Object.entries(error.cuerpo).filter(([k]) => k !== 'detail' && !camposMostrados.includes(k));
  return (
    <>
      {typeof error.cuerpo.detail === 'string' && <div className="aviso error">{error.cuerpo.detail}</div>}
      {otros.map(([k, v]) => (
        <div key={k} className="aviso error">{k}: {Array.isArray(v) ? v.join(' ') : String(v)}</div>
      ))}
    </>
  );
}
