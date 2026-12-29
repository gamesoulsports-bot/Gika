// Painel administrativo: funcionários com acesso ao sistema, níveis de acesso e permissões por módulo.
// As regras valem de verdade no servidor; aqui a administradora só escolhe.
import { useMemo, useState } from 'react';
import { ACCESS_LEVELS, BUSINESSES, CONTRACT_KINDS, LEVEL_ACTIONS, MODULES, MODULE_GROUPS, PERMISSION_ACTIONS, SECTORS, optionLabel } from '@shared/schema.js';
import { api, brDateTime, data } from '../api.js';
import { useAuth } from '../auth.js';
import { Kpi, Loading, Modal, PageHead, RefSelect, Tabs, useLoad, useToast } from '../components/ui.jsx';

/** Módulos que recebem permissão (as telas que usam a permissão de outra ficam de fora). */
// Financeiro, Acessos (cofre) e Documentação: só administradores/proprietária — não aparecem para liberar a funcionários.
const LOCKED = new Set(['financeiro', 'acessos', 'documentacao', 'seguranca']);
export const PERM_MODULES = MODULES.filter((m) => m.key !== 'configuracoes' && !m.access && !LOCKED.has(m.key));

// Blocos da lista de telas: o menu de cima do Escritório, a rotina (menu lateral) e cada empresa.
const TOP_MENU = ['ceo', 'estrategia', 'financeiro', 'marketing', 'processos', 'documentos', 'cultura', 'onboarding'];
const PERM_BLOCKS = [
  ['top', 'Menu de cima — Escritório 360', TOP_MENU],
  ['rotina', 'Rotina — menu lateral', ['agenda', 'reunioes', 'tarefas', 'agentes', 'operacional']],
  ...MODULE_GROUPS.filter(([g]) => g !== 'escritorio').map(([g, l]) => [g, l, MODULES.filter((m) => m.group === g).map((m) => m.key)]),
];

/** Perfis prontos por função: marcam de uma vez os módulos que a pessoa costuma usar. */
const PROFILES = [
  ['treinador', 'Treinador(a)', 'Alunos, avaliações, treinos, consultoria e agenda.', ['alunos', 'consultoria', 'avaliacoes', 'treinamentos', 'evolucao', 'programas', 'agenda', 'tarefas']],
  ['atendimento', 'Atendimento / Comercial', 'CRM, comunicação, alunos e agenda.', ['crm', 'comunicacao', 'alunos', 'agenda', 'tarefas']],
  ['gfit', 'Suporte GFIT', 'Assinantes, funil e roadmap da GFIT.', ['gfit', 'gfit_clientes', 'gfit_comercial', 'gfit_produto', 'tarefas']],
  ['gamesoul', 'Logística Game Soul', 'Pedidos, produtos e estoque.', ['gamesoul', 'gs_pedidos', 'gs_produtos', 'tarefas']],
  ['marketing', 'Marketing', 'Marketing, documentos de processo e agenda.', ['marketing', 'processos', 'agenda', 'tarefas']],
];
function ProfilePicker({ level, grants, onChange }) {
  const preset = LEVEL_ACTIONS[level] || ['ver'];
  const apply = (mods) => onChange(Object.fromEntries(mods.filter((k) => PERM_MODULES.some((m) => m.key === k)).map((k) => [k, [...preset]])));
  const has = (mods) => mods.every((k) => !PERM_MODULES.some((m) => m.key === k) || grants[k]) && Object.keys(grants).length === mods.filter((k) => PERM_MODULES.some((m) => m.key === k)).length;
  return (
    <div className="adm-profiles">
      {PROFILES.map(([k, l, d, mods]) => (
        <button type="button" key={k} className={`adm-level ${has(mods) ? 'on' : ''}`} onClick={() => apply(mods)}>
          <strong>{l}</strong><span>{d}</span>
        </button>
      ))}
    </div>
  );
}
/** Resumo do que a pessoa vai ver. */
function AccessSummary({ grants }) {
  const mods = PERM_MODULES.filter((m) => grants[m.key]);
  return (
    <div className="adm-summary">
      <strong>Telas liberadas ({mods.length} de {PERM_MODULES.length}):</strong>{' '}
      {mods.length ? mods.map((m) => <span key={m.key} className="chip">{m.label}</span>) : <span className="muted">nenhuma — todas as telas estão bloqueadas</span>}
      <div className="small muted" style={{ marginTop: 4 }}>Todas as outras telas ficam bloqueadas: a pessoa não vê no menu e o servidor recusa o acesso.</div>
      <div className="small muted" style={{ marginTop: 6 }}>Financeiro, Acessos (cofre), Documentação e Segurança nunca aparecem para funcionários — só para administradores.</div>
    </div>
  );
}
const ACTS = PERMISSION_ACTIONS.map((a) => a[0]);
const SHORT = { ver: 'V', cadastrar: 'C', editar: 'E', excluir: 'X', administrar: 'A' };
const levelName = (k) => ACCESS_LEVELS.find((l) => l[0] === k)?.[1] || 'Personalizado';

