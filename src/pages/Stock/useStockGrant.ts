import { useState } from 'react';
import { useAppData } from '../../hooks/useAppData';
import type { OwnerAccess } from '../../lib/permissions';
import { canChangeStock } from '../../services/stock';
import { requestOwnerApproval } from '../../store/usePinPromptStore';
import { t } from '../../i18n';

/** Owner access for stock changes (ADR-041): asks for the owner PIN when the rule needs it, and keeps the grant for 5 minutes. */
export function useStockGrant() {
  const { store, access } = useAppData();
  const [grant, setGrant] = useState<OwnerAccess | null>(null);
  const effective = grant && store && canChangeStock(store, grant) ? grant : access;

  const ensure = async (): Promise<OwnerAccess | null> => {
    if (!store) return null;
    if (canChangeStock(store, effective)) return effective;
    const approval = await requestOwnerApproval(t('Ubah stok'));
    if (!approval) return null;
    setGrant(approval);
    return approval;
  };
  return { ensure, access: effective };
}
