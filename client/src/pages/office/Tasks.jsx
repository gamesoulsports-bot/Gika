import { Checklists } from '../Processes.jsx';
import { PageHead } from '../../components/ui.jsx';
import { BusinessTabs, useBusiness } from '../../components/office.jsx';

export default function Tasks() {
  const [business, setBusiness] = useBusiness();
  return (
    <div>
      <PageHead title="Checklists" sub="Rotinas diárias, semanais e mensais de cada empresa. Os checklists de cada processo (envio, troca, suporte, cobrança…) ficam em Processos e Operação → Checklist operacional, dentro de cada empresa." />
      <BusinessTabs value={business} onChange={setBusiness} />
      <Checklists business={business} routinesOnly />
    </div>
  );
}