export function accessState(u) {
  if (!u) return ['sem', 'Sem acesso', ''];
  if (u.invite_pending) return ['convite', 'Convite pendente', 'warn'];
  if (!u.active) return ['bloqueado', 'Bloqueado', 'danger'];
  return ['ativo', 'Ativo', 'ok'];
}

/** Tabela de permissões: módulo × ação. Nos níveis prontos, basta marcar o módulo. */
function PermissionMatrix({ level, grants, onChange }) {
  const preset = LEVEL_ACTIONS[level];
  const setRow = (key, on) => {
    const g = { ...grants };
    if (on) g[key] = [...(preset || ['ver'])];
    else delete g[key];
    onChange(g);
  };
  const toggle = (key, act) => {
    const cur = new Set(grants[key] || []);
    if (cur.has(act)) {
      cur.delete(act);
      if (act === 'ver') cur.clear(); // sem visualizar, nada mais vale
      if (act !== 'administrar') cur.delete('administrar');
    } else {
      cur.add(act);
      if (act === 'administrar') ACTS.forEach((a) => cur.add(a));
      cur.add('ver');
    }
    const g = { ...grants };
    if (cur.size) g[key] = ACTS.filter((a) => cur.has(a));
    else delete g[key];
    onChange(g);
  };
  const groupAll = (group, on) => {
    const g = { ...grants };
    const keys = PERM_BLOCKS.find((b) => b[0] === group)?.[2] || [];
    for (const m of PERM_MODULES.filter((x) => keys.includes(x.key))) {
      if (on) g[m.key] = [...(preset || ['ver'])];
      else delete g[m.key];
    }
    onChange(g);
  };
  return (
    <div className="perm-matrix">
      <table className="table">
        <thead>
          <tr>
            <th>Módulo</th>
            {preset ? <th style={{ width: 150, textAlign: 'right' }}>Tela</th> : PERMISSION_ACTIONS.map(([k, l]) => <th key={k} style={{ textAlign: 'center', width: 82 }}>{l}</th>)}
          </tr>
        </thead>
        <tbody>
          {PERM_BLOCKS.map(([g, gl, keys]) => [g, gl, keys.map((k) => PERM_MODULES.find((m) => m.key === k) || (k === 'financeiro' ? { key: k, label: 'Financeiro', locked: true } : null)).filter(Boolean)]).filter(([, , ms]) => ms.length).map(([g, gl, all]) => {
            const mods = all.filter((m) => !m.locked);
            const allOn = mods.length > 0 && mods.every((m) => grants[m.key]);
            return [
              <tr key={g} className="perm-group">
                <td colSpan={preset ? 2 : 6}>
                  <strong>{gl}</strong>
                  <span className="perm-group-btns"><button type="button" className="btn sm ghost" onClick={() => groupAll(g, true)} disabled={allOn}>Liberar todas</button><button type="button" className="btn sm ghost" onClick={() => groupAll(g, false)} disabled={!mods.some((m) => grants[m.key])}>Bloquear todas</button></span>
                </td>
              </tr>,
              ...all.map((m) => m.locked ? (
                <tr key={m.key} className="perm-locked">
                  <td>{m.label}</td>
                  <td colSpan={preset ? 1 : 5} style={{ textAlign: 'right' }}><span className="scr-toggle lock">Só administradores</span></td>
                </tr>
              ) : (
                <tr key={m.key}>
                  <td>{m.label}</td>
                  {preset ? (
                    <td style={{ textAlign: 'right' }}>
                      <button type="button" className={`scr-toggle ${grants[m.key] ? 'on' : 'off'}`} aria-pressed={!!grants[m.key]} aria-label={`${m.label}: ${grants[m.key] ? 'liberada' : 'bloqueada'}`} onClick={() => setRow(m.key, !grants[m.key])}>
                        <span className="scr-dot" />{grants[m.key] ? 'Liberada' : 'Bloqueada'}
                      </button>
                    </td>
                  ) : (
                    ACTS.map((a) => (
                      <td key={a} style={{ textAlign: 'center' }}>
                        <input type="checkbox" aria-label={`${m.label}: ${a}`} checked={!!grants[m.key]?.includes(a)} onChange={() => toggle(m.key, a)} />
                      </td>
                    ))
                  )}
                </tr>
              )),
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Nível pronto escolhido: as ações de todos os módulos liberados passam a ser as do nível. */
function applyLevel(level, grants) {
  const preset = LEVEL_ACTIONS[level];
  if (!preset) return grants;
  return Object.fromEntries(Object.keys(grants).map((k) => [k, [...preset]]));
}

/**
 * Adicionar Funcionário (ou editar o acesso de alguém).
 * Cria o cadastro do funcionário e o usuário dele; o acesso pode ser por convite (a pessoa cria a senha) ou senha definida agora.
 */
export function AccessModal({ initial, employee, defaultBusiness = 'grupo', onClose, onDone }) {
  const toast = useToast();
  const isEdit = !!initial?.id;
  const [f, setF] = useState(() =>
    isEdit
      ? { ...initial, password: '', businesses: initial.businesses || [] }
      : {
          name: employee?.name || '', email: employee?.email || '', phone: employee?.phone || '', job_title: employee?.job_title || '', sector: employee?.sector || 'operacional',
          business: employee?.business || defaultBusiness, contract: employee?.contract || 'clt', manager: employee?.manager || '',
          access_level: 'colaborador', grants: { onboarding: ['ver', 'cadastrar', 'editar'], tarefas: ['ver', 'cadastrar', 'editar'], agenda: ['ver', 'cadastrar', 'editar'] },
          mode: 'convite', password: '', send_email: true, employee_id: employee?.id || null, give_access: true,
        }
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e?.target ? e.target.value : e }));
  const E = ({ k }) => (errors[k] ? <span className="field-error">{errors[k]}</span> : null);
  const isAluno = f.role === 'aluno';

  async function save() {
    setSaving(true);
    setErrors({});
    try {
      if (isEdit) {
        const body = { name: f.name, email: f.email, phone: f.phone, job_title: f.job_title, sector: f.sector || null, employee_id: f.employee_id || null };
        if (!isAluno && !initial.is_owner) Object.assign(body, { access_level: f.access_level, grants: f.access_level === 'admin' ? {} : f.grants, businesses: f.access_level === 'admin' ? [] : f.businesses || [] });
        if (f.password) body.password = f.password;
        await api(`/admin/users/${initial.id}`, { method: 'PUT', body });
        toast('Acesso atualizado. Se as permissões mudaram, a pessoa precisa entrar de novo.');
        onDone();
      } else if (!f.give_access) {
        // Só o cadastro do funcionário, sem acesso ao sistema (dá para liberar depois).
        await data.create('employees', { business: f.business, name: f.name, email: f.email || null, phone: f.phone || null, job_title: f.job_title, sector: f.sector, contract: f.contract, manager: f.manager || null });
        toast('Funcionário cadastrado (sem acesso ao sistema).');
        onDone();
      } else {
        const body = {
          name: f.name, email: f.email, phone: f.phone, job_title: f.job_title, sector: f.sector, access_level: f.access_level,
          grants: f.access_level === 'admin' ? {} : f.grants, businesses: f.access_level === 'admin' ? [] : f.businesses || [], mode: f.mode, password: f.mode === 'senha' ? f.password : undefined, send_email: f.send_email,
          employee_id: f.employee_id || undefined, employee: f.employee_id ? undefined : { business: f.business, contract: f.contract, manager: f.manager },
        };
        const r = await api('/admin/users', { method: 'POST', body });
        if (r.invite) setResult(r);
        else {
          toast('Funcionário cadastrado com acesso ao sistema.');
          onDone();
        }
      }
    } catch (e) {
      setErrors(e.fields || {});
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  if (result) return <InviteResult result={result} name={f.name} phone={f.phone} onClose={() => { onDone(); }} />;

  const footer = (
    <>
      <button className="btn" onClick={onClose} type="button">Cancelar</button>
      <button className="btn primary" onClick={save} disabled={saving}>{saving ? 'Salvando…' : isEdit ? 'Salvar alterações' : f.mode === 'convite' ? 'Cadastrar e enviar convite' : 'Cadastrar funcionário'}</button>
    </>
  );
  return (
    <Modal title={isEdit ? `Acesso de ${initial.name}` : employee?.id ? `Dar acesso ao sistema — ${employee.name}` : '＋ Adicionar Funcionário'} onClose={onClose} footer={footer} wide>
      <div className="stack">
        <section>
          <h3 className="adm-h">1. Dados do funcionário</h3>
          <div className="form-grid">
            <label className="field">Nome completo *<input value={f.name} onChange={set('name')} /><E k="name" /></label>
            <label className="field">E-mail (login) *<input type="email" value={f.email} onChange={set('email')} /><E k="email" /></label>
            <label className="field">Telefone<input value={f.phone || ''} onChange={set('phone')} placeholder="(11) 99999-9999" /><E k="phone" /></label>
            {!isAluno && <label className="field">Cargo *<input value={f.job_title || ''} onChange={set('job_title')} placeholder="Ex.: Assistente administrativo" /><E k="job_title" /></label>}
            {!isAluno && (
              <label className="field">Setor
                <select value={f.sector || ''} onChange={set('sector')}>{SECTORS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              </label>
            )}
            {!isEdit && !employee?.id && (
              <>
                <label className="field">Empresa
                  <select value={f.business} onChange={set('business')}>{BUSINESSES.filter((b) => b[0] !== 'pessoal').map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                </label>
                <label className="field">Vínculo
                  <select value={f.contract} onChange={set('contract')}>{CONTRACT_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                </label>
                <label className="field">Gestor(a) direto(a)<input value={f.manager} onChange={set('manager')} /></label>
              </>
            )}
            {isEdit && !isAluno && <label className="field">Funcionário vinculado<RefSelect entity="employees" value={f.employee_id} onChange={(v) => setF((s) => ({ ...s, employee_id: v }))} placeholder="Sem vínculo" /></label>}
          </div>
        </section>

        {!isEdit && !employee?.id && (
          <label className="check adm-opt on" style={{ alignItems: 'center' }}>
            <input type="checkbox" checked={f.give_access} onChange={(e) => setF((s) => ({ ...s, give_access: e.target.checked }))} />
            <div><strong>Dar acesso ao sistema</strong> <span className="muted small">— cria o login individual desta pessoa. Desmarque para só cadastrar na equipe.</span></div>
          </label>
        )}
        {!isEdit && f.give_access && (
          <section>
            <h3 className="adm-h">2. Como a pessoa vai entrar</h3>
            <div className="adm-choice">
              <label className={`adm-opt ${f.mode === 'convite' ? 'on' : ''}`}>
                <input type="radio" name="mode" checked={f.mode === 'convite'} onChange={() => setF((s) => ({ ...s, mode: 'convite' }))} />
                <div><strong>Convite por e-mail</strong><div className="muted small">A pessoa recebe um link e cria a própria senha. Você nunca vê a senha dela. O link vale 7 dias.</div></div>
              </label>
              <label className={`adm-opt ${f.mode === 'senha' ? 'on' : ''}`}>
                <input type="radio" name="mode" checked={f.mode === 'senha'} onChange={() => setF((s) => ({ ...s, mode: 'senha' }))} />
                <div><strong>Definir senha agora</strong><div className="muted small">Você cria a senha inicial e passa para a pessoa. Ela pode trocar em "Minha conta".</div></div>
              </label>
            </div>
            {f.mode === 'senha' && (
              <label className="field" style={{ maxWidth: 340, marginTop: 10 }}>Senha inicial *<input type="password" autoComplete="new-password" value={f.password} onChange={set('password')} /><span className="muted small">Mínimo de 8 caracteres, com letras e números.</span><E k="password" /></label>
            )}
            {f.mode === 'convite' && (
              <label className="check" style={{ marginTop: 8 }}><input type="checkbox" checked={f.send_email} onChange={(e) => setF((s) => ({ ...s, send_email: e.target.checked }))} /> Enviar o convite por e-mail agora (se o e-mail do sistema estiver conectado). O link também aparece para você copiar.</label>
            )}
          </section>
        )}

        {isEdit && (
          <section>
            <h3 className="adm-h">Senha</h3>
            <label className="field" style={{ maxWidth: 340 }}>Nova senha (deixe em branco para manter)<input type="password" autoComplete="new-password" value={f.password} onChange={set('password')} /><E k="password" /></label>
            <div className="muted small">Prefira "Enviar link de nova senha" na lista: assim só a pessoa conhece a senha.</div>
          </section>
        )}

        {initial?.is_owner && <div className="alert"><strong>Conta da proprietária.</strong> Acesso total e permanente: nenhum outro administrador consegue alterar, bloquear ou remover esta conta. Para passar a propriedade, use “Tornar proprietária” na linha de outro administrador.</div>}
        {!isAluno && !initial?.is_owner && (isEdit || f.give_access) && (
          <section>
            <h3 className="adm-h">{isEdit ? 'Nível de acesso' : '3. Nível de acesso'}</h3>
            <div className="adm-levels">
              {ACCESS_LEVELS.map(([k, l, d]) => (
                <button type="button" key={k} className={`adm-level ${f.access_level === k ? 'on' : ''}`} onClick={() => setF((s) => ({ ...s, access_level: k, grants: applyLevel(k, s.grants || {}) }))}>
                  <strong>{l}</strong>
                  <span>{d}</span>
                </button>
              ))}
            </div>
            <E k="access_level" />
          </section>
        )}

        {!isAluno && (isEdit || f.give_access) && f.access_level !== 'admin' && (
          <section>
            <h3 className="adm-h">{isEdit ? 'Permissões por módulo' : '4. Permissões por módulo'}</h3>
            <div className="muted small" style={{ marginBottom: 8 }}>
              {LEVEL_ACTIONS[f.access_level]
                ? `Marque os módulos liberados. Em cada um, a pessoa poderá: ${LEVEL_ACTIONS[f.access_level].map((a) => optionLabel(PERMISSION_ACTIONS, a).toLowerCase()).join(', ')}.`
                : 'Escolha cada ação em cada módulo. "Administrar" inclui todas as outras e também exportar planilhas do módulo.'}
            </div>
            <div className="small" style={{ margin: '4px 0 6px' }}><strong>Comece por um perfil pronto</strong> <span className="muted">(depois ajuste na lista abaixo, se quiser)</span></div>
            <ProfilePicker level={f.access_level} grants={f.grants || {}} onChange={(g) => setF((s) => ({ ...s, grants: g }))} />
            <AccessSummary grants={f.grants || {}} />
            <div className="small" style={{ margin: '10px 0 6px' }}><strong>Liberar ou bloquear cada tela</strong></div>
            <PermissionMatrix level={f.access_level} grants={f.grants || {}} onChange={(g) => setF((s) => ({ ...s, grants: g }))} />
          </section>
        )}
        {!isAluno && !initial?.is_owner && (isEdit || f.give_access) && f.access_level !== 'admin' && (
          <section>
            <h3 className="adm-h">{isEdit ? 'Empresas que pode ver' : '5. Empresas que pode ver'}</h3>
            <div className="muted small" style={{ marginBottom: 8 }}>Deixe tudo desmarcado para liberar todas. Marcando uma ou mais, a pessoa só vê e altera os dados dessas empresas (cadastros, processos, pedidos, alunos) — o servidor bloqueia o resto.</div>
            <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
              {BUSINESSES.map(([k, l]) => (
                <label key={k} className="row" style={{ gap: 6 }}>
                  <input type="checkbox" checked={(f.businesses || []).includes(k)} onChange={(e) => setF((s) => {
                    const cur = new Set(s.businesses || []);
                    if (e.target.checked) cur.add(k); else cur.delete(k);
                    return { ...s, businesses: [...cur] };
                  })} />
                  {l}
                </label>
              ))}
            </div>
          </section>
        )}
        {f.access_level === 'admin' && !isAluno && !initial?.is_owner && <div className="alert">Administradores têm acesso total, inclusive a este painel e às Configurações. Use só para quem cuida do sistema.</div>}
      </div>
    </Modal>
  );
}

/** Depois de cadastrar por convite: mostra o link para copiar ou mandar pelo WhatsApp. */
export function InviteResult({ result, name, phone, onClose }) {
  const toast = useToast();
  const inv = result.invite || result;
  const isInvite = inv.kind !== 'senha';
  const msg = isInvite
    ? `Olá, ${name}! Você recebeu acesso ao sistema Ecossistema Gika 360. Crie sua senha por este link (vale 7 dias): ${inv.link}`
    : `Olá, ${name}! Defina sua nova senha do sistema Ecossistema Gika 360 por este link (vale 24 horas): ${inv.link}`;
  const digits = String(phone || '').replace(/\D/g, '');
  const wa = digits ? `https://wa.me/${digits.length <= 11 ? '55' + digits : digits}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inv.link);
      toast('Link copiado.');
    } catch {
      toast('Não consegui copiar. Selecione o link e copie.', 'error');
    }
  };
  return (
    <Modal title={isInvite ? 'Convite criado' : 'Link de nova senha'} onClose={onClose} footer={<button className="btn primary" onClick={onClose}>Concluir</button>}>
      <div className="stack">
        {inv.emailed ? <div className="alert ok">E-mail enviado para a pessoa com o link.</div> : <div className="alert">{inv.email_error || 'O link não foi enviado por e-mail.'} Mande o link abaixo para {name}.</div>}
        <label className="field">Link de acesso (só funciona uma vez)
          <input readOnly value={inv.link} onFocus={(e) => e.target.select()} />
        </label>
        <div className="row">
          <button className="btn" onClick={copy}>Copiar link</button>
          <a className="btn" href={wa} target="_blank" rel="noreferrer">Enviar pelo WhatsApp</a>
        </div>
        <div className="muted small">Quem tiver este link consegue criar a senha da conta. Mande só para {name}. Ele vence em {isInvite ? '7 dias' : '24 horas'} e deixa de valer se você gerar outro.</div>
      </div>
    </Modal>
  );
}

function permSummary(u) {
  if (u.role === 'admin') return 'Acesso total';
  if (u.role === 'aluno') return `Área do aluno${u.student_name ? ` — ${u.student_name}` : ''}`;
  const n = Object.keys(u.grants || {}).length;
  return n ? `${n} módulo${n > 1 ? 's' : ''}` : 'Nenhum módulo';
}

function UsersTab({ state, onEdit }) {
  const { user } = useAuth();
  const toast = useToast();
  const [filter, setFilter] = useState('todos');
  const [link, setLink] = useState(null);
  const rows = state.data || [];
  const shown = rows.filter((u) => filter === 'todos' || accessState(u)[0] === filter || (filter === 'admin' && u.role === 'admin'));
  async function setActive(u, active) {
    if (!active && !window.confirm(`Bloquear o acesso de ${u.name}? A pessoa sai do sistema na hora e não consegue entrar até você reativar.`)) return;
    try {
      await api(`/admin/users/${u.id}`, { method: 'PUT', body: { active } });
      toast(active ? 'Acesso reativado.' : 'Acesso bloqueado.');
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  async function remove(u) {
    if (!window.confirm(`Remover o acesso de ${u.name} (${u.email})? O usuário é apagado. O cadastro do funcionário continua no Onboarding.`)) return;
    try {
      await api(`/admin/users/${u.id}`, { method: 'DELETE' });
      toast('Acesso removido.');
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  async function makeOwner(u) {
    if (!window.confirm(`Transferir a propriedade do sistema para ${u.name}? Essa pessoa passa a ser a conta principal, e você continua como administradora, mas ela poderá alterar o seu acesso.`)) return;
    try {
      await api(`/admin/users/${u.id}/owner`, { method: 'POST' });
      toast('Propriedade transferida. Recarregue a página.');
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  async function newLink(u) {
    try {
      const r = await api(`/admin/users/${u.id}/link`, { method: 'POST', body: {} });
      setLink({ r, u });
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  const counts = {
    ativo: rows.filter((u) => accessState(u)[0] === 'ativo').length,
    convite: rows.filter((u) => u.invite_pending).length,
    bloqueado: rows.filter((u) => accessState(u)[0] === 'bloqueado').length,
    admin: rows.filter((u) => u.role === 'admin').length,
  };
  return (
    <div className="stack">
      <div className="grid g4">
        <Kpi label="Com acesso ativo" value={counts.ativo} onClick={() => setFilter('ativo')} />
        <Kpi label="Convites pendentes" value={counts.convite} tone={counts.convite ? 'warn' : undefined} onClick={() => setFilter('convite')} />
        <Kpi label="Bloqueados" value={counts.bloqueado} tone={counts.bloqueado ? 'danger' : undefined} onClick={() => setFilter('bloqueado')} />
        <Kpi label="Administradores" value={counts.admin} onClick={() => setFilter('admin')} />
      </div>
      <div className="card flush">
        <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)', gap: 10, flexWrap: 'wrap' }}>
          <div className="seg">
            {[['todos', 'Todos'], ['ativo', 'Ativos'], ['convite', 'Convite pendente'], ['bloqueado', 'Bloqueados']].map(([k, l]) => (
              <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
        </div>
        <Loading state={state}>
          {() => (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Funcionário</th><th>Contato</th><th>Cargo · setor</th><th>Nível</th><th>Permissões</th><th>Situação</th><th>Último acesso</th><th /></tr></thead>
                <tbody>
                  {shown.map((u) => {
                    const [st, stl, tone] = accessState(u);
                    return (
                      <tr key={u.id}>
                        <td><strong>{u.name}</strong>{u.id === user.id && <span className="muted small"> (você)</span>}{u.is_owner && <div><span className="badge owner">Proprietária</span></div>}</td>
                        <td className="small">{u.email}<br /><span className="muted">{u.phone || ''}</span></td>
                        <td className="small">{u.job_title || '—'}<br /><span className="muted">{u.sector ? optionLabel(SECTORS, u.sector) : ''}</span></td>
                        <td className="small">{u.is_owner ? 'Proprietária · acesso total' : u.role === 'aluno' ? 'Aluno' : levelName(u.access_level)}</td>
                        <td className="small">{permSummary(u)}</td>
                        <td><span className={`badge ${tone}`}>{stl}</span></td>
                        <td className="small">{u.last_login_at ? brDateTime(u.last_login_at.replace(' ', 'T')) : '—'}</td>
                        <td className="actions">
                          <div className="adm-actions">
                            {u.is_owner && u.id !== user.id ? <span className="muted small">Só a proprietária altera</span> : <button className="btn sm" onClick={() => onEdit(u)}>{u.is_owner ? 'Meu cadastro' : 'Permissões'}</button>}
                            {user.is_owner && u.role === 'admin' && !u.is_owner && st === 'ativo' && <button className="btn sm ghost" onClick={() => makeOwner(u)} title="Passa a conta principal para esta pessoa">Tornar proprietária</button>}
                            {!u.is_owner && u.id !== user.id && st !== 'bloqueado' && <button className="btn sm" onClick={() => newLink(u)} title={u.invite_pending ? 'Gera um novo convite' : 'A pessoa define uma nova senha'}>{u.invite_pending ? 'Reenviar convite' : 'Link de nova senha'}</button>}
                            {!u.is_owner && u.id !== user.id && (st === 'bloqueado' ? <button className="btn sm" onClick={() => setActive(u, true)}>Reativar</button> : <button className="btn sm" onClick={() => setActive(u, false)}>Bloquear</button>)}
                            {!u.is_owner && u.id !== user.id && <button className="btn sm ghost danger" onClick={() => remove(u)}>Remover</button>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {!shown.length && <tr><td colSpan={8} className="empty">Ninguém nesta lista.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </Loading>
      </div>
      {link && <InviteResult result={link.r} name={link.u.name} phone={link.u.phone} onClose={() => setLink(null)} />}
    </div>
  );
}

function TeamsTab({ users, employees }) {
  const byUser = new Map(users.filter((u) => u.employee_id).map((u) => [u.employee_id, u]));
  return (
    <div className="grid g3">
      {SECTORS.map(([k, l]) => {
        const emps = employees.filter((e) => e.sector === k && e.status !== 'desligado');
        const loose = users.filter((u) => !u.employee_id && u.sector === k);
        if (!emps.length && !loose.length) return null;
        return (
          <div key={k} className="card stack" style={{ gap: 8 }}>
            <div className="spread"><h3 style={{ margin: 0 }}>{l}</h3><span className="muted small">{emps.length + loose.length} pessoa(s)</span></div>
            {emps.map((e) => {
              const u = byUser.get(e.id);
              const [, stl, tone] = accessState(u);
              return (
                <div key={e.id} className="spread small">
                  <span><strong>{e.name}</strong><br /><span className="muted">{e.job_title}</span></span>
                  <span className={`badge ${tone}`}>{u ? `${stl} · ${levelName(u.access_level)}` : 'Sem acesso'}</span>
                </div>
              );
            })}
            {loose.map((u) => {
              const [, stl, tone] = accessState(u);
              return (
                <div key={`u${u.id}`} className="spread small">
                  <span><strong>{u.name}</strong><br /><span className="muted">{u.job_title || 'Sem cadastro de funcionário'}</span></span>
                  <span className={`badge ${tone}`}>{stl}</span>
                </div>
              );
            })}
          </div>
        );
      })}
      {!employees.length && !users.some((u) => u.sector) && <div className="empty">Cadastre funcionários para ver as equipes por setor.</div>}
    </div>
  );
}

function MatrixTab({ users, onEdit }) {
  const staff = users.filter((u) => u.role !== 'aluno');
  const [q, setQ] = useState('');
  const mods = PERM_MODULES.filter((m) => !q || m.label.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="card flush">
      <div className="spread" style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
        <div className="small muted">Letras: <b>V</b> visualizar · <b>C</b> cadastrar · <b>E</b> editar · <b>X</b> excluir · <b>A</b> administrar. Clique no nome para alterar.</div>
        <input placeholder="Filtrar módulo…" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 220 }} />
      </div>
      <div className="table-wrap">
        <table className="table perm-overview">
          <thead><tr><th>Módulo</th>{staff.map((u) => <th key={u.id}><button className="linkish" onClick={() => onEdit(u)}>{u.name.split(' ')[0]}</button></th>)}</tr></thead>
          <tbody>
            {mods.map((m) => (
              <tr key={m.key}>
                <td>{m.label}</td>
                {staff.map((u) => {
                  if (u.role === 'admin') return <td key={u.id} className="pm-all" title="Administrador">Total</td>;
                  const acts = u.grants?.[m.key] || [];
                  return <td key={u.id} className={acts.length ? 'pm-on' : 'pm-off'}>{acts.includes('administrar') ? 'Total' : acts.map((a) => SHORT[a]).join(' ') || '—'}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function HistoryTab() {
  const state = useLoad(() => api('/admin/audit?entity=users'), []);
  return (
    <div className="card flush">
      <Loading state={state}>
        {(rows) => (
          <table className="table">
            <thead><tr><th>Quando</th><th>Quem</th><th>O que aconteceu</th></tr></thead>
            <tbody>
              {rows.map((r) => <tr key={r.id}><td className="small">{brDateTime((r.at || '').replace(' ', 'T'))}</td><td className="small">{r.user_name || 'Sistema'}</td><td>{r.summary}</td></tr>)}
              {!rows.length && <tr><td colSpan={3} className="empty">Nada registrado ainda.</td></tr>}
            </tbody>
          </table>
        )}
      </Loading>
    </div>
  );
}

export default function Admin() {
  const [tab, setTab] = useState('usuarios');
  const [modal, setModal] = useState(null);
  const users = useLoad(() => api('/admin/users'), []);
  const emps = useLoad(() => api('/data/employees'), []);
  const reload = () => { users.reload(); emps.reload(); };
  const list = useMemo(() => users.data || [], [users.data]);
  return (
    <div className="stack">
      <PageHead title="Painel administrativo" sub="Funcionários com acesso ao sistema, níveis de acesso e o que cada pessoa pode visualizar, cadastrar, editar, excluir ou administrar.">
        <button className="btn primary adm-add" onClick={() => setModal({})}>＋ Adicionar Funcionário</button>
      </PageHead>
      <Tabs tabs={[['usuarios', 'Funcionários e acessos'], ['equipes', 'Equipes por setor'], ['matriz', 'Quem pode o quê'], ['historico', 'Histórico de acessos']]} value={tab} onChange={setTab} />
      {tab === 'usuarios' && <UsersTab state={users} onEdit={(u) => setModal(u)} />}
      {tab === 'equipes' && <TeamsTab users={list} employees={emps.data || []} />}
      {tab === 'matriz' && <MatrixTab users={list} onEdit={(u) => setModal(u)} />}
      {tab === 'historico' && <HistoryTab />}
      <div className="muted small">As permissões valem no servidor: mesmo que alguém tente acessar um endereço direto, o sistema recusa o que não foi liberado. Ao mudar permissões, bloquear ou trocar a senha, a pessoa é desconectada na hora.</div>
      {modal && <AccessModal initial={modal.id ? modal : null} onClose={() => setModal(null)} onDone={() => { setModal(null); reload(); }} />}
    </div>
  );
}
