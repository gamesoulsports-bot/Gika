import { Checklists } from '../Processes.jsx';
import { PageHead } from '../../components/ui.jsx';
import { BusinessTabs, useBusiness } from '../../components/office.jsx';

export default function Tasks() {
  const [business, setBusiness] = useBusiness();
  return (
    <div>
      <PageHead title="Checklists" sub="Rotinas (checklists diários, semanais e mensais) de todas as empresas." />
      <BusinessTabs value={business} onChange={setBusiness} />
      <Checklists business={business} />
    </div>
  );
}
