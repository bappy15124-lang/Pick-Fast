import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Bell,
  Bike,
  CheckCheck,
  DollarSign,
  History,
  ShieldAlert,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { extractDate, formatDhakaDateTime } from '../../lib/validation';
import { AppNotification, Order } from '../../types/domain';
import { WalletAndSupportView } from '../customer/WalletAndSupportView';
import { PiceFastLogo } from '../ui/BrandAssets';
import { PrimaryButton } from '../ui/DesignSystem';
import { RiderDashboardView } from './RiderDashboardView';
import { RiderEarningsView } from './RiderEarningsView';
import { RiderHistoryView } from './RiderHistoryView';
import { RiderProfileView } from './RiderProfileView';

type RiderTab = 'orders' | 'earnings' | 'history' | 'profile' | 'support';

export function RiderWorkspace() {
  const { user, isApprovedRider, setActiveMode } = useAuth();
  const { language, setLanguage, t } = useI18n();
  const isBn = language === 'bn';

  const [activeTab, setActiveTab] = useState<RiderTab>('orders');
  const [availableOrders, setAvailableOrders] = useState<Order[]>([]);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);

  const uid = user?.uid ?? null;

  // Rider App primary language defaults to Bengali unless user explicitly toggled language
  useEffect(() => {
    try {
      if (localStorage.getItem('pice_lang_explicit') !== 'true') {
        setLanguage('bn', false);
      }
    } catch {
      // Ignore storage access restrictions
    }
    return () => {
      try {
        if (localStorage.getItem('pice_lang_explicit') !== 'true') {
          setLanguage('en', false);
        }
      } catch {
        // Ignore storage access restrictions
      }
    };
  }, [setLanguage]);

  useEffect(() => {
    if (!uid || !isApprovedRider) return;

    const queueQuery = query(
      collection(db, 'orders'),
      where('status', '==', 'ready_for_pickup'),
      where('riderId', '==', ''),
      limit(25)
    );
    const unsubQueue = onSnapshot(
      queueQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<Order, 'id'>), id: d.id }))
          .sort((a, b) => {
            const ta = extractDate(a.createdAt)?.getTime() ?? 0;
            const tb = extractDate(b.createdAt)?.getTime() ?? 0;
            return tb - ta;
          });
        setAvailableOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const myQuery = query(
      collection(db, 'orders'),
      where('riderId', '==', uid),
      limit(50)
    );
    const unsubMine = onSnapshot(
      myQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<Order, 'id'>), id: d.id }))
          .sort((a, b) => {
            const ta = extractDate(a.createdAt)?.getTime() ?? 0;
            const tb = extractDate(b.createdAt)?.getTime() ?? 0;
            return tb - ta;
          });
        setMyOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const notifQuery = query(
      collection(db, 'notifications'),
      where('userId', '==', uid),
      limit(25)
    );
    const unsubNotif = onSnapshot(
      notifQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<AppNotification, 'id'>), id: d.id }))
          .sort((a, b) => {
            const ta = extractDate(a.createdAt)?.getTime() ?? 0;
            const tb = extractDate(b.createdAt)?.getTime() ?? 0;
            return tb - ta;
          });
        setNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    return () => {
      unsubQueue();
      unsubMine();
      unsubNotif();
    };
  }, [uid, isApprovedRider]);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const handleMarkNotifRead = async (notif: AppNotification) => {
    if (notif.isRead) return;
    try {
      await updateDoc(doc(db, 'notifications', notif.id), { isRead: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notif.id}`);
    }
  };

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      unread.forEach((n) => {
        batch.update(doc(db, 'notifications', n.id), { isRead: true });
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    }
  };

  if (!isApprovedRider) {
    return (
      <div className="min-h-screen bg-[#FFF8F8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#F0DCDC] rounded-3xl p-6 space-y-4 text-center shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF8F8] border border-[#F0DCDC] text-[#E9232E] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="font-display text-lg font-extrabold text-[#171717]">
            {isBn ? 'রাইডার অ্যাক্সেস অনুমোদিত নয়' : 'Rider Access Locked'}
          </h1>
          <p className="text-sm text-[#777777]">
            {isBn
              ? 'শুধুমাত্র অ্যাডমিন-অনুমোদিত রাইডাররা রাইডার ড্যাশবোর্ডে প্রবেশ ও অর্ডার গ্রহণ করতে পারবেন।'
              : 'Only Admin-approved riders can access the Rider Dashboard and accept orders.'}
          </p>
          <PrimaryButton fullWidth onClick={() => void setActiveMode('customer')}>
            {t('switchToCustomer')}
          </PrimaryButton>
        </div>
      </div>
    );
  }

  const bottomNavItems: { id: RiderTab; label: string; icon: typeof Bike }[] = [
    { id: 'orders', label: t('orders'), icon: Bike },
    { id: 'earnings', label: t('earningsNav'), icon: DollarSign },
    { id: 'history', label: t('historyNav'), icon: History },
    { id: 'profile', label: t('profile'), icon: UserIcon },
  ];

  const desktopNavItems: { id: RiderTab; label: string }[] = [
    { id: 'orders', label: t('orders') },
    { id: 'earnings', label: t('earningsNav') },
    { id: 'history', label: t('historyNav') },
    { id: 'support', label: t('support') },
    { id: 'profile', label: t('profile') },
  ];

  return (
    <div className="min-h-screen bg-[#FFF8F8] pb-24 md:pb-10">
      {/* Desktop & Mobile Header (3-Zone Contract) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#F0DCDC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PiceFastLogo size="sm" showTagline={false} />
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
            {desktopNavItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === item.id
                    ? 'border-[#E9232E] text-[#E9232E]'
                    : 'border-transparent text-[#777777] hover:text-[#171717]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(isBn ? 'en' : 'bn', true)}
              className="min-h-[38px] px-2.5 rounded-xl bg-[#FFF8F8] border border-[#F0DCDC] text-[11px] font-bold text-[#171717] hover:border-[#E9232E] cursor-pointer whitespace-nowrap"
            >
              {isBn ? 'EN' : 'বাংলা'}
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label={t('notifications')}
              className="relative w-10 h-10 rounded-xl bg-[#FFF8F8] border border-[#F0DCDC] flex items-center justify-center text-[#171717] hover:border-[#E9232E] cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E9232E] text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => void setActiveMode('customer')}
              className="min-h-[40px] px-3 sm:px-4 rounded-xl bg-[#FFF8F8] border border-[#F0DCDC] hover:border-[#E9232E] text-[#171717] text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('customerMode')}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7">
        {activeTab === 'orders' && (
          <RiderDashboardView
            availableOrders={availableOrders}
            myOrders={myOrders}
            unreadNotifCount={unreadNotifCount}
            onOpenNotifications={() => setNotifOpen(true)}
          />
        )}
        {activeTab === 'earnings' && <RiderEarningsView myOrders={myOrders} />}
        {activeTab === 'history' && <RiderHistoryView myOrders={myOrders} />}
        {activeTab === 'support' && <WalletAndSupportView userRole="rider" orders={myOrders} />}
        {activeTab === 'profile' && (
          <RiderProfileView onOpenSupport={() => setActiveTab('support')} />
        )}
      </main>

      {/* Mobile 4-Tab Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#F0DCDC] pb-safe shadow-sm">
        <div className="grid grid-cols-4 h-16">
          {bottomNavItems.map((item) => {
            const Icon = item.icon;
            const active =
              activeTab === item.id || (item.id === 'profile' && activeTab === 'support');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] cursor-pointer transition-colors ${
                  active ? 'text-[#E9232E]' : 'text-[#777777]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold mt-1 truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Rider Notification Drawer */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#F0DCDC] overflow-hidden shadow-xl max-h-[82vh] flex flex-col">
            <div className="px-5 py-4 border-b border-[#F0DCDC] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#E9232E]" />
                <h2 className="font-display text-base font-bold text-[#171717]">
                  {t('notifications')}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {unreadNotifCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E9232E] hover:underline cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    {isBn ? 'সব পঠিত' : 'Mark all read'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  aria-label="Close"
                  className="w-8 h-8 rounded-full bg-[#FFF8F8] border border-[#F0DCDC] flex items-center justify-center text-[#777777] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-[#F0DCDC] overflow-y-auto flex-1">
              {notifications.length === 0 ? (
                <p className="p-8 text-xs text-[#777777] text-center">
                  {isBn
                    ? 'এই মুহূর্তে কোনো নতুন নোটিফিকেশন নেই।'
                    : 'No notifications yet.'}
                </p>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => void handleMarkNotifRead(n)}
                    className={`w-full text-left px-5 py-3.5 transition-colors cursor-pointer ${
                      n.isRead ? 'bg-white' : 'bg-[#FFF8F8]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[#171717]">{n.title}</p>
                      {!n.isRead && (
                        <span className="w-2 h-2 rounded-full bg-[#E9232E] shrink-0 mt-1" />
                      )}
                    </div>
                    <p className="text-xs text-[#777777] mt-1">{n.body}</p>
                    <p className="text-[10px] text-[#777777] mt-1">
                      {formatDhakaDateTime(n.createdAt) || (isBn ? 'সাম্প্রতিক' : 'Recent')}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
