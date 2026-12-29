// Versão da tela escolhida neste navegador. "5.0" = visual anterior (CEO 360 com duas abas e barra de cima).
// Só muda a aparência: os dados são os mesmos nas duas.
const KEY = 'gika_versao';
export const is50 = (() => { try { return localStorage.getItem(KEY) === '5.0'; } catch { return false; } })();
export function setVersion(v) {
  try { localStorage.setItem(KEY, v); } catch { /* sem armazenamento: fica na versão nova */ }
  window.location.assign('/');
}
