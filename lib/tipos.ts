// Tipos de los recursos según el contrato (Contrato_API_Eventos.md, sección 4).

export interface Categoria {
  id: number;
  nombre: string;
}

export interface Etiqueta {
  id: number;
  nombre: string;
}

export interface Evento {
  id: number;
  titulo: string;
  descripcion: string;
  lugar: string;
  categoria: number | null;
  categoria_detalle: Categoria | null;
  etiquetas: number[];
  etiquetas_detalle: Etiqueta[];
  organizador: string;
}

export interface EventoEntrada {
  titulo: string;
  descripcion: string;
  lugar: string;
  categoria: number | null;
  etiquetas: number[];
}

export interface Usuario {
  id: number;
  username: string;
  email: string;
}

export interface Pagina<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface Tokens {
  access: string;
  refresh: string;
}
