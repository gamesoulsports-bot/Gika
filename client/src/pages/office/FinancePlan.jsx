// Estratégia → Planejamento financeiro: fecha o ano-base (receitas e despesas reais do Financeiro)
// e calcula as metas do ano seguinte, como pede o Planejamento Estratégico 2027
// ("as metas de faturamento serão definidas a partir dos resultados reais de fechamento de 2026").
import { useMemo, useState } from 'react';
import { BUSINESSES, optionLabel } from '@shared/schema.js';
import { data, todayStr } from '../../api.js';
import { can, useAuth } from '../../auth.js';
import { Kpi, Loading, useLoad, useToast } from '../../components/ui.jsx';
import { BizTag } from '../../components/office.jsx';

const money = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

const COMPANIES = ['gika', 'gfit', 'gamesoul', 'grupo'];
const CAT_LABEL = { fixa: 'Fixa', variavel: 'Variável', pessoal: 'Pessoal', investimento: 'Investimento', marketing: 'Marketing', ferramentas: 'Ferramentas / assinaturas', impostos: 'Impostos', servicos: 'Serviços / mensalidades', vendas: 'Vendas', outros: 'Outros' };
const FIXED_CATS = new Set(['fixa', 'ferramentas', 'pessoal', 'impostos']);
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const pct = (v) => `${(Number.isFinite(v) ? v : 0).toFixed(0)}%`;
const round100 = (v) => Math.ceil((v || 0) / 100) * 100;

async function loadYear(year) {
  const parts = await Promise.all(
    MONTHS.map((_, i) => {
      const m = String(i + 1).padStart(2, '0');
      const last = new Date(year, i + 1, 0).getDate();
      return data.list('finance_entries', { from: `${year}-${m}-01`, to: `${year}-${m}-${last}`, limit: 5000 });
    }),
  );
  return parts.flat();
}

// Números de uma empresa (ou de um conjunto) no ano-base.
function analyze(rows, today) {
  const rec = rows.filter((r) => r.kind === 'receita');
  const des = rows.filter((r) => r.kind === 'despesa');
  const sum = (l) => l.reduce((a, r) => a + Number(r.amount || 0), 0);
  const receita = sum(rec);
  const despesa = sum(des);
  const months = new Set(rows.map((r) => String(r.due_date).slice(0, 7))).size || 0;
  const div = Math.max(months, 1);
  const byMonth = MONTHS.map((_, i) => {
    const m = String(i + 1).padStart(2, '0');
    const inM = (r) => String(r.due_date).slice(5, 7) === m;
    return { r: sum(rec.filter(inM)), d: sum(des.filter(inM)) };
  });
  const fixas = sum(des.filter((r) => r.recurring || FIXED_CATS.has(r.category)));
  const recorrente = sum(rec.filter((r) => r.recurring || r.student_id));
  const cats = {};
  des.forEach((r) => { cats[r.category || 'outros'] = (cats[r.category || 'outros'] || 0) + Number(r.amount || 0); });
  const topCats = Object.entries(cats).sort((a, b) => b[1] - a[1]);
  const atrasadoReceber = sum(rec.filter((r) => !r.paid && r.due_date < today));
  const atrasadoPagar = sum(des.filter((r) => !r.paid && r.due_date < today));
  return {
    count: rows.length, receita, despesa, resultado: receita - despesa, margem: receita ? ((receita - despesa) / receita) * 100 : 0,
    months, mediaReceita: receita / div, mediaDespesa: despesa / div, fixasMes: fixas / div,
    recorrentePct: receita ? (recorrente / receita) * 100 : 0, topCats, byMonth,
    mesesNegativos: byMonth.filter((m) => (m.r || m.d) && m.r < m.d).length, atrasadoReceber, atrasadoPagar,
  };
}

