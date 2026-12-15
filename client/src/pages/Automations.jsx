// Automações: o que o sistema faz sozinho (resumo da manhã, lembretes e check-in mensal dos alunos).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, br } from '../api.js';
import { Loading, PageHead, useLoad, useToast } from '../components/ui.jsx';

const local = (s) => {
  if (!s) return '—';
  const d = new Date(String(s).replace(' ', 'T') + (String(s).endsWith('Z') ? '' : 'Z'));
  return isNaN(d) ? s : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};
const STATUS = { ok: ['Concluída', 'ok'], parcial: ['Concluída com avisos', 'warn'], erro: ['Erro', 'danger'], rodando: ['Rodando…', 'brand'] };
const ITEM = { respondido: ['✅ Respondeu', 'ok'], enviado: ['⏳ Aguardando resposta', 'warn'], manual: ['📲 Para enviar', 'brand'], erro: ['⚠️ Erro no envio', 'danger'] };
const NAMES = { resumo_manha: 'Resumo da manhã', lembretes: 'Lembretes', checkin_mensal: 'Check-in mensal', checkin_semestral: 'Check-in semestral', relatorio_semanal: 'Relatório da semana', onboarding_gfit: 'Onboarding GFIT' };

export default function Automations() {
  const state = useLoad(() => api('/automacoes'), []);
  return (
    <div>
      <PageHead title="Automações" sub="O que o sistema faz sozinho, sem você precisar lembrar." />
      <Loading state={state}>{(d) => <Body d={d} reload={state.reload} />}</Loading>
    </div>
  );
}

