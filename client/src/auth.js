import { createContext, useContext } from 'react';

export const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);
export const can = (user, module) =>
  user?.role === 'admin' || (user?.role === 'profissional' && module !== 'configuracoes' && user.permissions.includes(module));
