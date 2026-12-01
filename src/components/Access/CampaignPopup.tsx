import { ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { appCampaign, BILLING_ENABLED, type CampaignPopup as Popup } from '../../services/account';
import { useAccessStore } from '../../store/useAccessStore';
import { cacheRegisterPopup } from '../../services/registerPopup';
import { recordCampaignEvent } from '../../services/campaignEvents';
import type { CampaignEventRow } from '../../types';
import { t } from '../../i18n';
import { btnPrimary } from '../ui/styles';
import { Sheet } from '../ui/Sheet';
import { BannerDialog } from './BannerDialog';

const SEEN_KEY = 'kk.campaignsSeen';

/** Campaign ids already shown, per account on this device. */
function seen(): Record<string, string[]> {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}
function markSeen(account: string, id: string) {
  const all = seen();
  all[account] = [...(all[account] ?? []).filter((x) => x !== id), id].slice(-50);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    /* private mode: may show again next time */
  }
}

/** Opens a campaign link: app paths stay in the tab, everything else opens a new one. */
function openUrl(url: string) {
  if (url.startsWith('/')) window.location.assign(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}

/**
 * ADR-014: the live in-app campaign from the admin console, shown once per merchant account
 * after sign-in (or on the next app open). Online only; offline selling never waits on it.
 */
export function CampaignPopup() {
  const account = useAccessStore((s) => s.claims?.sub ?? null);
  const [popup, setPopup] = useState<Popup | null>(null);

  useEffect(() => {
    if (!BILLING_ENABLED || !account || !navigator.onLine) return undefined;
    let alive = true;
    const timer = window.setTimeout(() => {
      appCampaign()
        .then(({ popup: p, registerPopup }) => {
          cacheRegisterPopup(registerPopup ?? null);
          if (!alive || !p || (seen()[account] ?? []).includes(p.id)) return;
          markSeen(account, p.id);
          setPopup(p);
        })
        .catch(() => undefined);
    }, 1_500);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [account]);

  return popup ? <CampaignSheet popup={popup} surface="app" onClose={() => setPopup(null)} /> : null;
}

/** Pop-up is on screen this long before it counts as a view (ADR-037). */
export const VIEW_AFTER_MS = 1_000;

/**
 * Counts one view (after a second on screen, or at once on a click), the click, and a close without a click.
 * Only queues to IndexedDB; sending happens in the background.
 */
function useCampaignTracking(campaignId: string, surface: CampaignEventRow['surface']) {
  const state = useRef({ viewed: false, clicked: false, closed: false });
  const view = () => {
    if (state.current.viewed) return;
    state.current.viewed = true;
    void recordCampaignEvent(campaignId, surface, 'impression');
  };
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (document.visibilityState !== 'hidden') view();
    }, VIEW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return {
    clicked() {
      if (state.current.clicked) return;
      view();
      state.current.clicked = true;
      void recordCampaignEvent(campaignId, surface, 'click');
    },
    closed() {
      if (state.current.closed || state.current.clicked) return;
      state.current.closed = true;
      if (state.current.viewed) void recordCampaignEvent(campaignId, surface, 'dismiss');
    },
  };
}

/**
 * The pop-up shared by the account pop-up and the register pop-up. With a banner image it shows the banner alone,
 * large and uncropped (clickable when it has a link); without one it falls back to the title, text and button.
 */
export function CampaignSheet({ popup, surface, onClose }: { popup: Popup; surface: CampaignEventRow['surface']; onClose: () => void }) {
  const [isImageBroken, setIsImageBroken] = useState(false);
  const track = useCampaignTracking(popup.id, surface);
  const close = () => {
    track.closed();
    onClose();
  };
  const openLink = (url: string) => {
    track.clicked();
    openUrl(url);
  };
  const go = () => {
    if (popup.linkUrl) openLink(popup.linkUrl);
    close();
  };

  if (popup.imageUrl && !isImageBroken) {
    const link = popup.linkUrl;
    return (
      <BannerDialog
        title={popup.title}
        imageUrl={popup.imageUrl}
        onOpen={link ? () => openLink(link) : undefined}
        onClose={close}
        onError={() => setIsImageBroken(true)}
      />
    );
  }

  return (
    <Sheet
      title={popup.title}
      isOpen
      onClose={close}
      footer={
        popup.linkUrl ? (
          <button type="button" className={`${btnPrimary} w-full`} onClick={go}>
            {popup.ctaLabel || t('Lihat promo')}
            {!popup.linkUrl.startsWith('/') && <ExternalLink aria-hidden size={18} />}
          </button>
        ) : undefined
      }
    >
      {popup.body && <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink-soft">{popup.body}</p>}
    </Sheet>
  );
}