function Body({ d, reload }) {
  const ch = d.channels;
  return (
    <>
      <div className="auto-channels">
        <Channel ok={ch.whatsapp} label="WhatsApp" fix="/comunicacao?tab=integracoes" fixLabel="Conectar" />
        <Channel ok={ch.email} label="E-mail" fix="/comunicacao?tab=integracoes" fixLabel="Conectar" />
        <Channel ok={ch.ai} label="IA" fix="/agentes" fixLabel="Ligar a IA" />
        <span className="muted small">Os avisos aparecem sempre no sino 🔔 do topo. WhatsApp e e-mail são usados quando estiverem conectados.</span>
      </div>
      <div className="auto-grid">
        {d.items.map((it) => <AutoCard key={it.key} it={it} channels={ch} onSaved={reload} />)}
      </div>
      <Checkins d={d} reload={reload} />
      <div className="card" style={{ marginTop: 16 }}>
        <h2>Histórico</h2>
        {d.runs.length ? (
          <table className="table">
            <thead><tr><th>Quando</th><th>Automação</th><th>Como</th><th>Situação</th><th>Resultado</th></tr></thead>
            <tbody>
              {d.runs.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap">{local(r.started_at)}</td>
                  <td>{NAMES[r.automation] || r.automation}</td>
                  <td>{r.trigger === 'manual' ? 'Executada por você' : 'No horário'}</td>
                  <td><span className={`badge ${STATUS[r.status]?.[1] || ''}`}>{STATUS[r.status]?.[0] || r.status}</span></td>
                  <td className="small">{r.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="empty">Ainda não rodou nenhuma automação.</div>}
      </div>
    </>
  );
}

const Channel = ({ ok, label, fix, fixLabel }) => (
  <span className={`auto-chip ${ok ? 'on' : ''}`}>
    {ok ? '●' : '○'} {label} {ok ? 'conectado' : <Link to={fix}>{fixLabel} →</Link>}
  </span>
);

function AutoCard({ it, channels, onSaved }) {
  const toast = useToast();
  const [enabled, setEnabled] = useState(it.enabled);
  const [time, setTime] = useState(it.time || '');
  const [o, setO] = useState(it.options);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setO((x) => ({ ...x, [k]: v }));
  const dirty = enabled !== it.enabled || (time || '') !== (it.time || '') || JSON.stringify(o) !== JSON.stringify(it.options);

  const save = async (patch = {}) => {
    setBusy(true);
    try {
      await api(`/automacoes/${it.key}`, { method: 'PUT', body: { enabled, time: time || undefined, options: o, ...patch } });
      toast(patch.enabled === false ? 'Automação desligada.' : 'Automação salva.');
      onSaved();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const toggle = async () => {
    const v = !enabled;
    setEnabled(v);
    await save({ enabled: v });
  };
  const runNow = async () => {
    if (['checkin_mensal', 'checkin_semestral'].includes(it.key) && !confirm(`Isso envia agora o link do ${it.key === 'checkin_semestral' ? 'check-in do semestre' : 'check-in do mês'} para todos os alunos ativos da consultoria que ainda não receberam neste mês. Continuar?`)) return;
    setBusy(true);
    try {
      const out = await api(`/automacoes/${it.key}/executar`, { method: 'POST' });
      toast(out.summary || 'Pronto.');
      window.dispatchEvent(new Event('avisos'));
      onSaved();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`card auto-card ${enabled ? 'on' : 'off'}`}>
      <div className="auto-head">
        <span className="auto-icon">{it.icon}</span>
        <div className="grow">
          <h3>{it.label}</h3>
          <div className="small muted">{enabled ? (it.next ? `Próxima: ${it.next}` : 'Ligada') : 'Desligada'}{it.usesAi ? ' · usa IA' : ' · sem custo'}</div>
        </div>
        <button type="button" role="switch" aria-checked={enabled} className={`switch ${enabled ? 'on' : ''}`} onClick={toggle} disabled={busy} title={enabled ? 'Desligar' : 'Ligar'}><span /></button>
      </div>
      <p className="small">{it.about}</p>

      <div className="auto-opts">
        {it.hasTime && (
          <label className="auto-row">Horário <input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
        )}
        {it.key === 'resumo_manha' && (
          <>
            <Check v={o.use_ai} on={(v) => set('use_ai', v)} label="Escrito pela IA (quando ligada; sem IA o resumo sai em lista)" warn={o.use_ai && !channels.ai ? 'IA desligada: vai em lista' : null} />
            <Check v={o.email} on={(v) => set('email', v)} label="Mandar também para o meu e-mail" warn={o.email && !channels.email ? 'e-mail não conectado' : null} />
            <Check v={o.whatsapp} on={(v) => set('whatsapp', v)} label="Mandar também para o meu WhatsApp" warn={o.whatsapp && !channels.whatsapp ? 'WhatsApp não conectado' : null} />
            {o.whatsapp && <label className="auto-row">Meu WhatsApp <input value={o.owner_phone || ''} onChange={(e) => set('owner_phone', e.target.value)} placeholder="(11) 99999-9999" /></label>}
          </>
        )}
        {it.key === 'relatorio_semanal' && (
          <>
            <label className="auto-row">Dia
              <select value={o.day} onChange={(e) => set('day', e.target.value)}>
                <option value="sex">Toda sexta</option>
                <option value="sab">Todo sábado</option>
                <option value="dom">Todo domingo</option>
              </select>
            </label>
            <Check v={o.use_ai} on={(v) => set('use_ai', v)} label="Escrito pela Sol com a IA (quando ligada; sem IA sai em lista)" warn={o.use_ai && !channels.ai ? 'IA desligada: vai em lista' : null} />
            <Check v={o.email} on={(v) => set('email', v)} label="Mandar também para o meu e-mail" warn={o.email && !channels.email ? 'e-mail não conectado' : null} />
          </>
        )}
        {it.key === 'lembretes' && (
          <>
            <Check v={o.eventos} on={(v) => set('eventos', v)} label={<>Compromissos da agenda, <input className="auto-num" type="number" min="5" max="240" value={o.minutos_antes} onChange={(e) => set('minutos_antes', e.target.value)} /> min antes</>} />
            <Check v={o.tarefas} on={(v) => set('tarefas', v)} label="Tarefas do dia e atrasadas (1 aviso por dia, às 8h)" />
            <Check v={o.contas} on={(v) => set('contas', v)} label="Contas a pagar hoje e amanhã" />
            <Check v={o.checkin_sem_resposta} on={(v) => set('checkin_sem_resposta', v)} label={<>Aluno sem responder o check-in depois de <input className="auto-num" type="number" min="1" max="30" value={o.dias_sem_resposta} onChange={(e) => set('dias_sem_resposta', e.target.value)} /> dias</>} />
          </>
        )}
        {['checkin_mensal', 'checkin_semestral'].includes(it.key) && (
          <>
            {it.key === 'checkin_semestral' && (
              <label className="auto-row">Meses do envio
                <select value={o.months} onChange={(e) => set('months', e.target.value)}>
                  {[['6,12', 'Junho e dezembro'], ['1,7', 'Janeiro e julho'], ['3,9', 'Março e setembro'], ['4,10', 'Abril e outubro'], ['2,8', 'Fevereiro e agosto'], ['5,11', 'Maio e novembro']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
            )}
            <label className="auto-row">Dia do envio
              <select value={o.day} onChange={(e) => set('day', e.target.value)}>
                <option value="ultimo">Último dia do mês</option>
                {Array.from({ length: 28 }, (_, i) => <option key={i + 1} value={String(i + 1)}>Dia {i + 1}</option>)}
              </select>
            </label>
            <label className="auto-row">Modelo do WhatsApp (Meta) <input value={o.template || ''} onChange={(e) => set('template', e.target.value.toLowerCase())} placeholder={it.key} /></label>
            <Check v={o.fallback_email} on={(v) => set('fallback_email', v)} label="Se o WhatsApp falhar, mandar por e-mail" />
            <details className="small auto-help">
              <summary>Por que preciso de um modelo do WhatsApp?</summary>
              <p>O WhatsApp só deixa a empresa <b>começar</b> uma conversa com uma mensagem de modelo aprovada pela Meta. Sem o modelo, a mensagem só chega para quem falou com você nas últimas 24 horas.</p>
              <p>No painel da Meta (WhatsApp → Modelos de mensagem), crie um modelo da categoria <b>Utilidade</b>, idioma Português (BR), com o nome <b>{it.key}</b> e este texto:</p>
              <pre>Oi, {'{{1}}'}! 💪 Chegou a hora do check-in {it.key === 'checkin_semestral' ? 'do semestre' : 'do mês'}. Responda por este link, leva uns 2 minutinhos: {'{{2}}'}  Obrigada! — Gika</pre>
              <p>Quando for aprovado, escreva o nome dele aqui e salve. O {'{{1}}'} vira o primeiro nome do aluno e o {'{{2}}'} o link dele.</p>
            </details>
          </>
        )}
        {it.key === 'onboarding_gfit' && (
          <>
            <label className="auto-row">Link do painel / app <input value={o.link_painel || ''} onChange={(e) => set('link_painel', e.target.value)} placeholder="https://…" /></label>
            <label className="auto-row">Link do tutorial <input value={o.link_tutorial || ''} onChange={(e) => set('link_tutorial', e.target.value)} placeholder="https://… (opcional)" /></label>
            <label className="auto-row">Link do suporte <input value={o.link_suporte || ''} onChange={(e) => set('link_suporte', e.target.value)} placeholder="https://wa.me/… ou página de ajuda" /></label>
            <label className="auto-row">Cupom Game Soul (20%) <input value={o.cupom_gamesoul || ''} onChange={(e) => set('cupom_gamesoul', e.target.value.toUpperCase())} placeholder="Ex.: GFIT20" /></label>
            <p className="small muted" style={{ margin: '4px 0 0' }}>Vale para os treinadores cadastrados em <b>Assinantes GFIT</b> (com e-mail, em teste ou ativos) nos últimos 10 dias. Precisa do e-mail conectado. Os alunos ficam no app da GFIT: os e-mails deles servem de modelo para a equipe do app.</p>
          </>
        )}
      </div>

      {it.last && (
        <div className="auto-last small">
          <span className={`badge ${STATUS[it.last.status]?.[1] || ''}`}>{STATUS[it.last.status]?.[0] || it.last.status}</span> {local(it.last.started_at)} — {it.last.summary}
        </div>
      )}
      <div className="row" style={{ marginTop: 10, gap: 8 }}>
        <button className="btn primary sm" onClick={() => save()} disabled={busy || !dirty}>Salvar</button>
        <button className="btn sm" onClick={runNow} disabled={busy}>▶ Executar agora</button>
      </div>
    </div>
  );
}

const Check = ({ v, on, label, warn }) => (
  <label className="auto-check">
    <input type="checkbox" checked={!!v} onChange={(e) => on(e.target.checked)} />
    <span>{label}{warn && <em className="auto-warn"> · {warn}</em>}</span>
  </label>
);

function Checkins({ d, reload }) {
  const toast = useToast();
  const rows = d.checkin.rows;
  const months = [...new Set(rows.map((r) => r.period))];
  const [month, setMonth] = useState(months[0] || d.checkin.period);
  const list = rows.filter((r) => r.period === month);
  const count = (s) => list.filter((r) => r.status === s).length;
  const sendWa = async (r) => {
    window.open(r.wa, '_blank', 'noopener');
    try {
      await api(`/automacoes/itens/${r.id}/enviado`, { method: 'POST' });
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const [y, m] = month.split('-');
  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div className="spread">
        <h2>Check-in mensal e semestral — respostas</h2>
        {months.length > 1 && (
          <select value={month} onChange={(e) => setMonth(e.target.value)}>
            {months.map((p) => <option key={p} value={p}>{p.split('-').reverse().join('/')}</option>)}
          </select>
        )}
      </div>
      {!list.length ? (
        <div className="empty">Ainda não foi enviado o check-in de {m}/{y}. {d.checkin.students ? `${d.checkin.students} aluno(s) ativo(s) na consultoria vão receber no dia marcado.` : 'Nenhum aluno ativo na consultoria.'}</div>
      ) : (
        <>
          <div className="auto-counts">
            <span className="badge ok">✅ {count('respondido')} responderam</span>
            <span className="badge warn">⏳ {count('enviado')} aguardando</span>
            {count('manual') > 0 && <span className="badge brand">📲 {count('manual')} para enviar</span>}
            {count('erro') > 0 && <span className="badge danger">⚠️ {count('erro')} com erro</span>}
          </div>
          <table className="table">
            <thead><tr><th>Aluno</th><th>Situação</th><th>Enviado</th><th>Respondeu</th><th></th></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td><Link to={`/alunos/${r.student_id}`}>{r.full_name}</Link>{r.automation === 'checkin_semestral' && <span className="badge" style={{ marginLeft: 6 }}>semestral</span>}{r.error && <div className="small txt-danger">{r.error}</div>}</td>
                  <td><span className={`badge ${ITEM[r.status]?.[1] || ''}`}>{ITEM[r.status]?.[0] || r.status}</span>{r.reminded_at && r.status === 'enviado' && <div className="small muted">lembrete enviado a você</div>}</td>
                  <td className="nowrap">{r.sent_at ? `${local(r.sent_at)}${r.channel === 'email' ? ' · e-mail' : ' · WhatsApp'}` : '—'}</td>
                  <td className="nowrap">{r.answered_at ? local(r.answered_at) : '—'}</td>
                  <td className="nowrap">
                    {r.wa ? <button className="btn sm primary" onClick={() => sendWa(r)}>💬 Enviar pelo WhatsApp</button>
                      : r.status === 'erro' || (r.status === 'manual' && !r.wa) ? <span className="small muted">{r.status === 'manual' ? 'sem telefone' : ''}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {count('manual') > 0 && <p className="small muted">Enquanto o WhatsApp não estiver conectado ao sistema, o botão abre a conversa com a mensagem e o link já escritos: é só apertar enviar.</p>}
        </>
      )}
      <p className="small muted" style={{ marginTop: 8 }}>Cada envio gera um link novo do check-in para o aluno; o link do mês anterior deixa de valer. Quando o aluno responde, você recebe o aviso ✅ no sino 🔔.</p>
    </div>
  );
}

export { br };
