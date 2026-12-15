// Transporte HTTP del verificador para el navegador (usa fetch con la URL base configurada).
import type { Peticion, Respuesta, Transporte } from './verificador';

export function transporteNavegador(urlBase: string): Transporte {
  return async (p: Peticion): Promise<Respuesta> => {
    const headers: Record<string, string> = {};
    if (p.cuerpo !== undefined) headers['Content-Type'] = 'application/json';
    if (p.token) headers['Authorization'] = `Bearer ${p.token}`;
    // Si la API no autoriza este origen, fetch lanza un error y la verificación falla con un mensaje claro.
    const resp = await fetch(urlBase + p.ruta, {
      method: p.metodo,
      headers,
      body: p.cuerpo !== undefined ? JSON.stringify(p.cuerpo) : undefined,
      cache: 'no-store',
    });
    const texto = await resp.text();
    let json: unknown = null;
    try {
      json = texto ? JSON.parse(texto) : null;
    } catch {
      json = null;
    }
    return { status: resp.status, json, texto, contentType: resp.headers.get('content-type') ?? '', cors: true };
  };
}
