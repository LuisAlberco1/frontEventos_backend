// Rúbrica de la Evaluación Sumativa N.º 4 (API RestFul). Debe coincidir con el documento oficial.
// Grupo A (50 %): lo mide el verificador. Grupos B (35 %) y C (15 %): los asigna el docente.

export type NivelLogro = 'Destacado' | 'Habilitado' | 'En desarrollo' | 'No logrado';

export const NIVELES: NivelLogro[] = ['Destacado', 'Habilitado', 'En desarrollo', 'No logrado'];

export const PUNTOS_NIVEL: Record<NivelLogro, number> = {
  Destacado: 100,
  Habilitado: 67,
  'En desarrollo': 34,
  'No logrado': 0,
};

export type GrupoRubrica = 'A' | 'B' | 'C';

export interface Indicador {
  id: string;
  grupo: GrupoRubrica;
  nombre: string;
  criterio: string; // criterio del descriptor (3.1.x)
  peso: number; // porcentaje del total (suman 100)
}

export const INDICADORES: Indicador[] = [
  { id: 'A1', grupo: 'A', nombre: 'Configuración y conexión con el front', criterio: '3.1.1', peso: 6 },
  { id: 'A2', grupo: 'A', nombre: 'Registro e inicio de sesión (JWT)', criterio: '3.1.2', peso: 6 },
  { id: 'A3', grupo: 'A', nombre: 'Perfil y renovación del token', criterio: '3.1.2', peso: 4 },
  { id: 'A4', grupo: 'A', nombre: 'Lectura de categorías y etiquetas', criterio: '3.1.3', peso: 5 },
  { id: 'A5', grupo: 'A', nombre: 'Listado de eventos: paginación, búsqueda y filtros', criterio: '3.1.3', peso: 8 },
  { id: 'A6', grupo: 'A', nombre: 'Detalle y formato de un evento', criterio: '3.1.3', peso: 5 },
  { id: 'A7', grupo: 'A', nombre: 'Creación y validación de datos', criterio: '3.1.4', peso: 6 },
  { id: 'A8', grupo: 'A', nombre: 'Actualización y eliminación', criterio: '3.1.4', peso: 5 },
  { id: 'A9', grupo: 'A', nombre: 'Permisos y códigos HTTP', criterio: '3.1.4', peso: 5 },
  { id: 'B1', grupo: 'B', nombre: 'Modificación en vivo de la API', criterio: '3.1.3 y 3.1.4', peso: 12 },
  { id: 'B2', grupo: 'B', nombre: 'Prueba y estabilidad del contrato', criterio: '3.1.4', peso: 5 },
  { id: 'B3', grupo: 'B', nombre: 'Explica la API y el contrato', criterio: '3.1.1 y 3.1.3', peso: 9 },
  { id: 'B4', grupo: 'B', nombre: 'Explica autenticación y seguridad', criterio: '3.1.2', peso: 9 },
  { id: 'C1', grupo: 'C', nombre: 'Autoría y comprensión del código', criterio: '3.1.4', peso: 8 },
  { id: 'C2', grupo: 'C', nombre: 'Uso responsable y declarado de la IA', criterio: '3.1.4', peso: 4 },
  { id: 'C3', grupo: 'C', nombre: 'Trazabilidad del avance', criterio: '3.1.4', peso: 3 },
];

export const GRUPOS: Record<GrupoRubrica, { titulo: string; peso: number }> = {
  A: { titulo: 'A · API contra el contrato (verificador)', peso: 50 },
  B: { titulo: 'B · Defensa (ejercicio en vivo y preguntas)', peso: 35 },
  C: { titulo: 'C · Uso de la IA', peso: 15 },
};

/** Umbrales del verificador: porcentaje de verificaciones cumplidas → nivel de logro. */
export const UMBRALES: { minimo: number; nivel: NivelLogro }[] = [
  { minimo: 0.9, nivel: 'Destacado' },
  { minimo: 0.65, nivel: 'Habilitado' },
  { minimo: 0.35, nivel: 'En desarrollo' },
  { minimo: 0, nivel: 'No logrado' },
];

export function nivelPorProporcion(p: number): NivelLogro {
  return UMBRALES.find((u) => p >= u.minimo)!.nivel;
}

export function puntosIndicador(ind: Indicador, nivel: NivelLogro | undefined): number {
  return nivel ? (ind.peso * PUNTOS_NIVEL[nivel]) / 100 : 0;
}

/** Escala de notas con 60 % de exigencia (la misma de todas las evaluaciones del curso). */
export function notaDesdePuntaje(puntaje: number): number {
  const p = Math.max(0, Math.min(100, Math.round(puntaje)));
  const nota = p >= 60 ? 4 + ((p - 60) / 40) * 3 : 1 + (p / 60) * 3;
  return Math.round(nota * 10) / 10;
}
