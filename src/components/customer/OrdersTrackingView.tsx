import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Headphones,
  KeyRound,
  Package,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Star,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { clampString, formatCurrency, formatDhakaDateTime, formatDhakaTime } from '../../lib/validation';
import {
  Order,
  OrderLiveTracking,
  OrderStatus,
  RefundRequest,
  Review,
} from '../../types/domain';
import { LiveTrackingMap } from '../maps/LiveTrackingMap';
import { ConfirmationDialog, EmptyStateCard, PrimaryButton, SecondaryButton } from '../ui/DesignSystem';

interface OrdersTrackingViewProps {
  orders: Order[];
  refundRequests: RefundRequest[];
  selectedOrderId: string | null;
  onSelectOrder: (orderId: string) => void;
  onContactSupport: () => void;
  onReorder: (order: Order) => void;
}

const ORDER_TIMELINE: { key: OrderStatus; label: string }[] = [
  { key: 'placed', label: 'Order Placed' },
  { key: 'confirmed', label: 'Order Confirmed' },
  { key: 'preparing', label: 'Preparing Food' },
  { key: 'ready_for_pickup', label: 'Waiting for Rider' },
  { key: 'rider_assigned', label: 'Rider Assigned' },
  { key: 'picked_up', label: 'Order Picked Up' },
  { key: 'on_the_way', label: 'On the Way' },
  { key: 'delivered', label: 'Delivered' },
];

const CANCELLATION_REASONS = [
  'Ordered by mistake',
  'Need to change delivery address or items',
  'Kitchen preparation taking too long',
  'Found another option',
];

