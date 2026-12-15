// Checklist de documentos e avaliações do aluno: o que o sistema já tem aparece marcado sozinho;
// o que foi feito fora do sistema a equipe marca à mão.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Modal, useToast } from './ui.jsx';

export function StudentChecklist({ studentId, person }) {
  const toast = useToast();
  const [d, setD] = useState(null);
  const qp = person === 'dupla' ? '?pessoa=dupla' : '';
  useEffect(() => { api(`/aluno-checklist/${studentId}${qp}`).then(setD).catch((e) => toast(e.message, 'error')); }, [studentId, qp]);
  const toggle = async (it) => {
    if (it.source === 'sistema') return;
    try { setD(await api(`/aluno-checklist/${studentId}/${it.key}${qp}`, { method: 'PUT', body: { done: !it.done } })); } catch (e) { toast(e.message, 'error'); }
  };
  if (!d) return null;
  const pct = Math.round((d.done / d.total) * 100);
  return (
    <div className="card ck-card">
      <div className="spread">
        <h3 style={{ margin: 0 }}>Checklist de documentos</h3>
        <span className={`badge ${d.done === d.total ? 'ok' : 'warn'}`}>{d.done} de {d.total}</span>
      </div>
      <div className="ck-bar"><span style={{ width: `${pct}%` }} /></div>
      <div className="ck-list">
        {d.items.map((it) => (
          <label key={it.key} className={`ck-item ${it.done ? 'on' : ''} ${it.source === 'sistema' ? 'auto' : ''}`} title={it.source === 'sistema' ? 'Já está no sistema' : 'Clique para marcar que já tem (feito fora do sistema)'}>
            <input type="checkbox" checked={it.done} disabled={it.source === 'sistema'} onChange={() => toggle(it)} />
            <span className="grow">{it.label}</span>
            {it.how && <span className="ck-how">{it.source === 'sistema' ? '✓ ' : ''}{it.how}</span>}
          </label>
        ))}
      </div>
      <div className="small muted">O que já está no sistema (fichas, avaliações, termo LGPD, arquivos em Documentos) é marcado sozinho. O que você tem fora do sistema, marque à mão.</div>
    </div>
  );
}

export function ChecklistOverview({ onClose }) {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [q, setQ] = useState('');
  const [only, setOnly] = useState('faltando');
  const [all, setAll] = useState(false);
  useEffect(() => { api(`/aluno-checklist${all ? '?status=todos' : ''}`).then(setD).catch((e) => toast(e.message, 'error')); }, [all]);
  const toggle = async (s, it) => {
    if (it.source === 'sistema') return;
    try {
      const r = await api(`/aluno-checklist/${s.id}/${it.key}${s.dupla ? '?pessoa=dupla' : ''}`, { method: 'PUT', body: { done: !it.done } });
      setD((x) => ({ ...x, students: x.students.map((y) => (y.id === s.id && !!y.dupla === !!s.dupla ? { ...y, ...r } : y)) }));
    } catch (e) { toast(e.message, 'error'); }
  };
  let rows = d?.students || [];
  if (only === 'faltando') rows = rows.filter((s) => s.done < s.total);
  else if (only === 'completos') rows = rows.filter((s) => s.done === s.total);
  if (q.trim()) rows = rows.filter((s) => s.full_name.toLowerCase().includes(q.trim().toLowerCase()));
  const complete = (d?.students || []).filter((s) => s.done === s.total).length;
  return (
    <Modal title="📋 Checklist de documentos dos alunos" onClose={onClose} wide>
      {!d ? <div className="muted">Carregando…</div> : (
        <>
          <div className="st-toolbar" style={{ padding: '0 0 10px' }}>
            <input className="st-search" placeholder="Buscar aluno…" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="st-select" value={only} onChange={(e) => setOnly(e.target.value)}>
              <option value="faltando">Falta algum documento ({d.students.length - complete})</option>
              <option value="completos">Completos ({complete})</option>
              <option value="todos">Todos ({d.students.length})</option>
            </select>
            <label className="small row" style={{ gap: 6 }}><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> incluir pausados e inativos</label>
          </div>
          <div className="table-wrap">
            <table className="table ck-table">
              <thead><tr><th>Aluno</th>{d.items.map(([k, l]) => <th key={k} title={l}>{l}</th>)}<th>Total</th></tr></thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={`${s.id}${s.dupla ? 'd' : ''}`}>
                    <td><Link to={`/alunos/${s.id}?tab=avaliacoes${s.dupla ? '&pessoa=dupla' : ''}`} onClick={onClose}>{s.full_name}</Link>{s.dupla && <div className="muted small">segundo cadastro de {s.holder}</div>}</td>
                    {s.items.map((it) => (
                      <td key={it.key} className="ck-cell">
                        <button type="button" className={`ck-dot ${it.done ? (it.source === 'sistema' ? 'auto' : 'on') : ''}`} disabled={it.source === 'sistema'} title={`${it.label}: ${it.done ? it.how : 'falta — clique se já tem fora do sistema'}`} onClick={() => toggle(s, it)}>
                          {it.done ? '✓' : ''}
                        </button>
                      </td>
                    ))}
                    <td className="nowrap"><span className={`badge ${s.done === s.total ? 'ok' : 'warn'}`}>{s.done}/{s.total}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <div className="empty">{only === 'faltando' ? 'Todos os alunos estão com o checklist completo. 🎉' : 'Nenhum aluno neste filtro.'}</div>}
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>
            <span className="ck-dot auto sm">✓</span> já está no sistema · <span className="ck-dot on sm">✓</span> marcado à mão · <span className="ck-dot sm" /> falta (clique para marcar)
          </div>
        </>
      )}
    </Modal>
  );
}
