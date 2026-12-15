'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, sesion } from './api';
import type { Tokens, Usuario } from './tipos';

interface Contexto {
  usuario: Usuario | null;
  cargando: boolean;
  ingresar: (username: string, password: string) => Promise<void>;
  salir: () => void;
  recargar: () => Promise<void>;
}

const AuthContext = createContext<Contexto | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);

  const recargar = useCallback(async () => {
    if (!sesion.access() && !sesion.refresh()) {
      setUsuario(null);
      setCargando(false);
      return;
    }
    try {
      setUsuario(await api<Usuario>('/auth/profile/'));
    } catch {
      sesion.limpiar();
      setUsuario(null);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void recargar();
  }, [recargar]);

  const ingresar = useCallback(
    async (username: string, password: string) => {
      const t = await api<Tokens>('/auth/token/', { metodo: 'POST', cuerpo: { username, password }, auth: false });
      sesion.guardar(t.access, t.refresh);
      await recargar();
    },
    [recargar],
  );

  const salir = useCallback(() => {
    sesion.limpiar();
    setUsuario(null);
  }, []);

  return <AuthContext.Provider value={{ usuario, cargando, ingresar, salir, recargar }}>{children}</AuthContext.Provider>;
}

export function useAuth(): Contexto {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
