// Verificador del contrato de la API de Eventos.
//
// Ejecuta, contra la API del alumno, las verificaciones de la sección 6 del contrato
// (y las de cada ficha de endpoint). Cada verificación pertenece a un indicador A1-A9 de la rúbrica.
// Es código "puro": recibe un transporte HTTP, así corre igual en el navegador y en Node.

import { INDICADORES, nivelPorProporcion, type NivelLogro } from './rubrica';

// ---------------------------------------------------------------- transporte

export type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface Peticion {
  metodo: Metodo;
  ruta: string; // relativa a la URL base, con barra inicial
  cuerpo?: unknown;
  token?: string;
}

export interface Respuesta {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  json: any;
  texto: string;
  contentType: string;
  /** false si se comprobó que la API no autoriza el origen del front. */
  cors: boolean;
}

export type Transporte = (p: Peticion) => Promise<Respuesta>;

// ---------------------------------------------------------------- tipos públicos

export type NivelContrato = 'Núcleo' | 'Complementario' | 'Avanzado';

export interface ResultadoVerificacion {
  id: string;
  indicador: string;
  nivel: NivelContrato;
  endpoint: string;
  titulo: string;
  ok: boolean;
  mensaje: string;
}

export interface ResultadoIndicador {
  id: string;
  total: number;
  cumplidas: number;
  proporcion: number;
  nivel: NivelLogro;
}

export interface Informe {
  fecha: string;
  urlBase: string;
  verificaciones: ResultadoVerificacion[];
  indicadores: ResultadoIndicador[];
  porNivel: Record<NivelContrato, { total: number; cumplidas: number }>;
  residuos: number;
}

// ---------------------------------------------------------------- utilidades

class Falla extends Error {}

function exige(condicion: unknown, mensaje: string): asserts condicion {
  if (!condicion) throw new Falla(mensaje);
}

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** El objeto debe tener exactamente estas claves: ni más ni menos. */
function clavesExactas(valor: unknown, esperadas: string[], que: string) {
  exige(esObjeto(valor), `${que}: se esperaba un objeto JSON.`);
  const claves = Object.keys(valor);
  const faltan = esperadas.filter((k) => !claves.includes(k));
  const sobran = claves.filter((k) => !esperadas.includes(k));
  exige(
    faltan.length === 0 && sobran.length === 0,
    `${que}: ${faltan.length ? `faltan los campos ${faltan.join(', ')}. ` : ''}${sobran.length ? `sobran los campos ${sobran.join(', ')}.` : ''}`.trim(),
  );
}

function estado(r: Respuesta, esperado: number, que: string) {
  exige(r.status === esperado, `${que}: se esperaba ${esperado} y la API respondió ${r.status}.`);
}

function tieneDetalle(r: Respuesta, que: string) {
  exige(esObjeto(r.json) && typeof r.json.detail === 'string', `${que}: el cuerpo debe ser un JSON con la clave "detail" (texto).`);
}

function conClave(r: Respuesta, clave: string, que: string) {
  exige(esObjeto(r.json) && Array.isArray(r.json[clave]), `${que}: el error 400 debe traer la clave "${clave}" con una lista de mensajes.`);
}

function sinCuerpo(r: Respuesta, que: string) {
  exige(r.texto.trim() === '', `${que}: la respuesta 204 debe ir sin cuerpo.`);
}

const EVENTO_CLAVES = ['id', 'titulo', 'descripcion', 'lugar', 'categoria', 'categoria_detalle', 'etiquetas', 'etiquetas_detalle', 'organizador'];

function aleatorio(n: number) {
  const letras = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < n; i++) s += letras[Math.floor(Math.random() * letras.length)];
  return s;
}

// ---------------------------------------------------------------- contexto de ejecución

interface Usuario {
  username: string;
  email: string;
  password: string;
  access?: string;
  refresh?: string;
  reg?: Respuesta;
  login?: Respuesta;
}

interface Catalogos {
  catA: { id: number; nombre: string };
  catB: { id: number; nombre: string };
  tagX: { id: number; nombre: string };
  tagY: { id: number; nombre: string };
}

interface Datos extends Catalogos {
  ev: number[]; // ids de los 8 eventos principales (ana)
}

class Ctx {
  sfx = aleatorio(6);
  sfx2 = aleatorio(5);
  sfx3 = aleatorio(6);
  ana: Usuario;
  beto: Usuario;
  private pSesiones?: Promise<void>;
  private pCatalogos?: Promise<Catalogos>;
  private pDatos?: Promise<Datos>;
  private errorSesiones?: string;
  eventosCreados: { id: number; token: string }[] = [];
  categoriasCreadas: { id: number; token: string }[] = [];

  constructor(readonly http: Transporte) {
    const clave = `Verif!${aleatorio(6)}-2026`;
    this.ana = { username: `diag_ana_${this.sfx}`, email: `ana_${this.sfx}@mail.cl`, password: clave };
    this.beto = { username: `diag_beto_${this.sfx}`, email: `beto_${this.sfx}@mail.cl`, password: clave };
  }

  /** Registra e inicia sesión con dos usuarios de prueba (una sola vez). */
  sesiones(): Promise<void> {
    this.pSesiones ??= (async () => {
      try {
        for (const u of [this.ana, this.beto]) {
          u.reg = await this.http({
            metodo: 'POST',
            ruta: '/auth/register/',
            cuerpo: { username: u.username, email: u.email, password: u.password, password2: u.password },
          });
          u.login = await this.http({ metodo: 'POST', ruta: '/auth/token/', cuerpo: { username: u.username, password: u.password } });
          if (u.login.status === 200 && esObjeto(u.login.json)) {
            u.access = String(u.login.json.access ?? '');
            u.refresh = String(u.login.json.refresh ?? '');
          }
        }
      } catch (e) {
        this.errorSesiones = e instanceof Error ? e.message : String(e);
      }
    })();
    return this.pSesiones;
  }

  async tokens(): Promise<{ ana: string; beto: string }> {
    await this.sesiones();
    exige(!this.errorSesiones, `No se pudo preparar el usuario de prueba (${this.errorSesiones}).`);
    exige(this.ana.access && this.beto.access, 'Sin token de prueba: corrige primero el registro (A1) y el inicio de sesión (A2) del contrato.');
    return { ana: this.ana.access!, beto: this.beto.access! };
  }

  async crearCategoria(token: string, nombre: string): Promise<{ id: number; nombre: string }> {
    const r = await this.http({ metodo: 'POST', ruta: '/categorias/', cuerpo: { nombre }, token });
    exige(r.status === 201 && esObjeto(r.json) && typeof r.json.id === 'number', `No se pudo crear una categoría de prueba (POST /categorias/ respondió ${r.status}).`);
    this.categoriasCreadas.push({ id: r.json.id, token });
    return { id: r.json.id, nombre };
  }

