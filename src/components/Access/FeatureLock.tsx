import { Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../../constants';
import { t } from '../../i18n';
import { featureInfo, type FeatureId } from '../../lib/features';
import { billingOverview } from '../../services/account';
import { useSessionStore } from '../../store/useSessionStore';
import { EmptyState } from '../ui/EmptyState';
import { btnPrimary } from '../ui/styles';

interface Props {
  feature: FeatureId;
  /** One extra line, e.g. that sales still count stock while the page is locked. */
  note?: string;
}

/** ADR-040: what a page shows when the store's plan does not include its feature. Nothing is hidden or deleted. */
export function FeatureLock({ feature, note }: Props) {
  const info = featureInfo(feature);
  const isOnline = useSessionStore((s) => s.isOnline);
  const navigate = useNavigate();
  const [plans, setPlans] = useState<string[] | null>(null);

  useEffect(() => {
    if (!isOnline) return;
    let isLive = true;
    billingOverview()
      .then((o) => isLive && setPlans(o.featurePlans?.[feature] ?? null))
      .catch(() => undefined); // offline or signed out: the general sentence is enough
    return () => {
      isLive = false;
    };
  }, [feature, isOnline]);

  const where = plans && plans.length > 0 ? t('Tersedia di paket {0}.', plans.join(', ')) : t('Tersedia di paket berlangganan tertentu.');
  return (
    <div className="mx-auto w-full max-w-lg py-8">
      <EmptyState
        icon={Lock}
        title={t('{0} tidak ada di paket Anda', info.label)}
        description={[`${info.description}.`, where, note].filter(Boolean).join(' ')}
        action={
          <button type="button" className={btnPrimary} onClick={() => navigate(`${ROUTES.settings}?tab=subscription`)}>
            {t('Lihat paket')}
          </button>
        }
      />
    </div>
  );
}
