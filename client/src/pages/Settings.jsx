import { useEffect, useState } from 'react';
import { MODULES, ROLES } from '@shared/schema.js';
import { api, brDateTime } from '../api.js';
import { Loading, Modal, PageHead, RefSelect, Tabs, useLoad, useToast } from '../components/ui.jsx';
import { useAuth } from '../auth.js';

const PERM_MODULES = MODULES.filter((m) => m.key !== 'configuracoes' && !m.access);

function UserModal({ initial, onClose, onDone }) {
  const toast = useToast();
  const [f, setF] = useState(initial ? { ...initial, password: '' } : { name: '', email: '', role: 'profissional', permissions: PERM_MODULES.map((m) => m.key).filter((k) => k !== 'indicadores'), password: '', active: true, student_id: null });
  const [errors, setErrors] = useState({});
  async function save() {
    try {
      if (initial) await api(`/admin/users/${initial.id}`, { method: 'PUT', body: f });
      else await api('/admin/users', { method: 'POST', body: f });
      toast('Usuário salvo.');
      onDone();
    } catch (e) {
      setErrors(e.fields || {});
      toast(e.message, 'error');
    }
  }
  const togglePerm = (k) => setF({ ...f, permissions: f.permissions.includes(k) ? f.permissions.filter((x) => x !== k) : [...f.permissions, k] });
  const E = ({ k }) => (errors[k] ? <span className="field-error">{errors[k]}</span> : null);
  return (
    <Modal title={initial ? 'Editar usuário' : 'Novo usuário'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>Salvar</button></>}>
      <div className="form-grid">
        <label className="field">Nome *<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><E k="name" /></label>
        <label className="field">E-mail *<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /><E k="email" /></label>
        <label className="field">Perfil
          <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{Object.entries(ROLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <label className="field">{initial ? 'Nova senha (deixe em branco para manter)' : 'Senha *'}<input type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><E k="password" /></label>
        {f.role === 'aluno' && <label className="field full">Aluno vinculado *<RefSelect entity="students" value={f.student_id} onChange={(v) => setF({ ...f, student_id: v })} /><E k="student_id" /></label>}
        {f.role === 'profissional' && (
          <div className="full" style={{ gridColumn: '1 / -1' }}>
            <div className="muted small" style={{ marginBottom: 6 }}>Módulos autorizados</div>
            <div className="grid g3" style={{ gap: 4 }}>
              {PERM_MODULES.map((m) => <label key={m.key} className="check"><input type="checkbox" checked={f.permissions.includes(m.key)} onChange={() => togglePerm(m.key)} />{m.label}</label>)}
            </div>
          </div>
        )}
        {initial && <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Usuário ativo</label>}
      </div>
      {f.role === 'admin' && <div className="muted small" style={{ marginTop: 8 }}>Administradores têm acesso integral a todos os módulos.</div>}
    </Modal>
  );
}

function Users() {
  const { user } = useAuth();
  const toast = useToast();
  const state = useLoad(() => api('/admin/users'), []);
  const [modal, setModal] = useState(null);
  async function del(u) {
    if (!window.confirm(`Excluir o usuário ${u.email}?`)) return;
    try {
      await api(`/admin/users/${u.id}`, { method: 'DELETE' });
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <div className="card flush">
      <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
        <h2 style={{ margin: 0 }}>Usuários e perfis de acesso</h2>
        <button className="btn primary" onClick={() => setModal({})}>+ Novo usuário</button>
      </div>
      <Loading state={state}>
        {(rows) => (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Acesso</th><th>Último acesso</th><th>Status</th><th /></tr></thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td><td>{u.email}</td><td>{ROLES[u.role]}</td>
                    <td className="small">{u.role === 'admin' ? 'Integral' : u.role === 'aluno' ? `Área do aluno — ${u.student_name || ''}` : `${u.permissions.length} módulo(s)`}</td>
                    <td className="small">{u.last_login_at ? brDateTime(u.last_login_at.replace(' ', 'T')) : '—'}</td>
                    <td>{u.active ? <span className="badge ok">Ativo</span> : <span className="badge danger">Inativo</span>}</td>
                    <td className="actions">
                      <button className="btn sm ghost" onClick={() => setModal(u)}>Editar</button>
                      {u.id !== user.id && <button className="btn sm ghost danger" onClick={() => del(u)}>Excluir</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Loading>
      {modal && <UserModal initial={modal.id ? modal : null} onClose={() => setModal(null)} onDone={() => { setModal(null); state.reload(); }} />}
    </div>
  );
}

const PARAMS = [
  ['business_name', 'Nome exibido nos relatórios', 'text'],
  ['lead_no_reply_days', 'Alerta de lead sem retorno após (dias)', 'number'],
  ['negotiation_stalled_days', 'Alerta de negociação parada após (dias)', 'number'],
  ['renewal_warning_days', 'Avisar renovação com antecedência de (dias)', 'number'],
  ['reassessment_weeks', 'Reavaliação padrão a cada (semanas)', 'number'],
  ['plan_review_warning_days', 'Avisar atualização de treino com antecedência de (dias)', 'number'],
  ['checkin_overdue_days', 'Check-in da consultoria considerado atrasado após (dias)', 'number'],
  ['backup_keep', 'Quantidade de backups automáticos mantidos', 'number'],
];

function Params() {
  const toast = useToast();
  const state = useLoad(() => api('/admin/settings'), []);
  const [f, setF] = useState(null);
  useEffect(() => { if (state.data) setF(state.data); }, [state.data]);
  async function save() {
    try {
      setF(await api('/admin/settings', { method: 'PUT', body: f }));
      toast('Parâmetros salvos.');
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  if (!f) return <div className="empty">Carregando…</div>;
  return (
    <div className="card stack">
      <h2>Parâmetros da operação</h2>
      <div className="form-grid">
        {PARAMS.map(([k, l, t]) => <label key={k} className="field">{l}<input type={t} min="0" value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>)}
        <label className="check"><input type="checkbox" checked={f.student_area_enabled === 'true'} onChange={(e) => setF({ ...f, student_area_enabled: e.target.checked ? 'true' : 'false' })} /> Habilitar área do aluno (login de alunos)</label>
      </div>
      <div><button className="btn primary" onClick={save}>Salvar parâmetros</button></div>
    </div>
  );
}

function Backups() {
  const toast = useToast();
  const state = useLoad(() => api('/admin/backups'), []);
  const [busy, setBusy] = useState(false);
  async function run(fn, msg) {
    setBusy(true);
    try {
      await fn();
      toast(msg);
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  const restore = (name) => {
    if (!window.confirm(`Restaurar os dados a partir de ${name}?\n\nOs dados atuais serão substituídos. Um backup de segurança do estado atual será criado antes.`)) return;
    run(() => api(`/admin/backups/${name}/restore`, { method: 'POST' }), 'Dados restaurados. Recarregue a página.');
  };
  const upload = (file) => {
    if (!file || !window.confirm('Restaurar os dados a partir do arquivo enviado? Os dados atuais serão substituídos (um backup de segurança será criado antes).')) return;
    const form = new FormData();
    form.append('file', file);
    run(() => api('/admin/restore-upload', { method: 'POST', form }), 'Dados restaurados. Recarregue a página.');
  };
  return (
    <div className="card stack">
      <div className="spread">
        <h2 style={{ margin: 0 }}>Backup e recuperação</h2>
        <div className="row">
          <button className="btn primary" disabled={busy} onClick={() => run(() => api('/admin/backups', { method: 'POST' }), 'Backup criado.')}>Criar backup agora</button>
          <a className="btn" href="/api/admin/export-all">Exportar todos os dados (Excel)</a>
          <label className="btn">Restaurar de arquivo…<input type="file" accept=".db" hidden onChange={(e) => upload(e.target.files[0])} /></label>
        </div>
      </div>
      <div className="muted small">Backups automáticos são gerados diariamente e na inicialização do servidor. Recomenda-se baixar uma cópia mensal e guardá-la fora do servidor.</div>
      <Loading state={state}>
        {(rows) => (
          <table className="table">
            <thead><tr><th>Arquivo</th><th>Data</th><th>Tamanho</th><th /></tr></thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.name}>
                  <td className="small">{b.name}</td><td className="small">{new Date(b.created_at).toLocaleString('pt-BR')}</td><td className="small">{Math.ceil(b.size / 1024)} KB</td>
                  <td className="actions"><a className="btn sm ghost" href={`/api/admin/backups/${b.name}`}>Baixar</a><button className="btn sm ghost" disabled={busy} onClick={() => restore(b.name)}>Restaurar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Loading>
    </div>
  );
}

function ImportOffice() {
  const toast = useToast();
  const state = useLoad(() => api('/admin/import/escritorio'), []);
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);
  async function run() {
    if (!window.confirm('Importar os dados do escritório? Um backup é criado antes. Itens já importados não são duplicados.')) return;
    setBusy(true);
    try {
      const r = await api('/admin/import/escritorio', { method: 'POST', body: { source: source || state.data?.source } });
      setReport(r);
      toast('Importação concluída.');
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card stack">
      <h2>Importar do escritório</h2>
      <div className="muted small">
        Traz os dados do painel feito no Horizons para os módulos do Escritório 360: agenda, reuniões, financeiro (despesas, receitas e controle pessoal),
        metas e planejamento, indicadores, banco de ideias, cultura, marketing, links, checklists e anotações de cada empresa.
        Senhas vão somente para o cofre de acessos, criptografadas. Pode ser executado de novo sem duplicar.
      </div>
      <Loading state={state}>
        {(d) => (
          <>
            <label className="field">Endereço do banco do escritório
              <input value={source || d.source} onChange={(e) => setSource(e.target.value)} />
            </label>
            {d.last && <div className="small">Última importação: {brDateTime(d.last.at.replace(' ', 'T'))} — {d.last.summary}</div>}
          </>
        )}
      </Loading>
      <div><button className="btn primary" disabled={busy} onClick={run}>{busy ? 'Importando…' : 'Importar agora'}</button></div>
      {report && (
        <div className="alert">
          Importados: {report.agenda} compromissos, {report.reunioes} reuniões, {report.lancamentos} lançamentos financeiros, {report.metas} metas,
          {' '}{report.indicadores} indicadores, {report.ideias} ideias, {report.cultura} itens de cultura, {report.anotacoes} anotações, {report.links} links,
          {' '}{report.processos} processos, {report.checklists} checklists ({report.semanas} semanas marcadas), {report.tarefas} tarefas e {report.acessos} acessos no cofre. {report.ignorados ? `${report.ignorados} item(ns) já importado(s) ou sem data foram ignorados. ` : ''}
          {report.restritas.length ? `Sem acesso (protegidas por login): ${report.restritas.join(', ')}. ` : ''}
        </div>
      )}
    </div>
  );
}

function Audit() {
  const [q, setQ] = useState('');
  const state = useLoad(() => api(`/admin/audit?q=${encodeURIComponent(q)}`), [q]);
  return (
    <div className="card flush">
      <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
        <h2 style={{ margin: 0 }}>Histórico de alterações</h2>
        <input className="search" type="search" placeholder="Filtrar…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Loading state={state}>
        {(rows) => (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Data</th><th>Usuário</th><th>Ação</th><th>Descrição</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}><td className="small nowrap">{brDateTime(r.at.replace(' ', 'T'))}</td><td className="small">{r.user_name}</td><td className="small">{r.action}</td><td className="small">{r.summary}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Loading>
    </div>
  );
}

function Privacy() {
  const state = useLoad(() => api('/admin/integrations'), []);
  return (
    <div className="grid g2">
      <div className="card stack" style={{ gap: 6 }}>
        <h2>Proteção de dados (LGPD)</h2>
        <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>Acesso somente com usuário e senha; senhas armazenadas com hash (bcrypt).</li>
          <li>Sessões em cookie protegido (httpOnly, SameSite) com expiração em 12 horas.</li>
          <li>Perfis de acesso e permissões por módulo; documentos com controle de visibilidade.</li>
          <li>Registro de alterações, exportações e acessos a documentos.</li>
          <li>Registro do consentimento do aluno no cadastro.</li>
          <li>Exportação completa dos dados de um aluno (portabilidade) e anonimização (eliminação) no perfil do aluno.</li>
          <li>Backups automáticos e restauração controlada.</li>
        </ul>
        <div className="muted small">O sistema registra informações de treinamento e acompanhamento. Não emite diagnósticos médicos.</div>
      </div>
      <div className="card stack" style={{ gap: 8 }}>
        <h2>Integrações</h2>
        <Loading state={state}>
          {(rows) => rows.map((i) => (
            <div key={i.key} style={{ borderBottom: '1px solid #f3efdf', paddingBottom: 8 }}>
              <div className="spread"><strong>{i.name}</strong><span className={`badge ${i.connected ? 'ok' : ''}`}>{i.connected ? 'Conectado' : 'Não conectado'}</span></div>
              <div className="muted small">{i.note}</div>
            </div>
          ))}
        </Loading>
      </div>
    </div>
  );
}

export default function Settings() {
  const [tab, setTab] = useState('usuarios');
  return (
    <div>
      <PageHead title="Configurações e segurança" />
      <Tabs tabs={[['usuarios', 'Usuários'], ['parametros', 'Parâmetros'], ['backup', 'Backup'], ['auditoria', 'Histórico de alterações'], ['importar', 'Importar do escritório'], ['privacidade', 'LGPD e integrações']]} value={tab} onChange={setTab} />
      {tab === 'usuarios' && <Users />}
      {tab === 'parametros' && <Params />}
      {tab === 'backup' && <Backups />}
      {tab === 'auditoria' && <Audit />}
      {tab === 'importar' && <ImportOffice />}
      {tab === 'privacidade' && <Privacy />}
    </div>
  );
}