  async crearEtiqueta(token: string, nombre: string): Promise<{ id: number; nombre: string }> {
    const r = await this.http({ metodo: 'POST', ruta: '/etiquetas/', cuerpo: { nombre }, token });
    exige(r.status === 201 && esObjeto(r.json) && typeof r.json.id === 'number', `No se pudo crear una etiqueta de prueba (POST /etiquetas/ respondió ${r.status}).`);
    return { id: r.json.id, nombre };
  }

  async crearEvento(token: string, cuerpo: Record<string, unknown>): Promise<number> {
    const r = await this.http({ metodo: 'POST', ruta: '/eventos/', cuerpo, token });
    exige(r.status === 201 && esObjeto(r.json) && typeof r.json.id === 'number', `No se pudo crear un evento de prueba (POST /eventos/ respondió ${r.status}).`);
    this.eventosCreados.push({ id: r.json.id, token });
    return r.json.id;
  }

  /** Evento propio de ana, que no participa de las búsquedas de la marca principal. */
  async eventoExtra(token: string, extra: Record<string, unknown> = {}): Promise<number> {
    return this.crearEvento(token, {
      titulo: `Extra ${this.sfx2} ${aleatorio(3)}`,
      descripcion: 'Evento auxiliar de verificación del contrato',
      lugar: 'Lugar auxiliar',
      ...extra,
    });
  }

  /** Categorías y etiquetas de prueba (no dependen de que la creación de eventos funcione). */
  catalogos(): Promise<Catalogos> {
    this.pCatalogos ??= (async () => {
      const { ana } = await this.tokens();
      const catB = await this.crearCategoria(ana, `Bbb ${this.sfx}`);
      const catA = await this.crearCategoria(ana, `Aaa ${this.sfx}`);
      const tagY = await this.crearEtiqueta(ana, `Tag-Y-${this.sfx}`);
      const tagX = await this.crearEtiqueta(ana, `Tag-X-${this.sfx}`);
      return { catA, catB, tagX, tagY };
    })();
    return this.pCatalogos;
  }

  /** Catálogos más 10 eventos con la marca sfx en el título (8 de ana y 2 de beto). */
  datos(): Promise<Datos> {
    this.pDatos ??= (async () => {
      const { ana, beto } = await this.tokens();
      const cat = await this.catalogos();
      const { catA, catB, tagX, tagY } = cat;
      const ev: number[] = [];
      const especiales: Record<number, Record<string, unknown>> = {
        1: { categoria: catA.id, etiquetas: [tagX.id, tagY.id] },
        2: { categoria: catA.id },
        3: { categoria: catB.id },
        4: { etiquetas: [tagY.id] },
      };
      for (let i = 1; i <= 8; i++) {
        ev.push(
          await this.crearEvento(ana, {
            titulo: `Verif ${this.sfx} ${i}`,
            descripcion: `Evento de verificacion automatica numero ${i}`,
            lugar: `Sala ${i}`,
            ...(especiales[i] ?? {}),
          }),
        );
      }
      await this.crearEvento(beto, { titulo: `Alfa ${this.sfx}`, descripcion: 'Descripcion neutra suficientemente larga', lugar: 'Lugar uno' });
      await this.crearEvento(beto, { titulo: `Beta ${this.sfx}`, descripcion: 'Otra descripcion neutra suficientemente larga', lugar: 'Lugar dos' });
      return { ...cat, ev };
    })();
    return this.pDatos;
  }

  async listar(consulta: string, token?: string): Promise<Respuesta> {
    return this.http({ metodo: 'GET', ruta: `/eventos/?${consulta}`, token });
  }

  /** Borra los registros de prueba. Los usuarios y las etiquetas no se pueden borrar por contrato. */
  async limpiar(): Promise<number> {
    let borrados = 0;
    for (const e of this.eventosCreados) {
      try {
        const r = await this.http({ metodo: 'DELETE', ruta: `/eventos/${e.id}/`, token: e.token });
        if (r.status === 204 || r.status === 404) borrados++;
      } catch {
        /* se informa abajo */
      }
    }
    for (const c of this.categoriasCreadas) {
      try {
        const r = await this.http({ metodo: 'DELETE', ruta: `/categorias/${c.id}/`, token: c.token });
        if (r.status === 204 || r.status === 404) borrados++;
      } catch {
        /* se informa abajo */
      }
    }
    return this.eventosCreados.length + this.categoriasCreadas.length - borrados;
  }
}

// ---------------------------------------------------------------- definición de las verificaciones

interface Verificacion {
  id: string;
  indicador: string;
  nivel: NivelContrato;
  endpoint: string;
  titulo: string;
  correr: (c: Ctx) => Promise<void>;
}

const NO_EXISTE = 987654321;

