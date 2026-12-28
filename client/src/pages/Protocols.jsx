// Protocolos de avaliação da Gika (anamnese, física e postural) na ficha do aluno:
// preencher, ver e exportar em Word ou PDF.
import { useEffect, useState } from 'react';
import { PROTOCOLS, SCORE_OPTIONS, answerText } from '@shared/protocols.js';
import { api, data, br, todayStr } from '../api.js';
import { Loading, Modal, TrashIcon, useLoad, useToast, Ic } from '../components/ui.jsx';
import { can, useAuth } from '../auth.js';

export function Question({ it, a, set }) {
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

export function ProtocolForm({ kind, student, initial, person, onClose, onSaved }) {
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
  function toggleSec(title) {
    const sec = def.sections.find((x) => x.title === title);
    const isOff = (a._excluded || []).includes(title);
    if (!isOff && !confirm(`Excluir "${title}" desta avaliação? As respostas deste teste serão apagadas.`)) return;
    setA((x) => {
      const cur = Array.isArray(x._excluded) ? x._excluded : [];
      if (cur.includes(title)) return { ...x, _excluded: cur.filter((t) => t !== title) };
      const n = { ...x, _excluded: [...cur, title] };
      for (const it of sec.items) { delete n[it.id]; delete n[`${it.id}_obs`]; }
      return n;
    });
  }
  async function save() {
    setBusy(true);
    try {
      const body = { student_id: student.id, kind, date, answers: a, notes, ...(initial ? {} : { person: person === 'dupla' ? 'dupla' : 'titular' }) };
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
    <Modal wide title={`${initial?.id ? `Editar ${def.short || def.title} de ${br(initial.date)}` : def.title} — ${student.full_name}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Salvando…' : 'Salvar'}</button></>}>
      <div className="stack" style={{ gap: 14 }}>
        <div className="row" style={{ gap: 10, alignItems: 'center' }}>
          <label className="small muted">Data</label>
          <input type="date" style={{ width: 170 }} value={date} onChange={(e) => setDate(e.target.value)} />
          {def.intro && <span className="small muted">{def.intro}</span>}
        </div>
        {def.sections.map((sec) => {
          const off = (a._excluded || []).includes(sec.title);
          const canSkip = kind !== 'anamnese' && def.sections.length > 1;
          return (
            <div key={sec.title} className={`pt-sec ${off ? 'pt-off' : ''}`}>
              <div className="spread">
                <h3>{sec.title}</h3>
                {canSkip && (off
                  ? <button className="btn sm" onClick={() => toggleSec(sec.title)}>↺ Incluir de novo</button>
                  : <button className="btn sm danger-ghost" title="Este teste não foi feito: tirar da ficha, do PDF/Word e do relatório de evolução" onClick={() => toggleSec(sec.title)}>Excluir este teste</button>)}
              </div>
              {off ? <div className="small muted">Teste excluído desta avaliação. Ele não aparece no PDF, no Word nem no relatório de evolução.</div> : sec.items.map((it) => (
                <div key={it.id} className={`pt-q ${it.type === 'textarea' || it.type === 'choice' || it.type === 'multi' ? 'wide' : ''}`}>
                  <div className="pt-label">{it.label}</div>
                  <Question it={it} a={a} set={set} />
                </div>
              ))}
            </div>
          );
        })}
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
        <button className="btn primary" onClick={onEdit}>Editar</button>
      </>}>
      <div className="stack" style={{ gap: 12 }}>
        <div className="small muted">{student.full_name}</div>
        {def.sections.filter((sec) => !(a._excluded || []).includes(sec.title)).map((sec) => (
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


const LINK_TEXT = {
  anamnese: {
    title: 'Link da anamnese',
    subject: 'Ficha de anamnese',
    msg: (first, url) => `Oi, ${first}! Para eu montar o seu treino, preencha a sua ficha de anamnese por este link (leva poucos minutos): ${url}`,
    where: <>as respostas entram sozinhas aqui na ficha, em <strong>Anamnese e avaliações</strong></>,
    rule: 'O link é só deste aluno, vale 30 dias e pode ser enviado uma vez. Gerar um novo link cancela o anterior.',
  },
  checkin: {
    title: 'Link do check-in semanal',
    subject: 'Check-in semanal do treino',
    msg: (first, url) => `Oi, ${first}! Este é o seu link de check-in do treino. Sempre que for dia de check-in, abra e conte como foram os treinos (leva 2 minutos). Guarde este link, ele é o mesmo para todos os check-ins: ${url}`,
    where: <>cada envio vira um check-in <strong>Aguardando análise</strong> na Consultoria Online</>,
    rule: 'O link é só deste aluno e serve para todos os check-ins durante 1 ano. Gerar um novo link cancela o anterior.',
  },
};

export function StudentLinkModal({ s: s0, kind: kind0 = 'anamnese', switchable = false, person: person0, onClose }) {
  const [kind, setKind] = useState(kind0);
  const [who, setWho] = useState(person0 === 'dupla' ? 'dupla' : 'aluno'); // 'aluno' ou 'dupla' (casal num cadastro só)
  const [s, setS] = useState(s0);
  const toast = useToast();
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const T = LINK_TEXT[kind];
  // Quem abriu pela Consultoria não tem os dados da dupla: busca o cadastro completo.
  useEffect(() => {
    if (s0.partner_name === undefined) data.get('students', s0.id).then((full) => setS({ ...s0, ...full })).catch(() => {});
  }, [s0.id]);
  const partner = who === 'dupla' && !!s.partner_name;
  useEffect(() => {
    setUrl(''); setErr('');
    api('/protocol-links', { method: 'POST', body: { student_id: s.id, kind, partner } })
      .then((r) => setUrl(window.location.origin + r.path))
      .catch((e) => setErr(e.message));
  }, [s.id, kind, partner]);
  const person = partner ? { name: s.partner_name, phone: s.partner_phone, email: s.partner_email } : { name: s.full_name, phone: s.phone, email: s.email };
  const first = String(person.name || '').split(' ')[0];
  const msg = T.msg(first, url);
  const d = String(person.phone || '').replace(/\D/g, '');
  const wa = d ? `https://wa.me/${d.length <= 11 ? '55' + d : d}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  const mail = `mailto:${person.email || ''}?subject=${encodeURIComponent(T.subject)}&body=${encodeURIComponent(msg)}`;
  async function copy() {
    try { await navigator.clipboard.writeText(url); toast('Link copiado.'); } catch { toast('Selecione o link e copie.', 'error'); }
  }
  return (
    <Modal title={`${switchable ? 'Links para o aluno' : T.title} — ${person.name}`} onClose={onClose} footer={<button className="btn" onClick={onClose}>Fechar</button>}>
      {s.partner_name && (
        <div className="row" style={{ marginBottom: 10 }}>
          <span className="muted small">Para quem:</span>
          <div className="seg">
            <button className={who === 'aluno' ? 'on' : ''} onClick={() => setWho('aluno')}>{s.full_name}</button>
            <button className={who === 'dupla' ? 'on' : ''} onClick={() => setWho('dupla')}>{s.partner_name} (dupla)</button>
          </div>
        </div>
      )}
      {switchable && (
        <div className="seg" style={{ marginBottom: 14 }}>
          <button className={kind === 'anamnese' ? 'on' : ''} onClick={() => setKind('anamnese')}>Anamnese</button>
          <button className={kind === 'checkin' ? 'on' : ''} onClick={() => setKind('checkin')}>Check-in semanal</button>
        </div>
      )}
      {err ? <div className="alert error">{err}</div> : !url ? <div className="muted">Gerando o link…</div> : (
        <div className="stack" style={{ gap: 12 }}>
          <div className="small">Envie este link para o aluno. Ele abre no celular, sem login, e {T.where}.</div>
          <input readOnly value={url} onFocus={(e) => e.target.select()} />
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn primary" onClick={copy}>Copiar link</button>
            <a className="btn" href={wa} target="_blank" rel="noreferrer">Enviar pelo WhatsApp</a>
            <a className="btn" href={mail}>Enviar por e-mail</a>
          </div>
          <div className="small muted">{T.rule}</div>
        </div>
      )}
    </Modal>
  );
}

/** Lista dos protocolos do aluno (dos tipos pedidos) com novo, ver, editar, exportar e excluir. */
export function ProtocolsPanel({ s, kinds, person }) {
  const toast = useToast();
  const { user } = useAuth();
  const state = useLoad(() => data.list('protocols', { student_id: s.id, person: person || 'titular' }), [s.id, person]);
  const [form, setForm] = useState(null); // { kind, initial }
  const [view, setView] = useState(null);
  const [linkOpen, setLinkOpen] = useState(false);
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
          {kinds.includes('anamnese') && canEdit && <button className="btn sm" onClick={() => setLinkOpen('anamnese')} title="Gerar um link para o aluno preencher a anamnese">Link da anamnese</button>}
          {kinds.includes('anamnese') && canEdit && <button className="btn sm" onClick={() => setLinkOpen('checkin')} title="Link para o aluno responder o check-in semanal">Check-in semanal</button>}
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
                        <button className="btn sm icon-btn" title="Abrir" onClick={() => setView(r)}><Ic n="eye" /></button>
                        <a className="btn sm icon-btn" title="Baixar em Word" href={`/api/reports/protocol/${r.id}/docx`}>W</a>
                        <a className="btn sm icon-btn" title="Baixar em PDF" href={`/api/reports/protocol/${r.id}/pdf`} target="_blank" rel="noreferrer">PDF</a>
                        {canEdit && <button className="btn sm icon-btn" title="Editar" onClick={() => setForm({ kind: r.kind, initial: r })}>Editar</button>}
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
      {form && <ProtocolForm kind={form.kind} student={s} person={person} initial={form.initial} onClose={() => setForm(null)} onSaved={(row) => { setForm(null); state.reload(); setView(row); }} />}
      {linkOpen && <StudentLinkModal s={s} kind={linkOpen} switchable person={person} onClose={() => { setLinkOpen(false); state.reload(); }} />}
      {view && <ProtocolView row={view} student={s} onClose={() => setView(null)} onEdit={() => { setForm({ kind: view.kind, initial: view }); setView(null); }} />}
    </div>
  );
}