// O que fazer: regras a partir dos números + as ações financeiras do Planejamento 2027.
function actionsFor(biz, a, t) {
  const out = [];
  const name = optionLabel(BUSINESSES, biz);
  if (!a.count) {
    out.push(['alta', `Lançar no Financeiro as receitas e despesas de ${name} do ano-base. Sem esse fechamento, o planejamento não define números (regra do Planejamento 2027).`]);
    return out;
  }
  if (a.months < 12) out.push(['media', `Só ${a.months} mês(es) com lançamentos. Complete os meses que faltam para a média ficar real.`]);
  if (!a.receita && a.despesa) out.push(['alta', `Ainda sem receita lançada: a meta mínima é faturar ${money(a.fixasMes)} por mês só para cobrir as despesas fixas. Defina o preço da assinatura e a data das primeiras vendas.`]);
  if (a.resultado < 0) out.push(['alta', `Resultado negativo de ${money(a.resultado)}. Prioridade do 1º trimestre: cortar ou renegociar despesas e só então investir em crescimento.`]);
  else if (a.margem < t.margem) out.push(['alta', `Margem de ${pct(a.margem)}, abaixo da meta de ${pct(t.margem)}. Revise preços e as maiores despesas antes de aumentar volume.`]);
  if (a.mesesNegativos) out.push(['media', `${a.mesesNegativos} mês(es) fecharam no vermelho. Monte a reserva de caixa para cobrir os meses fracos.`]);
  const [topCat, topVal] = a.topCats[0] || [];
  if (topCat && a.despesa && topVal / a.despesa > 0.3) out.push(['media', `${CAT_LABEL[topCat] || topCat} é ${pct((topVal / a.despesa) * 100)} das despesas (${money(topVal)}). Revise contratos e fornecedores dessa categoria.`]);
  if (a.recorrentePct < 50 && biz !== 'grupo') out.push(['media', `Só ${pct(a.recorrentePct)} da receita é recorrente. Meta do plano: aumentar planos mensais, assinaturas e renovações.`]);
  if (a.atrasadoReceber > 0) out.push(['alta', `${money(a.atrasadoReceber)} a receber em atraso. Faça a cobrança semanal (rotina do Planejamento).`]);
  if (a.atrasadoPagar > 0) out.push(['media', `${money(a.atrasadoPagar)} em contas atrasadas. Regularize para evitar juros.`]);
  if (biz === 'gika') out.push(['media', 'Definir preço e margem dos 2 a 3 programas comerciais e acompanhar alunos ativos, cancelamentos e renovações.']);
  if (biz === 'gfit') out.push(['media', 'Implantar o controle de assinaturas e pagamentos: assinantes pagantes, inadimplência e cancelamentos por mês.']);
  if (biz === 'gamesoul') out.push(['alta', 'Calcular a margem real de cada produto (custo, frete, taxa de marketplace) e focar nos 3 a 5 de maior margem e giro.']);
  if (biz === 'grupo') out.push(['media', 'Manter o controle financeiro individual de cada empresa: nada de despesa de uma empresa paga pela outra sem registro.']);
  return out;
}

const PLAN_ROUTINE = [
  ['1º trimestre', 'Fechar o planejamento financeiro individual de cada empresa (esta tela) e criar as metas de faturamento.'],
  ['Toda semana', 'Verificar o caixa e as vendas de cada empresa; cobrar o que está atrasado.'],
  ['Todo mês', 'Fechar os resultados financeiros, comparar com as metas e definir correções na reunião mensal.'],
  ['4º trimestre', 'Revisar faturamento e lucratividade e preparar o planejamento de 2028.'],
];