export function OrdersTrackingView({
  orders,
  refundRequests,
  selectedOrderId,
  onSelectOrder,
  onContactSupport,
  onReorder,
}: OrdersTrackingViewProps) {
  const { user, userProfile } = useAuth();
  const { t } = useI18n();

  const [historyFilter, setHistoryFilter] = useState<'all' | 'active' | 'delivered' | 'cancelled'>('all');

  const activeOrder =
    orders.find((o) => o.id === selectedOrderId) ||
    orders.find(
      (o) => !['delivered', 'cancelled', 'delivery_failed', 'rejected'].includes(o.status)
    ) ||
    orders[0] ||
    null;

  const [liveTracking, setLiveTracking] = useState<OrderLiveTracking | null>(null);
  const [existingReview, setExistingReview] = useState<Review | null>(null);

  // Cancel modal state
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState(CANCELLATION_REASONS[0]);
  const [cancelling, setCancelling] = useState(false);

  // Review state
  const [rating, setRating] = useState(5);
  const [foodRating, setFoodRating] = useState(5);
  const [deliveryRating, setDeliveryRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState('');

  // Refund modal state
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);

  useEffect(() => {
    if (
      !activeOrder ||
      ['delivered', 'cancelled', 'delivery_failed', 'rejected'].includes(activeOrder.status)
    ) {
      setLiveTracking(null);
      return;
    }

    const trackingPath = `orders/${activeOrder.id}/tracking/live`;
    const unsub = onSnapshot(
      doc(db, 'orders', activeOrder.id, 'tracking', 'live'),
      (snap) => {
        setLiveTracking(snap.exists() ? (snap.data() as OrderLiveTracking) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, trackingPath)
    );
    return unsub;
  }, [activeOrder?.id, activeOrder?.status]);

  useEffect(() => {
    if (!activeOrder || activeOrder.status !== 'delivered') {
      setExistingReview(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'reviews', activeOrder.id),
      (snap) => {
        setExistingReview(snap.exists() ? ({ ...(snap.data() as Omit<Review, 'id'>), id: snap.id }) : null);
      },
      () => {
        setExistingReview(null);
      }
    );
    return unsub;
  }, [activeOrder?.id, activeOrder?.status]);

  const handleConfirmCancellation = async () => {
    if (!activeOrder) return;
    setCancelling(true);
    try {
      const nextStatus: OrderStatus =
        activeOrder.status === 'placed' ? 'cancelled' : 'cancellation_requested';
      await updateDoc(doc(db, 'orders', activeOrder.id), {
        status: nextStatus,
        cancellationReason: clampString(cancelReason, 300),
        updatedAt: serverTimestamp(),
      });
      setCancelModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${activeOrder.id}`);
    } finally {
      setCancelling(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeOrder || activeOrder.status !== 'delivered') return;
    setSubmittingReview(true);
    setReviewSuccess('');
    try {
      await setDoc(doc(db, 'reviews', activeOrder.id), {
        orderId: activeOrder.id,
        restaurantId: activeOrder.restaurantId,
        customerId: user.uid,
        customerName: clampString(userProfile?.displayName || activeOrder.customerName || 'Customer', 120),
        rating,
        foodRating,
        deliveryRating,
        comment: clampString(reviewComment, 500),
        createdAt: serverTimestamp(),
      });
      setReviewSuccess('Thank you! Your verified review is now published.');
      setReviewComment('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `reviews/${activeOrder.id}`);
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeOrder || refundReason.trim().length < 4) return;
    setSubmittingRefund(true);
    try {
      await addDoc(collection(db, 'refund_requests'), {
        orderId: activeOrder.id,
        orderNumber: activeOrder.orderNumber,
        customerId: user.uid,
        amount: activeOrder.total,
        reason: clampString(refundReason, 400),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRefundOpen(false);
      setRefundReason('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'refund_requests');
    } finally {
      setSubmittingRefund(false);
    }
  };

  if (orders.length === 0) {
    return (
      <EmptyStateCard
        icon={<Package className="w-6 h-6" />}
        title="No orders yet"
        description="Your live order tracker, delivery handover PIN, rider card, and receipts will appear here."
      />
    );
  }

  const filteredOrders = orders.filter((o) => {
    if (historyFilter === 'active') {
      return !['delivered', 'cancelled', 'delivery_failed', 'rejected'].includes(o.status);
    }
    if (historyFilter === 'delivered') return o.status === 'delivered';
    if (historyFilter === 'cancelled') {
      return ['cancelled', 'cancellation_requested', 'delivery_failed', 'rejected'].includes(o.status);
    }
    return true;
  });

  const currentStepIndex = activeOrder
    ? ORDER_TIMELINE.findIndex((s) => s.key === activeOrder.status)
    : -1;

  const orderRefund = activeOrder
    ? refundRequests.find((r) => r.orderId === activeOrder.id)
    : null;

  const canDirectCancel = activeOrder?.status === 'placed';
  const canRequestCancel =
    activeOrder?.status === 'confirmed' || activeOrder?.status === 'preparing';

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Left: Selected Order Tracking */}
      {activeOrder && (
        <div className="lg:col-span-7 bg-white border border-[#F0DCDC] rounded-3xl overflow-hidden shadow-sm">
          <div className="bg-gradient-to-r from-[#E9232E] to-[#D71920] text-white px-5 py-4 text-center relative">
            <p className="font-display text-base font-bold">Order Tracking (Asia/Dhaka)</p>
            <p className="font-mono-nums text-sm font-bold text-white/95">
              #{activeOrder.orderNumber.replace(/^PF-?/, 'PF')} · {formatDhakaDateTime(activeOrder.createdAt)}
            </p>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {/* Handover PIN on active orders */}
            {activeOrder.deliveryPin &&
              !['delivered', 'cancelled', 'delivery_failed', 'rejected'].includes(
                activeOrder.status
              ) && (
                <div className="bg-[#FFF8F8] border border-[#FF8A24]/50 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-[#FF8A24] text-white flex items-center justify-center shrink-0">
                      <KeyRound className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#171717]">Doorstep Handover PIN</p>
                      <p className="text-[11px] text-[#777777]">
                        Share with rider at delivery (Spark free-tier verification code)
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-nums text-xl font-extrabold text-[#E9232E] tracking-widest">
                    {activeOrder.deliveryPin}
                  </span>
                </div>
              )}

            {/* Status / Timeline */}
            {['cancelled', 'cancellation_requested', 'delivery_failed', 'rejected'].includes(
              activeOrder.status
            ) ? (
              <div className="bg-[#FFF8F8] border border-[#E9232E]/30 rounded-2xl p-4 space-y-1.5 text-sm font-semibold text-[#E9232E]">
                <div className="flex items-center gap-2.5">
                  <XCircle className="w-5 h-5 shrink-0" />
                  <span className="capitalize">{activeOrder.status.replace(/_/g, ' ')}</span>
                </div>
                {activeOrder.cancellationReason && (
                  <p className="text-xs font-normal text-[#777777]">
                    Reason: {activeOrder.cancellationReason}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-0">
                {ORDER_TIMELINE.map((step, idx) => {
                  const isCompleted =
                    activeOrder.status === 'delivered'
                      ? idx <= currentStepIndex
                      : idx < currentStepIndex;
                  const isActive = activeOrder.status !== 'delivered' && idx === currentStepIndex;
                  const isLast = idx === ORDER_TIMELINE.length - 1;
                  const timeLabel =
                    idx === 0
                      ? formatDhakaTime(activeOrder.createdAt)
                      : isActive || (activeOrder.status === 'delivered' && isLast)
                      ? formatDhakaTime(activeOrder.updatedAt)
                      : '';

                  return (
                    <div key={step.key} className="flex items-start gap-3.5">
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                            isCompleted
                              ? 'bg-[#16A34A] text-white'
                              : isActive
                              ? 'bg-[#E9232E] text-white shadow-sm'
                              : 'bg-[#F0DCDC]/70 text-[#777777]'
                          }`}
                        >
                          {isCompleted ? (
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          ) : isActive ? (
                            <Plus className="w-3.5 h-3.5 stroke-[3]" />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-white/80" />
                          )}
                        </div>
                        {!isLast && (
                          <div
                            className={`w-0.5 h-6 ${
                              isCompleted ? 'bg-[#16A34A]' : 'bg-[#F0DCDC]'
                            }`}
                          />
                        )}
                      </div>

                      <div className="pb-2.5 flex-1 flex items-center justify-between gap-2">
                        <div>
                          <p
                            className={`text-sm leading-tight ${
                              isActive
                                ? 'font-bold text-[#E9232E]'
                                : isCompleted
                                ? 'font-semibold text-[#171717]'
                                : 'font-medium text-[#777777]'
                            }`}
                          >
                            {step.label}
                          </p>
                          {timeLabel && (
                            <p className="text-[11px] text-[#777777] font-mono-nums mt-0.5">
                              {timeLabel}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Rider Card */}
            <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-[#E9232E]/10 text-[#E9232E] flex items-center justify-center shrink-0">
                  <UserIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[#171717] truncate">
                    {activeOrder.riderName
                      ? `Rider: ${activeOrder.riderName}`
                      : 'Assigning Verified Rider'}
                  </p>
                  <p className="text-xs text-[#777777] inline-flex items-center gap-1 mt-0.5">
                    <Star className="w-3.5 h-3.5 fill-[#FF8A24] text-[#FF8A24]" />
                    <span>
                      {activeOrder.riderName
                        ? 'Alamdanga Fleet Courier'
                        : 'Matching nearest rider in zone'}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeOrder.riderName && (
                  <a
                    href="tel:+8801700000123"
                    aria-label="Call rider"
                    className="w-10 h-10 rounded-full bg-[#16A34A] hover:bg-emerald-700 text-white flex items-center justify-center shadow-xs transition-colors"
                  >
                    <Phone className="w-4 h-4" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={onContactSupport}
                  aria-label="Contact support"
                  className="w-10 h-10 rounded-full bg-[#16A34A] hover:bg-emerald-700 text-white flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                >
                  <Headphones className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Live Map */}
            <LiveTrackingMap
              restaurant={{
                lat: activeOrder.restaurantLat,
                lng: activeOrder.restaurantLng,
                name: activeOrder.restaurantName,
              }}
              dropoff={{
                lat: activeOrder.deliveryLat,
                lng: activeOrder.deliveryLng,
                address: activeOrder.deliveryAddress,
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

            {/* Receipt Breakdown */}
            <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between font-bold text-[#171717]">
                <span>{activeOrder.restaurantName}</span>
                <span className="font-mono-nums text-[#E9232E]">
                  {formatCurrency(activeOrder.total)}
                </span>
              </div>
              {activeOrder.items.map((item, idx) => (
                <div key={`${item.menuItemId}_${idx}`} className="flex justify-between text-[#777777]">
                  <div>
                    <span>
                      {item.quantity} × {item.name}
                    </span>
                    {(item.variantName || item.spiceLevel || (item.addonNames?.length ?? 0) > 0) && (
                      <p className="text-[11px] text-[#777777]/80">
                        {[item.variantName, item.spiceLevel, ...(item.addonNames ?? [])]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                  <span className="font-mono-nums text-[#171717] shrink-0">
                    {formatCurrency(item.price * item.quantity)}
                  </span>
                </div>
              ))}
              <div className="pt-2 border-t border-[#F0DCDC] space-y-1 text-[#777777]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-mono-nums">{formatCurrency(activeOrder.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Delivery ({activeOrder.areaName || 'Alamdanga'})</span>
                  <span className="font-mono-nums">
                    {activeOrder.deliveryFee === 0 ? 'Free' : formatCurrency(activeOrder.deliveryFee)}
                  </span>
                </div>
                {Boolean(activeOrder.discount && activeOrder.discount > 0) && (
                  <div className="flex justify-between text-[#16A34A]">
                    <span>Discount {activeOrder.couponCode ? `(${activeOrder.couponCode})` : ''}</span>
                    <span className="font-mono-nums">-{formatCurrency(activeOrder.discount ?? 0)}</span>
                  </div>
                )}
              </div>
              <div className="pt-2 border-t border-[#F0DCDC] flex items-center justify-between text-[#777777]">
                <span className="truncate pr-2">Dropoff: {activeOrder.deliveryAddress}</span>
                <span className="uppercase font-semibold shrink-0">
                  {activeOrder.paymentMethod} · {activeOrder.paymentStatus}
                </span>
              </div>
            </div>

            {/* Order Action Buttons (Cancel, Reorder, Refund) */}
            <div className="flex flex-wrap gap-2.5">
              {(canDirectCancel || canRequestCancel) && (
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(true)}
                  className="flex-1 min-h-[42px] px-4 rounded-xl border border-[#E9232E]/40 text-[#E9232E] hover:bg-[#FFF8F8] text-xs font-bold cursor-pointer"
                >
                  {canDirectCancel ? t('cancelOrder') : t('requestCancel')}
                </button>
              )}

              {['delivered', 'cancelled', 'delivery_failed', 'rejected'].includes(
                activeOrder.status
              ) && (
                <button
                  type="button"
                  onClick={() => onReorder(activeOrder)}
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#E9232E] hover:bg-[#D71920] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t('reorder')}
                </button>
              )}

              {(activeOrder.paymentStatus === 'paid' ||
                ['cancelled', 'delivery_failed', 'rejected'].includes(activeOrder.status)) &&
                !orderRefund && (
                  <button
                    type="button"
                    onClick={() => setRefundOpen((s) => !s)}
                    className="flex-1 min-h-[42px] px-4 rounded-xl border border-[#F0DCDC] bg-[#FFF8F8] hover:border-[#E9232E] text-[#171717] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#E9232E]" />
                    {t('requestRefund')}
                  </button>
                )}
            </div>

            {/* Refund Request Form or Status */}
            {orderRefund && (
              <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-3.5 text-xs space-y-1">
                <p className="font-bold text-[#171717]">
                  Refund Request Status:{' '}
                  <span className="capitalize text-[#E9232E]">{orderRefund.status}</span>
                </p>
                <p className="text-[#777777]">
                  Amount: {formatCurrency(orderRefund.amount)} · Reason: {orderRefund.reason}
                </p>
              </div>
            )}

            {refundOpen && !orderRefund && (
              <form
                onSubmit={(e) => void handleSubmitRefund(e)}
                className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 space-y-3"
              >
                <p className="font-display text-sm font-bold text-[#171717]">
                  Submit Refund Request ({formatCurrency(activeOrder.total)})
                </p>
                <textarea
                  required
                  minLength={4}
                  maxLength={400}
                  rows={2}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Describe why a refund is needed (missing item, cancelled paid order, etc.)..."
                  className="w-full p-3 bg-white border border-[#F0DCDC] rounded-xl text-xs"
                />
                <div className="flex gap-2">
                  <PrimaryButton type="submit" loading={submittingRefund} className="min-h-[40px] text-xs">
                    {submittingRefund ? 'Submitting...' : 'Submit Refund Request'}
                  </PrimaryButton>
                  <SecondaryButton onClick={() => setRefundOpen(false)} className="min-h-[40px] text-xs">
                    Cancel
                  </SecondaryButton>
                </div>
              </form>
            )}

            {/* Verified Order Review Card (Delivered Orders Only) */}
            {activeOrder.status === 'delivered' && (
              <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 space-y-3">
                {existingReview ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#16A34A] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" />
                        Verified Review Submitted
                      </span>
                      <span className="font-mono-nums font-bold text-[#FF8A24]">
                        {existingReview.rating} ★
                      </span>
                    </div>
                    {existingReview.comment && (
                      <p className="text-xs text-[#777777]">{existingReview.comment}</p>
                    )}
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleSubmitReview(e)} className="space-y-3">
                    <p className="font-display text-sm font-bold text-[#171717]">
                      {t('leaveReview')} for {activeOrder.restaurantName}
                    </p>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="text-[#777777] block mb-1">Overall</span>
                        <select
                          value={rating}
                          onChange={(e) => setRating(Number(e.target.value))}
                          className="w-full min-h-[36px] px-2 bg-white border border-[#F0DCDC] rounded-lg font-bold"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} ★
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <span className="text-[#777777] block mb-1">Food Quality</span>
                        <select
                          value={foodRating}
                          onChange={(e) => setFoodRating(Number(e.target.value))}
                          className="w-full min-h-[36px] px-2 bg-white border border-[#F0DCDC] rounded-lg font-bold"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} ★
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <span className="text-[#777777] block mb-1">Delivery</span>
                        <select
                          value={deliveryRating}
                          onChange={(e) => setDeliveryRating(Number(e.target.value))}
                          className="w-full min-h-[36px] px-2 bg-white border border-[#F0DCDC] rounded-lg font-bold"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} ★
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share your honest food & delivery experience..."
                      className="w-full p-3 bg-white border border-[#F0DCDC] rounded-xl text-xs"
                    />
                    {reviewSuccess && (
                      <p className="text-xs font-semibold text-[#16A34A]">{reviewSuccess}</p>
                    )}
                    <PrimaryButton type="submit" loading={submittingReview} className="min-h-[40px] text-xs">
                      {submittingReview ? 'Submitting...' : 'Submit Verified Review'}
                    </PrimaryButton>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Right: Filterable Order History */}
      <div className="lg:col-span-5 bg-white border border-[#F0DCDC] rounded-3xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-[#F0DCDC] space-y-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#171717]">Order History</h3>
            <p className="text-xs text-[#777777] mt-0.5">
              Select an order to track live or reorder
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['all', 'active', 'delivered', 'cancelled'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setHistoryFilter(f)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                  historyFilter === f
                    ? 'bg-[#E9232E] text-white'
                    : 'bg-[#FFF8F8] text-[#777777] border border-[#F0DCDC]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#F0DCDC] max-h-[600px] overflow-y-auto">
          {filteredOrders.map((order) => {
            const selected = order.id === activeOrder?.id;
            return (
              <button
                key={order.id}
                type="button"
                onClick={() => onSelectOrder(order.id)}
                className={`w-full text-left px-5 py-4 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  selected ? 'bg-[#FFF8F8]' : 'hover:bg-[#FFF8F8]/50'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs text-[#777777]">
                    <span className="font-mono-nums font-bold text-[#171717]">
                      {order.orderNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`capitalize font-semibold ${
                        order.status === 'delivered'
                          ? 'text-[#16A34A]'
                          : ['cancelled', 'delivery_failed', 'rejected'].includes(order.status)
                          ? 'text-[#777777]'
                          : 'text-[#E9232E]'
                      }`}
                    >
                      {order.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="font-display text-sm font-bold text-[#171717] truncate">
                    {order.restaurantName}
                  </p>
                  <p className="text-xs text-[#777777] truncate">{order.deliveryAddress}</p>
                </div>

                <div className="text-right shrink-0 space-y-1">
                  <p className="text-sm font-extrabold text-[#171717] font-mono-nums">
                    {formatCurrency(order.total)}
                  </p>
                  <div className="inline-flex items-center gap-1 text-[11px] text-[#777777]">
                    {order.status === 'delivered' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-[#E9232E]" />
                    )}
                    <span>
                      {order.items.length} item{order.items.length > 1 ? 's' : ''}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Cancellation Reason Modal */}
      {cancelModalOpen && activeOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#F0DCDC] rounded-3xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-2.5 text-[#E9232E]">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-display text-lg font-bold text-[#171717]">
                {canDirectCancel ? 'Cancel Order' : 'Request Order Cancellation'}
              </h3>
            </div>
            <p className="text-xs text-[#777777] leading-relaxed">
              {canDirectCancel
                ? 'Since the kitchen has not accepted this order yet, it will be cancelled immediately.'
                : 'Kitchen preparation may have started. Your request will be sent to the kitchen/admin for policy review.'}
            </p>
            <div className="space-y-2">
              {CANCELLATION_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setCancelReason(r)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    cancelReason === r
                      ? 'bg-[#FFF8F8] border-[#E9232E] text-[#171717]'
                      : 'bg-white border-[#F0DCDC] text-[#777777]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <SecondaryButton onClick={() => setCancelModalOpen(false)}>Back</SecondaryButton>
              <PrimaryButton loading={cancelling} onClick={() => void handleConfirmCancellation()}>
                {cancelling ? 'Processing...' : 'Confirm'}
              </PrimaryButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
