// Página aberta pelo aluno a partir do link (/ficha/<token>): preenche a anamnese sem login.
import { useEffect, useState } from 'react';
import { PROTOCOLS } from '@shared/protocols.js';
import { api } from '../api.js';
import gikaLogo from '../assets/logos/gika-logo.png';
import { Question } from './Protocols.jsx';

export default function StudentForm() {
  const token = window.location.pathname.split('/ficha/')[1] || '';
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [a, setA] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [consent, setConsent] = useState(false);
  const [hp, setHp] = useState('');
  useEffect(() => {
    api(`/public/ficha/${encodeURIComponent(token)}`)
      .then((r) => { setInfo(r); setA(r.prefill || {}); })
      .catch((e) => setError(e.message));
  }, [token]);
  const set = (k, v) => setA((x) => ({ ...x, [k]: v }));
  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api(`/public/ficha/${encodeURIComponent(token)}`, { method: 'POST', body: { answers: a, consent, website: hp } });
      setSent(true);
      window.scrollTo(0, 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const def = info && PROTOCOLS[info.kind];
  return (
    <div className="sf-page">
      <div className="sf-box">
        <img src={gikaLogo} alt="Gika Personal Trainer" className="sf-logo" />
        {sent || info?.done ? (
          <div className="stack" style={{ gap: 8, textAlign: 'center' }}>
            {info?.kind === 'checkin' ? (
              <>
                <h1>Check-in enviado! 💪</h1>
                <p>Obrigada{info?.first_name ? `, ${info.first_name}` : ''}! Vou analisar e te retorno com os ajustes do treino. Guarde este link: é o mesmo para os próximos check-ins.</p>
              </>
            ) : (
              <>
                <h1>Ficha enviada! 🎉</h1>
                <p>Obrigada{info?.first_name ? `, ${info.first_name}` : ''}! Suas respostas já chegaram. Agora é só enviar as fotos pelo WhatsApp, e você recebe o seu protocolo de treino em até 7 dias.</p>
              </>
            )}
          </div>
        ) : error && !info ? (
          <div className="alert error">{error}</div>
        ) : !def ? (
          <div className="muted">Carregando…</div>
        ) : (
          <form onSubmit={submit} className="stack" style={{ gap: 16 }}>
            <div>
              <h1 style={{ margin: '0 0 4px' }}>{def.title}</h1>
              <p className="muted" style={{ margin: 0 }}>Oi, {info.first_name}! {def.intro}</p>
            </div>
            {info.training && (
              <div className="sf-training">
                <div className="small muted">Seu treino atual</div>
                {info.training.plan ? (
                  <>
                    <strong>{info.training.plan.name}</strong>
                    {(info.training.plan.phase || info.training.plan.objective) && <div className="small">{[info.training.plan.phase, info.training.plan.objective].filter(Boolean).join(' · ')}</div>}
                    {info.training.plan.review_date && <div className="small muted">Troca do treino prevista para {info.training.plan.review_date.split('-').reverse().join('/')}</div>}
                  </>
                ) : <span className="small">Seu treino ainda está sendo preparado.</span>}
                <div className="small muted" style={{ marginTop: 4 }}>Check-in a cada {info.training.every} dias{info.last_sent ? ` · último enviado em ${info.last_sent.slice(0, 10).split('-').reverse().join('/')}` : ''}.</div>
              </div>
            )}
            {def.sections.map((sec) => (
              <div key={sec.title} className="pt-sec sf-sec">
                <h3>{sec.title}</h3>
                {sec.items.map((it) => (
                  <div key={it.id} className="pt-q wide">
                    <div className="pt-label">{it.label}</div>
                    <Question it={it} a={a} set={set} />
                  </div>
                ))}
              </div>
            ))}
            {error && <div className="alert error">{error}</div>}
            {/* armadilha para robôs: invisível para pessoas */}
            <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={(e) => setHp(e.target.value)} style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />
            <label className="sf-consent">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>Concordo que {info.business || 'a treinadora'} use estas informações, incluindo dados de saúde, somente para montar e acompanhar o meu treino, conforme a <a href="/privacidade" target="_blank" rel="noreferrer">Política de privacidade</a>. Posso pedir acesso, correção ou exclusão quando quiser.</span>
            </label>
            <button className="btn primary" style={{ padding: '12px 18px', fontSize: 16 }} disabled={busy || !consent}>{busy ? 'Enviando…' : info.kind === 'checkin' ? 'Enviar check-in' : 'Enviar ficha'}</button>
            <div className="small muted">Suas respostas ficam guardadas só para a sua treinadora acompanhar o seu treino (LGPD).</div>
          </form>
        )}
      </div>
    </div>
  );
}
