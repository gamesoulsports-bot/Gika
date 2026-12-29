import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CATEGORIES, STUDENT_STATUS, optionLabel } from '@shared/schema.js';
import { data, br, todayStr } from '../api.js';
import { EntityForm, Kpi, Loading, PageHead, Tabs, useLoad } from '../components/ui.jsx';
import { SheetTools } from '../components/SheetTools.jsx';
import { money } from '../components/office.jsx';
import { ChecklistOverview } from '../components/StudentChecklist.jsx';

const addDays = (d, n) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const waLink = (phone) => {
  const d = String(phone || '').replace(/\D/g, '');
  return d.length >= 8 ? `https://wa.me/${d.length <= 11 ? '55' + d : d}` : null;
};
const STATUS_TONE = { ativo: 'ok', pausado: 'warn', cancelado: 'danger', inativo: '', arquivado: '' };
const FLAG_LABEL = { atrasado: 'Pagamento atrasado', vencendo: 'Contrato vencendo', sem_programa: 'Sem programa', sem_telefone: 'Sem telefone' };
const STATUS_CHIPS = [['ativo', 'Ativos'], ['pausado', 'Pausados'], ['cancelado', 'Cancelados'], ['inativo', 'Inativos'], ['todos', 'Todos'], ['arquivado', 'Arquivados']];

const COLS = [
  ['full_name', 'Nome'],
  ['category', 'Classificação'],
  ['phone', 'Telefone'],
  ['start_date', 'Início'],
  ['contract_end_date', 'Contrato até'],
  ['monthly_fee', 'Mensalidade'],
  ['status', 'Status'],
];

