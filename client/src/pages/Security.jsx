// Segurança e LGPD: status geral, acessos, sessões, alertas, auditoria, backups, consentimentos, pedidos dos titulares e incidentes.
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, brDateTime, num } from '../api.js';
import { useAuth } from '../auth.js';
import { EntityTable, Kpi, Loading, Modal, PageHead, Tabs, useLoad, useToast } from '../components/ui.jsx';
import { ACCESS_LEVELS, BUSINESSES, MODULES, optionLabel } from '@shared/schema.js';

// Datas do servidor chegam em UTC ("2027-01-05 13:20:00"); mostra no horário de Brasília.
const local = (s) => {
  if (!s) return '—';
  const d = new Date(String(s).replace(' ', 'T') + (String(s).endsWith('Z') ? '' : 'Z'));
  return isNaN(d) ? s : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
};
const device = (ua = '') => {
  const os = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Outro';
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return `${br ? br + ' · ' : ''}${os}`;
};
const levelName = (u) => (u.is_owner ? '👑 Proprietária' : u.role === 'admin' ? 'Administrador' : ACCESS_LEVELS.find((l) => l[0] === u.access_level)?.[1] || 'Personalizado');
const ACTION = { create: 'Inclusão', update: 'Alteração', delete: 'Exclusão', export: 'Exportação', view: 'Consulta (dado sensível)', restore: 'Restauração', test: 'Teste', anonymize: 'Anonimização', login: 'Acesso' };
const SEV_TONE = { alto: 'danger', aviso: 'warn', info: 'brand' };

const TABS = [
  ['geral', '🛡️ Visão geral'],
  ['acessos', '👥 Usuários e acessos'],
  ['sessoes', '🟢 Conectados agora'],
  ['eventos', '🔑 Acessos e tentativas'],
  ['auditoria', '📜 Auditoria'],
  ['backups', '💾 Backups'],
  ['lgpd', '⚖️ LGPD'],
  ['incidentes', '🚨 Incidentes'],
  ['config', '⚙️ Política e configurações'],
];

export default function Security() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const [sp, setSp] = useSearchParams();
  const tabs = isAdmin ? TABS : TABS.filter(([k]) => ['lgpd', 'incidentes'].includes(k));
  const tab = tabs.some(([k]) => k === sp.get('tab')) ? sp.get('tab') : tabs[0][0];
  const go = (k) => setSp(k === tabs[0][0] ? {} : { tab: k }, { replace: true });
  return (
    <>
      <PageHead title="Segurança e LGPD" sub="Proteção dos dados da empresa, da equipe, dos alunos e dos clientes" />
      <Tabs tabs={tabs} value={tab} onChange={go} />
      {tab === 'geral' && <Overview go={go} />}
      {tab === 'acessos' && <Accesses />}
      {tab === 'sessoes' && <Sessions />}
      {tab === 'eventos' && <Events />}
      {tab === 'auditoria' && <Audit />}
      {tab === 'backups' && <Backups />}
      {tab === 'lgpd' && <Lgpd />}
      {tab === 'incidentes' && <Incidents />}
      {tab === 'config' && <Config />}
    </>
  );
}

