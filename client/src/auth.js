import { createContext, useContext } from 'react';

export const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);
import { MODULES } from '@shared/schema.js';

// Telas que usam a permissão de outro módulo (ex.: Escritório 3D usa a de Agentes de IA).
const ACCESS = Object.fromEntries(MODULES.filter((m) => m.access).map((m) => [m.key, m.access]));
export const can = (user, module) =>
  user?.role === 'admin' || (user?.role === 'profissional' && module !== 'configuracoes' && user.permissions.includes(ACCESS[module] || module));