export default function FinancePlan({ business }) {
  const { user } = useAuth();
  const toast = useToast();
  const thisYear = Number(todayStr().slice(0, 4));
  const [base, setBase] = useState(thisYear);
  const key = `finplan.${base}`;
  const [t, setT] = useState(() => ({ crescimento: 20, margem: 20, reserva: 3, despesaMax: 10, ...JSON.parse(localStorage.getItem(key) || '{}') }));
  const setTarget = (k, v) => setT((s) => { const n = { ...s, [k]: Number(v) || 0 }; localStorage.setItem(key, JSON.stringify(n)); return n; });
  const state = useLoad(() => loadYear(base), [base]);
  const consolidated = !business || business === 'grupo';
  const shownCos = consolidated ? COMPANIES : [business];
  const today = todayStr();

  const calc = useMemo(() => {
    const rows = state.data || [];
    const per = Object.fromEntries([...COMPANIES, 'pessoal'].map((b) => [b, analyze(rows.filter((r) => r.business === b), today)]));
    const empresas = analyze(rows.filter((r) => COMPANIES.includes(r.business)), today);
    return { per, empresas };
  }, [state.data, today]);

  const metas = (a) => {
    const despesa = a.despesa * (1 + t.despesaMax / 100);
    // Receita: o crescimento desejado, mas nunca menos do que cobre as despesas com a margem mínima.
    const porMargem = t.margem < 100 ? despesa / (1 - t.margem / 100) : despesa;
    const receita = Math.max(a.receita * (1 + t.crescimento / 100), porMargem);
    return {
      receita: round100(receita), receitaMes: round100(receita / 12), despesa: round100(despesa), lucro: round100(receita - despesa),
      margem: receita ? ((receita - despesa) / receita) * 100 : 0, equilibrio: round100(a.fixasMes), reserva: round100(a.mediaDespesa * t.reserva),
    };
  };

  async function createGoals() {
    const year = base + 1;
    try {
      let n = 0;
      for (const b of shownCos) {
        const a = calc.per[b];
        if (!a.count) continue;
        const m = metas(a);
        const existing = (await data.list('goals', { business: b, horizon: 'ano' })) || [];
        const items = [
          [`Faturar ${money(m.receita)} em ${year}`, m.receita, `Média de ${money(m.receitaMes)} por mês (+${t.crescimento}% sobre ${base})`],
          [`Manter as despesas de ${year} em até ${money(m.despesa)}`, m.despesa, `Despesas de ${base} + ${t.despesaMax}%`],
          [`Lucro de ${money(m.lucro)} em ${year} (margem ${pct(m.margem)})`, m.lucro, `Meta de margem: ${t.margem}%`],
          [`Reserva de caixa de ${money(m.reserva)}`, m.reserva, `${t.reserva} meses de despesa média`],
        ];
        for (const [title, target_value, notes] of items) {
          if (existing.some((g) => g.title === title)) continue;
          await data.create('goals', { business: b, horizon: 'ano', title, target: money(target_value), target_value, current_value: 0, progress: 0, status: 'aberta', due_date: `${year}-12-31`, notes: `Planejamento financeiro ${year}. ${notes}.` });
          n += 1;
        }
      }
      toast(n ? `${n} meta(s) de ${year} criadas em Estratégia → Metas e prioridades.` : 'As metas já existiam.');
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  const input = (k, label, suffix) => (
    <label className="fp-in">{label}<span><input type="number" value={t[k]} onChange={(e) => setTarget(k, e.target.value)} />{suffix}</span></label>
  );

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="card fp-hero">
        <div>
          <div className="fp-kicker">Planejamento financeiro {base + 1}</div>
          <h2 style={{ margin: '4px 0' }}>Fechamento de {base} → metas de {base + 1}</h2>
          <div className="small">Como pede o Planejamento Estratégico: as metas de faturamento saem dos resultados reais do ano-base, lançados no Financeiro. Cada empresa com controle próprio; o Pessoal fica fora da conta.</div>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm" onClick={() => setBase((y) => y - 1)}>‹</button>
          <strong>Ano-base {base}</strong>
          <button className="btn sm" onClick={() => setBase((y) => y + 1)} disabled={base >= thisYear}>›</button>
        </div>
      </div>

      <div className="card fp-targets">
        <strong>Premissas das metas</strong>
        {input('crescimento', 'Crescimento da receita', '%')}
        {input('despesaMax', 'Aumento máximo das despesas', '%')}
        {input('margem', 'Margem mínima desejada', '%')}
        {input('reserva', 'Reserva de caixa', 'meses')}
        {can(user, 'estrategia', 'cadastrar') && <button className="btn primary" onClick={createGoals}>Criar estas metas de {base + 1}</button>}
      </div>

      <Loading state={state}>
        {() => (
          <>
            {consolidated && (
              <div className="kpis">
                <Kpi label={`Receita ${base} (empresas)`} value={money(calc.empresas.receita)} />
                <Kpi label={`Despesa ${base}`} value={money(calc.empresas.despesa)} />
                <Kpi label="Resultado" value={money(calc.empresas.resultado)} tone={calc.empresas.resultado < 0 ? 'danger' : 'ok'} />
                <Kpi label="Margem" value={pct(calc.empresas.margem)} />
                <Kpi label={`Meta de receita ${base + 1}`} value={money(metas(calc.empresas).receita)} />
              </div>
            )}

            <div className="card flush">
              <div className="table-wrap">
                <table className="table fp-table">
                  <thead>
                    <tr><th>Empresa</th><th className="right">Receita {base}</th><th className="right">Despesa {base}</th><th className="right">Resultado</th><th className="right">Margem</th><th className="right" title="Parte da receita que se repete todo mês">Recorrente</th><th className="right fp-goal">Meta receita {base + 1}</th><th className="right fp-goal">Despesa máx.</th><th className="right fp-goal">Lucro meta</th><th className="right fp-goal">Equilíbrio/mês</th><th className="right fp-goal">Reserva</th></tr>
                  </thead>
                  <tbody>
                    {shownCos.map((b) => {
                      const a = calc.per[b];
                      const m = metas(a);
                      return (
                        <tr key={b}>
                          <td><BizTag value={b} />{a.count ? <div className="muted small">{a.months} mês(es) com lançamentos</div> : <div className="txt-danger small">sem lançamentos</div>}</td>
                          <td className="right money-pos">{money(a.receita)}</td>
                          <td className="right money-neg">{money(a.despesa)}</td>
                          <td className={`right ${a.resultado < 0 ? 'money-neg' : 'money-pos'}`}><strong>{money(a.resultado)}</strong></td>
                          <td className={`right ${a.margem < t.margem ? 'txt-danger' : ''}`}>{pct(a.margem)}</td>
                          <td className="right">{pct(a.recorrentePct)}</td>
                          <td className="right fp-goal"><strong>{money(m.receita)}</strong><div className="muted small">{money(m.receitaMes)}/mês</div></td>
                          <td className="right fp-goal">{money(m.despesa)}</td>
                          <td className={`right fp-goal ${m.lucro < 0 ? 'money-neg' : ''}`}>{money(m.lucro)}<div className="muted small">margem {pct(m.margem)}</div></td>
                          <td className="right fp-goal">{money(m.equilibrio)}</td>
                          <td className="right fp-goal">{money(m.reserva)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="muted small" style={{ padding: '8px 12px' }}>
                Ponto de equilíbrio = média mensal das despesas fixas e recorrentes (o mínimo que a empresa precisa faturar por mês). Reserva = despesa média × {t.reserva} meses.
                {calc.per.pessoal.count > 0 && <> Pessoal em {base}: receitas {money(calc.per.pessoal.receita)}, despesas {money(calc.per.pessoal.despesa)} (fora das metas das empresas).</>}
              </div>
            </div>

            <div className="fp-grid">
              {shownCos.map((b) => {
                const a = calc.per[b];
                const acts = actionsFor(b, a, t);
                const max = Math.max(1, ...a.byMonth.map((m) => Math.max(m.r, m.d)));
                return (
                  <div key={b} className="card stack" style={{ gap: 10 }}>
                    <div className="spread"><h3 style={{ margin: 0 }}><BizTag value={b} /></h3><span className="muted small">O que precisamos fazer</span></div>
                    {a.count > 0 && (
                      <div className="fp-bars" title="Receita (verde) e despesa (vermelho) por mês">
                        {a.byMonth.map((m, i) => (
                          <div key={i} className="fp-bar">
                            <div className="fp-pair"><i className="r" style={{ height: `${(m.r / max) * 100}%` }} /><i className="d" style={{ height: `${(m.d / max) * 100}%` }} /></div>
                            <span>{MONTHS[i]}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <ul className="fp-acts">
                      {acts.map(([p, txt], i) => <li key={i} className={p}>{txt}</li>)}
                    </ul>
                    {a.topCats.length > 0 && (
                      <div className="small muted">Maiores despesas: {a.topCats.slice(0, 3).map(([c, v]) => `${CAT_LABEL[c] || c} ${money(v)}`).join(' · ')}</div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="card stack" style={{ gap: 6 }}>
              <h3 style={{ margin: 0 }}>Rotina financeira do Planejamento 2027</h3>
              {PLAN_ROUTINE.map(([when, what]) => <div key={when} className="small"><strong>{when}:</strong> {what}</div>)}
            </div>
          </>
        )}
      </Loading>
    </div>
  );
}
