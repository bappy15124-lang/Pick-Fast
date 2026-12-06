import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  ChevronDown,
  Clock,
  Coffee,
  Cookie,
  CupSoda,
  Flame,
  Globe,
  Heart,
  LayoutGrid,
  MapPin,
  Pizza,
  RotateCcw,
  Sandwich,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { HERO_BANNER_IMAGE, seedSampleCatalog } from '../../lib/catalogSeed';
import { formatCurrency } from '../../lib/validation';
import {
  AppNotification,
  Banner,
  Category,
  CustomerAddress,
  Order,
  Restaurant,
  ServiceArea,
} from '../../types/domain';
import { EmptyStateCard, PrimaryButton, SearchBar } from '../ui/DesignSystem';

interface BrowseRestaurantsProps {
  restaurants: Restaurant[];
  loading: boolean;
  serviceAreas: ServiceArea[];
  selectedZoneId: string;
  onSelectZone: (zoneId: string) => void;
  banners: Banner[];
  categories: Category[];
  addresses: CustomerAddress[];
  orders: Order[];
  notifications: AppNotification[];
  favoriteRestaurantIds: string[];
  onToggleFavorite: (restaurant: Restaurant) => void;
  onSelectRestaurant: (restaurant: Restaurant) => void;
  onOpenAddresses: () => void;
  onSelectOrder: (orderId: string) => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllRead: () => void;
  onQuickReorder: (order: Order) => void;
}

const DEFAULT_CATEGORIES = [
  { id: 'Pizza', label: 'Pizza', labelBn: 'পিৎজা', icon: Pizza, tint: 'bg-orange-50 text-[#E9232E]' },
  { id: 'Burger', label: 'Burger', labelBn: 'বার্গার', icon: Sandwich, tint: 'bg-amber-50 text-[#FF8A24]' },
  { id: 'Biryani', label: 'Biryani', labelBn: 'বিরিয়ানি', icon: Flame, tint: 'bg-red-50 text-[#D71920]' },
  { id: 'Fast Food', label: 'Fast Food', labelBn: 'ফাস্ট ফুড', icon: UtensilsCrossed, tint: 'bg-rose-50 text-[#E9232E]' },
  { id: 'Drinks', label: 'Drinks', labelBn: 'পানীয়', icon: CupSoda, tint: 'bg-sky-50 text-sky-600' },
  { id: 'Snacks', label: 'Snacks', labelBn: 'স্ন্যাকস', icon: Cookie, tint: 'bg-yellow-50 text-amber-600' },
  { id: 'Dessert', label: 'Dessert', labelBn: 'ডেজার্ট', icon: Coffee, tint: 'bg-pink-50 text-rose-600' },
  { id: 'All', label: 'More', labelBn: 'সব দেখুন', icon: LayoutGrid, tint: 'bg-[#FFF8F8] text-[#E9232E]' },
];

type SortMode = 'popular' | 'rating' | 'fastest' | 'lowest_fee';

export function getRestaurantEffectiveStatus(r: Restaurant): {
  status: string;
  canOrder: boolean;
  label: string;
} {
  if (r.status === 'suspended') return { status: 'suspended', canOrder: false, label: 'Suspended' };
  if (r.status === 'paused_by_admin') return { status: 'paused_by_admin', canOrder: false, label: 'Paused' };
  if (r.status === 'temporarily_unavailable')
    return { status: 'temporarily_unavailable', canOrder: false, label: 'Unavailable' };
  if (r.status === 'closed' || !r.isOpen) return { status: 'closed', canOrder: false, label: 'Closed' };
  if (r.status === 'busy') return { status: 'busy', canOrder: true, label: 'Busy' };
  return { status: 'open', canOrder: true, label: 'Open' };
}

