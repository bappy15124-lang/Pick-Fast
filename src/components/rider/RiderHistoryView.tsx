import { useState } from 'react';
import { AlertTriangle, CheckCircle2, History, MapPin, XCircle } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import {
  calculateRiderOrderPayout,
  formatCurrency,
  formatDhakaDateTime,
} from '../../lib/validation';
import { Order } from '../../types/domain';
import { EmptyStateCard } from '../ui/DesignSystem';

interface RiderHistoryViewProps {
  myOrders: Order[];
}

type HistoryFilter = 'all' | 'delivered' | 'delivery_failed' | 'cancelled';

export function RiderHistoryView({ myOrders }: RiderHistoryViewProps) {
  const { language, t } = useI18n();
  const isBn = language === 'bn';
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const historyOrders = myOrders.filter((o) => {
    if (filter === 'delivered') return o.status === 'delivered';
    if (filter === 'delivery_failed') return o.status === 'delivery_failed';
    if (filter === 'cancelled') return o.status === 'cancelled' || o.status === 'rejected';
    return (
      o.status === 'delivered' ||
      o.status === 'delivery_failed' ||
      o.status === 'cancelled' ||
      o.status === 'rejected'
    );
  });

  const filterTabs: { id: HistoryFilter; label: string }[] = [
    { id: 'all', label: isBn ? 'সব' : 'All' },
    { id: 'delivered', label: isBn ? 'সম্পন্ন' : 'Completed' },
    { id: 'delivery_failed', label: isBn ? 'ব্যর্থ' : 'Failed' },
    { id: 'cancelled', label: isBn ? 'বাতিল' : 'Cancelled' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-extrabold text-[#171717]">
            {t('riderHistory')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777]">
            {isBn
              ? 'সম্পন্ন, ব্যর্থ এবং বাতিল হওয়া ডেলিভারির সম্পূর্ণ বিবরণ (ঢাকা সময়)'
              : 'Completed, failed, and cancelled deliveries with payouts (Asia/Dhaka)'}
          </p>
        </div>

        <div className="inline-flex flex-wrap p-1 bg-white border border-[#F0DCDC] rounded-xl gap-1">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                filter === tab.id ? 'bg-[#E9232E] text-white' : 'text-[#777777] hover:text-[#171717]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {historyOrders.length === 0 ? (
        <EmptyStateCard
          icon={<History className="w-6 h-6" />}
          title={isBn ? 'এখনো কোনো ডেলিভারি ইতিহাস নেই' : 'No delivery history yet'}
          description={
            isBn
              ? 'সম্পন্ন, ব্যর্থ বা বাতিল ট্রিপগুলো তারিখ ও আয়ের হিসাবসহ এখানে দেখা যাবে।'
              : 'Completed, failed, and cancelled trips will appear here with dates and earnings.'
          }
        />
      ) : (
        <div className="bg-white border border-[#F0DCDC] rounded-3xl divide-y divide-[#F0DCDC] overflow-hidden shadow-sm">
          {historyOrders.map((order) => {
            const earned = calculateRiderOrderPayout(order);
            const dhakaTime = formatDhakaDateTime(order.updatedAt) || (isBn ? 'সাম্প্রতিক' : 'Recent');

            return (
              <div
                key={order.id}
                className="p-4 sm:p-5 flex items-start justify-between gap-4"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono-nums font-bold text-[#171717]">
                      {order.orderNumber}
                    </span>
                    <span className="text-[#777777]">·</span>
                    <span className="text-[#777777]">{dhakaTime}</span>
                    <span className="text-[#777777]">·</span>
                    <span className="font-semibold text-[#171717]">
                      {order.paymentMethod === 'cod'
                        ? isBn
                          ? `COD (${formatCurrency(order.total)})`
                          : `COD (${formatCurrency(order.total)})`
                        : isBn
                        ? 'ওয়ালেট পেইড'
                        : 'Wallet Paid'}
                    </span>
                  </div>

                  <p className="font-display text-sm font-bold text-[#171717] truncate">
                    {order.restaurantName} → {order.customerName}
                  </p>

                  <p className="text-xs text-[#777777] truncate inline-flex items-center gap-1 max-w-full">
                    <MapPin className="w-3.5 h-3.5 text-[#E9232E] shrink-0" />
                    <span className="truncate">
                      {order.areaName ? `${order.areaName} — ` : ''}
                      {order.deliveryAddress}
                    </span>
                  </p>

                  {order.status === 'delivery_failed' && order.cancellationReason && (
                    <p className="text-xs text-[#E9232E] font-medium">
                      {isBn ? 'কারণ: ' : 'Issue: '}
                      {order.cancellationReason}
                    </p>
                  )}
                </div>

                <div className="text-right shrink-0 space-y-1">
                  {order.status === 'delivered' ? (
                    <>
                      <p className="font-mono-nums text-sm font-extrabold text-[#16A34A]">
                        +{formatCurrency(earned)}
                      </p>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isBn ? 'ডেলিভারি সম্পন্ন' : 'Delivered'}
                      </span>
                    </>
                  ) : order.status === 'delivery_failed' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF8A24]">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {isBn ? 'ডেলিভারি ব্যর্থ' : 'Failed'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#E9232E]">
                      <XCircle className="w-3.5 h-3.5" />
                      {isBn ? 'বাতিল' : 'Cancelled'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
