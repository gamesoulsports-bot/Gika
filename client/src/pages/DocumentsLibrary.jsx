import { useSearchParams } from 'react-router-dom';
import { BUSINESSES } from '@shared/schema.js';
import { data } from '../api.js';
import { PageHead, useLoad } from '../components/ui.jsx';
import { BusinessTabs, useBusiness } from '../components/office.jsx';
import { DocumentsPanel } from './Documents.jsx';

/** Materiais de onboarding: links com a área "Onboarding" do grupo (valem para todas) e da empresa aberta. */
function OnboardingLinks({ business }) {
  const { data: links } = useLoad(() => data.list('links', { area: 'onboarding' }), []);
  const rows = (links || []).filter((l) => l.area === 'onboarding' && (l.business === 'grupo' || l.business === business));
  if (!rows.length) return null;
  return (
    <div className="card stack" style={{ gap: 10, marginBottom: 16 }}>
      <h3 style={{ margin: 0 }}>Onboarding da equipe</h3>
      {rows.map((l) => (
        <div key={l.id} className="spread" style={{ gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <strong>{l.title}</strong>
            {l.notes && <div className="muted small">{l.notes}</div>}
          </div>
          <a className="btn primary" style={{ flexShrink: 0 }} href={l.url} target="_blank" rel="noreferrer noopener">Abrir ↗</a>
        </div>
      ))}
    </div>
  );
}

/** Gestão → Documentos: os arquivos da equipe, separados por empresa (antes eram uma aba de Processos). */
export default function DocumentsLibrary() {
  const [params] = useSearchParams();
  const [business, setBusiness] = useBusiness();
  const only = params.get('so') === '1' && business !== 'grupo';
  const name = BUSINESSES.find((b) => b[0] === business)?.[1] || '';
  return (
    <div>
      {only
        ? <PageHead title={`Documentos — ${name}`} sub="Arquivos, modelos e materiais de onboarding desta empresa." />
        : <PageHead title="Documentos" sub="Arquivos, modelos e materiais de onboarding de todas as empresas." />}
      {!only && <BusinessTabs value={business} onChange={setBusiness} />}
      <OnboardingLinks business={business} />
      <DocumentsPanel business={business} noStudents />
    </div>
  );
}
