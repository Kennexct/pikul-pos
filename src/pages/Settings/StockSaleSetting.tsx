import toast from 'react-hot-toast';
import { Switch } from '../../components/ui/Switch';
import { useFeature } from '../../hooks/useFeature';
import { t } from '../../i18n';
import { updateStore } from '../../services/bootstrap';
import type { Store } from '../../types';
import { SettingsSection } from './SettingsSection';

/** ADR-041 (Kenny): whether menu items whose stock ran out can still be sold. Saves on tap, like the weight switch. */
export function StockSaleSetting({ store }: { store: Store }) {
  const isOn = useFeature('stock');
  if (!isOn) return null;
  const toggle = async (sellWhenOutOfStock: boolean) => {
    try {
      await updateStore({ ...store, settings: { ...store.settings, sellWhenOutOfStock } });
      toast.success(sellWhenOutOfStock ? t('Menu yang stoknya habis tetap bisa dijual') : t('Menu yang stoknya habis tidak bisa dijual'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Gagal menyimpan.'));
    }
  };
  return (
    <SettingsSection title={t('Saat stok habis')} description={t('Menu yang memakai stok ditandai Habis saat stoknya sampai 0.')}>
      <Switch
        checked={store.settings.sellWhenOutOfStock !== false}
        onChange={(v) => void toggle(v)}
        label={t('Tetap bisa dijual saat habis')}
        description={t('Mati: menu Habis tidak bisa masuk keranjang sampai stok ditambah. Hidup: tetap bisa dijual, stok jadi minus.')}
      />
    </SettingsSection>
  );
}
