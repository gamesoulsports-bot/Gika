import { createContext, useContext } from 'react';

export const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);
import { MODULES } from '@shared/schema.js';

// Telas que usam a permissão de outro módulo (ex.: Escritório 3D usa a de Agentes de IA).
const ACCESS = Object.fromEntries(MODULES.filter((m) => m.access).map((m) => [m.key, m.access]));

/**
 * Mesma regra do servidor: ação "ver", "cadastrar", "editar", "excluir" ou "administrar" no módulo.
 * Aqui serve só para esconder botões; quem decide de verdade é o servidor.
 */
const OWNER_ONLY = new Set(['acessos', 'documentacao']);

export const can = (user, module, action = 'ver') => {
  if (OWNER_ONLY.has(module)) return !!user?.is_owner && user?.role === 'admin';
  if (user?.role === 'admin') return true;
  if (module === 'financeiro') return false; // financeiro: só administradores
  if (user?.role !== 'profissional') return false;
  const key = ACCESS[module] || module;
  if (key === 'configuracoes') return false;
  const acts = user.grants?.[key];
  return !!acts && (acts.includes('administrar') || acts.includes(action));
};
