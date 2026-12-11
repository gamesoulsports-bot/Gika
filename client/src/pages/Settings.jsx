import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MODULES, ROLES } from '@shared/schema.js';
import { api, brDateTime } from '../api.js';
import { Loading, Modal, PageHead, RefSelect, Tabs, useLoad, useToast } from '../components/ui.jsx';
import { useAuth } from '../auth.js';

const PERM_MODULES = MODULES.filter((m) => m.key !== 'configuracoes' && !m.access);

function Users() {
  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>Usuários e permissões</h2>
      <div>Os usuários, os níveis de acesso e as permissões de cada funcionário agora ficam no <strong>Painel administrativo</strong>.</div>
      <div><Link className="btn primary" to="/admin">Abrir o Painel administrativo</Link></div>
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
    if (/\.gikabk$/i.test(file.name)) {
      const pass = window.prompt('Este backup é criptografado. Digite a senha escolhida quando ele foi baixado:');
      if (!pass) return;
      form.append('passphrase', pass);
    }
    run(() => api('/admin/restore-upload', { method: 'POST', form }), 'Dados restaurados. Recarregue a página.');
  };
  return (
    <div className="card stack">
      <div className="spread">
        <h2 style={{ margin: 0 }}>Backup e recuperação</h2>
        <div className="row">
          <button className="btn primary" disabled={busy} onClick={() => run(() => api('/admin/backups', { method: 'POST' }), 'Backup criado.')}>Criar backup agora</button>
          <a className="btn" href="/api/admin/export-all">Exportar todos os dados (Excel)</a>
          <label className="btn">Restaurar de arquivo…<input type="file" accept=".db,.gikabk" hidden onChange={(e) => upload(e.target.files[0])} /></label>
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
          <li>Acesso individual com usuário e senha; senhas com hash bcrypt e conta travada após várias senhas erradas.</li>
          <li>Sessões controladas no servidor: encerram sozinhas por inatividade e podem ser derrubadas na hora.</li>
          <li>Permissões por módulo, por ação e por empresa, aplicadas no servidor.</li>
          <li>Auditoria encadeada e protegida contra alteração; consultas a dados de saúde ficam registradas.</li>
          <li>Consentimento do aluno registrado com data, IP e versão da política.</li>
          <li>Exportação dos dados de um aluno (acesso/portabilidade) e anonimização (eliminação) no perfil do aluno.</li>
          <li>Backups diários verificados, com teste de restauração e cópia criptografada.</li>
          <li><a href="/seguranca">Abrir o painel Segurança e LGPD →</a></li>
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
