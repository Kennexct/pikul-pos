import { CircleUserRound, LockOpen } from 'lucide-react';
import { SubscriptionBanner } from '../Access/SubscriptionBanner';
import { PrivateWindowBanner } from '../Access/PrivateWindowBanner';
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ROUTES } from '../../constants';
import { useOpenOrderCount } from '../../hooks/useOpenOrderCount';
import { useOwnerAccess, useOwnerAutoLock } from '../../hooks/useOwnerAccess';
import { useSessionStore } from '../../store/useSessionStore';
import { LogoMark } from '../Brand/Logo';
import { AccountSheet } from '../Pin/AccountSheet';
import { initialsOf } from '../Pin/SellerSwitcher';
import { RailGroupLink, SubNavList, SubNavTabs, TabBarLink } from './GroupNav';
import { groupOf, NAV_GROUPS, NAV_ITEMS, PHONE_GROUP_IDS, type NavGroup, type NavItem } from './navItems';
import { SyncBadge } from './SyncBadge';
import { ErrorBoundary } from '../System/ErrorBoundary';
import { GuideHost } from '../Guide/GuideHost';
import { t } from '../../i18n';

/**
 * Main menu = Kasir, Transaksi, Kelola, Laporan, Pengaturan; a group with several pages shows them as a sub-menu (list on tablet, tabs on phone).
 * Phone (< md): content + bottom tab bar (Kasir, Transaksi, Kelola, Laporan + Akun, which holds Pengaturan and Bantuan).
 * Tablet/desktop (>= md): 84px side rail with logomark, groups, Bantuan, sync status, owner-mode lock and the seller.
 */
export function AppShell() {
  const cashier = useSessionStore((s) => s.cashier);
  const lockOwner = useSessionStore((s) => s.lockOwner);
  const access = useOwnerAccess();
  const openOrders = useOpenOrderCount();
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const { pathname } = useLocation();
  const current = groupOf(pathname);
  /** Last page opened in each group, so tapping the group returns there. */
  const hasSubNav = current !== undefined && current.items.length > 1;
  const lastVisited = useRef<Partial<Record<NavGroup['id'], string>>>({});
  const [, rerender] = useState(0);
  useOwnerAutoLock();

  useEffect(() => {
    if (!current || lastVisited.current[current.id] === pathname) return;
    lastVisited.current[current.id] = pathname;
    rerender((n) => n + 1);
  }, [current, pathname]);

  const badgeFor = (item: NavItem) => (item.to === ROUTES.openOrders ? openOrders : 0);
  const isLocked = (item: NavItem) => access.kind === 'locked' && item.isOwnerOnly === true;
  const groupProps = (group: NavGroup) => ({
    to: lastVisited.current[group.id] ?? group.items[0]?.to ?? ROUTES.pos,
    isActive: current?.id === group.id,
    badge: group.items.reduce((sum, item) => sum + badgeFor(item), 0),
    isLocked: group.items.every(isLocked),
  });

  return (
    <div className="flex h-dvh overflow-hidden bg-canvas text-ink">
      <nav aria-label={t('Navigasi utama')} className="hidden w-[84px] shrink-0 flex-col border-r border-line bg-surface px-3 py-3 md:flex">
        <div className="mb-4 flex justify-center">
          <LogoMark size={36} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto [scrollbar-width:none]">
          {NAV_GROUPS.map((group) => (
            <RailGroupLink key={group.id} group={group} {...groupProps(group)} />
          ))}
        </div>
        <div className="mt-2 flex shrink-0 flex-col items-center gap-3 border-t border-line pt-3">
          <NavLink
            to={NAV_ITEMS.help.to}
            viewTransition
            aria-label={NAV_ITEMS.help.label}
            title={NAV_ITEMS.help.label}
            className={({ isActive }) => `flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${isActive ? 'bg-brand-50 text-brand-700' : 'text-muted hover:bg-subtle hover:text-ink'}`}
          >
            <NAV_ITEMS.help.icon aria-hidden size={20} />
          </NavLink>
          <SyncBadge />
          {access.kind === 'unlocked' && (
            <button type="button" onClick={lockOwner} title={t('Kunci mode pemilik')} className="flex h-11 w-full flex-col items-center justify-center rounded-lg text-caption font-semibold text-brand-700 hover:bg-brand-50">
              <LockOpen aria-hidden size={18} />
              {t('Kunci')}
            </button>
          )}
          <button
            type="button"
            aria-label={t('Akun: {0}. Ganti kasir', cashier?.displayName ?? '')}
            title={`${cashier?.displayName ?? ''} · ${cashier?.role === 'owner' ? t('Pemilik') : t('Kasir::orang')}`}
            onClick={() => setIsAccountOpen(true)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-caption font-semibold text-white hover:bg-ink-soft"
          >
            {initialsOf(cashier?.displayName ?? '')}
          </button>
        </div>
      </nav>

      <main className="page-pane relative flex min-w-0 flex-1 flex-col pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-0">
        <PrivateWindowBanner />
        <SubscriptionBanner />
        {hasSubNav && <SubNavTabs group={current} badgeFor={badgeFor} isLocked={isLocked} />}
        <div className="flex min-h-0 flex-1">
          {hasSubNav && <SubNavList group={current} badgeFor={badgeFor} isLocked={isLocked} />}
          {/* Named container: list/table pages switch to their table layout by the space left, not the screen width. */}
          <div className="@container/page flex min-w-0 flex-1 flex-col">
            <ErrorBoundary inShell resetKey={pathname}>
              <Outlet />
            </ErrorBoundary>
          </div>
        </div>
      </main>

      <nav
        aria-label={t('Navigasi bawah')}
        className="fixed inset-x-0 bottom-0 z-30 grid h-[calc(64px+env(safe-area-inset-bottom))] auto-cols-fr grid-flow-col border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {NAV_GROUPS.filter((group) => PHONE_GROUP_IDS.includes(group.id)).map((group) => (
          <TabBarLink key={group.id} label={group.label} icon={group.icon} {...groupProps(group)} />
        ))}
        <TabBarLink to={ROUTES.more} label={t('Akun')} icon={CircleUserRound} isActive={pathname === ROUTES.more || pathname === ROUTES.help || pathname === ROUTES.settings} />
      </nav>

      {isAccountOpen && <AccountSheet onClose={() => setIsAccountOpen(false)} />}
      <GuideHost />
    </div>
  );
}
