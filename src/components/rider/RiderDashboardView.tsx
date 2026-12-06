import { useEffect, useMemo, useRef, useState } from 'react';
import {
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Bell,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  KeyRound,
  LocateFixed,
  MapPin,
  Navigation,
  PackageCheck,
  Phone,
  RotateCcw,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  calculateHaversineKm,
  calculateRiderOrderPayout,
  clampString,
  estimateRideMinutes,
  formatCurrency,
  generateSafeId,
  isSameDhakaDay,
  roundCurrency,
} from '../../lib/validation';
import { Order, OrderLiveTracking } from '../../types/domain';
import { LiveTrackingMap } from '../maps/LiveTrackingMap';
import {
  ConfirmationDialog,
  DashboardMetricCard,
  EmptyStateCard,
  PrimaryButton,
  SecondaryButton,
} from '../ui/DesignSystem';

interface RiderDashboardViewProps {
  availableOrders: Order[];
  myOrders: Order[];
  unreadNotifCount: number;
  onOpenNotifications: () => void;
}

export function RiderDashboardView({
  availableOrders,
  myOrders,
  unreadNotifCount,
  onOpenNotifications,
}: RiderDashboardViewProps) {
  const { user, riderProfile } = useAuth();
  const { language, t } = useI18n();
  const isBn = language === 'bn';

  const [togglingOnline, setTogglingOnline] = useState(false);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [rejectedIds, setRejectedIds] = useState<string[]>([]);
  const [zoneOnlyFilter, setZoneOnlyFilter] = useState(false);
  const [showQueueFocused, setShowQueueFocused] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [liveTracking, setLiveTracking] = useState<OrderLiveTracking | null>(null);

  const [handoverPinInput, setHandoverPinInput] = useState('');
  const [confirmReleaseOpen, setConfirmReleaseOpen] = useState(false);
  const [failModalOpen, setFailModalOpen] = useState(false);
  const [failReasonPreset, setFailReasonPreset] = useState('Customer unreachable on phone');
  const [failReasonCustom, setFailReasonCustom] = useState('');

  const lastGpsPushRef = useRef<number>(0);

  const activeDelivery =
    myOrders.find((o) =>
      ['rider_assigned', 'picked_up', 'on_the_way'].includes(o.status)
    ) ?? null;

  useEffect(() => {
    setHandoverPinInput('');
  }, [activeDelivery?.id, activeDelivery?.status]);

  const visibleAvailableOrders = useMemo(() => {
    return availableOrders.filter((o) => {
      if (rejectedIds.includes(o.id)) return false;
      if (zoneOnlyFilter && riderProfile?.zoneId && o.zoneId) {
        return o.zoneId === riderProfile.zoneId;
      }
      return true;
    });
  }, [availableOrders, rejectedIds, zoneOnlyFilter, riderProfile?.zoneId]);

  const todaysDeliveredOrders = useMemo(
    () => myOrders.filter((o) => o.status === 'delivered' && isSameDhakaDay(o.updatedAt)),
    [myOrders]
  );

  const todaysEarnings = useMemo(
    () =>
      roundCurrency(
        todaysDeliveredOrders.reduce((acc, o) => acc + calculateRiderOrderPayout(o), 0)
      ),
    [todaysDeliveredOrders]
  );

  useEffect(() => {
    if (!activeDelivery) {
      setLiveTracking(null);
      return;
    }
    const trackingPath = `orders/${activeDelivery.id}/tracking/live`;
    const unsub = onSnapshot(
      doc(db, 'orders', activeDelivery.id, 'tracking', 'live'),
      (snap) => {
        setLiveTracking(snap.exists() ? (snap.data() as OrderLiveTracking) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, trackingPath)
    );
    return unsub;
  }, [activeDelivery?.id]);

  // Throttled GPS broadcasting while on an active delivery
  useEffect(() => {
    if (!activeDelivery || !user || !riderProfile?.isOnline || !navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastGpsPushRef.current < 8000) return;
        lastGpsPushRef.current = now;
        const distKm = calculateHaversineKm(
          pos.coords.latitude,
          pos.coords.longitude,
          activeDelivery.deliveryLat,
          activeDelivery.deliveryLng
        );
        void pushLiveLocation(
          activeDelivery.id,
          user.uid,
          pos.coords.latitude,
          pos.coords.longitude,
          estimateRideMinutes(distKm)
        );
      },
      () => {
        // Silent fallback if geolocation permission is denied on desktop
      },
      { enableHighAccuracy: true, maximumAge: 5000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [activeDelivery?.id, user?.uid, riderProfile?.isOnline]);

  const pushLiveLocation = async (
    orderId: string,
    riderId: string,
    lat: number,
    lng: number,
    etaMinutes: number
  ) => {
    try {
      await setDoc(doc(db, 'orders', orderId, 'tracking', 'live'), {
        orderId,
        riderId,
        lat,
        lng,
        etaMinutes: Math.max(1, Math.round(etaMinutes)),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}/tracking/live`);
    }
  };

  const handleToggleOnline = async () => {
    if (!user || !riderProfile) return;
    if (riderProfile.isOnline && activeDelivery) {
      setActionError(
        isBn
          ? 'চলমান ডেলিভারি সম্পন্ন না করে অফলাইন হওয়া যাবে না।'
          : 'Complete your active delivery before switching offline.'
      );
      return;
    }

    setActionError('');
    setActionNotice('');
    setTogglingOnline(true);

    const nextOnline = !riderProfile.isOnline;

    const commitToggle = async (coords?: { lat: number; lng: number }) => {
      try {
        const updatePayload: Record<string, unknown> = {
          isOnline: nextOnline,
          lastOnlineAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (coords) {
          updatePayload.currentLat = coords.lat;
          updatePayload.currentLng = coords.lng;
        }
        await updateDoc(doc(db, 'riders', user.uid), updatePayload);
        setActionNotice(
          nextOnline
            ? isBn
              ? 'আপনি এখন অনলাইন। নতুন ডেলিভারি অর্ডার দেখতে পাবেন।'
              : 'You are now Online and ready for orders.'
            : isBn
            ? 'আপনি এখন অফলাইন।'
            : 'You are now Offline.'
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `riders/${user.uid}`);
      } finally {
        setTogglingOnline(false);
      }
    };

    if (nextOnline && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void commitToggle({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        },
        () => {
          void commitToggle();
        },
        { enableHighAccuracy: false, timeout: 2500 }
      );
    } else {
      await commitToggle();
    }
  };

  const handleAcceptOrder = async (order: Order) => {
    if (!user || !riderProfile || riderProfile.status !== 'approved') return;
    if (!riderProfile.isOnline) {
      setActionError(
        isBn
          ? 'অর্ডার গ্রহণ করতে প্রথমে অনলাইন সুইচ চালু করুন।'
          : 'Switch Online first before accepting orders.'
      );
      return;
    }
    setAcceptingId(order.id);
    setActionError('');
    setActionNotice('');

    const orderRef = doc(db, 'orders', order.id);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(orderRef);
        if (!snap.exists()) throw new Error('Order no longer exists.');
        const current = snap.data() as Order;
        if (current.status !== 'ready_for_pickup' || current.riderId !== '') {
          throw new Error(
            isBn
              ? 'অর্ডারটি ইতোমধ্যে অন্য রাইডার গ্রহণ করেছেন।'
              : 'This order was already claimed by another rider.'
          );
        }
        tx.update(orderRef, {
          riderId: user.uid,
          riderName: clampString(riderProfile.fullName, 120),
          status: 'rider_assigned',
          updatedAt: serverTimestamp(),
        });
      });

      const distKm = calculateHaversineKm(
        order.restaurantLat,
        order.restaurantLng,
        order.deliveryLat,
        order.deliveryLng
      );
      await pushLiveLocation(
        order.id,
        user.uid,
        order.restaurantLat,
        order.restaurantLng,
        estimateRideMinutes(distKm)
      );
      setShowQueueFocused(false);
      setActionNotice(
        isBn
          ? `অর্ডার ${order.orderNumber} সফলভাবে গ্রহণ করা হয়েছে।`
          : `Accepted order ${order.orderNumber}. Head to ${order.restaurantName} for pickup.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not accept order.');
    } finally {
      setAcceptingId(null);
    }
  };

  const handleReleaseOrder = async (order: Order) => {
    if (!user || order.status !== 'rider_assigned') return;
    setUpdatingStatus(true);
    setActionError('');
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        riderId: '',
        riderName: '',
        status: 'ready_for_pickup',
        updatedAt: serverTimestamp(),
      });
      setConfirmReleaseOpen(false);
      setActionNotice(
        isBn
          ? `অর্ডার ${order.orderNumber} পুনরায় কিউতে ফেরত দেওয়া হয়েছে।`
          : `Order ${order.orderNumber} released back to available queue.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAdvanceDelivery = async (order: Order) => {
    if (!user || !riderProfile) return;
    setActionError('');
    setActionNotice('');

    if (order.status === 'on_the_way' && order.deliveryPin) {
      if (handoverPinInput.trim() !== order.deliveryPin.trim()) {
        setActionError(
          isBn
            ? 'সঠিক ৪ সংখ্যার কাস্টমার হ্যান্ডওভার পিন লিখুন।'
            : 'Please enter the customer’s 4-digit handover PIN to complete delivery.'
        );
        return;
      }
    }

    setUpdatingStatus(true);

    try {
      if (order.status === 'rider_assigned') {
        const batch = writeBatch(db);
        batch.update(doc(db, 'orders', order.id), {
          status: 'picked_up',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'notifications', generateSafeId('ntf')), {
          userId: order.customerId,
          orderId: order.id,
          title: `Order ${order.orderNumber} Picked Up`,
          body: `${riderProfile.fullName} picked up your order from ${order.restaurantName}.`,
          type: 'order',
          isRead: false,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } else if (order.status === 'picked_up') {
        const batch = writeBatch(db);
        batch.update(doc(db, 'orders', order.id), {
          status: 'on_the_way',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'notifications', generateSafeId('ntf')), {
          userId: order.customerId,
          orderId: order.id,
          title: `Rider On the Way · ${order.orderNumber}`,
          body: `${riderProfile.fullName} is heading to ${order.deliveryAddress}.`,
          type: 'order',
          isRead: false,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
        const midLat = (order.restaurantLat + order.deliveryLat) / 2;
        const midLng = (order.restaurantLng + order.deliveryLng) / 2;
        const distRemaining = calculateHaversineKm(midLat, midLng, order.deliveryLat, order.deliveryLng);
        await pushLiveLocation(order.id, user.uid, midLat, midLng, estimateRideMinutes(distRemaining));
      } else if (order.status === 'on_the_way') {
        const payout = calculateRiderOrderPayout(order);
        const codIncrement = order.paymentMethod === 'cod' ? roundCurrency(order.total) : 0;
        const batch = writeBatch(db);

        batch.update(doc(db, 'orders', order.id), {
          status: 'delivered',
          paymentStatus: 'paid',
          updatedAt: serverTimestamp(),
        });

        batch.update(doc(db, 'riders', user.uid), {
          totalDeliveries: riderProfile.totalDeliveries + 1,
          totalEarnings: roundCurrency(riderProfile.totalEarnings + payout),
          codCashInHand: roundCurrency((riderProfile.codCashInHand ?? 0) + codIncrement),
          updatedAt: serverTimestamp(),
        });

        const txId = generateSafeId('tx');
        batch.set(doc(db, 'wallet_transactions', txId), {
          userId: user.uid,
          orderId: order.id,
          type: 'rider_earning',
          amount: payout,
          description: clampString(
            `Delivery payout · ${order.orderNumber} (${order.areaName || 'Alamdanga'})`,
            200
          ),
          createdAt: serverTimestamp(),
        });

        batch.set(doc(db, 'notifications', generateSafeId('ntf')), {
          userId: order.customerId,
          orderId: order.id,
          title: `Order ${order.orderNumber} Delivered`,
          body: `Delivered by ${riderProfile.fullName}. Enjoy your meal from ${order.restaurantName}!`,
          type: 'order',
          isRead: false,
          createdAt: serverTimestamp(),
        });

        await batch.commit();
        setActionNotice(
          isBn
            ? `ডেলিভারি সম্পন্ন! আপনার আয় +${formatCurrency(payout)}${
                codIncrement > 0 ? ` · COD নগদ সংগ্রহ ${formatCurrency(codIncrement)}` : ''
              }`
            : `Delivery complete! Earned +${formatCurrency(payout)}${
                codIncrement > 0 ? ` · COD collected ${formatCurrency(codIncrement)}` : ''
              }`
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleReportFailed = async (order: Order) => {
    if (!user || !riderProfile) return;
    const reasonText =
      failReasonPreset === 'Other' ? failReasonCustom.trim() : failReasonPreset;
    if (reasonText.length < 3) {
      setActionError(isBn ? 'সমস্যার কারণ উল্লেখ করুন।' : 'Please provide a failure reason.');
      return;
    }

    setUpdatingStatus(true);
    setActionError('');
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.id), {
        status: 'delivery_failed',
        cancellationReason: clampString(reasonText, 300),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'riders', user.uid), {
        failedDeliveries: (riderProfile.failedDeliveries ?? 0) + 1,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'notifications', generateSafeId('ntf')), {
        userId: order.customerId,
        orderId: order.id,
        title: `Delivery Issue · ${order.orderNumber}`,
        body: `Delivery could not be completed: ${clampString(reasonText, 180)}`,
        type: 'order',
        isRead: false,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setFailModalOpen(false);
      setFailReasonCustom('');
      setActionNotice(
        isBn
          ? `অর্ডার ${order.orderNumber} ডেলিভারি সমস্যা হিসেবে রিপোর্ট করা হয়েছে।`
          : `Order ${order.orderNumber} marked as delivery failed.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleNudgeGps = async () => {
    if (!activeDelivery || !user) return;
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const distKm = calculateHaversineKm(
            pos.coords.latitude,
            pos.coords.longitude,
            activeDelivery.deliveryLat,
            activeDelivery.deliveryLng
          );
          void pushLiveLocation(
            activeDelivery.id,
            user.uid,
            pos.coords.latitude,
            pos.coords.longitude,
            estimateRideMinutes(distKm)
          );
          setActionNotice(isBn ? 'লাইভ জিপিএস অবস্থান আপডেট হয়েছে।' : 'Live GPS location updated.');
        },
        () => {
          const curLat = liveTracking?.lat ?? activeDelivery.restaurantLat;
          const curLng = liveTracking?.lng ?? activeDelivery.restaurantLng;
          const nextLat = curLat + (activeDelivery.deliveryLat - curLat) * 0.45;
          const nextLng = curLng + (activeDelivery.deliveryLng - curLng) * 0.45;
          const distKm = calculateHaversineKm(
            nextLat,
            nextLng,
            activeDelivery.deliveryLat,
            activeDelivery.deliveryLng
          );
          void pushLiveLocation(
            activeDelivery.id,
            user.uid,
            nextLat,
            nextLng,
            estimateRideMinutes(distKm)
          );
          setActionNotice(
            isBn
              ? 'ব্রাউজার লোকেশন না থাকায় রুট অগ্রগতি আপডেট হয়েছে।'
              : 'Route progress updated (GPS permission unavailable).'
          );
        },
        { enableHighAccuracy: true, timeout: 4000 }
      );
    }
  };

  if (!riderProfile) return null;

  const activeDistanceKm = activeDelivery
    ? calculateHaversineKm(
        liveTracking?.lat ?? activeDelivery.restaurantLat,
        liveTracking?.lng ?? activeDelivery.restaurantLng,
        activeDelivery.deliveryLat,
        activeDelivery.deliveryLng
      )
    : 0;

  return (
    <div className="space-y-6">
      {/* Rider Dashboard Red Header + Online/Offline Switch + KPI Cards */}
      {!showQueueFocused ? (
        <section className="rounded-3xl bg-white border border-[#F0DCDC] overflow-hidden shadow-sm">
          <div className="bg-gradient-to-r from-[#E9232E] to-[#D71920] text-white px-5 pt-5 pb-10 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-extrabold truncate">
                {t('riderDashboard')}
              </h1>
              <p className="text-xs text-white/90 truncate">
                {riderProfile.fullName} · {riderProfile.vehicleType} ({riderProfile.vehiclePlate || 'Bike'})
              </p>
              <p className="text-[11px] text-white/80 mt-0.5 truncate">
                {riderProfile.zoneName || t('riderLocationBanner')}
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={t('notifications')}
              className="w-11 h-11 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center relative shrink-0 cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {(unreadNotifCount > 0 || visibleAvailableOrders.length > 0) && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF8A24] text-[10px] font-bold flex items-center justify-center">
                  {unreadNotifCount > 0 ? unreadNotifCount : visibleAvailableOrders.length}
                </span>
              )}
            </button>
          </div>

          <div className="-mt-6 px-4 sm:px-6 pb-6 space-y-4">
            {/* Online / Offline Toggle Card */}
            <div className="bg-white border border-[#F0DCDC] rounded-2xl p-4 flex items-center justify-between gap-4 shadow-sm">
              <div className="flex items-center gap-3 min-w-0">
                <CheckCircle2
                  className={`w-5 h-5 shrink-0 ${
                    riderProfile.isOnline ? 'text-[#16A34A]' : 'text-[#777777]'
                  }`}
                />
                <div className="min-w-0">
                  <p className="font-display text-base font-bold text-[#171717]">
                    {riderProfile.isOnline ? t('online') : t('offline')}
                  </p>
                  <p className="text-xs text-[#777777] truncate">
                    {riderProfile.isOnline ? t('onlineHint') : t('offlineHint')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={riderProfile.isOnline}
                disabled={togglingOnline}
                onClick={() => void handleToggleOnline()}
                className={`w-14 h-8 rounded-full p-1 transition-colors cursor-pointer flex items-center shrink-0 ${
                  riderProfile.isOnline ? 'bg-[#16A34A] justify-end' : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-white shadow-sm" />
              </button>
            </div>

            {/* 3-Column Real Today KPI Grid */}
            <div className="grid grid-cols-3 gap-3">
              <DashboardMetricCard
                label={t('todaysDeliveries')}
                value={todaysDeliveredOrders.length}
              />
              <DashboardMetricCard
                label={t('todaysEarnings')}
                value={formatCurrency(todaysEarnings)}
              />
              <DashboardMetricCard
                label={t('codCashInHand')}
                value={formatCurrency(riderProfile.codCashInHand ?? 0)}
              />
            </div>

            <PrimaryButton fullWidth onClick={() => setShowQueueFocused(true)}>
              {t('viewAvailableOrders')} ({visibleAvailableOrders.length})
            </PrimaryButton>
          </div>
        </section>
      ) : (
        <div className="flex items-center justify-between gap-3 bg-white border border-[#F0DCDC] rounded-2xl px-4 py-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowQueueFocused(false)}
              aria-label="Back to Rider Dashboard"
              className="w-10 h-10 rounded-xl hover:bg-[#FFF8F8] flex items-center justify-center text-[#171717] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-[#171717]">
              {t('availableOrders')}
            </h2>
          </div>
          <span className="w-7 h-7 rounded-full bg-[#E9232E] text-white text-xs font-bold font-mono-nums flex items-center justify-center">
            {visibleAvailableOrders.length}
          </span>
        </div>
      )}

      {actionError && (
        <div className="bg-[#FFF8F8] border border-[#E9232E]/40 text-[#E9232E] rounded-2xl px-4 py-3 text-xs font-semibold">
          {actionError}
        </div>
      )}
      {actionNotice && (
        <div className="bg-emerald-50 border border-[#16A34A]/40 text-[#16A34A] rounded-2xl px-4 py-3 text-xs font-semibold">
          {actionNotice}
        </div>
      )}

      {/* Active Delivery Card */}
      {activeDelivery && !showQueueFocused && (
        <section className="bg-white border border-[#E9232E]/40 rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
          {/* Status Progress */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0DCDC] pb-4">
            <div>
              <p className="text-xs font-bold text-[#E9232E]">
                {t('activeDelivery')} · {activeDelivery.orderNumber}
              </p>
              <h2 className="mt-1 font-display text-lg sm:text-xl font-extrabold text-[#171717]">
                {activeDelivery.restaurantName} → {activeDelivery.customerName}
              </h2>
            </div>

            <div className="text-right space-y-1">
              <p className="text-base font-extrabold text-[#171717] font-mono-nums">
                {formatCurrency(activeDelivery.total)}
              </p>
              <p
                className={`text-xs font-bold inline-flex items-center gap-1 ${
                  activeDelivery.paymentMethod === 'cod' ? 'text-[#E9232E]' : 'text-[#16A34A]'
                }`}
              >
                <Banknote className="w-3.5 h-3.5" />
                {activeDelivery.paymentMethod === 'cod'
                  ? isBn
                    ? `COD নগদ সংগ্রহ: ${formatCurrency(activeDelivery.total)}`
                    : `Collect COD: ${formatCurrency(activeDelivery.total)}`
                  : isBn
                  ? 'ওয়ালেটে পরিশোধিত'
                  : 'Paid via Wallet'}
              </p>
            </div>
          </div>

          {/* 4-Step Delivery Stepper */}
          <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
            <div
              className={`rounded-xl py-2 px-2 border ${
                ['rider_assigned', 'picked_up', 'on_the_way'].includes(activeDelivery.status)
                  ? 'bg-[#FFF8F8] border-[#E9232E] text-[#E9232E]'
                  : 'border-[#F0DCDC] text-[#777777]'
              }`}
            >
              1. {isBn ? 'রাইডার নির্ধারিত' : 'Assigned'}
            </div>
            <div
              className={`rounded-xl py-2 px-2 border ${
                ['picked_up', 'on_the_way'].includes(activeDelivery.status)
                  ? 'bg-[#FFF8F8] border-[#E9232E] text-[#E9232E]'
                  : 'border-[#F0DCDC] text-[#777777]'
              }`}
            >
              2. {isBn ? 'সংগ্রহ সম্পন্ন' : 'Picked Up'}
            </div>
            <div
              className={`rounded-xl py-2 px-2 border ${
                activeDelivery.status === 'on_the_way'
                  ? 'bg-[#FFF8F8] border-[#E9232E] text-[#E9232E]'
                  : 'border-[#F0DCDC] text-[#777777]'
              }`}
            >
              3. {isBn ? 'পথে আছে' : 'On the Way'}
            </div>
          </div>

          {/* Pickup & Dropoff Cards with Navigation + Call */}
          <div className="grid sm:grid-cols-2 gap-3.5">
            <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 space-y-2 text-xs">
              <p className="font-bold text-[#16A34A] flex items-center gap-1.5">
                <MapPin className="w-4 h-4 shrink-0" />
                {isBn ? 'পিকআপ (রেস্টুরেন্ট)' : 'Pickup (Restaurant)'}
              </p>
              <p className="font-bold text-[#171717] text-sm">{activeDelivery.restaurantName}</p>
              <p className="text-[#777777]">{activeDelivery.restaurantAddress}</p>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${activeDelivery.restaurantLat},${activeDelivery.restaurantLng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-bold text-[#E9232E] hover:underline pt-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {isBn ? 'রেস্টুরেন্টের দিকনির্দেশনা' : 'Navigate to Restaurant'}
              </a>
            </div>

            <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 space-y-2 text-xs">
              <p className="font-bold text-[#E9232E] flex items-center gap-1.5">
                <Navigation className="w-4 h-4 shrink-0" />
                {isBn ? 'ড্রপ-অফ (কাস্টমার)' : 'Dropoff (Customer)'}
              </p>
              <p className="font-bold text-[#171717] text-sm">{activeDelivery.customerName}</p>
              <p className="text-[#777777]">
                {activeDelivery.areaName ? `${activeDelivery.areaName} · ` : ''}
                {activeDelivery.deliveryAddress}
              </p>
              {activeDelivery.deliveryNotes && (
                <p className="text-[#FF8A24] font-semibold">
                  {isBn ? 'নোট:' : 'Note:'} {activeDelivery.deliveryNotes}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {activeDelivery.customerPhone && (
                  <a
                    href={`tel:${activeDelivery.customerPhone}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#16A34A] text-white text-xs font-semibold"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    {t('callCustomer')}
                  </a>
                )}
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${activeDelivery.deliveryLat},${activeDelivery.deliveryLng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold text-[#E9232E] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {t('openGoogleMapsNav')}
                </a>
              </div>
            </div>
          </div>

          {/* Order Items Checklist for Pickup Verification */}
          <div className="bg-white border border-[#F0DCDC] rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-[#171717]">
              <span>
                {isBn
                  ? `খাবারের তালিকা (${activeDelivery.items.length} আইটেম)`
                  : `Order Items Checklist (${activeDelivery.items.length})`}
              </span>
              <span className="font-mono-nums text-[#777777]">
                {activeDistanceKm} km · ~{estimateRideMinutes(activeDistanceKm)} min
              </span>
            </div>
            <div className="divide-y divide-[#F0DCDC] text-xs">
              {activeDelivery.items.map((item, idx) => (
                <div key={`${item.menuItemId}_${idx}`} className="py-1.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-bold text-[#171717]">
                      {item.quantity}x {item.name}
                    </span>
                    {(item.variantName || item.spiceLevel || (item.addonNames && item.addonNames.length > 0)) && (
                      <p className="text-[11px] text-[#777777] truncate">
                        {[
                          item.variantName,
                          item.spiceLevel,
                          ...(item.addonNames || []),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                  <span className="font-mono-nums font-semibold text-[#171717] shrink-0">
                    {formatCurrency(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <LiveTrackingMap
            restaurant={{
              lat: activeDelivery.restaurantLat,
              lng: activeDelivery.restaurantLng,
              name: activeDelivery.restaurantName,
            }}
            dropoff={{
              lat: activeDelivery.deliveryLat,
              lng: activeDelivery.deliveryLng,
              address: activeDelivery.deliveryAddress,
            }}
            riderLocation={
              liveTracking
                ? {
                    lat: liveTracking.lat,
                    lng: liveTracking.lng,
                    etaMinutes: liveTracking.etaMinutes,
                  }
                : null
            }
          />

          {/* Handover PIN Input when On the Way */}
          {activeDelivery.status === 'on_the_way' && activeDelivery.deliveryPin && (
            <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 space-y-2">
              <label className="text-xs font-bold text-[#171717] flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-[#E9232E]" />
                {t('deliveryPinPrompt')}
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={8}
                value={handoverPinInput}
                onChange={(e) => setHandoverPinInput(e.target.value)}
                placeholder={isBn ? 'কাস্টমারের ৪ সংখ্যার পিন লিখুন' : 'Enter 4-digit PIN from customer'}
                className="w-full sm:max-w-xs min-h-[44px] px-3.5 bg-white border border-[#F0DCDC] rounded-xl text-sm font-mono-nums font-bold text-[#171717]"
              />
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F0DCDC]">
            <div className="flex flex-wrap items-center gap-2">
              <SecondaryButton onClick={() => void handleNudgeGps()} className="min-h-[44px] text-xs">
                <LocateFixed className="w-4 h-4 text-[#E9232E]" />
                {t('broadcastGps')}
              </SecondaryButton>

              {activeDelivery.status === 'rider_assigned' ? (
                <SecondaryButton
                  disabled={updatingStatus}
                  onClick={() => setConfirmReleaseOpen(true)}
                  className="min-h-[44px] text-xs text-[#E9232E]"
                >
                  <RotateCcw className="w-4 h-4" />
                  {t('releaseOrder')}
                </SecondaryButton>
              ) : (
                <SecondaryButton
                  disabled={updatingStatus}
                  onClick={() => setFailModalOpen(true)}
                  className="min-h-[44px] text-xs text-[#E9232E]"
                >
                  <AlertTriangle className="w-4 h-4" />
                  {t('reportFailed')}
                </SecondaryButton>
              )}
            </div>

            <PrimaryButton
              disabled={updatingStatus}
              onClick={() => void handleAdvanceDelivery(activeDelivery)}
              className="min-h-[44px] flex-1 sm:flex-none"
            >
              <CheckCircle2 className="w-4 h-4" />
              {updatingStatus
                ? isBn
                  ? 'আপডেট হচ্ছে...'
                  : 'Updating...'
                : activeDelivery.status === 'rider_assigned'
                ? t('confirmPickup')
                : activeDelivery.status === 'picked_up'
                ? t('startDelivery')
                : t('markDelivered')}
            </PrimaryButton>
          </div>
        </section>
      )}

      {/* Available Orders Queue */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#171717]">
              {t('availableOrders')}
            </h2>
            <p className="text-xs text-[#777777]">
              {isBn
                ? 'আলমডাঙ্গায় পিকআপের জন্য প্রস্তুত অর্ডারসমূহ'
                : 'Orders ready for pickup in Alamdanga Upazila'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {riderProfile.zoneId && (
              <div className="inline-flex p-1 bg-white border border-[#F0DCDC] rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => setZoneOnlyFilter(false)}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    !zoneOnlyFilter ? 'bg-[#E9232E] text-white' : 'text-[#777777]'
                  }`}
                >
                  {isBn ? 'সব এলাকা' : 'All Alamdanga'}
                </button>
                <button
                  type="button"
                  onClick={() => setZoneOnlyFilter(true)}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    zoneOnlyFilter ? 'bg-[#E9232E] text-white' : 'text-[#777777]'
                  }`}
                >
                  {isBn ? 'আমার জোন' : 'My Zone'}
                </button>
              </div>
            )}
            <span className="w-7 h-7 rounded-full bg-[#E9232E] text-white text-xs font-bold font-mono-nums flex items-center justify-center">
              {visibleAvailableOrders.length}
            </span>
          </div>
        </div>

        {!riderProfile.isOnline ? (
          <EmptyStateCard
            icon={<Compass className="w-6 h-6" />}
            title={t('youAreOffline')}
            description={t('youAreOfflineDesc')}
          />
        ) : visibleAvailableOrders.length === 0 ? (
          <EmptyStateCard
            icon={<PackageCheck className="w-6 h-6" />}
            title={t('noOrdersWaiting')}
            description={t('noOrdersWaitingDesc')}
          />
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {visibleAvailableOrders.map((order) => {
              const estPayout = calculateRiderOrderPayout(order);
              const distKm = calculateHaversineKm(
                order.restaurantLat,
                order.restaurantLng,
                order.deliveryLat,
                order.deliveryLng
              );
              const estMin = estimateRideMinutes(distKm);
              const leadItem = order.items[0]?.name || order.restaurantName;

              return (
                <div
                  key={order.id}
                  className="bg-white border border-[#F0DCDC] rounded-3xl p-4 sm:p-5 space-y-4 shadow-sm"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-14 h-14 rounded-2xl bg-[#FFF8F8] border border-[#F0DCDC] flex items-center justify-center text-[#E9232E] shrink-0">
                      <UtensilsCrossed className="w-6 h-6" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-base font-bold text-[#171717] truncate">
                          {leadItem}
                        </h3>
                        <span className="text-xs font-mono-nums font-bold text-[#777777] shrink-0">
                          {order.orderNumber}
                        </span>
                      </div>
                      <p className="font-mono-nums text-base font-extrabold text-[#16A34A] mt-0.5">
                        {isBn ? 'আয়: ' : 'Payout: '}
                        {formatCurrency(estPayout)}
                      </p>
                      <p className="text-xs text-[#777777] inline-flex items-center gap-1.5 mt-0.5">
                        <Clock className="w-3.5 h-3.5 text-[#FF8A24]" />
                        <span>
                          {distKm} km · ~{estMin} {isBn ? 'মিনিট' : 'min'}
                        </span>
                        <span>·</span>
                        <span className="font-semibold text-[#171717]">
                          {order.paymentMethod === 'cod'
                            ? `COD ${formatCurrency(order.total)}`
                            : isBn
                            ? 'ওয়ালেট পেইড'
                            : 'Wallet Paid'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-[#171717] bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-3">
                    <p className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[#16A34A] mt-0.5 shrink-0" />
                      <span>
                        <strong>{isBn ? 'পিকআপ:' : 'Pickup:'}</strong> {order.restaurantName} (
                        {order.restaurantAddress})
                      </span>
                    </p>
                    <p className="flex items-start gap-2">
                      <Navigation className="w-3.5 h-3.5 text-[#E9232E] mt-0.5 shrink-0" />
                      <span>
                        <strong>{isBn ? 'ড্রপ:' : 'Drop:'}</strong>{' '}
                        {order.areaName ? `${order.areaName} · ` : ''}
                        {order.deliveryAddress}
                      </span>
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <PrimaryButton
                      disabled={Boolean(activeDelivery) || acceptingId === order.id}
                      onClick={() => void handleAcceptOrder(order)}
                      className="min-h-[44px] text-xs sm:text-sm"
                    >
                      {activeDelivery
                        ? isBn
                          ? 'চলমান অর্ডার আছে'
                          : 'Busy'
                        : acceptingId === order.id
                        ? isBn
                          ? 'গ্রহণ হচ্ছে...'
                          : 'Accepting...'
                        : t('acceptOrder')}
                    </PrimaryButton>
                    <SecondaryButton
                      disabled={acceptingId === order.id}
                      onClick={() => setRejectedIds((prev) => [...prev, order.id])}
                      className="min-h-[44px] text-xs sm:text-sm text-[#E9232E]"
                    >
                      {t('skipOrder')}
                    </SecondaryButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Release Unpicked Order Confirmation */}
      <ConfirmationDialog
        open={confirmReleaseOpen}
        busy={updatingStatus}
        title={isBn ? 'অর্ডার কিউতে ফেরত দেবেন?' : 'Release Order Back to Queue?'}
        message={
          isBn
            ? 'খাবার পিকআপ করার আগে আপনি অর্ডারটি ছেড়ে দিলে আলমডাঙ্গার অন্য রাইডার এটি গ্রহণ করতে পারবেন।'
            : 'Since you have not picked up the food yet, releasing it allows another Alamdanga rider to take it.'
        }
        confirmLabel={t('releaseOrder')}
        cancelLabel={isBn ? 'না, রাখুন' : 'Keep Order'}
        onConfirm={() => {
          if (activeDelivery) void handleReleaseOrder(activeDelivery);
        }}
        onCancel={() => setConfirmReleaseOpen(false)}
      />

      {/* Delivery Failure Report Modal */}
      {failModalOpen && activeDelivery && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#F0DCDC] rounded-3xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#171717]">
                {t('reportFailed')}
              </h3>
              <button
                type="button"
                onClick={() => setFailModalOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-[#FFF8F8] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#777777]">
              {isBn
                ? `অর্ডার ${activeDelivery.orderNumber} কেন ডেলিভারি করা যায়নি তা নির্বাচন করুন:`
                : `Select why order ${activeDelivery.orderNumber} could not be delivered:`}
            </p>
            <select
              value={failReasonPreset}
              onChange={(e) => setFailReasonPreset(e.target.value)}
              className="w-full min-h-[44px] px-3 border border-[#F0DCDC] rounded-xl text-sm bg-white text-[#171717]"
            >
              <option value="Customer unreachable on phone">
                {isBn ? 'কাস্টমার ফোনে সাড়া দিচ্ছেন না' : 'Customer unreachable on phone'}
              </option>
              <option value="Incomplete or wrong delivery address">
                {isBn ? 'ঠিকানা ভুল বা অসম্পূর্ণ' : 'Incomplete or wrong delivery address'}
              </option>
              <option value="Customer refused order at doorstep">
                {isBn ? 'কাস্টমার অর্ডার নিতে অস্বীকৃতি জানিয়েছেন' : 'Customer refused order at doorstep'}
              </option>
              <option value="Other">{isBn ? 'অন্যান্য কারণ' : 'Other'}</option>
            </select>

            {failReasonPreset === 'Other' && (
              <textarea
                rows={3}
                maxLength={250}
                value={failReasonCustom}
                onChange={(e) => setFailReasonCustom(e.target.value)}
                placeholder={isBn ? 'বিস্তারিত কারণ লিখুন...' : 'Describe the delivery issue...'}
                className="w-full p-3 border border-[#F0DCDC] rounded-xl text-sm text-[#171717]"
              />
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <SecondaryButton onClick={() => setFailModalOpen(false)} disabled={updatingStatus}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </SecondaryButton>
              <PrimaryButton
                loading={updatingStatus}
                onClick={() => void handleReportFailed(activeDelivery)}
                className="min-h-[44px]"
              >
                {isBn ? 'রিপোর্ট জমা দিন' : 'Submit Failure Report'}
              </PrimaryButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