export function BrowseRestaurants({
  restaurants,
  loading,
  serviceAreas,
  selectedZoneId,
  onSelectZone,
  banners,
  categories,
  addresses,
  orders,
  notifications,
  favoriteRestaurantIds,
  onToggleFavorite,
  onSelectRestaurant,
  onOpenAddresses,
  onSelectOrder,
  onMarkNotificationRead,
  onMarkAllRead,
  onQuickReorder,
}: BrowseRestaurantsProps) {
  const { isAdmin, updateLanguagePreference } = useAuth();
  const { language, setLanguage, t } = useI18n();

  const [queryText, setQueryText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [filterOpenNow, setFilterOpenNow] = useState(false);
  const [filterFreeDelivery, setFilterFreeDelivery] = useState(false);
  const [filterOffersOnly, setFilterOffersOnly] = useState(false);
  const [filterMinRating, setFilterMinRating] = useState<number>(0);
  const [sortMode, setSortMode] = useState<SortMode>('popular');
  const [showFilters, setShowFilters] = useState(false);

  const [showAllRestaurants, setShowAllRestaurants] = useState(false);
  const [locationMenuOpen, setLocationMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const activeZone =
    serviceAreas.find((z) => z.id === selectedZoneId) || serviceAreas[0] || null;
  const defaultAddress = addresses.find((a) => a.isDefault) || addresses[0] || null;

  const currentLocationLabel = activeZone
    ? language === 'bn' && activeZone.nameBn
      ? activeZone.nameBn
      : activeZone.name
    : defaultAddress?.label || 'Alamdanga';

  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;

  const activeBanners = useMemo(() => {
    const valid = banners.filter((b) => b.isActive).sort((a, b) => a.priority - b.priority);
    return valid;
  }, [banners]);

  const primaryBanner = activeBanners[0] ?? null;

  const categoryItems = useMemo(() => {
    if (categories.length === 0) return DEFAULT_CATEGORIES;
    return categories
      .filter((c) => c.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((c) => {
        const match = DEFAULT_CATEGORIES.find(
          (d) => d.id.toLowerCase() === c.slug.toLowerCase()
        );
        return {
          id: c.slug,
          label: c.name,
          labelBn: c.nameBn || c.name,
          icon: match?.icon ?? LayoutGrid,
          tint: match?.tint ?? 'bg-[#FFF8F8] text-[#E9232E]',
        };
      });
  }, [categories]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = restaurants.filter((r) => {
      const eff = getRestaurantEffectiveStatus(r);
      if (filterOpenNow && !eff.canOrder) return false;
      if (filterFreeDelivery && r.deliveryFee > 0) return false;
      if (filterOffersOnly && !r.offerBadge) return false;
      if (filterMinRating > 0 && r.rating < filterMinRating) return false;

      const matchesCat =
        selectedCategory === 'All' ||
        r.cuisine.toLowerCase().includes(selectedCategory.toLowerCase()) ||
        (r.description?.toLowerCase().includes(selectedCategory.toLowerCase()) ?? false);
      const matchesQuery =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.cuisine.toLowerCase().includes(q) ||
        (r.description?.toLowerCase().includes(q) ?? false) ||
        r.address.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });

    const sorted = [...list].sort((a, b) => {
      if (sortMode === 'rating') return b.rating - a.rating;
      if (sortMode === 'fastest') return a.prepTimeMin - b.prepTimeMin;
      if (sortMode === 'lowest_fee') return a.deliveryFee - b.deliveryFee;
      return b.reviewCount - a.reviewCount;
    });

    return showAllRestaurants ? sorted : sorted.slice(0, 6);
  }, [
    restaurants,
    queryText,
    selectedCategory,
    filterOpenNow,
    filterFreeDelivery,
    filterOffersOnly,
    filterMinRating,
    sortMode,
    showAllRestaurants,
  ]);

  const featuredRestaurants = useMemo(
    () => restaurants.filter((r) => r.isFeatured || r.offerBadge).slice(0, 4),
    [restaurants]
  );

  const recentDeliveredOrders = useMemo(
    () => orders.filter((o) => o.status === 'delivered').slice(0, 3),
    [orders]
  );

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedSampleCatalog();
    } finally {
      setSeeding(false);
    }
  };

  const handleLanguageSwitch = () => {
    const next = language === 'en' ? 'bn' : 'en';
    setLanguage(next);
    void updateLanguagePreference(next);
  };

  return (
    <div className="space-y-6">
      {/* Top Red Gradient Header with Alamdanga Zone Dropdown, Language Toggle, Notification Bell, and Search */}
      <section className="rounded-3xl bg-gradient-to-br from-[#E9232E] to-[#D71920] text-white p-4 sm:p-6 shadow-sm relative">
        <div className="flex items-center justify-between gap-2">
          <div className="relative min-w-0">
            <button
              type="button"
              onClick={() => {
                setLocationMenuOpen((o) => !o);
                setNotificationsOpen(false);
              }}
              className="min-h-[44px] px-2 -ml-2 rounded-xl hover:bg-white/10 inline-flex items-center gap-2 text-left cursor-pointer transition-colors"
            >
              <span className="w-8 h-8 rounded-full bg-[#FF8A24] text-white flex items-center justify-center shrink-0 shadow-xs">
                <MapPin className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="inline-flex items-center gap-1 font-display text-sm sm:text-base font-bold text-white">
                  <span className="truncate max-w-[165px] sm:max-w-[260px]">
                    {currentLocationLabel}
                  </span>
                  <ChevronDown className="w-4 h-4 shrink-0" />
                </span>
                <span className="block text-[11px] text-white/85 truncate max-w-[200px] sm:max-w-[320px]">
                  {activeZone
                    ? `${activeZone.upazila}, ${activeZone.district} · Fee ${formatCurrency(activeZone.deliveryFee)}`
                    : defaultAddress?.formattedAddress || 'Alamdanga Upazila, Chuadanga'}
                </span>
              </span>
            </button>

            {locationMenuOpen && (
              <div className="absolute left-0 mt-2 w-80 bg-white text-[#171717] rounded-2xl border border-[#F0DCDC] shadow-xl p-3.5 z-30 space-y-3">
                <div>
                  <p className="text-xs font-bold text-[#171717]">{t('serviceAreaTitle')}</p>
                  <p className="text-[11px] text-[#777777]">
                    Select your delivery zone in Alamdanga (Zone-based fee)
                  </p>
                </div>

                {serviceAreas.length === 0 ? (
                  <p className="text-xs text-[#777777] py-2">
                    No active Alamdanga zones published yet.
                  </p>
                ) : (
                  <div className="space-y-1 max-h-48 overflow-y-auto">
                    {serviceAreas.map((zone) => {
                      const active = zone.id === activeZone?.id;
                      return (
                        <button
                          key={zone.id}
                          type="button"
                          onClick={() => {
                            onSelectZone(zone.id);
                            setLocationMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 cursor-pointer ${
                            active ? 'bg-[#FFF8F8] border border-[#E9232E]' : 'hover:bg-[#FFF8F8]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-[#171717] truncate">
                              {language === 'bn' && zone.nameBn ? zone.nameBn : zone.name}
                            </p>
                            <p className="text-[11px] text-[#777777]">
                              {zone.estimatedMinutes} min · {zone.upazila}
                            </p>
                          </div>
                          <span className="font-mono-nums font-bold text-[#E9232E] shrink-0">
                            {formatCurrency(zone.deliveryFee)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setLocationMenuOpen(false);
                    onOpenAddresses();
                  }}
                  className="w-full min-h-[40px] rounded-xl bg-[#E9232E] text-white text-xs font-semibold hover:bg-[#D71920] cursor-pointer"
                >
                  Manage Saved Addresses
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleLanguageSwitch}
              aria-label="Toggle language"
              className="min-h-[40px] px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{language === 'en' ? 'বাং' : 'EN'}</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((o) => !o);
                  setLocationMenuOpen(false);
                }}
                aria-label="Notifications"
                className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white relative cursor-pointer transition-colors"
              >
                <Bell className="w-5 h-5" />
                {(unreadNotificationsCount > 0 ||
                  orders.some((o) => !['delivered', 'cancelled'].includes(o.status))) && (
                  <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#FF8A24]" />
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white text-[#171717] rounded-2xl border border-[#F0DCDC] shadow-xl p-3.5 z-30 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[#171717]">{t('notifications')}</p>
                    <div className="flex items-center gap-2">
                      {unreadNotificationsCount > 0 && (
                        <button
                          type="button"
                          onClick={onMarkAllRead}
                          className="text-[11px] font-bold text-[#E9232E] hover:underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setNotificationsOpen(false)}
                        aria-label="Close notifications"
                        className="w-7 h-7 rounded-lg hover:bg-[#FFF8F8] flex items-center justify-center text-[#777777] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {notifications.length === 0 && orders.length === 0 ? (
                    <p className="text-xs text-[#777777] py-3 text-center">
                      No alerts yet. Place an order to receive updates.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-60 overflow-y-auto">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            onMarkNotificationRead(n.id);
                            if (n.orderId) {
                              setNotificationsOpen(false);
                              onSelectOrder(n.orderId);
                            }
                          }}
                          className={`w-full text-left p-2.5 rounded-xl border text-xs cursor-pointer ${
                            n.isRead
                              ? 'bg-white border-[#F0DCDC]'
                              : 'bg-[#FFF8F8] border-[#E9232E]/40'
                          }`}
                        >
                          <p className="font-bold text-[#171717]">{n.title}</p>
                          <p className="text-[#777777] mt-0.5">{n.body}</p>
                        </button>
                      ))}
                      {notifications.length === 0 &&
                        orders.slice(0, 4).map((order) => (
                          <button
                            key={order.id}
                            type="button"
                            onClick={() => {
                              setNotificationsOpen(false);
                              onSelectOrder(order.id);
                            }}
                            className="w-full text-left p-2.5 rounded-xl bg-[#FFF8F8] hover:border-[#E9232E] border border-[#F0DCDC] text-xs cursor-pointer"
                          >
                            <p className="font-bold text-[#171717]">
                              {order.orderNumber} · {order.restaurantName}
                            </p>
                            <p className="text-[#E9232E] font-semibold capitalize mt-0.5">
                              Status: {order.status.replace(/_/g, ' ')}
                            </p>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <div className="flex-1">
            <SearchBar
              value={queryText}
              onChange={setQueryText}
              placeholder={t('searchPlaceholder')}
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            aria-label="Filter and sort restaurants"
            className={`min-h-[44px] px-3.5 rounded-xl border inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors ${
              showFilters || filterOpenNow || filterFreeDelivery || filterOffersOnly || filterMinRating > 0
                ? 'bg-[#FF8A24] border-[#FF8A24] text-white'
                : 'bg-white text-[#171717] border-white'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">Filter</span>
          </button>
        </div>

        {/* Collapsible Filter & Sort Bar */}
        {showFilters && (
          <div className="mt-3 bg-white text-[#171717] rounded-2xl p-3.5 space-y-3 shadow-sm">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setFilterOpenNow((v) => !v)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  filterOpenNow
                    ? 'bg-[#E9232E] text-white border-[#E9232E]'
                    : 'bg-[#FFF8F8] text-[#171717] border-[#F0DCDC]'
                }`}
              >
                {t('openNow')}
              </button>
              <button
                type="button"
                onClick={() => setFilterFreeDelivery((v) => !v)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  filterFreeDelivery
                    ? 'bg-[#E9232E] text-white border-[#E9232E]'
                    : 'bg-[#FFF8F8] text-[#171717] border-[#F0DCDC]'
                }`}
              >
                {t('freeDelivery')}
              </button>
              <button
                type="button"
                onClick={() => setFilterOffersOnly((v) => !v)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  filterOffersOnly
                    ? 'bg-[#E9232E] text-white border-[#E9232E]'
                    : 'bg-[#FFF8F8] text-[#171717] border-[#F0DCDC]'
                }`}
              >
                Offers &amp; Deals
              </button>
              <button
                type="button"
                onClick={() => setFilterMinRating((r) => (r >= 4.5 ? 0 : 4.5))}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  filterMinRating >= 4.5
                    ? 'bg-[#E9232E] text-white border-[#E9232E]'
                    : 'bg-[#FFF8F8] text-[#171717] border-[#F0DCDC]'
                }`}
              >
                4.5★+ Rating
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#F0DCDC]">
              <span className="text-xs font-bold text-[#777777]">Sort by:</span>
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="min-h-[36px] px-3 rounded-xl border border-[#F0DCDC] text-xs font-bold bg-[#FFF8F8] text-[#171717]"
              >
                <option value="popular">Popularity</option>
                <option value="rating">Highest Rated</option>
                <option value="fastest">Fastest Prep Time</option>
                <option value="lowest_fee">Lowest Delivery Fee</option>
              </select>
            </div>
          </div>
        )}
      </section>

      {/* Dynamic Promotional Offer Banner */}
      <section className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#2A080A] via-[#7A1016] to-[#D71920] text-white shadow-sm">
        <div className="grid grid-cols-12 items-center min-h-[168px] sm:min-h-[200px]">
          <div className="col-span-7 p-5 sm:p-7 space-y-2.5 relative z-10">
            <p className="text-xs font-semibold text-white/90">
              {primaryBanner?.badgeText || 'Up to'}
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold leading-tight tracking-tight">
              {primaryBanner
                ? language === 'bn' && primaryBanner.titleBn
                  ? primaryBanner.titleBn
                  : primaryBanner.title
                : '50% OFF'}
            </h1>
            <p className="text-xs sm:text-base font-semibold text-white/95">
              {primaryBanner
                ? language === 'bn' && primaryBanner.subtitleBn
                  ? primaryBanner.subtitleBn
                  : primaryBanner.subtitle
                : 'Delicious Food Across Alamdanga'}
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  const target =
                    restaurants.find((r) => r.id === primaryBanner?.targetRestaurantId) ||
                    restaurants[0];
                  if (target) onSelectRestaurant(target);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#FF8A24] hover:bg-[#f07b16] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                {primaryBanner?.ctaLabel || 'Order Now'} →
              </button>
            </div>
          </div>

          <div className="col-span-5 h-full min-h-[168px] sm:min-h-[200px] relative">
            <img
              src={primaryBanner?.imageUrl || restaurants[0]?.imageUrl || HERO_BANNER_IMAGE}
              alt="Featured PICE FAST offer"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#7A1016] via-transparent to-transparent" />
          </div>
        </div>
      </section>

      {/* Dynamic Categories Grid */}
      <section className="space-y-3">
        <div className="grid grid-cols-4 lg:grid-cols-8 gap-3">
          {categoryItems.map((cat) => {
            const Icon = cat.icon;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`p-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer min-h-[82px] ${
                  active
                    ? 'bg-[#FFF8F8] border-[#E9232E] shadow-xs'
                    : 'bg-white border-[#F0DCDC] hover:border-[#E9232E]/50'
                }`}
              >
                <span className={`w-11 h-11 rounded-full flex items-center justify-center ${cat.tint}`}>
                  <Icon className="w-5 h-5" />
                </span>
                <span
                  className={`text-xs font-semibold truncate max-w-full ${
                    active ? 'text-[#E9232E]' : 'text-[#171717]'
                  }`}
                >
                  {language === 'bn' ? cat.labelBn : cat.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Order Again (Recently Ordered) */}
      {recentDeliveredOrders.length > 0 && !queryText && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base sm:text-lg font-extrabold text-[#171717] inline-flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-[#E9232E]" />
              {t('recentlyOrdered')}
            </h2>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            {recentDeliveredOrders.map((ord) => (
              <div
                key={ord.id}
                className="bg-white border border-[#F0DCDC] rounded-2xl p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[#171717] truncate">
                    {ord.restaurantName}
                  </p>
                  <p className="text-xs text-[#777777] truncate">
                    {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                  </p>
                  <p className="text-xs font-mono-nums font-bold text-[#E9232E] mt-1">
                    {formatCurrency(ord.total)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickReorder(ord)}
                  className="min-h-[36px] px-3 rounded-xl bg-[#FFF8F8] border border-[#E9232E]/40 text-[#E9232E] hover:bg-[#E9232E] hover:text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
                >
                  {t('reorder')}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Featured & Special Offers Strip */}
      {featuredRestaurants.length > 0 && !queryText && selectedCategory === 'All' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base sm:text-lg font-extrabold text-[#171717] inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF8A24]" />
              {t('featuredRestaurants')}
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {featuredRestaurants.map((r) => (
              <button
                key={`feat_${r.id}`}
                type="button"
                onClick={() => onSelectRestaurant(r)}
                className="bg-white border border-[#F0DCDC] hover:border-[#E9232E] rounded-2xl p-3 flex items-center gap-3 text-left transition-all cursor-pointer"
              >
                <img
                  src={r.imageUrl || HERO_BANNER_IMAGE}
                  alt={r.name}
                  className="w-16 h-16 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  {r.offerBadge && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#E9232E] bg-[#FFF8F8] px-2 py-0.5 rounded-md mb-1">
                      <Tag className="w-2.5 h-2.5" />
                      {r.offerBadge}
                    </span>
                  )}
                  <p className="font-display text-sm font-bold text-[#171717] truncate">{r.name}</p>
                  <p className="text-xs text-[#777777] inline-flex items-center gap-1">
                    <Star className="w-3 h-3 fill-[#FF8A24] text-[#FF8A24]" />
                    {r.rating.toFixed(1)} · {r.prepTimeMin}m
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#E9232E] shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Main Popular / Discovery Restaurants Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#171717]">
            {t('popularRestaurants')}
          </h2>
          {restaurants.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setShowAllRestaurants((s) => !s);
              }}
              className="text-xs sm:text-sm font-bold text-[#171717] hover:text-[#E9232E] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              {showAllRestaurants ? `${t('showLess')}` : `${t('seeAll')} →`}
            </button>
          )}
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="bg-white border border-[#F0DCDC] rounded-2xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#FFF8F8]" />
                <div className="p-4 space-y-2.5">
                  <div className="h-5 bg-[#F0DCDC]/60 rounded w-2/3" />
                  <div className="h-3.5 bg-[#FFF8F8] rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyStateCard
            icon={<UtensilsCrossed className="w-6 h-6" />}
            title={
              restaurants.length === 0
                ? 'No partner restaurants published yet'
                : 'No matching restaurants'
            }
            description={
              restaurants.length === 0
                ? 'Admin can seed Alamdanga zones, banners, coupons, and partner restaurants below.'
                : 'Try resetting search keywords, category, or active filters.'
            }
            action={
              restaurants.length === 0 && isAdmin ? (
                <PrimaryButton loading={seeding} onClick={() => void handleSeed()}>
                  {seeding ? 'Publishing Alamdanga Data...' : 'Publish Alamdanga Catalog & Zones'}
                </PrimaryButton>
              ) : restaurants.length > 0 ? (
                <PrimaryButton
                  onClick={() => {
                    setSelectedCategory('All');
                    setQueryText('');
                    setFilterOpenNow(false);
                    setFilterFreeDelivery(false);
                    setFilterOffersOnly(false);
                    setFilterMinRating(0);
                  }}
                >
                  Reset Filters
                </PrimaryButton>
              ) : undefined
            }
          />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filtered.map((restaurant) => (
              <RestaurantCard
                key={restaurant.id}
                restaurant={restaurant}
                selectedZoneId={activeZone?.id}
                isFavorite={favoriteRestaurantIds.includes(restaurant.id)}
                onToggleFavorite={() => onToggleFavorite(restaurant)}
                onSelect={() => onSelectRestaurant(restaurant)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function RestaurantCard({
  restaurant,
  selectedZoneId,
  isFavorite,
  onToggleFavorite,
  onSelect,
}: {
  restaurant: Restaurant;
  selectedZoneId?: string;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onSelect: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const eff = getRestaurantEffectiveStatus(restaurant);
  const servesSelectedZone =
    !selectedZoneId ||
    !restaurant.allowedZoneIds ||
    restaurant.allowedZoneIds.length === 0 ||
    restaurant.allowedZoneIds.includes(selectedZoneId);

  return (
    <div
      className={`group bg-white border border-[#F0DCDC] rounded-2xl overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 flex flex-col ${
        !eff.canOrder || !servesSelectedZone ? 'opacity-85' : ''
      }`}
    >
      <div className="relative aspect-[16/10] w-full bg-[#FFF8F8] overflow-hidden">
        <button
          type="button"
          onClick={onSelect}
          className="w-full h-full block cursor-pointer"
        >
          {restaurant.imageUrl && !imgFailed ? (
            <img
              src={restaurant.imageUrl}
              alt={restaurant.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-[#777777]">
              <UtensilsCrossed className="w-7 h-7 mb-2 text-[#E9232E]" />
              <span className="text-xs font-semibold">{restaurant.name}</span>
            </div>
          )}
        </button>

        {/* Status / Offer overlay */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {!eff.canOrder ? (
            <span className="px-2.5 py-1 rounded-lg bg-[#171717]/85 text-white text-[11px] font-bold">
              {eff.label}
            </span>
          ) : eff.status === 'busy' ? (
            <span className="px-2.5 py-1 rounded-lg bg-[#FF8A24] text-white text-[11px] font-bold">
              High Demand
            </span>
          ) : restaurant.offerBadge ? (
            <span className="px-2.5 py-1 rounded-lg bg-[#E9232E] text-white text-[11px] font-bold shadow-xs">
              {restaurant.offerBadge}
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          aria-label={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
          className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/95 shadow-sm flex items-center justify-center text-[#E9232E] hover:scale-105 transition-transform cursor-pointer"
        >
          <Heart
            className={`w-4 h-4 ${isFavorite ? 'fill-[#E9232E] text-[#E9232E]' : 'text-[#777777]'}`}
          />
        </button>
      </div>

      <button
        type="button"
        onClick={onSelect}
        className="p-4 text-left flex-1 flex flex-col justify-between gap-2.5 cursor-pointer"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[#171717] leading-snug">
              {restaurant.name}
            </h3>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#171717] font-mono-nums shrink-0">
              <Star className="w-3.5 h-3.5 fill-[#FF8A24] text-[#FF8A24]" />
              {restaurant.rating.toFixed(1)}
              <span className="text-[#777777] font-normal">
                ({restaurant.reviewCount >= 1000
                  ? `${(restaurant.reviewCount / 1000).toFixed(1)}k+`
                  : restaurant.reviewCount})
              </span>
            </span>
          </div>
          {restaurant.description && (
            <p className="mt-1 text-xs text-[#777777] line-clamp-2 leading-relaxed">
              {restaurant.description}
            </p>
          )}
          {!servesSelectedZone && (
            <p className="mt-1.5 text-[11px] font-semibold text-[#E9232E] inline-flex items-center gap-1">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Outside selected delivery zone
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0DCDC]/70 text-xs">
          <div className="flex items-center gap-2 text-[#777777]">
            <span>{restaurant.cuisine}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-nums inline-flex items-center gap-0.5">
              <Clock className="w-3 h-3" />
              {restaurant.prepTimeMin}–{restaurant.prepTimeMin + 10}m
            </span>
            {restaurant.minOrderAmount ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-nums">Min {formatCurrency(restaurant.minOrderAmount)}</span>
              </>
            ) : null}
          </div>
          <span
            className={`font-bold font-mono-nums shrink-0 ${
              restaurant.deliveryFee === 0 ? 'text-[#16A34A]' : 'text-[#E9232E]'
            }`}
          >
            {restaurant.deliveryFee === 0
              ? 'Free'
              : formatCurrency(restaurant.deliveryFee)}
          </span>
        </div>
      </button>
    </div>
  );
}
