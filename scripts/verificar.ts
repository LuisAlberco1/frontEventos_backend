// Verificador por consola (sin navegador). Útil para el docente o para revisar muchas entregas:
//   npm run verificar -- http://127.0.0.1:8000/api/v1
// Imprime el resultado por indicador y termina con código 1 si alguna verificación falla.
import { INDICADORES, PUNTOS_NIVEL, notaDesdePuntaje } from '../lib/rubrica';
import { ejecutarVerificador, type Peticion, type Respuesta } from '../lib/verificador';

const ORIGEN = 'http://localhost:3000';
const base = (process.argv[2] ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:8000/api/v1').replace(/\/+$/, '');

async function transporte(p: Peticion): Promise<Respuesta> {
  const headers: Record<string, string> = { Origin: ORIGEN };
  if (p.cuerpo !== undefined) headers['Content-Type'] = 'application/json';
  if (p.token) headers['Authorization'] = `Bearer ${p.token}`;
  const resp = await fetch(base + p.ruta, {
    method: p.metodo,
    headers,
    body: p.cuerpo !== undefined ? JSON.stringify(p.cuerpo) : undefined,
  });
  const texto = await resp.text();
  let json: unknown = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {
    json = null;
  }
  const acao = resp.headers.get('access-control-allow-origin');
  return { status: resp.status, json, texto, contentType: resp.headers.get('content-type') ?? '', cors: acao === ORIGEN || acao === '*' };
}

async function main() {
  console.log(`Verificando ${base}\n`);
  const informe = await ejecutarVerificador(transporte, base);
  let puntajeA = 0;
  for (const ind of informe.indicadores) {
    const def = INDICADORES.find((i) => i.id === ind.id)!;
    const pts = (def.peso * PUNTOS_NIVEL[ind.nivel]) / 100;
    puntajeA += pts;
    console.log(`${ind.id}  ${String(ind.cumplidas).padStart(2)}/${String(ind.total).padEnd(2)}  ${ind.nivel.padEnd(13)} ${pts.toFixed(2).padStart(5)}/${def.peso}  ${def.nombre}`);
  }
  const fallas = informe.verificaciones.filter((v) => !v.ok);
  console.log(`\nPuntaje A: ${puntajeA.toFixed(2)} / 50   (nota si B y C fueran 0: ${notaDesdePuntaje(puntajeA)})`);
  for (const n of ['Núcleo', 'Complementario', 'Avanzado'] as const) console.log(`Nivel ${n}: ${informe.porNivel[n].cumplidas}/${informe.porNivel[n].total}`);
  if (informe.residuos) console.log(`Registros de prueba que no se pudieron borrar: ${informe.residuos}`);
  if (fallas.length) {
    console.log(`\nFallas (${fallas.length}):`);
    for (const f of fallas) console.log(`  ✗ ${f.id} [${f.endpoint}] ${f.titulo}\n      ${f.mensaje}`);
  }
  process.exit(fallas.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
