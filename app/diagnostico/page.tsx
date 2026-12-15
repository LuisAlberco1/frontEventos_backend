'use client';

import { useEffect, useMemo, useState } from 'react';
import { API_URL } from '../../lib/api';
import {
  GRUPOS,
  INDICADORES,
  NIVELES,
  UMBRALES,
  notaDesdePuntaje,
  puntosIndicador,
  type NivelLogro,
} from '../../lib/rubrica';
import { transporteNavegador } from '../../lib/transporte';
import { TOTAL_VERIFICACIONES, ejecutarVerificador, type Informe, type NivelContrato } from '../../lib/verificador';

const CLAVE = 'eventos.diagnostico';
const NIVELES_CONTRATO: NivelContrato[] = ['Núcleo', 'Complementario', 'Avanzado'];
const clase = (n: string) => n.replace(' ', '-');

interface Guardado {
  alumno: string;
  manuales: Record<string, NivelLogro | ''>;
}

export default function Diagnostico() {
  const [informe, setInforme] = useState<Informe | null>(null);
  const [corriendo, setCorriendo] = useState(false);
  const [avance, setAvance] = useState(0);
  const [alumno, setAlumno] = useState('');
  const [manuales, setManuales] = useState<Record<string, NivelLogro | ''>>({});
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    try {
      const g = JSON.parse(window.localStorage.getItem(CLAVE) ?? 'null') as Guardado | null;
      if (g) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setAlumno(g.alumno ?? '');
        setManuales(g.manuales ?? {});
      }
    } catch {
      /* sin datos guardados */
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CLAVE, JSON.stringify({ alumno, manuales } satisfies Guardado));
    } catch {
      /* almacenamiento no disponible */
    }
  }, [alumno, manuales]);

  async function ejecutar() {
    setCorriendo(true);
    setInforme(null);
    setAvance(0);
    try {
      const inf = await ejecutarVerificador(transporteNavegador(API_URL), API_URL, (h) => setAvance(h));
      setInforme(inf);
    } finally {
      setCorriendo(false);
    }
  }

  /** Nivel efectivo de cada indicador: el que ajustó el docente o, en el grupo A, el del verificador. */
  const niveles = useMemo(() => {
    const out: Record<string, NivelLogro | undefined> = {};
    for (const ind of INDICADORES) {
      const manual = manuales[ind.id];
      const auto = informe?.indicadores.find((i) => i.id === ind.id)?.nivel;
      out[ind.id] = manual || auto || undefined;
    }
    return out;
  }, [manuales, informe]);

  const puntaje = useMemo(() => {
    const por: Record<'A' | 'B' | 'C', number> = { A: 0, B: 0, C: 0 };
    for (const ind of INDICADORES) por[ind.grupo] += puntosIndicador(ind, niveles[ind.id]);
    return { ...por, total: por.A + por.B + por.C };
  }, [niveles]);

  const nota = notaDesdePuntaje(puntaje.total);
  const faltantes = INDICADORES.filter((i) => !niveles[i.id]).length;

  function resumenTexto(): string {
    const lineas = [
      `Evaluación 4 · API RestFul · ${alumno || '(sin nombre)'}`,
      `API: ${API_URL} · ${informe ? new Date(informe.fecha).toLocaleString('es-CL') : 'sin verificar'}`,
      '',
      ...INDICADORES.map((i) => `${i.id} ${niveles[i.id] ?? 'sin evaluar'} (${puntosIndicador(i, niveles[i.id]).toFixed(1)}/${i.peso}) ${i.nombre}`),
      '',
      `A ${puntaje.A.toFixed(1)}/50 · B ${puntaje.B.toFixed(1)}/35 · C ${puntaje.C.toFixed(1)}/15`,
      `Puntaje ${Math.round(puntaje.total)}/100 · Nota ${nota.toFixed(1)}`,
    ];
    if (informe) {
      const fallas = informe.verificaciones.filter((v) => !v.ok);
      if (fallas.length) lineas.push('', 'Verificaciones que fallan:', ...fallas.map((f) => `- ${f.id} [${f.endpoint}] ${f.titulo}: ${f.mensaje}`));
    }
    return lineas.join('\n');
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(resumenTexto());
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      /* el navegador no permite copiar */
    }
  }

  function descargar() {
    const contenido = JSON.stringify(
      {
        alumno,
        api: API_URL,
        informe,
        niveles,
        puntaje: { ...puntaje, total: Math.round(puntaje.total) },
        nota,
      },
      null,
      2,
    );
    const url = URL.createObjectURL(new Blob([contenido], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `informe_eval4_${(alumno || 'alumno').replace(/\W+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <h1>Diagnóstico del contrato</h1>
      <p className="sub">
        Prueba tu API contra el contrato, endpoint por endpoint. API configurada: <code>{API_URL}</code>
      </p>

      <div className="fila">
        <button className="primario" onClick={ejecutar} disabled={corriendo}>
          {corriendo ? 'Verificando…' : informe ? 'Volver a verificar' : 'Ejecutar verificación'}
        </button>
        <span className="meta">
          {TOTAL_VERIFICACIONES} verificaciones. Crea usuarios y registros de prueba y los elimina al terminar (los usuarios y las etiquetas no se pueden borrar por contrato).
        </span>
      </div>
      <div className="aviso info">
        Mientras se verifica verás errores 400, 401, 403, 404 y 409 en la consola del navegador: son esperados, porque el verificador los provoca a propósito para comprobar que tu API responde bien ante datos o permisos inválidos.
      </div>
      {corriendo && (
        <div className="barra" style={{ margin: '14px 0' }}>
          <div style={{ width: `${(avance / TOTAL_VERIFICACIONES) * 100}%` }} />
        </div>
      )}

      {informe && (
        <>
          {informe.residuos !== 0 && (
            <div className="aviso info">
              {informe.residuos > 0 ? `${informe.residuos} registro(s) de prueba no se pudieron eliminar.` : 'No se pudo comprobar la limpieza de los registros de prueba.'} Revísalos en tu base de datos.
            </div>
          )}

          <h2>Avance por nivel del contrato</h2>
          <div className="resumen-niveles">
            {NIVELES_CONTRATO.map((n) => (
              <div key={n}>
                <div className="meta">{n}</div>
                <strong>{informe.porNivel[n].cumplidas} / {informe.porNivel[n].total}</strong>
                <div className="barra" style={{ marginTop: 6 }}>
                  <div style={{ width: `${informe.porNivel[n].total ? (informe.porNivel[n].cumplidas / informe.porNivel[n].total) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <h2>Rúbrica</h2>
      <div className="campo" style={{ maxWidth: 360 }}>
        <label htmlFor="alumno">Estudiante</label>
        <input id="alumno" placeholder="Nombre y apellido" value={alumno} onChange={(e) => setAlumno(e.target.value)} />
      </div>

      {(['A', 'B', 'C'] as const).map((g) => (
        <div key={g} style={{ marginBottom: 20 }}>
          <h3 style={{ margin: '14px 0 6px' }}>{GRUPOS[g].titulo} <span className="meta">({GRUPOS[g].peso}%)</span></h3>
          <table>
            <thead>
              <tr>
                <th>Indicador</th>
                <th className="num">Verificado</th>
                <th>Nivel</th>
                <th className="num">Puntos</th>
              </tr>
            </thead>
            <tbody>
              {INDICADORES.filter((i) => i.grupo === g).map((i) => {
                const res = informe?.indicadores.find((x) => x.id === i.id);
                const efectivo = niveles[i.id];
                return (
                  <tr key={i.id}>
                    <td>
                      <strong>{i.id}</strong> {i.nombre}
                      <div className="meta">Criterio {i.criterio} · {i.peso}%</div>
                    </td>
                    <td className="num">{g === 'A' ? (res ? `${res.cumplidas}/${res.total}` : '—') : ''}</td>
                    <td>
                      <select
                        aria-label={`Nivel de ${i.id}`}
                        value={manuales[i.id] ?? ''}
                        onChange={(e) => setManuales({ ...manuales, [i.id]: e.target.value as NivelLogro | '' })}
                        style={{ width: 'auto', minWidth: 150 }}
                      >
                        <option value="">{g === 'A' ? (res ? `Automático: ${res.nivel}` : 'Automático') : 'Sin evaluar'}</option>
                        {NIVELES.map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                      {efectivo && <span className={`nivel ${clase(efectivo)}`} style={{ marginLeft: 8 }}>{efectivo}</span>}
                    </td>
                    <td className="num">{puntosIndicador(i, efectivo).toFixed(1)} / {i.peso}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}

      <div className="tarjeta" style={{ marginTop: 12 }}>
        <div className="fila" style={{ justifyContent: 'space-between' }}>
          <span>A {puntaje.A.toFixed(1)} / 50 · B {puntaje.B.toFixed(1)} / 35 · C {puntaje.C.toFixed(1)} / 15</span>
          <span className="total-nota">Puntaje {Math.round(puntaje.total)} / 100 · Nota {nota.toFixed(1)}</span>
        </div>
        {faltantes > 0 && <div className="meta">Faltan {faltantes} indicador(es) por evaluar: los que no tienen nivel suman 0.</div>}
        <div className="fila">
          <button onClick={copiar}>{copiado ? '¡Copiado!' : 'Copiar resumen'}</button>
          <button onClick={descargar}>Descargar informe (.json)</button>
        </div>
      </div>
      <p className="meta">
        Nivel del grupo A según el porcentaje de verificaciones cumplidas:{' '}
        {UMBRALES.map((u, i) => (i === UMBRALES.length - 1 ? `${u.nivel} < ${Math.round(UMBRALES[i - 1].minimo * 100)}%` : `${u.nivel} ≥ ${Math.round(u.minimo * 100)}%`)).join(' · ')}. El docente puede ajustar cualquier nivel tras revisar el código. La nota usa exigencia del 60 % sobre el puntaje redondeado.
      </p>

      {informe && (
        <>
          <h2>Detalle de las verificaciones</h2>
          {INDICADORES.filter((i) => i.grupo === 'A').map((ind) => {
            const lista = informe.verificaciones.filter((v) => v.indicador === ind.id);
            const fallan = lista.filter((v) => !v.ok).length;
            return (
              <details key={ind.id} open={fallan > 0}>
                <summary>
                  {ind.id} · {ind.nombre} — <span className={fallan ? 'mal' : 'ok'}>{lista.length - fallan}/{lista.length}</span>
                </summary>
                <div className="contenido">
                  {lista.map((v) => (
                    <div className="verif" key={v.id}>
                      <span className={v.ok ? 'ok' : 'mal'}>{v.ok ? '✓' : '✗'}</span>
                      <div>
                        <div>
                          <strong>{v.id}</strong> <span className="meta">[{v.endpoint} · {v.nivel}]</span> {v.titulo}
                        </div>
                        {!v.ok && <div className="msg">{v.mensaje}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            );
          })}
        </>
      )}
    </>
  );
}
