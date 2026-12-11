// Protocolos de avaliação da Gika (anamnese, física e postural) na ficha do aluno:
// preencher, ver e exportar em Word ou PDF.
import { useState } from 'react';
import { PROTOCOLS, SCORE_OPTIONS, answerText } from '@shared/protocols.js';
import { data, br, todayStr } from '../api.js';
import { Loading, Modal, TrashIcon, useLoad, useToast } from '../components/ui.jsx';
import { can, useAuth } from '../auth.js';

function Question({ it, a, set }) {
  const v = a[it.id];
  switch (it.type) {
    case 'textarea':
      return <textarea rows={it.rows || 3} value={v ?? ''} onChange={(e) => set(it.id, e.target.value)} />;
    case 'number':
      return <input type="number" step="any" value={v ?? ''} onChange={(e) => set(it.id, e.target.value)} />;
    case 'yesno':
      return (
        <div className="seg">
          {[['sim', 'Sim'], ['nao', 'Não']].map(([k, l]) => <button key={k} type="button" className={v === k ? 'on' : ''} onClick={() => set(it.id, v === k ? '' : k)}>{l}</button>)}
        </div>
      );
    case 'choice':
      return (
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div className="seg">
            {it.options.map((o) => <button key={o} type="button" className={v === o ? 'on' : ''} onClick={() => set(it.id, v === o ? '' : o)}>{o}</button>)}
          </div>
          {it.obs && <input style={{ flex: 1, minWidth: 160 }} placeholder="Observação" value={a[`${it.id}_obs`] ?? ''} onChange={(e) => set(`${it.id}_obs`, e.target.value)} />}
        </div>
      );
    case 'multi': {
      const arr = Array.isArray(v) ? v : [];
      return (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {it.options.map((o) => (
            <button key={o} type="button" className={`chip ${arr.includes(o) ? 'on' : ''}`} onClick={() => set(it.id, arr.includes(o) ? arr.filter((x) => x !== o) : [...arr, o])}>{o}</button>
          ))}
        </div>
      );
    }
    case 'score':
      return (
        <select value={v ?? ''} onChange={(e) => set(it.id, e.target.value)}>
          <option value="">—</option>
          {SCORE_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      );
    default:
      return <input value={v ?? ''} onChange={(e) => set(it.id, e.target.value)} />;
  }
}

function ProtocolForm({ kind, student, initial, onClose, onSaved }) {
  const toast = useToast();
  const def = PROTOCOLS[kind];
  const [date, setDate] = useState(initial?.date || todayStr());
  const [a, setA] = useState(() => {
    if (initial) return initial.answers || {};
    const pre = {};
    for (const sec of def.sections) for (const it of sec.items) if (it.from && student[it.from]) pre[it.id] = it.from === 'birth_date' ? br(student[it.from]) : student[it.from];
    return pre;
  });
  const [notes, setNotes] = useState(initial?.notes || '');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setA((x) => ({ ...x, [k]: v }));
  async function save() {
    setBusy(true);
    try {
      const body = { student_id: student.id, kind, date, answers: a, notes };
      const row = initial ? await data.update('protocols', initial.id, body) : await data.create('protocols', body);
      toast('Protocolo salvo.');
      onSaved(row);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal wide title={`${def.title} — ${student.full_name}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Salvando…' : 'Salvar'}</button></>}>
      <div className="stack" style={{ gap: 14 }}>
        <div className="row" style={{ gap: 10, alignItems: 'center' }}>
          <label className="small muted">Data</label>
          <input type="date" style={{ width: 170 }} value={date} onChange={(e) => setDate(e.target.value)} />
          {def.intro && <span className="small muted">{def.intro}</span>}
        </div>
        {def.sections.map((sec) => (
          <div key={sec.title} className="pt-sec">
            <h3>{sec.title}</h3>
            {sec.items.map((it) => (
              <div key={it.id} className={`pt-q ${it.type === 'textarea' || it.type === 'choice' || it.type === 'multi' ? 'wide' : ''}`}>
                <div className="pt-label">{it.label}</div>
                <Question it={it} a={a} set={set} />
              </div>
            ))}
          </div>
        ))}
        <div className="pt-sec">
          <h3>Observações</h3>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}

function ProtocolView({ row, student, onClose, onEdit }) {
  const def = PROTOCOLS[row.kind];
  const a = row.answers || {};
  return (
    <Modal wide title={`${def.title} — ${br(row.date)}`} onClose={onClose}
      footer={<>
        <a className="btn" href={`/api/reports/protocol/${row.id}/docx`}>⬇ Word</a>
        <a className="btn" href={`/api/reports/protocol/${row.id}/pdf`} target="_blank" rel="noreferrer">⬇ PDF</a>
        <button className="btn primary" onClick={onEdit}>✎ Editar</button>
      </>}>
      <div className="stack" style={{ gap: 12 }}>
        <div className="small muted">{student.full_name}</div>
        {def.sections.map((sec) => (
          <div key={sec.title} className="pt-sec">
            <h3>{sec.title}</h3>
            <table className="table pt-table"><tbody>
              {sec.items.map((it) => (
                <tr key={it.id}><td>{it.label}</td><td className="pre">{answerText(it, a[it.id], it.obs ? a[`${it.id}_obs`] : '') || <span className="muted">—</span>}</td></tr>
              ))}
            </tbody></table>
          </div>
        ))}
        {row.notes && <div className="pt-sec"><h3>Observações</h3><div className="pre">{row.notes}</div></div>}
      </div>
    </Modal>
  );
}

/** Lista dos protocolos do aluno (dos tipos pedidos) com novo, ver, editar, exportar e excluir. */
export function ProtocolsPanel({ s, kinds }) {
  const toast = useToast();
  const { user } = useAuth();
  const state = useLoad(() => data.list('protocols', { student_id: s.id }), [s.id]);
  const [form, setForm] = useState(null); // { kind, initial }
  const [view, setView] = useState(null);
  async function remove(r) {
    if (!confirm(`Excluir ${PROTOCOLS[r.kind].short} de ${br(r.date)}?`)) return;
    try { await data.remove('protocols', r.id); toast('Excluído.'); state.reload(); } catch (e) { toast(e.message, 'error'); }
  }
  const canEdit = can(user, 'avaliacoes', 'editar');
  return (
    <div className="card">
      <div className="spread" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
        <h2 style={{ margin: 0 }}>Protocolos de avaliação</h2>
        <div className="row" style={{ gap: 6 }}>
          {kinds.map((k) => <button key={k} className="btn primary sm" onClick={() => setForm({ kind: k })}>＋ {PROTOCOLS[k].short}</button>)}
        </div>
      </div>
      <Loading state={state}>
        {(rows) => {
          const list = rows.filter((r) => kinds.includes(r.kind));
          if (!list.length) return <div className="muted small">Nenhum protocolo preenchido ainda. Clique em ＋ para preencher.</div>;
          return (
            <table className="table">
              <thead><tr><th>Data</th><th>Protocolo</th><th /></tr></thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id}>
                    <td>{br(r.date)}</td>
                    <td><button className="linkish" onClick={() => setView(r)}>{PROTOCOLS[r.kind]?.title}</button></td>
                    <td className="actions">
                      <div className="icon-actions">
                        <button className="btn sm icon-btn" title="Abrir" onClick={() => setView(r)}>👁</button>
                        <a className="btn sm icon-btn" title="Baixar em Word" href={`/api/reports/protocol/${r.id}/docx`}>W</a>
                        <a className="btn sm icon-btn" title="Baixar em PDF" href={`/api/reports/protocol/${r.id}/pdf`} target="_blank" rel="noreferrer">PDF</a>
                        {canEdit && <button className="btn sm icon-btn" title="Editar" onClick={() => setForm({ kind: r.kind, initial: r })}>✎</button>}
                        {canEdit && <button className="btn sm icon-btn danger" title="Excluir" onClick={() => remove(r)}><TrashIcon /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          );
        }}
      </Loading>
      {form && <ProtocolForm kind={form.kind} student={s} initial={form.initial} onClose={() => setForm(null)} onSaved={(row) => { setForm(null); state.reload(); setView(row); }} />}
      {view && <ProtocolView row={view} student={s} onClose={() => setView(null)} onEdit={() => { setForm({ kind: view.kind, initial: view }); setView(null); }} />}
    </div>
  );
}
