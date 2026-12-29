// Início (CEO 360): as três empresas lado a lado, o que pede atenção, tarefas da semana e mensagens prontas.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Loading, useLoad, useToast } from '../../components/ui.jsx';
import { BizMark, bizLabel, money } from '../../components/office.jsx';
import ParaFechar, { Greeting } from '../../components/ParaFechar.jsx';
import { CompanyView, Shortcuts } from './Ceo.jsx';

const VIEWS = [['todas', 'Todas'], ['gika', 'Gika'], ['gfit', 'GFIT'], ['gamesoul', 'Game Soul'], ['pessoal', 'Pessoal']];
const waUrl = (phone, text) => { const d = String(phone).replace(/\D/g, ''); return `https://wa.me/${d.length <= 11 ? '55' + d : d}?text=${encodeURIComponent(text)}`; };

function Company({ c }) {
  return (
    <section className={`emp emp-${c.key}`}>
      <Link to={c.path} className="emp-head"><BizMark value={c.key} size={24} /><h2>{bizLabel(c.key)}</h2></Link>
      <dl>
        {c.finance && <>
          <div><dt>Receitas</dt><dd>{money(c.finance.receitas)}</dd></div>
          <div><dt>Despesas</dt><dd>{money(c.finance.despesas)}</dd></div>
          <div className="emp-res"><dt>Resultado</dt><dd className={c.finance.resultado < 0 ? 'money-neg' : ''}>{money(c.finance.resultado)}</dd></div>
        </>}
        {c.facts.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}
      </dl>
      {c.notes.length > 0 && <p className="emp-note">{c.notes.join(', ')}</p>}
    </section>
  );
}

function Message({ m, onHide }) {
  const toast = useToast();
  const [text, setText] = useState(m.text);
  const [edit, setEdit] = useState(false);
  const copy = () => navigator.clipboard.writeText(text).then(() => toast('Mensagem copiada.')).catch(() => toast('Não foi possível copiar.', 'error'));
  return (
    <li className="msg">
      <div className="msg-top"><strong>{m.name}</strong><span>{m.kind}</span></div>
      {edit ? <textarea autoFocus rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-label={`Mensagem para ${m.name}`} /> : <p>{text}</p>}
      <div className="msg-act">
        {m.phone ? <a className="btn sm primary" href={waUrl(m.phone, text)} target="_blank" rel="noreferrer">Abrir no WhatsApp</a> : <Link className="btn sm" to={`/alunos/${m.student_id}`}>Cadastrar telefone</Link>}
        <button className="btn sm" onClick={() => setEdit(!edit)}>{edit ? 'Pronto' : 'Editar'}</button>
        <button className="btn sm" onClick={copy}>Copiar</button>
        <button className="btn sm ghost" onClick={onHide}>Já enviei</button>
      </div>
    </li>
  );
}

function All() {
  const toast = useToast();
  const state = useLoad(() => api('/office/inicio'), []);
  useEffect(() => { const h = () => state.reload(); window.addEventListener('dados-mudaram', h); return () => window.removeEventListener('dados-mudaram', h); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const hide = (key) => api('/para-fechar/ocultar', { method: 'POST', body: { key } }).then(state.reload).catch((e) => toast(e.message, 'error'));
  return (
    <Loading state={state}>
      {(d) => (
        <>
          {d.totals && (
            <dl className="tot">
              <div><dt>Receitas do mês</dt><dd>{money(d.totals.receitas)}</dd></div>
              <div><dt>Despesas do mês</dt><dd>{money(d.totals.despesas)}</dd></div>
              <div><dt>Resultado do grupo</dt><dd className={d.totals.resultado < 0 ? 'money-neg' : ''}>{money(d.totals.resultado)}</dd></div>
              <div><dt>Contas vencidas</dt><dd className={d.totals.vencidas_n ? 'money-neg' : ''}>{money(d.totals.vencidas)}</dd></div>
            </dl>
          )}
          <div className="emps">{d.companies.map((c) => <Company key={c.key} c={c} />)}</div>
          <div className="dia">
            <div>
              <h2 className="dia-t">Meu dia</h2>
              {d.pending.length > 0 && (
                <ul className="pend">
                  {d.pending.map((p) => (
                    <li key={p.key}>
                      <BizMark value={p.business} size={18} />
                      <div><strong>{p.title}</strong><span>{p.detail}</span></div>
                      <Link className="btn sm" to={p.link}>{p.action}</Link>
                      <button className="btn sm ghost" onClick={() => hide(p.key)} title="Tirar da lista. Volta se a situação mudar.">Dispensar</button>
                    </li>
                  ))}
                </ul>
              )}
              <ParaFechar aviso={false} />
            </div>
            <div>
              <h2 className="dia-t">Mensagens prontas</h2>
              {d.messages.length ? <ul className="msgs">{d.messages.map((m) => <Message key={m.key} m={m} onHide={() => hide(m.key)} />)}</ul> : <p className="dia-none">Nenhuma renovação ou mensalidade para avisar agora.</p>}
            </div>
          </div>
        </>
      )}
    </Loading>
  );
}

export default function Home() {
  const [view, setView] = useState('todas');
  return (
    <div className="home">
      <div className="home-head">
        <div><h1>CEO 360</h1><p><Greeting /></p></div>
        <div className="home-seg" role="tablist" aria-label="Empresa">
          {VIEWS.map(([k, l]) => <button key={k} role="tab" aria-selected={view === k} className={`seg-${k}`} onClick={() => setView(k)}>{l}</button>)}
        </div>
      </div>
      {view === 'todas' ? <All /> : <><Shortcuts /><CompanyView biz={view} /></>}
    </div>
  );
}