function verificaciones(): Verificacion[] {
  const V: Verificacion[] = [];
  const v = (id: string, nivel: NivelContrato, endpoint: string, titulo: string, correr: (c: Ctx) => Promise<void>) =>
    V.push({ id, indicador: id.split('.')[0], nivel, endpoint, titulo, correr });

  // ------------------------------------------------ A1 · Configuración y conexión
  v('A1.1', 'Núcleo', 'K1', 'La API responde en la URL base y devuelve 200', async (c) => {
    const r = await c.http({ metodo: 'GET', ruta: '/categorias/' });
    estado(r, 200, 'GET /categorias/');
  });
  v('A1.2', 'Núcleo', 'K1', 'Las respuestas son JSON (Content-Type application/json)', async (c) => {
    const r = await c.http({ metodo: 'GET', ruta: '/categorias/' });
    exige(r.contentType.includes('application/json'), `El Content-Type es "${r.contentType || 'vacío'}"; debe ser application/json.`);
  });
  v('A1.3', 'Núcleo', 'CORS', 'CORS permite las peticiones desde http://localhost:3000', async (c) => {
    const r = await c.http({ metodo: 'GET', ruta: '/categorias/' });
    exige(r.cors, 'La API no autoriza el origen del front (revisa la configuración de CORS).');
  });
  v('A1.4', 'Complementario', 'E3', 'Un recurso inexistente responde 404 en JSON con la clave "detail"', async (c) => {
    const r = await c.http({ metodo: 'GET', ruta: `/eventos/${NO_EXISTE}/` });
    estado(r, 404, `GET /eventos/${NO_EXISTE}/`);
    tieneDetalle(r, 'Error 404');
  });

  // ------------------------------------------------ A2 · Registro e inicio de sesión
  v('A2.1', 'Complementario', 'A1', 'Registro: 201 con id, username y email (sin contraseñas)', async (c) => {
    await c.sesiones();
    for (const u of [c.ana, c.beto]) {
      exige(u.reg, 'No se pudo ejecutar el registro.');
      estado(u.reg, 201, 'POST /auth/register/');
      clavesExactas(u.reg.json, ['id', 'username', 'email'], 'Respuesta del registro');
      exige(u.reg.json.username === u.username, 'El username devuelto no coincide con el enviado.');
    }
  });
  v('A2.2', 'Complementario', 'A1', 'Registro con username repetido: 400 con la clave "username"', async (c) => {
    await c.sesiones();
    const r = await c.http({
      metodo: 'POST',
      ruta: '/auth/register/',
      cuerpo: { username: c.ana.username, email: 'otro@mail.cl', password: c.ana.password, password2: c.ana.password },
    });
    estado(r, 400, 'POST /auth/register/ (repetido)');
    conClave(r, 'username', 'Registro repetido');
  });
  v('A2.3', 'Complementario', 'A1', 'Registro con contraseñas distintas: 400 con la clave "password2"', async (c) => {
    const r = await c.http({
      metodo: 'POST',
      ruta: '/auth/register/',
      cuerpo: { username: `x_${c.sfx2}`, email: 'x@mail.cl', password: c.ana.password, password2: 'otraClave.99' },
    });
    estado(r, 400, 'POST /auth/register/ (password2 distinto)');
    conClave(r, 'password2', 'Registro con contraseñas distintas');
  });
  v('A2.4', 'Complementario', 'A1', 'Registro con contraseña débil: 400 con la clave "password"', async (c) => {
    const r = await c.http({
      metodo: 'POST',
      ruta: '/auth/register/',
      cuerpo: { username: `y_${c.sfx2}`, email: 'y@mail.cl', password: '123', password2: '123' },
    });
    estado(r, 400, 'POST /auth/register/ (contraseña débil)');
    conClave(r, 'password', 'Registro con contraseña débil');
  });
  v('A2.5', 'Núcleo', 'A2', 'Inicio de sesión: 200 con exactamente access y refresh', async (c) => {
    await c.sesiones();
    for (const u of [c.ana, c.beto]) {
      exige(u.login, 'No se pudo ejecutar el inicio de sesión.');
      estado(u.login, 200, 'POST /auth/token/');
      clavesExactas(u.login.json, ['access', 'refresh'], 'Respuesta del inicio de sesión');
    }
  });
  v('A2.6', 'Núcleo', 'A2', 'Credenciales incorrectas: 401 con la clave "detail"', async (c) => {
    const r = await c.http({ metodo: 'POST', ruta: '/auth/token/', cuerpo: { username: c.ana.username, password: 'ClaveIncorrecta.1' } });
    estado(r, 401, 'POST /auth/token/ (credenciales malas)');
    tieneDetalle(r, 'Error 401');
  });

  // ------------------------------------------------ A3 · Perfil y renovación
  v('A3.1', 'Complementario', 'A4', 'Perfil con token: 200 con id, username y email del dueño del token', async (c) => {
    const t = await c.tokens();
    const r = await c.http({ metodo: 'GET', ruta: '/auth/profile/', token: t.ana });
    estado(r, 200, 'GET /auth/profile/');
    clavesExactas(r.json, ['id', 'username', 'email'], 'Perfil');
    exige(r.json.username === c.ana.username, 'El perfil debe ser el del usuario dueño del token.');
  });
  v('A3.2', 'Complementario', 'A4', 'Perfil sin token: 401 con la clave "detail"', async (c) => {
    const r = await c.http({ metodo: 'GET', ruta: '/auth/profile/' });
    estado(r, 401, 'GET /auth/profile/ sin token');
    tieneDetalle(r, 'Error 401');
  });
  v('A3.3', 'Complementario', 'A4', 'Perfil con un token inválido: 401', async (c) => {
    const r = await c.http({ metodo: 'GET', ruta: '/auth/profile/', token: 'token.invalido.123' });
    estado(r, 401, 'GET /auth/profile/ con token inválido');
    tieneDetalle(r, 'Error 401');
  });
  v('A3.4', 'Avanzado', 'A3', 'Renovar con refresh válido: 200 con solo "access", y ese access sirve', async (c) => {
    await c.tokens();
    const r = await c.http({ metodo: 'POST', ruta: '/auth/token/refresh/', cuerpo: { refresh: c.ana.refresh } });
    estado(r, 200, 'POST /auth/token/refresh/');
    clavesExactas(r.json, ['access'], 'Respuesta de renovación');
    const p = await c.http({ metodo: 'GET', ruta: '/auth/profile/', token: r.json.access });
    estado(p, 200, 'GET /auth/profile/ con el access renovado');
  });
  v('A3.5', 'Avanzado', 'A3', 'Renovar con refresh inválido: 401', async (c) => {
    const r = await c.http({ metodo: 'POST', ruta: '/auth/token/refresh/', cuerpo: { refresh: 'refresh.invalido.123' } });
    estado(r, 401, 'POST /auth/token/refresh/ con refresh inválido');
    tieneDetalle(r, 'Error 401');
  });

  // ------------------------------------------------ A4 · Lectura de catálogos
  v('A4.1', 'Núcleo', 'K1', 'GET /categorias/ devuelve un arreglo en la raíz (sin paginar) con id y nombre', async (c) => {
    await c.catalogos();
    const r = await c.http({ metodo: 'GET', ruta: '/categorias/' });
    estado(r, 200, 'GET /categorias/');
    exige(Array.isArray(r.json), 'La respuesta debe ser un arreglo en la raíz, no un objeto con "results".');
    exige(r.json.length >= 2, 'La lista debería incluir las categorías de prueba recién creadas.');
    clavesExactas(r.json[0], ['id', 'nombre'], 'Elemento de categorías');
  });
  v('A4.2', 'Núcleo', 'K1', 'Las categorías vienen ordenadas por nombre de la A a la Z', async (c) => {
    const d = await c.catalogos();
    const r = await c.http({ metodo: 'GET', ruta: '/categorias/' });
    exige(Array.isArray(r.json), 'La respuesta debe ser un arreglo.');
    const pos = (id: number) => r.json.findIndex((x: { id: number }) => x.id === id);
    exige(pos(d.catA.id) >= 0 && pos(d.catB.id) >= 0, 'No aparecen las categorías de prueba.');
    exige(pos(d.catA.id) < pos(d.catB.id), 'La categoría "Aaa…" debe aparecer antes que "Bbb…" (orden alfabético por nombre).');
  });
  v('A4.3', 'Núcleo', 'T1', 'GET /etiquetas/ devuelve un arreglo ordenado por nombre con id y nombre', async (c) => {
    const d = await c.catalogos();
    const r = await c.http({ metodo: 'GET', ruta: '/etiquetas/' });
    estado(r, 200, 'GET /etiquetas/');
    exige(Array.isArray(r.json) && r.json.length >= 2, 'La respuesta debe ser un arreglo con las etiquetas.');
    clavesExactas(r.json[0], ['id', 'nombre'], 'Elemento de etiquetas');
    const pos = (id: number) => r.json.findIndex((x: { id: number }) => x.id === id);
    exige(pos(d.tagX.id) >= 0 && pos(d.tagX.id) < pos(d.tagY.id), 'Las etiquetas deben venir ordenadas por nombre (A a Z).');
  });
  v('A4.4', 'Complementario', 'K3', 'GET /categorias/{id}/: 200 con id y nombre', async (c) => {
    const d = await c.catalogos();
    const r = await c.http({ metodo: 'GET', ruta: `/categorias/${d.catA.id}/` });
    estado(r, 200, 'GET /categorias/{id}/');
    clavesExactas(r.json, ['id', 'nombre'], 'Categoría');
    exige(r.json.nombre === d.catA.nombre, 'El nombre devuelto no coincide con el de la categoría.');
  });
  v('A4.5', 'Complementario', 'K3', 'GET /categorias/{id}/ inexistente: 404 con "detail"', async (c) => {
    const r = await c.http({ metodo: 'GET', ruta: `/categorias/${NO_EXISTE}/` });
    estado(r, 404, 'GET /categorias/{id}/ inexistente');
    tieneDetalle(r, 'Error 404');
  });

  // ------------------------------------------------ A5 · Listado de eventos
  v('A5.1', 'Núcleo', 'E1', 'El listado trae el sobre count, next, previous y results', async (c) => {
    await c.datos();
    const r = await c.listar(`search=${c.sfx}`);
    estado(r, 200, 'GET /eventos/');
    clavesExactas(r.json, ['count', 'next', 'previous', 'results'], 'Sobre del listado');
    exige(Array.isArray(r.json.results), '"results" debe ser una lista.');
    exige(r.json.count === 10, `Con la búsqueda de prueba se esperaban 10 eventos y count vale ${r.json.count}.`);
  });
  v('A5.2', 'Núcleo', 'E1', 'Tamaño de página por defecto 6 y "next" apunta a la página 2', async (c) => {
    await c.datos();
    const r = await c.listar(`search=${c.sfx}`);
    estado(r, 200, 'GET /eventos/');
    exige(r.json.results.length === 6, `La primera página debe traer 6 eventos y trae ${r.json.results.length}.`);
    exige(typeof r.json.next === 'string' && r.json.next.includes('page=2'), '"next" debe ser la URL de la página 2.');
    exige(r.json.previous === null, '"previous" debe ser null en la primera página.');
  });
  v('A5.3', 'Núcleo', 'E1', 'La segunda página trae los 4 restantes, con next null y previous con URL', async (c) => {
    await c.datos();
    const r = await c.listar(`search=${c.sfx}&page=2`);
    estado(r, 200, 'GET /eventos/?page=2');
    exige(r.json.results.length === 4, `La página 2 debe traer 4 eventos y trae ${r.json.results.length}.`);
    exige(r.json.next === null, '"next" debe ser null en la última página.');
    exige(typeof r.json.previous === 'string', '"previous" debe ser la URL de la página anterior.');
  });
  v('A5.4', 'Avanzado', 'E1', 'page_size cambia el tamaño de la página', async (c) => {
    await c.datos();
    const r = await c.listar(`search=${c.sfx}&page_size=3`);
    estado(r, 200, 'GET /eventos/?page_size=3');
    exige(r.json.results.length === 3, `Con page_size=3 deben venir 3 eventos y vienen ${r.json.results.length}.`);
    const g = await c.listar(`search=${c.sfx}&page_size=1000`);
    estado(g, 200, 'GET /eventos/?page_size=1000');
    exige(g.json.results.length <= 50, 'El tamaño máximo de página es 50.');
  });
  v('A5.5', 'Núcleo', 'E1', 'Una página que no existe responde 404 con "detail"', async (c) => {
    await c.datos();
    const r = await c.listar(`search=${c.sfx}&page=99`);
    estado(r, 404, 'GET /eventos/?page=99');
    tieneDetalle(r, 'Error 404');
  });
  v('A5.6', 'Avanzado', 'E1', 'search busca en título, descripción y lugar, sin distinguir mayúsculas', async (c) => {
    const t = await c.tokens();
    await c.datos();
    const may = await c.listar(`search=${c.sfx.toUpperCase()}`);
    exige(may.status === 200 && may.json.count === 10, 'Buscar la marca en MAYÚSCULAS debe encontrar los mismos 10 eventos.');
    await c.eventoExtra(t.ana, { descripcion: `Texto con marca ${c.sfx3}d de prueba` });
    await c.eventoExtra(t.ana, { lugar: `Lugar ${c.sfx3}l` });
    const d = await c.listar(`search=${c.sfx3}d`);
    exige(d.status === 200 && d.json.count === 1, 'La búsqueda debe considerar el campo descripcion.');
    const l = await c.listar(`search=${c.sfx3}l`);
    exige(l.status === 200 && l.json.count === 1, 'La búsqueda debe considerar el campo lugar.');
  });
  v('A5.7', 'Avanzado', 'E1', 'ordering: por defecto titulo ascendente; admite titulo, id y prefijo -', async (c) => {
    await c.datos();
    const defecto = await c.listar(`search=${c.sfx}`);
    exige(defecto.status === 200, 'No se pudo listar.');
    exige(
      defecto.json.results[0].titulo === `Alfa ${c.sfx}` && defecto.json.results[1].titulo === `Beta ${c.sfx}`,
      'Sin "ordering" el orden debe ser por título ascendente.',
    );
    const desc = await c.listar(`search=${c.sfx}&ordering=-titulo`);
    exige(desc.status === 200 && desc.json.results[0].titulo === `Verif ${c.sfx} 8`, 'ordering=-titulo debe ordenar por título descendente.');
    const porId = await c.listar(`search=${c.sfx}&ordering=id&page_size=10`);
    const ids: number[] = porId.json.results.map((x: { id: number }) => x.id);
    exige(ids.every((x, i) => i === 0 || ids[i - 1] < x), 'ordering=id debe ordenar por id ascendente.');
    const porIdDesc = await c.listar(`search=${c.sfx}&ordering=-id&page_size=10`);
    const ids2: number[] = porIdDesc.json.results.map((x: { id: number }) => x.id);
    exige(ids2.every((x, i) => i === 0 || ids2[i - 1] > x), 'ordering=-id debe ordenar por id descendente.');
  });
  v('A5.8', 'Avanzado', 'E1', 'categoria filtra por id; un valor no numérico se ignora', async (c) => {
    const d = await c.datos();
    const f = await c.listar(`search=${c.sfx}&categoria=${d.catA.id}`);
    exige(f.status === 200 && f.json.count === 2, `El filtro por categoría debe devolver 2 eventos y devolvió ${f.json?.count}.`);
    const x = await c.listar(`search=${c.sfx}&categoria=abc`);
    exige(x.status === 200 && x.json.count === 10, 'Con categoria=abc el filtro se ignora (10 eventos).');
  });
  v('A5.9', 'Avanzado', 'E1', 'mios=1: con token solo los eventos del usuario; sin token se ignora', async (c) => {
    const t = await c.tokens();
    await c.datos();
    const con = await c.listar(`search=${c.sfx}&mios=1`, t.ana);
    exige(con.status === 200 && con.json.count === 8, `Con token, mios=1 debe devolver los 8 eventos de ana y devolvió ${con.json?.count}.`);
    const beto = await c.listar(`search=${c.sfx}&mios=1`, t.beto);
    exige(beto.status === 200 && beto.json.count === 2, 'Con el token de otro usuario, mios=1 debe devolver solo sus eventos.');
    const sin = await c.listar(`search=${c.sfx}&mios=1`);
    exige(sin.status === 200 && sin.json.count === 10, 'Sin token, mios=1 se ignora (10 eventos).');
  });

  // ------------------------------------------------ A6 · Detalle y formato
  v('A6.1', 'Núcleo', 'E3', 'Detalle de un evento: 9 campos exactos con categoría y etiquetas completas', async (c) => {
    const d = await c.datos();
    const r = await c.http({ metodo: 'GET', ruta: `/eventos/${d.ev[0]}/` });
    estado(r, 200, 'GET /eventos/{id}/');
    clavesExactas(r.json, EVENTO_CLAVES, 'Evento');
    const e = r.json;
    exige(typeof e.id === 'number', '"id" debe ser un número.');
    exige(e.categoria === d.catA.id, '"categoria" debe ser el id de la categoría.');
    clavesExactas(e.categoria_detalle, ['id', 'nombre'], '"categoria_detalle"');
    exige(e.categoria_detalle.id === d.catA.id && e.categoria_detalle.nombre === d.catA.nombre, '"categoria_detalle" no coincide con la categoría.');
    exige(
      Array.isArray(e.etiquetas) && [...e.etiquetas].sort().join() === [d.tagX.id, d.tagY.id].sort().join(),
      '"etiquetas" debe ser la lista de ids de las etiquetas del evento.',
    );
    exige(Array.isArray(e.etiquetas_detalle) && e.etiquetas_detalle.length === 2, '"etiquetas_detalle" debe tener la misma cantidad que "etiquetas".');
    exige(
      e.etiquetas_detalle.every((t: { id: number; nombre: string }, i: number) => esObjeto(t) && Object.keys(t).sort().join() === 'id,nombre' && t.id === e.etiquetas[i]),
      'Cada elemento de "etiquetas_detalle" debe ser {id, nombre}, en el mismo orden que "etiquetas".',
    );
    exige(e.organizador === c.ana.username, '"organizador" debe ser el username (texto) del dueño.');
  });
  v('A6.2', 'Núcleo', 'E3', 'Evento sin categoría ni etiquetas: null y listas vacías', async (c) => {
    const d = await c.datos();
    const r = await c.http({ metodo: 'GET', ruta: `/eventos/${d.ev[4]}/` });
    estado(r, 200, 'GET /eventos/{id}/');
    exige(r.json.categoria === null, '"categoria" debe ser null.');
    exige(r.json.categoria_detalle === null, '"categoria_detalle" debe ser null.');
    exige(Array.isArray(r.json.etiquetas) && r.json.etiquetas.length === 0, '"etiquetas" debe ser [].');
    exige(Array.isArray(r.json.etiquetas_detalle) && r.json.etiquetas_detalle.length === 0, '"etiquetas_detalle" debe ser [].');
  });
  v('A6.3', 'Núcleo', 'E1', 'Cada elemento del listado tiene exactamente los mismos campos del detalle', async (c) => {
    await c.datos();
    const r = await c.listar(`search=${c.sfx}`);
    estado(r, 200, 'GET /eventos/');
    exige(r.json.results.length > 0, 'El listado vino vacío.');
    for (const e of r.json.results) clavesExactas(e, EVENTO_CLAVES, 'Elemento del listado');
  });

  // ------------------------------------------------ A7 · Creación y validación
  v('A7.1', 'Núcleo', 'K2', 'Crear categoría: 201 con id y nombre', async (c) => {
    const t = await c.tokens();
    const r = await c.http({ metodo: 'POST', ruta: '/categorias/', cuerpo: { nombre: `Ccc ${c.sfx}` }, token: t.ana });
    estado(r, 201, 'POST /categorias/');
    clavesExactas(r.json, ['id', 'nombre'], 'Categoría creada');
    c.categoriasCreadas.push({ id: r.json.id, token: t.ana });
  });
  v('A7.2', 'Núcleo', 'K2', 'Crear categoría sin nombre: 400 con la clave "nombre"', async (c) => {
    const t = await c.tokens();
    const r = await c.http({ metodo: 'POST', ruta: '/categorias/', cuerpo: { nombre: '' }, token: t.ana });
    estado(r, 400, 'POST /categorias/ con nombre vacío');
    conClave(r, 'nombre', 'Categoría inválida');
  });
  v('A7.3', 'Avanzado', 'T2', 'Crear etiqueta: 201 con id y nombre; sin nombre, 400 con "nombre"', async (c) => {
    const t = await c.tokens();
    const r = await c.http({ metodo: 'POST', ruta: '/etiquetas/', cuerpo: { nombre: `Tag-Z-${c.sfx}` }, token: t.ana });
    estado(r, 201, 'POST /etiquetas/');
    clavesExactas(r.json, ['id', 'nombre'], 'Etiqueta creada');
    const m = await c.http({ metodo: 'POST', ruta: '/etiquetas/', cuerpo: {}, token: t.ana });
    estado(m, 400, 'POST /etiquetas/ sin nombre');
    conClave(m, 'nombre', 'Etiqueta inválida');
  });
  v('A7.4', 'Núcleo', 'E2', 'Crear evento: 201 con el objeto completo; el organizador sale del token', async (c) => {
    const t = await c.tokens();
    const d = await c.catalogos();
    const r = await c.http({
      metodo: 'POST',
      ruta: '/eventos/',
      token: t.ana,
      cuerpo: {
        titulo: `Evento ${c.sfx2}`,
        descripcion: 'Una descripción suficientemente larga',
        lugar: 'Teatro',
        categoria: d.catB.id,
        etiquetas: [d.tagY.id],
        organizador: 'usuario_falso',
      },
    });
    estado(r, 201, 'POST /eventos/');
    if (typeof r.json?.id === 'number') c.eventosCreados.push({ id: r.json.id, token: t.ana });
    clavesExactas(r.json, EVENTO_CLAVES, 'Evento creado');
    exige(r.json.organizador === c.ana.username, 'El organizador debe salir del token, aunque el cliente envíe otro valor.');
    exige(r.json.categoria === d.catB.id && r.json.categoria_detalle?.id === d.catB.id, 'La categoría enviada no quedó guardada.');
    exige(JSON.stringify(r.json.etiquetas) === JSON.stringify([d.tagY.id]), 'Las etiquetas enviadas no quedaron guardadas.');
    const g = await c.http({ metodo: 'GET', ruta: `/eventos/${r.json.id}/` });
    exige(g.status === 200 && g.json.titulo === `Evento ${c.sfx2}`, 'El evento creado no se puede consultar después.');
  });
  v('A7.5', 'Núcleo', 'E2', 'Crear evento sin categoría ni etiquetas es válido (null y [])', async (c) => {
    const t = await c.tokens();
    const r = await c.http({
      metodo: 'POST',
      ruta: '/eventos/',
      token: t.ana,
      cuerpo: { titulo: `Simple ${c.sfx2}`, descripcion: 'Descripción de un evento simple', lugar: 'Plaza' },
    });
    estado(r, 201, 'POST /eventos/ (solo campos obligatorios)');
    if (typeof r.json?.id === 'number') c.eventosCreados.push({ id: r.json.id, token: t.ana });
    exige(r.json.categoria === null && r.json.categoria_detalle === null, 'Sin categoría: "categoria" y "categoria_detalle" deben ser null.');
    exige(Array.isArray(r.json.etiquetas) && r.json.etiquetas.length === 0, 'Sin etiquetas: debe devolver [].');
  });
  v('A7.6', 'Núcleo', 'E2', 'Datos inválidos o faltantes: 400 con una clave por campo', async (c) => {
    const t = await c.tokens();
    const r = await c.http({ metodo: 'POST', ruta: '/eventos/', token: t.ana, cuerpo: { titulo: 'ab', descripcion: 'corta' } });
    estado(r, 400, 'POST /eventos/ con datos inválidos');
    conClave(r, 'titulo', 'Evento inválido');
    conClave(r, 'descripcion', 'Evento inválido');
    conClave(r, 'lugar', 'Evento inválido (campo faltante)');
  });
  v('A7.7', 'Avanzado', 'E2', 'Los espacios sobrantes no cuentan para el largo mínimo de título y descripción', async (c) => {
    const t = await c.tokens();
    const r = await c.http({
      metodo: 'POST',
      ruta: '/eventos/',
      token: t.ana,
      cuerpo: { titulo: '  ab  ', descripcion: '   corta   ', lugar: 'Plaza' },
    });
    estado(r, 400, 'POST /eventos/ con textos cortos rodeados de espacios');
    conClave(r, 'titulo', 'Título con espacios');
    conClave(r, 'descripcion', 'Descripción con espacios');
  });
  v('A7.8', 'Avanzado', 'E2', 'Categoría o etiquetas inexistentes: 400 con la clave del campo', async (c) => {
    const t = await c.tokens();
    const cat = await c.http({
      metodo: 'POST',
      ruta: '/eventos/',
      token: t.ana,
      cuerpo: { titulo: 'Evento válido', descripcion: 'Descripción válida larga', lugar: 'Plaza', categoria: NO_EXISTE },
    });
    estado(cat, 400, 'POST /eventos/ con categoría inexistente');
    conClave(cat, 'categoria', 'Categoría inexistente');
    const et = await c.http({
      metodo: 'POST',
      ruta: '/eventos/',
      token: t.ana,
      cuerpo: { titulo: 'Evento válido', descripcion: 'Descripción válida larga', lugar: 'Plaza', etiquetas: [NO_EXISTE] },
    });
    estado(et, 400, 'POST /eventos/ con etiqueta inexistente');
    conClave(et, 'etiquetas', 'Etiqueta inexistente');
  });

  // ------------------------------------------------ A8 · Actualización y eliminación
  v('A8.1', 'Complementario', 'K4', 'PUT de categoría: 200 con id y nombre; sin nombre, 400', async (c) => {
    const t = await c.tokens();
    const cat = await c.crearCategoria(t.ana, `Put ${c.sfx}`);
    const r = await c.http({ metodo: 'PUT', ruta: `/categorias/${cat.id}/`, cuerpo: { nombre: `Put nuevo ${c.sfx}` }, token: t.ana });
    estado(r, 200, 'PUT /categorias/{id}/');
    clavesExactas(r.json, ['id', 'nombre'], 'Categoría actualizada');
    exige(r.json.nombre === `Put nuevo ${c.sfx}`, 'El nombre no se actualizó.');
    const m = await c.http({ metodo: 'PUT', ruta: `/categorias/${cat.id}/`, cuerpo: {}, token: t.ana });
    estado(m, 400, 'PUT /categorias/{id}/ sin nombre');
    conClave(m, 'nombre', 'PUT incompleto');
  });
  v('A8.2', 'Complementario', 'K4b', 'PATCH de categoría: 200 con id y nombre', async (c) => {
    const t = await c.tokens();
    const cat = await c.crearCategoria(t.ana, `Patch ${c.sfx}`);
    const r = await c.http({ metodo: 'PATCH', ruta: `/categorias/${cat.id}/`, cuerpo: { nombre: `Patch nuevo ${c.sfx}` }, token: t.ana });
    estado(r, 200, 'PATCH /categorias/{id}/');
    clavesExactas(r.json, ['id', 'nombre'], 'Categoría actualizada');
    exige(r.json.nombre === `Patch nuevo ${c.sfx}`, 'El nombre no se actualizó.');
  });
  v('A8.3', 'Complementario', 'E4', 'PUT de evento por su organizador: 200 y las etiquetas se reemplazan', async (c) => {
    const t = await c.tokens();
    const d = await c.catalogos();
    const id = await c.eventoExtra(t.ana, { categoria: d.catA.id, etiquetas: [d.tagX.id, d.tagY.id] });
    const r = await c.http({
      metodo: 'PUT',
      ruta: `/eventos/${id}/`,
      token: t.ana,
      cuerpo: { titulo: `Reemplazado ${c.sfx2}`, descripcion: 'Descripción reemplazada completa', lugar: 'Centro Cívico', categoria: d.catB.id, etiquetas: [d.tagY.id] },
    });
    estado(r, 200, 'PUT /eventos/{id}/');
    clavesExactas(r.json, EVENTO_CLAVES, 'Evento actualizado');
    exige(r.json.titulo === `Reemplazado ${c.sfx2}` && r.json.lugar === 'Centro Cívico', 'Los campos no se actualizaron.');
    exige(r.json.categoria === d.catB.id, 'La categoría no se actualizó.');
    exige(JSON.stringify(r.json.etiquetas) === JSON.stringify([d.tagY.id]), 'Las etiquetas deben REEMPLAZARSE por la lista enviada.');
    exige(r.json.organizador === c.ana.username, 'El organizador no debe cambiar.');
  });
  v('A8.4', 'Complementario', 'E4', 'PUT incompleto: 400 con las claves de los campos faltantes', async (c) => {
    const t = await c.tokens();
    const id = await c.eventoExtra(t.ana);
    const r = await c.http({ metodo: 'PUT', ruta: `/eventos/${id}/`, token: t.ana, cuerpo: { titulo: 'Solo el título' } });
    estado(r, 400, 'PUT /eventos/{id}/ incompleto');
    conClave(r, 'descripcion', 'PUT incompleto');
    conClave(r, 'lugar', 'PUT incompleto');
  });
  v('A8.5', 'Complementario', 'E5', 'PATCH de evento: 200 y solo cambia lo enviado', async (c) => {
    const t = await c.tokens();
    const d = await c.catalogos();
    const id = await c.eventoExtra(t.ana, { categoria: d.catA.id, etiquetas: [d.tagX.id] });
    const antes = await c.http({ metodo: 'GET', ruta: `/eventos/${id}/` });
    const r = await c.http({ metodo: 'PATCH', ruta: `/eventos/${id}/`, token: t.ana, cuerpo: { lugar: 'Teatro Municipal' } });
    estado(r, 200, 'PATCH /eventos/{id}/');
    clavesExactas(r.json, EVENTO_CLAVES, 'Evento actualizado');
    exige(r.json.lugar === 'Teatro Municipal', 'El campo enviado no se actualizó.');
    exige(
      r.json.titulo === antes.json.titulo && r.json.descripcion === antes.json.descripcion && r.json.categoria === antes.json.categoria && JSON.stringify(r.json.etiquetas) === JSON.stringify(antes.json.etiquetas),
      'PATCH no debe modificar los campos que no se enviaron.',
    );
  });
  v('A8.6', 'Complementario', 'E5', 'PATCH con un campo inválido: 400 con la clave del campo', async (c) => {
    const t = await c.tokens();
    const id = await c.eventoExtra(t.ana);
    const r = await c.http({ metodo: 'PATCH', ruta: `/eventos/${id}/`, token: t.ana, cuerpo: { titulo: 'ab' } });
    estado(r, 400, 'PATCH /eventos/{id}/ con título corto');
    conClave(r, 'titulo', 'PATCH inválido');
  });
  v('A8.7', 'Complementario', 'E6', 'DELETE de evento: 204 sin cuerpo y luego 404', async (c) => {
    const t = await c.tokens();
    const id = await c.eventoExtra(t.ana);
    const r = await c.http({ metodo: 'DELETE', ruta: `/eventos/${id}/`, token: t.ana });
    estado(r, 204, 'DELETE /eventos/{id}/');
    sinCuerpo(r, 'DELETE /eventos/{id}/');
    const g = await c.http({ metodo: 'GET', ruta: `/eventos/${id}/` });
    estado(g, 404, 'GET del evento eliminado');
  });
  v('A8.8', 'Avanzado', 'K5', 'DELETE de una categoría sin eventos: 204 sin cuerpo', async (c) => {
    const t = await c.tokens();
    const cat = await c.crearCategoria(t.ana, `Del ${c.sfx}`);
    const r = await c.http({ metodo: 'DELETE', ruta: `/categorias/${cat.id}/`, token: t.ana });
    estado(r, 204, 'DELETE /categorias/{id}/');
    sinCuerpo(r, 'DELETE /categorias/{id}/');
  });

  // ------------------------------------------------ A9 · Permisos y códigos HTTP
  v('A9.1', 'Núcleo', 'K1, T1, E1, K3', 'La lectura es pública: los GET responden 200 sin token', async (c) => {
    const d = await c.catalogos();
    for (const ruta of ['/categorias/', '/etiquetas/', '/eventos/', `/categorias/${d.catA.id}/`]) {
      const r = await c.http({ metodo: 'GET', ruta });
      estado(r, 200, `GET ${ruta} sin token`);
    }
  });
  v('A9.2', 'Núcleo', 'K2, T2, E2', 'Crear sin token: 401 con "detail" en categorías, etiquetas y eventos', async (c) => {
    const casos: [string, unknown][] = [
      ['/categorias/', { nombre: 'Sin token' }],
      ['/etiquetas/', { nombre: 'Sin token' }],
      ['/eventos/', { titulo: 'Sin token', descripcion: 'Descripción suficiente', lugar: 'Plaza' }],
    ];
    for (const [ruta, cuerpo] of casos) {
      const r = await c.http({ metodo: 'POST', ruta, cuerpo });
      estado(r, 401, `POST ${ruta} sin token`);
      tieneDetalle(r, `Error 401 en ${ruta}`);
    }
  });
  v('A9.3', 'Complementario', 'E4, E5, E6', 'Editar o eliminar sin token: 401', async (c) => {
    const t = await c.tokens();
    const id = await c.eventoExtra(t.ana);
    for (const [metodo, cuerpo] of [
      ['PUT', { titulo: 'Sin token', descripcion: 'Descripción suficiente', lugar: 'Plaza' }],
      ['PATCH', { lugar: 'Sin token' }],
      ['DELETE', undefined],
    ] as [Metodo, unknown][]) {
      const r = await c.http({ metodo, ruta: `/eventos/${id}/`, cuerpo });
      estado(r, 401, `${metodo} /eventos/{id}/ sin token`);
    }
  });
  v('A9.4', 'Complementario', 'E4, E5, E6', 'Un token inválido o vencido responde 401', async (c) => {
    const r = await c.http({ metodo: 'POST', ruta: '/eventos/', token: 'token.invalido.123', cuerpo: { titulo: 'Token malo', descripcion: 'Descripción suficiente', lugar: 'Plaza' } });
    estado(r, 401, 'POST /eventos/ con token inválido');
    tieneDetalle(r, 'Error 401');
  });
  v('A9.5', 'Complementario', 'E4, E5, E6', 'Otro usuario no puede editar ni eliminar: 403 con "detail" (y el evento sigue ahí)', async (c) => {
    const t = await c.tokens();
    const id = await c.eventoExtra(t.ana);
    for (const [metodo, cuerpo] of [
      ['PUT', { titulo: 'Intruso aquí', descripcion: 'Descripción suficiente', lugar: 'Plaza' }],
      ['PATCH', { lugar: 'Intruso' }],
      ['DELETE', undefined],
    ] as [Metodo, unknown][]) {
      const r = await c.http({ metodo, ruta: `/eventos/${id}/`, token: t.beto, cuerpo });
      estado(r, 403, `${metodo} /eventos/{id}/ por otro usuario`);
      tieneDetalle(r, 'Error 403');
    }
    const g = await c.http({ metodo: 'GET', ruta: `/eventos/${id}/` });
    exige(g.status === 200 && g.json.lugar === 'Lugar auxiliar', 'El evento ajeno no debe haberse modificado ni eliminado.');
  });
  v('A9.6', 'Avanzado', 'E4', 'Orden de las verificaciones: 401 → 404 → 403 → 400', async (c) => {
    const t = await c.tokens();
    const sinToken = await c.http({ metodo: 'PUT', ruta: `/eventos/${NO_EXISTE}/`, cuerpo: { titulo: 'x' } });
    estado(sinToken, 401, 'PUT de un evento inexistente sin token (primero va el 401)');
    const inexistente = await c.http({ metodo: 'PUT', ruta: `/eventos/${NO_EXISTE}/`, token: t.beto, cuerpo: { titulo: 'x' } });
    estado(inexistente, 404, 'PUT de un evento inexistente con token (404 antes que 403)');
    tieneDetalle(inexistente, 'Error 404');
    const id = await c.eventoExtra(t.ana);
    const ajeno = await c.http({ metodo: 'PUT', ruta: `/eventos/${id}/`, token: t.beto, cuerpo: { titulo: 'x' } });
    estado(ajeno, 403, 'PUT con datos inválidos sobre un evento ajeno (403 antes que 400)');
  });
  v('A9.7', 'Avanzado', 'K5', 'Eliminar una categoría con eventos: 409 con "detail" y no se elimina', async (c) => {
    const t = await c.tokens();
    const cat = await c.crearCategoria(t.ana, `Con eventos ${c.sfx}`);
    await c.eventoExtra(t.ana, { categoria: cat.id });
    const r = await c.http({ metodo: 'DELETE', ruta: `/categorias/${cat.id}/`, token: t.ana });
    estado(r, 409, 'DELETE /categorias/{id}/ con eventos asociados');
    tieneDetalle(r, 'Error 409');
    const g = await c.http({ metodo: 'GET', ruta: `/categorias/${cat.id}/` });
    estado(g, 200, 'La categoría debe seguir existiendo');
  });
  v('A9.8', 'Complementario', 'K4, K5', 'Editar o eliminar una categoría inexistente: 404 con "detail"', async (c) => {
    const t = await c.tokens();
    const p = await c.http({ metodo: 'PUT', ruta: `/categorias/${NO_EXISTE}/`, token: t.ana, cuerpo: { nombre: 'x' } });
    estado(p, 404, 'PUT /categorias/{id}/ inexistente');
    const d = await c.http({ metodo: 'DELETE', ruta: `/categorias/${NO_EXISTE}/`, token: t.ana });
    estado(d, 404, 'DELETE /categorias/{id}/ inexistente');
    tieneDetalle(d, 'Error 404');
  });

  return V;
}