// ---------- Visão geral ----------
function Overview({ go }) {
  const state = useLoad(() => api('/security/overview'), []);
  return (
    <Loading state={state}>
      {(o) => {
        const tone = o.score >= 85 ? 'ok' : o.score >= 60 ? 'warn' : 'danger';
        return (
          <div className="stack">
            <div className={`sec-hero ${tone}`}>
              <div className="sec-score"><strong>{o.score}</strong><span>/100</span></div>
              <div>
                <h2 style={{ margin: 0 }}>{o.score >= 85 ? 'Segurança em dia' : o.score >= 60 ? 'Atenção a alguns pontos' : 'Pontos importantes a resolver'}</h2>
                <div className="small" style={{ opacity: 0.85 }}>{o.checks.filter((c) => c.ok).length} de {o.checks.length} verificações em ordem. {o.idle_minutes ? `Sessões sem uso fecham após ${o.idle_minutes} min.` : 'Sem encerramento por inatividade.'}</div>
              </div>
              <button className="btn sm" onClick={state.reload}>↻ Atualizar</button>
            </div>
            <div className="kpi-row">
              <Kpi label="Usuários ativos" value={o.users.active} sub={`${o.users.admins} administrador(es)`} onClick={() => go('acessos')} />
              <Kpi label="Bloqueados / suspensos" value={o.users.blocked} sub={o.users.pending ? `${o.users.pending} convite(s) pendente(s)` : 'sem convites pendentes'} onClick={() => go('acessos')} />
              <Kpi label="Conectados agora" value={o.sessions} onClick={() => go('sessoes')} />
              <Kpi label="Senhas erradas (24h)" value={o.failed24h} tone={o.failed24h >= 10 ? 'danger' : o.failed24h ? 'warn' : ''} onClick={() => go('eventos')} />
              <Kpi label="Alertas (7 dias)" value={o.alerts.length} tone={o.alerts.some((a) => a.level === 'alto') ? 'danger' : o.alerts.length ? 'warn' : ''} />
            </div>
            <div className="grid g2">
              <div className="card">
                <h2>Verificações</h2>
                <ul className="sec-checks">
                  {o.checks.map((c) => (
                    <li key={c.key} className={c.ok ? 'ok' : 'bad'}>
                      <span className="sec-dot">{c.ok ? '✓' : '!'}</span>
                      <div><strong>{c.label}</strong><div className="muted small">{c.detail}</div></div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="card">
                <h2>Alertas de atividade suspeita</h2>
                {!o.alerts.length && <div className="empty">Nenhuma atividade suspeita nos últimos 7 dias. 👍</div>}
                <ul className="sec-alerts">
                  {o.alerts.map((a, i) => (
                    <li key={i} className={a.level}>
                      <span className={`badge ${SEV_TONE[a.level] || ''}`}>{a.level === 'alto' ? 'Grave' : 'Aviso'}</span>
                      <div><strong>{a.title}</strong><div className="muted small">{a.detail}</div><div className="muted small">{local(a.at)}</div></div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        );
      }}
    </Loading>
  );
}

// ---------- Usuários, permissões e últimos acessos ----------
function Accesses() {
  const toast = useToast();
  const { user: me } = useAuth();
  const state = useLoad(() => api('/security/users'), []);
  const [view, setView] = useState(null);
  const block = async (u, active) => {
    if (!active && !confirm(`Bloquear o acesso de ${u.name}? A pessoa é desconectada na hora.`)) return;
    try {
      await api(`/admin/users/${u.id}`, { method: 'PUT', body: { active } });
      toast(active ? 'Acesso reativado.' : 'Acesso bloqueado e sessões encerradas.');
      state.reload();
    } catch (e) { toast(e.message, 'error'); }
  };
  const kick = async (u) => {
    if (!confirm(`Desconectar ${u.name} de todos os aparelhos agora?`)) return;
    try {
      const r = await api(`/security/users/${u.id}/revoke-all`, { method: 'POST' });
      toast(`${r.revoked} sessão(ões) encerrada(s).`);
      state.reload();
    } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <Loading state={state}>
      {(rows) => (
        <div className="card flush">
          <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
            <h2 style={{ margin: 0 }}>Usuários e permissões</h2>
            <a className="btn sm" href="/admin">＋ Adicionar / editar no Painel administrativo</a>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Pessoa</th><th>Nível</th><th>Empresas</th><th>Situação</th><th>Último acesso</th><th>Senhas erradas (7d)</th><th></th></tr></thead>
              <tbody>
                {rows.map((u) => {
                  const biz = (() => { try { return u.businesses ? JSON.parse(u.businesses) : null; } catch { return null; } })();
                  return (
                    <tr key={u.id}>
                      <td><strong>{u.name}</strong><div className="muted small">{u.email}{u.job_title ? ` · ${u.job_title}` : ''}</div></td>
                      <td className="small">{levelName(u)}</td>
                      <td className="small">{u.role === 'admin' || !biz ? 'Todas' : biz.map((b) => optionLabel(BUSINESSES, b)).join(', ')}</td>
                      <td>
                        {!u.active ? <span className="badge danger">Bloqueado</span> : u.invite_pending ? <span className="badge warn">Convite pendente</span> : <span className="badge ok">Ativo</span>}
                        {u.sessions > 0 && <div className="small" style={{ color: 'var(--ok, #2e7d32)' }}>● conectado</div>}
                      </td>
                      <td className="small nowrap">{local(u.last_login_at)}</td>
                      <td className="small" style={{ color: u.fails7d >= 5 ? 'var(--danger)' : undefined }}>{u.fails7d || '—'}</td>
                      <td className="nowrap">
                        <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                          {u.role !== 'admin' && <button className="btn sm ghost" onClick={() => setView(u)}>Permissões</button>}
                          {!u.is_owner && u.id !== me.id && u.sessions > 0 && <button className="btn sm ghost" onClick={() => kick(u)}>Desconectar</button>}
                          {!u.is_owner && u.id !== me.id && (u.active ? <button className="btn sm danger" onClick={() => block(u, false)}>Bloquear</button> : <button className="btn sm" onClick={() => block(u, true)}>Reativar</button>)}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {view && <PermissionView u={view} onClose={() => setView(null)} />}
        </div>
      )}
    </Loading>
  );
}

function PermissionView({ u, onClose }) {
  let grants = {};
  try { grants = typeof u.grants === 'string' ? JSON.parse(u.grants || '{}') : u.grants || {}; } catch {}
  const mods = MODULES.filter((m) => grants[m.key]);
  return (
    <Modal title={`Permissões — ${u.name}`} onClose={onClose} footer={<><a className="btn" href="/admin">Alterar no Painel administrativo</a><button className="btn primary" onClick={onClose}>Fechar</button></>}>
      {!mods.length && <div className="empty">Nenhum módulo liberado.</div>}
      <table className="table">
        <thead><tr><th>Módulo</th><th>Pode</th></tr></thead>
        <tbody>
          {mods.map((m) => <tr key={m.key}><td>{m.label}</td><td className="small">{(grants[m.key] || []).join(', ')}</td></tr>)}
        </tbody>
      </table>
      <div className="muted small" style={{ marginTop: 8 }}>Módulos que não aparecem aqui ficam bloqueados para esta pessoa — no menu e também no servidor.</div>
    </Modal>
  );
}

// ---------- Sessões abertas ----------
function Sessions() {
  const toast = useToast();
  const state = useLoad(() => api('/security/sessions'), []);
  const revoke = async (s) => {
    try {
      await api(`/security/sessions/${s.id}/revoke`, { method: 'POST' });
      toast('Sessão encerrada.');
      state.reload();
    } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <Loading state={state}>
      {(rows) => (
        <div className="card flush">
          <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
            <h2 style={{ margin: 0 }}>Quem está conectado agora</h2>
            <button className="btn sm" onClick={state.reload}>↻ Atualizar</button>
          </div>
          {!rows.length && <div className="empty">Ninguém conectado.</div>}
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Pessoa</th><th>Aparelho</th><th>Endereço (IP)</th><th>Entrou em</th><th>Último uso</th><th></th></tr></thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.name}</strong><div className="muted small">{s.email}</div></td>
                    <td className="small">{device(s.user_agent)}</td>
                    <td className="small">{s.ip || '—'}</td>
                    <td className="small nowrap">{local(s.created_at)}</td>
                    <td className="small nowrap">{local(s.last_seen_at)}</td>
                    <td className="nowrap">{s.current ? <span className="badge ok">Esta sessão</span> : <button className="btn sm danger" onClick={() => revoke(s)}>Encerrar</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Loading>
  );
}

// ---------- Eventos de acesso ----------
function Events() {
  const [only, setOnly] = useState('');
  const state = useLoad(() => api(`/security/events${only ? '?only=' + only : ''}`), [only]);
  return (
    <div className="card flush">
      <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
        <h2 style={{ margin: 0 }}>Acessos e tentativas de login</h2>
        <select value={only} onChange={(e) => setOnly(e.target.value)} style={{ width: 'auto' }}>
          <option value="">Todos os eventos</option>
          <option value="falhas">Só tentativas que falharam</option>
        </select>
      </div>
      <Loading state={state}>
        {(rows) => (
          <div className="table-wrap">
            {!rows.length && <div className="empty">Nenhum evento.</div>}
            <table className="table">
              <thead><tr><th>Data e hora</th><th>Evento</th><th>Conta</th><th>IP / aparelho</th><th>Detalhe</th></tr></thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id} className={e.severity === 'alto' ? 'sec-row-bad' : ''}>
                    <td className="small nowrap">{local(e.at)}</td>
                    <td><span className={`badge ${SEV_TONE[e.severity] || ''}`}>{e.label}</span></td>
                    <td className="small">{e.email || '—'}</td>
                    <td className="small">{e.ip || '—'}<div className="muted">{device(e.user_agent)}</div></td>
                    <td className="small">{e.detail || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Loading>
    </div>
  );
}

// ---------- Auditoria ----------
function Audit() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const state = useLoad(() => api(`/admin/audit?q=${encodeURIComponent(q)}`), [q]);
  const [chain, setChain] = useState(null);
  const verify = async () => {
    try { setChain(await api('/security/audit/verify')); } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <div className="stack">
      <div className="card">
        <div className="spread">
          <div>
            <h2 style={{ margin: 0 }}>Integridade do histórico</h2>
            <div className="muted small">Cada registro guarda uma “impressão digital” ligada ao anterior. Se alguém alterar ou apagar um registro direto no banco de dados, a corrente quebra e aparece aqui.</div>
          </div>
          <button className="btn primary" onClick={verify}>Verificar integridade</button>
        </div>
        {chain && (chain.ok
          ? <div className="alert ok" style={{ marginTop: 10 }}>✓ Histórico íntegro: {num(chain.checked)} registros conferidos, nenhum alterado.</div>
          : <div className="alert danger" style={{ marginTop: 10 }}>⚠ O registro #{chain.broken_id} foi alterado fora do sistema. Abra um incidente de segurança.</div>)}
      </div>
      <div className="card flush">
        <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
          <h2 style={{ margin: 0 }}>Quem fez o quê</h2>
          <input className="search" type="search" placeholder="Filtrar…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Loading state={state}>
          {(rows) => (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Data e hora</th><th>Quem</th><th>Ação</th><th>Onde</th><th>Descrição</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="small nowrap">{local(r.at)}</td>
                      <td className="small">{r.user_name || 'sistema'}</td>
                      <td className="small"><span className={`badge ${r.action === 'delete' ? 'danger' : r.action === 'export' || r.action === 'view' ? 'warn' : ''}`}>{ACTION[r.action] || r.action}</span></td>
                      <td className="small">{r.entity}{r.entity_id ? ` #${r.entity_id}` : ''}</td>
                      <td className="small">{r.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Loading>
      </div>
    </div>
  );
}

// ---------- Backups ----------
function Backups() {
  const toast = useToast();
  const state = useLoad(() => api('/security/backups'), []);
  const [busy, setBusy] = useState(false);
  const [dl, setDl] = useState(null);
  const make = async () => {
    setBusy(true);
    try { await api('/security/backups', { method: 'POST', body: {} }); toast('Backup criado e testado.'); state.reload(); }
    catch (e) { toast(e.message, 'error'); }
    setBusy(false);
  };
  const test = async (b) => {
    try { const r = await api(`/security/backups/${b.id}/test`, { method: 'POST' }); toast(r.ok ? 'Restauração testada: OK.' : r.detail, r.ok ? undefined : 'error'); state.reload(); }
    catch (e) { toast(e.message, 'error'); }
  };
  return (
    <div className="stack">
      <div className="card">
        <div className="spread">
          <div>
            <h2 style={{ margin: 0 }}>Backups</h2>
            <div className="muted small">O sistema faz um backup automático todo dia, confere a “impressão digital” (SHA-256) e testa a restauração numa cópia separada. Para guardar fora do servidor, baixe uma cópia criptografada com uma senha só sua.</div>
          </div>
          <button className="btn primary" disabled={busy} onClick={make}>{busy ? 'Criando…' : '＋ Fazer backup agora'}</button>
        </div>
      </div>
      <Loading state={state}>
        {(rows) => (
          <div className="card flush">
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Data</th><th>Tipo</th><th>Tamanho</th><th>Teste de restauração</th><th></th></tr></thead>
                <tbody>
                  {rows.map((b) => (
                    <tr key={b.id} style={{ opacity: b.exists ? 1 : 0.5 }}>
                      <td className="small nowrap">{local(b.created_at)}<div className="muted">{b.by_user || 'automático'}</div></td>
                      <td className="small">{b.label}</td>
                      <td className="small">{b.size ? `${(b.size / 1048576).toFixed(1)} MB` : '—'}</td>
                      <td className="small">{!b.tested_at ? <span className="badge warn">Não testado</span> : b.test_ok ? <span className="badge ok">✓ OK</span> : <span className="badge danger">Falhou</span>}{b.test_detail && <div className="muted">{b.test_detail}</div>}</td>
                      <td className="nowrap">
                        {b.exists ? (
                          <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                            <button className="btn sm ghost" onClick={() => test(b)}>Testar</button>
                            <button className="btn sm" onClick={() => setDl(b)}>⬇ Baixar criptografado</button>
                          </div>
                        ) : <span className="muted small">removido pela rotação</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Loading>
      <div className="card">
        <h2>Plano de recuperação</h2>
        <ol className="sec-plan">
          <li><strong>Falha ou erro de alguém:</strong> em Configurações → Backup, escolha o backup de antes do problema e restaure. O sistema guarda uma cópia do estado atual antes de restaurar.</li>
          <li><strong>Servidor perdido ou invadido:</strong> crie um novo site Node.js na Hostinger, publique o sistema, faça o primeiro acesso e restaure o arquivo <code>.gikabk</code> que você baixou (com a senha dele).</li>
          <li><strong>Suspeita de invasão:</strong> bloqueie as contas suspeitas, encerre todas as sessões, troque as senhas do Cofre e da Hostinger e registre o incidente na aba 🚨 Incidentes.</li>
          <li><strong>Rotina:</strong> uma vez por mês, baixe um backup criptografado e guarde fora do servidor (pendrive, Google Drive). Confira aqui se o teste de restauração está ✓.</li>
        </ol>
      </div>
      {dl && <DownloadModal b={dl} onClose={() => setDl(null)} />}
    </div>
  );
}

function DownloadModal({ b, onClose }) {
  const toast = useToast();
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (p1.length < 10) return toast('Use pelo menos 10 caracteres.', 'error');
    if (p1 !== p2) return toast('As senhas não conferem.', 'error');
    setBusy(true);
    try {
      const res = await fetch(`/api/security/backups/${b.id}/download`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika' }, body: JSON.stringify({ passphrase: p1 }), credentials: 'same-origin' });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Não foi possível baixar.');
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = b.file.replace(/\.db$/, '') + '.gikabk';
      a.click();
      URL.revokeObjectURL(a.href);
      toast('Backup baixado. Guarde a senha em lugar seguro.');
      onClose();
    } catch (e) { toast(e.message, 'error'); }
    setBusy(false);
  };
  return (
    <Modal title="Baixar backup criptografado" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy} onClick={go}>{busy ? 'Preparando…' : 'Baixar'}</button></>}>
      <div className="stack" style={{ gap: 10 }}>
        <div className="small">O arquivo sai protegido com criptografia AES-256. <strong>Sem esta senha ninguém abre o arquivo — nem você.</strong> Ela não fica salva no sistema.</div>
        <label className="field"><span>Senha do arquivo (mín. 10 caracteres)</span><input type="password" value={p1} onChange={(e) => setP1(e.target.value)} autoComplete="new-password" /></label>
        <label className="field"><span>Repita a senha</span><input type="password" value={p2} onChange={(e) => setP2(e.target.value)} autoComplete="new-password" /></label>
      </div>
    </Modal>
  );
}

// ---------- LGPD ----------
function Lgpd() {
  const [sub, setSub] = useState('pedidos');
  return (
    <div className="stack">
      <div className="card small sec-lgpd-info">
        <strong>Como o sistema atende a LGPD:</strong> dados de saúde (anamnese, avaliações, fotos, check-ins) só abrem para quem tem permissão no módulo, e cada consulta fica registrada na auditoria. O aluno aceita a política e o uso dos dados de saúde antes de enviar qualquer ficha pelo link — esse aceite vira um registro de consentimento com data, IP e versão da política. Na ficha do aluno, “Exportar dados” atende o pedido de acesso/portabilidade e “Anonimizar” atende a eliminação, mantendo só o que a lei obriga (financeiro e fiscal).
      </div>
      <div className="seg">
        <button className={sub === 'pedidos' ? 'on' : ''} onClick={() => setSub('pedidos')}>Pedidos dos titulares</button>
        <button className={sub === 'consentimentos' ? 'on' : ''} onClick={() => setSub('consentimentos')}>Consentimentos</button>
      </div>
      {sub === 'pedidos' && <EntityTable entity="data_requests" title="Pedidos dos titulares (acesso, correção, exclusão…)" createLabel="Registrar pedido" emptyText="Nenhum pedido. Quando alguém pedir para ver, corrigir ou apagar os dados, registre aqui — o prazo de 15 dias é calculado sozinho." />}
      {sub === 'consentimentos' && <EntityTable entity="privacy_consents" title="Registro de consentimentos" createLabel="Registrar consentimento" emptyText="Os aceites feitos pelos alunos nos links aparecem aqui automaticamente." />}
    </div>
  );
}

function Incidents() {
  return (
    <div className="stack">
      <div className="card small sec-lgpd-info">
        <strong>Procedimento em caso de incidente (vazamento, invasão, perda de dados):</strong>
        <ol style={{ margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
          <li><strong>Conter:</strong> bloqueie as contas envolvidas, encerre as sessões e troque senhas expostas.</li>
          <li><strong>Registrar aqui:</strong> o que aconteceu, quando, quais dados e quantas pessoas foram afetadas.</li>
          <li><strong>Avaliar o risco:</strong> se envolver dados sensíveis (saúde) ou puder causar dano relevante, comunique a ANPD e os titulares em até 3 dias úteis (Resolução CD/ANPD nº 15/2024).</li>
          <li><strong>Corrigir a causa</strong> e encerrar o incidente com as ações tomadas.</li>
        </ol>
      </div>
      <EntityTable entity="security_incidents" title="Incidentes de segurança" createLabel="Registrar incidente" emptyText="Nenhum incidente registrado." />
    </div>
  );
}

// ---------- Configurações e política ----------
function Config() {
  const toast = useToast();
  const state = useLoad(() => api('/security/settings'), []);
  const [f, setF] = useState(null);
  const save = async () => {
    try {
      const body = { ...f };
      const s0 = state.data;
      if (body.privacy_policy === (s0.privacy_policy || s0.default_policy)) delete body.privacy_policy;
      await api('/security/settings', { method: 'PUT', body });
      toast('Configurações salvas.');
      state.reload();
      setF(null);
    } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <Loading state={state}>
      {(s) => {
        const v = f || { session_idle_minutes: s.session_idle_minutes, backup_keep: s.backup_keep, privacy_contact: s.privacy_contact, privacy_company: s.privacy_company, privacy_doc: s.privacy_doc, privacy_address: s.privacy_address, privacy_policy: s.privacy_policy || s.default_policy };
        const set = (k) => (e) => setF({ ...v, [k]: e.target.value });
        return (
          <div className="stack">
            <div className="card stack" style={{ gap: 12 }}>
              <h2 style={{ margin: 0 }}>Configurações de segurança</h2>
              <div className="grid g2">
                <label className="field"><span>Encerrar sessão sem uso após (minutos)</span><input type="number" min={0} max={480} value={v.session_idle_minutes} onChange={set('session_idle_minutes')} /><small className="muted">0 = desligado (a sessão só fecha 12 horas depois do login ou ao clicar em Sair). Vale para todos, inclusive você.</small></label>
                <label className="field"><span>Quantos backups automáticos guardar</span><input type="number" min={3} max={90} value={v.backup_keep} onChange={set('backup_keep')} /></label>
                <label className="field"><span>Razão social ou nome completo do responsável</span><input value={v.privacy_company} onChange={set('privacy_company')} placeholder="Aparece na política de privacidade" /></label>
                <label className="field"><span>CNPJ ou CPF</span><input value={v.privacy_doc} onChange={set('privacy_doc')} /></label>
                <label className="field"><span>Endereço</span><input value={v.privacy_address} onChange={set('privacy_address')} placeholder="Rua, número, cidade/UF" /></label>
                <label className="field"><span>Encarregado de dados (DPO) — nome e contato</span><input value={v.privacy_contact} onChange={set('privacy_contact')} placeholder="Ex.: Gisele — privacidade@… / (11) 9…" /></label>
              </div>
            </div>
            <div className="card stack" style={{ gap: 8 }}>
              <div className="spread">
                <h2 style={{ margin: 0 }}>Política de privacidade <span className="muted small">(versão {s.privacy_policy_version})</span></h2>
                <a className="btn sm ghost" href="/privacidade" target="_blank" rel="noreferrer">Ver página pública ↗</a>
              </div>
              <div className="muted small">Fica pública em treinadoragika.com/privacidade e aparece no login e nos links enviados aos alunos. Ao salvar uma mudança, a versão sobe e os próximos aceites ficam registrados com a versão nova. Revise o texto com quem cuida da parte jurídica.</div>
              <textarea rows={18} value={v.privacy_policy} onChange={set('privacy_policy')} style={{ fontFamily: 'inherit', lineHeight: 1.5 }} />
            </div>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn primary" disabled={!f} onClick={save}>Salvar</button>
            </div>
          </div>
        );
      }}
    </Loading>
  );
}