export default function Students() {
  const nav = useNavigate();
  const [rk, setRk] = useState(0);
  const [status, setStatus] = useState('ativo');
  const [cat, setCat] = useState('');
  // Divisão principal: alunos de personal (presencial, performance, reabilitação) x consultoria online.
  const [grupo, setGrupoRaw] = useState(() => localStorage.getItem('alunos_grupo') || 'personal');
  const setGrupo = (g) => { setGrupoRaw(g); setCat(''); setFlag(''); localStorage.setItem('alunos_grupo', g); };
  const [flag, setFlag] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState(['full_name', 1]);
  const [creating, setCreating] = useState(false);
  const [checklist, setChecklist] = useState(false);
  const state = useLoad(() => data.list('students', { limit: 5000 }), [rk]);
  const t = todayStr();
  const in30 = addDays(t, 30);

  const flags = useMemo(() => ({
    atrasado: (r) => r.payment_status === 'pendente' && r.payment_due_date && r.payment_due_date < t,
    vencendo: (r) => r.contract_end_date && r.contract_end_date <= in30,
    sem_telefone: (r) => !String(r.phone || '').replace(/\D/g, ''),
    sem_programa: (r) => !r.program_id,
  }), [t, in30]);

  return (
    <div>
      <PageHead title="Alunos" sub="Cadastro, classificação e acesso ao perfil individual de cada aluno. Clique no aluno para abrir o perfil." />
      <Loading state={state}>
        {(all) => {
          const full = all;
          const inGroup = (r) => grupo === 'todos' || (grupo === 'online' ? r.category === 'online' : r.category !== 'online');
          const groupCount = (g) => full.filter((r) => r.status === 'ativo' && (g === 'todos' || (g === 'online' ? r.category === 'online' : r.category !== 'online'))).length;
          const groupCats = CATEGORIES.filter(([k]) => grupo === 'todos' || (grupo === 'online' ? k === 'online' : k !== 'online'));
          all = all.filter(inGroup);
          const visible = all.filter((r) => r.status !== 'arquivado');
          const ativos = visible.filter((r) => r.status === 'ativo');
          const late = ativos.filter(flags.atrasado);
          const ending = ativos.filter(flags.vencendo);
          const mrr = ativos.reduce((s, r) => s + (Number(r.monthly_fee) || 0), 0);
          const byStatus = (r) => (status === 'todos' ? r.status !== 'arquivado' : r.status === status);
          let rows = all.filter(byStatus);
          if (cat) rows = rows.filter((r) => r.category === cat);
          if (flag) rows = rows.filter(flags[flag]);
          if (q.trim()) {
            const k = q.trim().toLowerCase();
            const digits = k.replace(/\D/g, '');
            rows = rows.filter((r) => r.full_name.toLowerCase().includes(k) || String(r.partner_name || '').toLowerCase().includes(k) || (digits.length >= 3 && String(r.phone || '').replace(/\D/g, '').includes(digits)) || String(r.program_id_label || '').toLowerCase().includes(k));
          }
          const [sk, sd] = sort;
          rows = [...rows].sort((a, b) => {
            const va = a[sk] ?? '', vb = b[sk] ?? '';
            if (va === vb) return a.full_name.localeCompare(b.full_name);
            if (va === '') return 1;
            if (vb === '') return -1;
            return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb))) * sd;
          });
          const countStatus = (s) => all.filter((r) => (s === 'todos' ? r.status !== 'arquivado' : r.status === s)).length;
          const base = all.filter(byStatus);
          return (
            <div className="stack">
              <Tabs tabs={[['personal', `Alunos personal (${groupCount('personal')})`], ['online', `Consultoria online (${groupCount('online')})`], ['todos', `Todos (${groupCount('todos')})`]]} value={grupo} onChange={setGrupo} />
              <div className="kpi-row">
                <Kpi label={grupo === 'online' ? 'Alunos da consultoria' : grupo === 'personal' ? 'Alunos personal' : 'Alunos ativos'} value={ativos.length} sub={groupCats.map(([k, l]) => [ativos.filter((r) => r.category === k).length, l.split(' ')[0].toLowerCase()]).filter(([n]) => n).map(([n, l]) => `${n} ${l}`).join(' · ')} onClick={() => { setStatus('ativo'); setCat(''); setFlag(''); }} />
                <Kpi label="Mensalidades (ativos)" value={money(mrr)} sub={ativos.length ? `média ${money(mrr / ativos.length)}` : null} />
                <Kpi label="Pagamento atrasado" value={late.length} tone={late.length ? 'danger' : ''} sub={late.length ? money(late.reduce((s, r) => s + (Number(r.monthly_fee) || 0), 0)) : 'tudo em dia'} onClick={() => { setStatus('ativo'); setFlag('atrasado'); }} />
                <Kpi label="Contratos vencendo (30 dias)" value={ending.length} tone={ending.length ? 'warn' : ''} onClick={() => { setStatus('ativo'); setFlag('vencendo'); }} />
                <Kpi label="Pausados" value={countStatus('pausado')} onClick={() => { setStatus('pausado'); setFlag(''); }} />
              </div>

              <div className="card flush">
                <div className="st-toolbar">
                  <input className="st-search" placeholder="Buscar por nome, telefone ou programa…" value={q} onChange={(e) => setQ(e.target.value)} />
                  <select className="st-select" value={status} onChange={(e) => setStatus(e.target.value)} title="Situação">
                    {STATUS_CHIPS.map(([k, l]) => <option key={k} value={k}>{l} ({countStatus(k)})</option>)}
                  </select>
                  {groupCats.length > 1 && <select className="st-select" value={cat} onChange={(e) => setCat(e.target.value)} title="Tipo">
                    <option value="">Todos os tipos</option>
                    {groupCats.map(([k, l]) => <option key={k} value={k}>{l} ({base.filter((r) => r.category === k).length})</option>)}
                  </select>}
                  <div className="row" style={{ gap: 6, marginLeft: 'auto' }}>
                    <button className="btn" onClick={() => setChecklist(true)} title="Quem já tem anamnese, avaliações, termo LGPD e fotos">Checklist de documentos</button>
                    <SheetTools entity="students" query={status === 'todos' ? { exclude_status: 'arquivado' } : { status }} onImported={() => setRk((x) => x + 1)} />
                    <button className="btn primary" onClick={() => setCreating(true)}>+ Novo aluno</button>
                  </div>
                </div>
                {flag && (
                  <div className="st-filters">
                    <span className="chip on" style={{ cursor: 'default', alignSelf: 'flex-start', width: 'fit-content' }}>
                      Mostrando só: {FLAG_LABEL[flag]} ({base.filter(flags[flag]).length})
                      <button className="btn sm ghost" style={{ marginLeft: 6, padding: '0 4px' }} title="Tirar filtro" onClick={() => setFlag('')}>✕</button>
                    </span>
                  </div>
                )}
                <div className="table-wrap">
                  <table className="table st-table">
                    <thead>
                      <tr>
                        {COLS.map(([k, l]) => (
                          <th key={k} className="sortable" onClick={() => setSort(([a, d]) => [k, a === k ? -d : 1])}>
                            {l}{sk === k ? (sd > 0 ? ' ▲' : ' ▼') : ''}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => {
                        const wa = waLink(r.phone);
                        const isLate = flags.atrasado(r);
                        const endSoon = r.contract_end_date && r.contract_end_date <= in30;
                        return (
                          <tr key={r.id} className="clickable" onClick={() => nav(`/alunos/${r.id}`)}>
                            <td>
                              <strong>{r.full_name}</strong>
                              <div className="small muted">{r.program_id_label || 'sem programa'}</div>
                            </td>
                            <td><span className={`badge cat-${r.category}`}>{optionLabel(CATEGORIES, r.category)}</span></td>
                            <td className="nowrap">
                              {r.phone || <span className="muted">—</span>}
                              {wa && <a className="st-wa" href={wa} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title="Abrir no WhatsApp">WhatsApp</a>}
                            </td>
                            <td className="nowrap">{br(r.start_date) || '—'}</td>
                            <td className="nowrap">{r.contract_end_date ? <span className={endSoon ? (r.contract_end_date < t ? 'txt-danger' : 'txt-warn') : ''}>{br(r.contract_end_date)}</span> : <span className="muted">—</span>}</td>
                            <td className="nowrap">
                              {r.monthly_fee ? money(r.monthly_fee) : <span className="muted">—</span>}
                              {r.payment_status && <div className="small"><span className={isLate ? 'txt-danger' : r.payment_status === 'pago' ? 'txt-ok' : 'muted'}>{isLate ? `atrasado desde ${br(r.payment_due_date)}` : r.payment_status === 'pago' ? 'pago' : r.payment_due_date ? `vence ${br(r.payment_due_date)}` : 'não pago'}</span></div>}
                            </td>
                            <td><span className={`badge ${STATUS_TONE[r.status] || ''}`}>{optionLabel(STUDENT_STATUS, r.status)}</span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {!rows.length && <div className="empty">Nenhum aluno com esses filtros.</div>}
                </div>
                <div className="st-foot small muted">{rows.length} aluno(s) na lista</div>
              </div>
            </div>
          );
        }}
      </Loading>
      {checklist && <ChecklistOverview onClose={() => { setChecklist(false); }} />}
      {creating && <EntityForm entity="students" onClose={() => setCreating(false)} onSaved={(row) => { setCreating(false); setRk((x) => x + 1); if (row?.id) nav(`/alunos/${row.id}`); }} />}
    </div>
  );
}
