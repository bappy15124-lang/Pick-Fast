import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  Banknote,
  CheckCircle2,
  Clock,
  Send,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  calculateRiderOrderPayout,
  clampString,
  extractDate,
  formatCurrency,
  formatDhakaDateTime,
  generateSafeId,
  isSameDhakaDay,
  isWithinDhakaDays,
  roundCurrency,
} from '../../lib/validation';
import { Order, PayoutChannel, RiderPayoutRequest, WalletTransaction } from '../../types/domain';
import { DashboardMetricCard, PrimaryButton } from '../ui/DesignSystem';

interface RiderEarningsViewProps {
  myOrders: Order[];
}

const CHANNEL_LABELS: Record<PayoutChannel, { en: string; bn: string }> = {
  bkash: { en: 'bKash', bn: 'বিকাশ (bKash)' },
  nagad: { en: 'Nagad', bn: 'নগদ (Nagad)' },
  rocket: { en: 'Rocket', bn: 'রকেট (Rocket)' },
  bank: { en: 'Bank Transfer', bn: 'ব্যাংক ট্রান্সফার' },
  office_cash: { en: 'Alamdanga Hub Cash', bn: 'আলমডাঙ্গা অফিস ক্যাশ' },
};

export function RiderEarningsView({ myOrders }: RiderEarningsViewProps) {
  const { user, riderProfile } = useAuth();
  const { language, t } = useI18n();
  const isBn = language === 'bn';

  const [earningsTx, setEarningsTx] = useState<WalletTransaction[]>([]);
  const [payoutRequests, setPayoutRequests] = useState<RiderPayoutRequest[]>([]);

  const [requestType, setRequestType] = useState<'withdrawal' | 'cod_settlement'>('withdrawal');
  const [channel, setChannel] = useState<PayoutChannel>(
    riderProfile?.payoutMethod ?? 'bkash'
  );
  const [accountNumber, setAccountNumber] = useState(
    riderProfile?.payoutAccount ?? riderProfile?.phone ?? ''
  );
  const [amountInput, setAmountInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (riderProfile?.payoutMethod) {
      setChannel(riderProfile.payoutMethod);
    }
    if (riderProfile?.payoutAccount || riderProfile?.phone) {
      setAccountNumber((prev) =>
        prev.trim() ? prev : (riderProfile.payoutAccount || riderProfile.phone || '')
      );
    }
  }, [riderProfile?.payoutMethod, riderProfile?.payoutAccount, riderProfile?.phone]);

  useEffect(() => {
    if (!uid) return;

    const txQuery = query(
      collection(db, 'wallet_transactions'),
      where('userId', '==', uid),
      limit(50)
    );
    const unsubTx = onSnapshot(
      txQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<WalletTransaction, 'id'>), id: d.id }))
          .filter((item) => item.type === 'rider_earning')
          .sort((a, b) => {
            const ta = extractDate(a.createdAt)?.getTime() ?? 0;
            const tb = extractDate(b.createdAt)?.getTime() ?? 0;
            return tb - ta;
          });
        setEarningsTx(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'wallet_transactions')
    );

    const reqQuery = query(
      collection(db, 'rider_payout_requests'),
      where('riderId', '==', uid),
      limit(30)
    );
    const unsubReq = onSnapshot(
      reqQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<RiderPayoutRequest, 'id'>), id: d.id }))
          .sort((a, b) => {
            const ta = extractDate(a.createdAt)?.getTime() ?? 0;
            const tb = extractDate(b.createdAt)?.getTime() ?? 0;
            return tb - ta;
          });
        setPayoutRequests(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'rider_payout_requests')
    );

    return () => {
      unsubTx();
      unsubReq();
    };
  }, [uid]);

  const completedOrders = useMemo(
    () => myOrders.filter((o) => o.status === 'delivered'),
    [myOrders]
  );

  const metrics = useMemo(() => {
    const todayOrders = completedOrders.filter((o) => isSameDhakaDay(o.updatedAt));
    const weekOrders = completedOrders.filter((o) => isWithinDhakaDays(o.updatedAt, 7));
    const monthOrders = completedOrders.filter((o) => isWithinDhakaDays(o.updatedAt, 30));

    const sumOrderPayout = (list: Order[]) =>
      roundCurrency(list.reduce((sum, o) => sum + calculateRiderOrderPayout(o), 0));

    const todayFromOrders = sumOrderPayout(todayOrders);
    const weekFromOrders = sumOrderPayout(weekOrders);
    const monthFromOrders = sumOrderPayout(monthOrders);

    const todayFromTx = roundCurrency(
      earningsTx
        .filter((tx) => isSameDhakaDay(tx.createdAt))
        .reduce((sum, tx) => sum + tx.amount, 0)
    );
    const weekFromTx = roundCurrency(
      earningsTx
        .filter((tx) => isWithinDhakaDays(tx.createdAt, 7))
        .reduce((sum, tx) => sum + tx.amount, 0)
    );
    const monthFromTx = roundCurrency(
      earningsTx
        .filter((tx) => isWithinDhakaDays(tx.createdAt, 30))
        .reduce((sum, tx) => sum + tx.amount, 0)
    );

    return {
      todayEarnings: Math.max(todayFromOrders, todayFromTx),
      weekEarnings: Math.max(weekFromOrders, weekFromTx),
      monthEarnings: Math.max(monthFromOrders, monthFromTx),
      todayCount: todayOrders.length,
    };
  }, [completedOrders, earningsTx]);

  const totalDeliveries = riderProfile?.totalDeliveries ?? completedOrders.length;
  const totalEarnings = riderProfile?.totalEarnings ?? 0;
  const codCashInHand = riderProfile?.codCashInHand ?? 0;
  const settledAmount = riderProfile?.settledAmount ?? 0;
  const availableWithdrawalBalance = Math.max(0, roundCurrency(totalEarnings - settledAmount));

  const pendingWithdrawals = useMemo(
    () =>
      payoutRequests.filter((r) => r.status === 'pending' && r.requestType === 'withdrawal').length,
    [payoutRequests]
  );

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !riderProfile) return;

    setFormError('');
    setFormSuccess('');

    const parsedAmount = roundCurrency(Number(amountInput));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 100000) {
      setFormError(
        isBn
          ? 'অনুগ্রহ করে ১ থেকে ১,০০,০০০ টাকার মধ্যে একটি সঠিক পরিমাণ লিখুন।'
          : 'Enter a valid amount between ৳ 1 and ৳ 100,000.'
      );
      return;
    }

    if (requestType === 'cod_settlement' && codCashInHand > 0 && parsedAmount > codCashInHand) {
      setFormError(
        isBn
          ? `আপনার হাতে থাকা COD নগদ (${formatCurrency(codCashInHand)}) এর চেয়ে বেশি জমা দেওয়া যাবে না।`
          : `Amount cannot exceed COD Cash in Hand (${formatCurrency(codCashInHand)}).`
      );
      return;
    }

    if (
      requestType === 'withdrawal' &&
      availableWithdrawalBalance > 0 &&
      parsedAmount > availableWithdrawalBalance
    ) {
      setFormError(
        isBn
          ? `উত্তোলনযোগ্য ব্যালেন্স (${formatCurrency(availableWithdrawalBalance)}) এর চেয়ে বেশি অনুরোধ করা যাবে না।`
          : `Amount cannot exceed available balance (${formatCurrency(availableWithdrawalBalance)}).`
      );
      return;
    }

    const cleanAccount = clampString(accountNumber, 80);
    if (cleanAccount.length < 3) {
      setFormError(
        isBn
          ? 'সঠিক অ্যাকাউন্ট নম্বর বা অফিস রেফারেন্স লিখুন।'
          : 'Please enter a valid account number or Alamdanga hub reference.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const requestId = generateSafeId('pay');
      const cleanNotes = clampString(notesInput, 300);

      await setDoc(doc(db, 'rider_payout_requests', requestId), {
        riderId: uid,
        riderName: clampString(riderProfile.fullName, 120),
        requestType,
        amount: parsedAmount,
        channel,
        accountNumber: cleanAccount,
        ...(cleanNotes ? { notes: cleanNotes } : {}),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setAmountInput('');
      setNotesInput('');
      setFormSuccess(
        isBn
          ? 'অনুরোধটি সফলভাবে জমা হয়েছে। অ্যাডমিন যাচাই করে শীঘ্রই নিষ্পত্তি করবেন।'
          : 'Request submitted to PICE FAST Finance. Admin will process it shortly.'
      );
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : isBn
          ? 'অনুরোধ জমা দেওয়া যায়নি।'
          : 'Could not submit request.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusPill = (status: RiderPayoutRequest['status']) => {
    if (status === 'paid' || status === 'approved') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#16A34A]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {isBn ? (status === 'paid' ? 'পরিশোধিত' : 'অনুমোদিত') : status === 'paid' ? 'Paid' : 'Approved'}
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E9232E]">
          <XCircle className="w-3.5 h-3.5" />
          {isBn ? 'বাতিল' : 'Rejected'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FF8A24]">
        <Clock className="w-3.5 h-3.5" />
        {isBn ? 'অপেক্ষমান' : 'Pending'}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-extrabold text-[#171717]">
            {t('riderEarnings')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777]">
            {isBn
              ? 'এশিয়া/ঢাকা সময় অনুযায়ী দৈনিক, সাপ্তাহিক ও মাসিক আয় এবং COD জমার হিসাব'
              : 'Asia/Dhaka daily, weekly, monthly payouts and COD cash reconciliation'}
          </p>
        </div>

        <div className="bg-white border border-[#F0DCDC] rounded-2xl px-4 py-2.5 flex items-center gap-4 text-xs shadow-sm">
          <div>
            <span className="text-[#777777] block">
              {isBn ? 'উত্তোলনযোগ্য ব্যালেন্স' : 'Available Balance'}
            </span>
            <span className="font-mono-nums font-extrabold text-sm text-[#16A34A]">
              {formatCurrency(availableWithdrawalBalance)}
            </span>
          </div>
          <div className="h-6 w-px bg-[#F0DCDC]" />
          <div>
            <span className="text-[#777777] block">{t('codCashInHand')}</span>
            <span className="font-mono-nums font-extrabold text-sm text-[#E9232E]">
              {formatCurrency(codCashInHand)}
            </span>
          </div>
        </div>
      </div>

      {/* Summary KPI Grid (Asia/Dhaka Real Calculations) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <DashboardMetricCard
          label={t('todaysEarnings')}
          value={formatCurrency(metrics.todayEarnings)}
          subtitle={
            isBn
              ? `আজ সম্পন্ন: ${metrics.todayCount}টি ডেলিভারি`
              : `${metrics.todayCount} delivered today`
          }
        />
        <DashboardMetricCard
          label={t('weeklyEarnings')}
          value={formatCurrency(metrics.weekEarnings)}
          subtitle={isBn ? 'গত ৭ দিন (ঢাকা সময়)' : 'Last 7 days (Dhaka)'}
        />
        <DashboardMetricCard
          label={t('monthlyEarnings')}
          value={formatCurrency(metrics.monthEarnings)}
          subtitle={isBn ? 'গত ৩০ দিন (ঢাকা সময়)' : 'Last 30 days (Dhaka)'}
        />
        <DashboardMetricCard
          label={t('completedDeliveries')}
          value={totalDeliveries}
          subtitle={
            isBn
              ? `মোট অর্জিত: ${formatCurrency(totalEarnings)}`
              : `Lifetime: ${formatCurrency(totalEarnings)}`
          }
        />
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left Column: Payout & Settlement Ledger + Request History */}
        <div className="lg:col-span-7 space-y-6">
          {/* Payout Ledger */}
          <div className="bg-white border border-[#F0DCDC] rounded-3xl overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-[#F0DCDC] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#E9232E]" />
                <h2 className="font-display text-base font-bold text-[#171717]">
                  {t('payoutHistory')}
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-[#777777]">
                {earningsTx.length} {isBn ? 'টি এন্ট্রি' : 'entries'}
              </span>
            </div>

            {earningsTx.length === 0 ? (
              <p className="p-8 text-xs text-[#777777] text-center">
                {isBn
                  ? 'প্রথম ডেলিভারি সম্পন্ন করলে আপনার আয়ের হিসাব বাংলাদেশী টাকায় (৳) এখানে যোগ হবে।'
                  : 'Complete a delivery to record your first payout in Bangladeshi Taka (৳).'}
              </p>
            ) : (
              <div className="divide-y divide-[#F0DCDC] max-h-80 overflow-y-auto">
                {earningsTx.map((tx) => (
                  <div key={tx.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#171717] truncate">{tx.description}</p>
                      <p className="text-[11px] text-[#777777] inline-flex items-center gap-1.5 mt-0.5">
                        <CheckCircle2 className="w-3 h-3 text-[#16A34A]" />
                        <span>{formatDhakaDateTime(tx.createdAt) || (isBn ? 'সম্পন্ন' : 'Recorded')}</span>
                      </p>
                    </div>
                    <span className="text-sm font-extrabold text-[#16A34A] font-mono-nums shrink-0">
                      +{formatCurrency(tx.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Submitted Withdrawal / COD Settlement Requests */}
          <div className="bg-white border border-[#F0DCDC] rounded-3xl overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-[#F0DCDC] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Banknote className="w-4 h-4 text-[#E9232E]" />
                <h2 className="font-display text-base font-bold text-[#171717]">
                  {isBn ? 'উত্তোলন ও COD জমার অনুরোধসমূহ' : 'Settlement & Withdrawal Requests'}
                </h2>
              </div>
              {pendingWithdrawals > 0 && (
                <span className="text-[11px] font-bold text-[#FF8A24]">
                  {pendingWithdrawals} {isBn ? 'অপেক্ষমান' : 'pending'}
                </span>
              )}
            </div>

            {payoutRequests.length === 0 ? (
              <p className="p-7 text-xs text-[#777777] text-center">
                {isBn
                  ? 'এখনো কোনো টাকা উত্তোলন বা COD ক্যাশ জমার অনুরোধ পাঠানো হয়নি।'
                  : 'No withdrawal or COD cash settlement requests submitted yet.'}
              </p>
            ) : (
              <div className="divide-y divide-[#F0DCDC] max-h-72 overflow-y-auto">
                {payoutRequests.map((req) => (
                  <div key={req.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[#171717]">
                          {req.requestType === 'cod_settlement'
                            ? isBn
                              ? 'COD নগদ জমা'
                              : 'COD Cash Settlement'
                            : isBn
                            ? 'আয় উত্তোলন'
                            : 'Earnings Withdrawal'}
                        </span>
                        <span className="text-[11px] text-[#777777]">
                          · {isBn ? CHANNEL_LABELS[req.channel].bn : CHANNEL_LABELS[req.channel].en}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#777777] font-mono-nums truncate">
                        {req.accountNumber} · {formatDhakaDateTime(req.createdAt) || (isBn ? 'নতুন' : 'Recent')}
                      </p>
                      {req.notes && (
                        <p className="text-[11px] text-[#777777] truncate">{req.notes}</p>
                      )}
                    </div>

                    <div className="text-right shrink-0 space-y-0.5">
                      <p className="font-mono-nums text-sm font-extrabold text-[#171717]">
                        {formatCurrency(req.amount)}
                      </p>
                      {renderStatusPill(req.status)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Submit Withdrawal / COD Settlement Request */}
        <div className="lg:col-span-5 bg-white border border-[#F0DCDC] rounded-3xl p-5 sm:p-6 space-y-4 shadow-sm h-fit">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#FFF8F8] border border-[#F0DCDC] text-[#E9232E] flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#171717]">
                {t('requestPayout')}
              </h2>
              <p className="text-xs text-[#777777]">
                {isBn
                  ? 'বিকাশ, নগদ, রকেট বা আলমডাঙ্গা হাবের মাধ্যমে'
                  : 'Via bKash, Nagad, Rocket, Bank, or Alamdanga Hub'}
              </p>
            </div>
          </div>

          <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 space-y-2 text-xs">
            <div className="flex justify-between text-[#777777]">
              <span>{isBn ? 'যাচাইকৃত রাইডার' : 'Verified Rider'}</span>
              <span className="font-bold text-[#171717]">{riderProfile?.fullName}</span>
            </div>
            <div className="flex justify-between text-[#777777]">
              <span>{isBn ? 'মোট অর্জিত আয়' : 'Total Earned'}</span>
              <span className="font-mono-nums font-bold text-[#16A34A]">
                {formatCurrency(totalEarnings)}
              </span>
            </div>
            <div className="flex justify-between text-[#777777]">
              <span>{isBn ? 'ইতিমধ্যে পরিশোধিত' : 'Settled / Paid Out'}</span>
              <span className="font-mono-nums font-bold text-[#171717]">
                {formatCurrency(settledAmount)}
              </span>
            </div>
            <div className="flex justify-between text-[#777777]">
              <span>{t('codCashInHand')}</span>
              <span className="font-mono-nums font-bold text-[#E9232E]">
                {formatCurrency(codCashInHand)}
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmitRequest} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setRequestType('withdrawal');
                  setFormError('');
                  setFormSuccess('');
                }}
                className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                  requestType === 'withdrawal'
                    ? 'bg-[#E9232E] text-white border-[#E9232E]'
                    : 'bg-[#FFF8F8] text-[#171717] border-[#F0DCDC]'
                }`}
              >
                {isBn ? 'আয় উত্তোলন' : 'Withdraw Earnings'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRequestType('cod_settlement');
                  setFormError('');
                  setFormSuccess('');
                }}
                className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                  requestType === 'cod_settlement'
                    ? 'bg-[#E9232E] text-white border-[#E9232E]'
                    : 'bg-[#FFF8F8] text-[#171717] border-[#F0DCDC]'
                }`}
              >
                {isBn ? 'COD নগদ জমা' : 'Settle COD Cash'}
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717] mb-1">
                {t('payoutChannel')}
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as PayoutChannel)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FFF8F8] border border-[#F0DCDC] text-xs sm:text-sm text-[#171717] focus:outline-none focus:border-[#E9232E]"
              >
                {(Object.keys(CHANNEL_LABELS) as PayoutChannel[]).map((ch) => (
                  <option key={ch} value={ch}>
                    {isBn ? CHANNEL_LABELS[ch].bn : CHANNEL_LABELS[ch].en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717] mb-1">
                {isBn
                  ? 'অ্যাকাউন্ট / মোবাইল নম্বর বা হাব রেফারেন্স'
                  : 'Account / Mobile Number or Hub Ref'}
              </label>
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder={isBn ? 'যেমন: 017XXXXXXXX' : 'e.g. 017XXXXXXXX'}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FFF8F8] border border-[#F0DCDC] text-xs sm:text-sm text-[#171717] font-mono-nums focus:outline-none focus:border-[#E9232E]"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#171717]">
                  {isBn ? 'টাকার পরিমাণ (৳)' : 'Amount (BDT ৳)'}
                </label>
                {requestType === 'cod_settlement' && codCashInHand > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmountInput(String(codCashInHand))}
                    className="text-[11px] font-bold text-[#E9232E] hover:underline cursor-pointer"
                  >
                    {isBn ? 'সব COD জমা দিন' : 'Use Full COD'}
                  </button>
                )}
                {requestType === 'withdrawal' && availableWithdrawalBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmountInput(String(availableWithdrawalBalance))}
                    className="text-[11px] font-bold text-[#E9232E] hover:underline cursor-pointer"
                  >
                    {isBn ? 'সম্পূর্ণ ব্যালেন্স' : 'Use Full Balance'}
                  </button>
                )}
              </div>
              <input
                type="number"
                min="1"
                step="1"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="500"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FFF8F8] border border-[#F0DCDC] text-xs sm:text-sm text-[#171717] font-mono-nums focus:outline-none focus:border-[#E9232E]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717] mb-1">
                {isBn ? 'মন্তব্য (ঐচ্ছিক)' : 'Notes (Optional)'}
              </label>
              <input
                type="text"
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder={
                  isBn
                    ? 'যেমন: ট্রানজেকশন আইডি বা আলমডাঙ্গা হাব রসিদ'
                    : 'e.g. bKash TrxID or Alamdanga hub receipt'
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FFF8F8] border border-[#F0DCDC] text-xs sm:text-sm text-[#171717] focus:outline-none focus:border-[#E9232E]"
              />
            </div>

            {formError && (
              <p className="text-xs font-semibold text-[#E9232E] bg-[#FFF8F8] border border-[#F0DCDC] rounded-xl px-3 py-2">
                {formError}
              </p>
            )}
            {formSuccess && (
              <p className="text-xs font-semibold text-[#16A34A] bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                {formSuccess}
              </p>
            )}

            <PrimaryButton type="submit" fullWidth disabled={submitting} className="text-xs sm:text-sm">
              <Send className="w-4 h-4" />
              {submitting
                ? isBn
                  ? 'পাঠানো হচ্ছে...'
                  : 'Submitting...'
                : isBn
                ? 'অনুরোধ জমা দিন'
                : 'Submit Payout Request'}
            </PrimaryButton>
          </form>

          <p className="text-[11px] text-[#777777] leading-relaxed">
            {isBn
              ? 'দ্রষ্টব্য: স্পার্ক ফ্রি-টিয়ারে স্বয়ংক্রিয় পেমেন্ট গেটওয়ের পরিবর্তে পিস ফাস্ট ফাইন্যান্স অ্যাডমিন যাচাই করে পেমেন্ট নিষ্পত্তি করেন।'
              : 'Note: On Spark free tier, payout & COD settlement requests are verified and settled directly by PICE FAST Finance Admin.'}
          </p>
        </div>
      </div>
    </div>
  );
}
