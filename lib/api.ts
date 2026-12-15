// Cliente HTTP del front. Lee la URL base de NEXT_PUBLIC_API_URL y maneja el token JWT:
//  - guarda access/refresh en localStorage,
//  - envía Authorization: Bearer <access> en las rutas protegidas,
//  - ante un 401 intenta renovar el access con el refresh (endpoint A3) y reintenta una vez.

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:8000/api/v1').replace(/\/+$/, '');

const CLAVE_ACCESS = 'eventos.access';
const CLAVE_REFRESH = 'eventos.refresh';

export class ApiError extends Error {
  status: number;
  cuerpo: Record<string, unknown>;

  constructor(status: number, cuerpo: Record<string, unknown>) {
    super(typeof cuerpo.detail === 'string' ? cuerpo.detail : `Error ${status}`);
    this.status = status;
    this.cuerpo = cuerpo;
  }

  /** Mensajes de error de un campo (contrato: una clave por campo con lista de mensajes). */
  campo(nombre: string): string[] {
    const v = this.cuerpo[nombre];
    return Array.isArray(v) ? v.map(String) : typeof v === 'string' ? [v] : [];
  }
}

function leer(clave: string): string | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function escribir(clave: string, valor: string | null) {
  try {
    if (valor === null) window.localStorage.removeItem(clave);
    else window.localStorage.setItem(clave, valor);
  } catch {
    /* almacenamiento no disponible */
  }
}

export const sesion = {
  access: () => leer(CLAVE_ACCESS),
  refresh: () => leer(CLAVE_REFRESH),
  guardar(access: string, refresh?: string) {
    escribir(CLAVE_ACCESS, access);
    if (refresh) escribir(CLAVE_REFRESH, refresh);
  },
  limpiar() {
    escribir(CLAVE_ACCESS, null);
    escribir(CLAVE_REFRESH, null);
  },
};

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface Opciones {
  metodo?: Metodo;
  cuerpo?: unknown;
  consulta?: Record<string, string | number | undefined | null>;
  /** Si es false, no envía el token (login, registro, refresh). */
  auth?: boolean;
}

function urlCon(ruta: string, consulta?: Opciones['consulta']) {
  const url = new URL(API_URL + ruta);
  for (const [k, v] of Object.entries(consulta ?? {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  return url.toString();
}

async function enviar(ruta: string, op: Opciones, token: string | null): Promise<Response> {
  const headers: Record<string, string> = {};
  if (op.cuerpo !== undefined) headers['Content-Type'] = 'application/json';
  if (token && op.auth !== false) headers['Authorization'] = `Bearer ${token}`;
  return fetch(urlCon(ruta, op.consulta), {
    method: op.metodo ?? 'GET',
    headers,
    body: op.cuerpo !== undefined ? JSON.stringify(op.cuerpo) : undefined,
  });
}

async function renovar(): Promise<boolean> {
  const refresh = sesion.refresh();
  if (!refresh) return false;
  try {
    const r = await fetch(API_URL + '/auth/token/refresh/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    });
    if (!r.ok) return false;
    const datos = (await r.json()) as { access?: string };
    if (!datos.access) return false;
    sesion.guardar(datos.access);
    return true;
  } catch {
    return false;
  }
}

export async function api<T = unknown>(ruta: string, op: Opciones = {}): Promise<T> {
  let resp: Response;
  try {
    resp = await enviar(ruta, op, sesion.access());
    if (resp.status === 401 && op.auth !== false && sesion.refresh() && (await renovar())) {
      resp = await enviar(ruta, op, sesion.access());
    }
  } catch {
    throw new ApiError(0, {
      detail: `No hay respuesta de la API en ${API_URL}. ¿Está encendida y permite CORS desde este origen?`,
    });
  }

  if (resp.status === 204) return null as T;

  const texto = await resp.text();
  let datos: unknown = null;
  try {
    datos = texto ? JSON.parse(texto) : null;
  } catch {
    datos = null;
  }

  if (!resp.ok) {
    const cuerpo =
      datos && typeof datos === 'object' && !Array.isArray(datos)
        ? (datos as Record<string, unknown>)
        : { detail: `La API respondió ${resp.status} sin un JSON válido.` };
    throw new ApiError(resp.status, cuerpo);
  }
  return datos as T;
}