export const TOTAL_VERIFICACIONES = verificaciones().length;

// ---------------------------------------------------------------- ejecución

export async function ejecutarVerificador(
  http: Transporte,
  urlBase: string,
  alProgresar?: (hechas: number, total: number, ultima: ResultadoVerificacion) => void,
): Promise<Informe> {
  const c = new Ctx(http);
  const lista = verificaciones();
  const resultados: ResultadoVerificacion[] = [];
  let sinRespuesta = 0;

  for (const ver of lista) {
    let ok = false;
    let mensaje = 'Cumple.';
    try {
      await ver.correr(c);
      ok = true;
    } catch (e) {
      if (e instanceof Falla) {
        mensaje = e.message;
      } else {
        sinRespuesta++;
        mensaje = 'La API no respondió o la petición fue bloqueada (¿API apagada, URL base incorrecta o CORS sin configurar?).';
      }
    }
    const r: ResultadoVerificacion = { id: ver.id, indicador: ver.indicador, nivel: ver.nivel, endpoint: ver.endpoint, titulo: ver.titulo, ok, mensaje };
    resultados.push(r);
    alProgresar?.(resultados.length, lista.length, r);
    // Si la API no responde en absoluto, no tiene sentido seguir insistiendo.
    if (sinRespuesta >= 3 && resultados.every((x) => !x.ok)) {
      for (const resto of lista.slice(resultados.length)) {
        resultados.push({ id: resto.id, indicador: resto.indicador, nivel: resto.nivel, endpoint: resto.endpoint, titulo: resto.titulo, ok: false, mensaje: 'Omitida: la API no responde.' });
      }
      break;
    }
  }

  let residuos = 0;
  try {
    residuos = await c.limpiar();
  } catch {
    residuos = -1;
  }

  const indicadores: ResultadoIndicador[] = INDICADORES.filter((i) => i.grupo === 'A').map((i) => {
    const propias = resultados.filter((r) => r.indicador === i.id);
    const cumplidas = propias.filter((r) => r.ok).length;
    const proporcion = propias.length ? cumplidas / propias.length : 0;
    return { id: i.id, total: propias.length, cumplidas, proporcion, nivel: nivelPorProporcion(proporcion) };
  });

  const porNivel = { Núcleo: { total: 0, cumplidas: 0 }, Complementario: { total: 0, cumplidas: 0 }, Avanzado: { total: 0, cumplidas: 0 } } as Informe['porNivel'];
  for (const r of resultados) {
    porNivel[r.nivel].total++;
    if (r.ok) porNivel[r.nivel].cumplidas++;
  }

  return { fecha: new Date().toISOString(), urlBase, verificaciones: resultados, indicadores, porNivel, residuos };
}
