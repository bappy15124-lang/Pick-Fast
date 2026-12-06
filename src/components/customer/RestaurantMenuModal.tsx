import { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Flag,
  Heart,
  MapPin,
  Minus,
  Plus,
  ShoppingCart,
  Sliders,
  Star,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { extractDate, formatCurrency, formatDhakaDateTime, roundCurrency } from '../../lib/validation';
import {
  CartItem,
  MenuAddon,
  MenuItem,
  MenuVariant,
  Restaurant,
  Review,
} from '../../types/domain';
import { getRestaurantEffectiveStatus } from './BrowseRestaurants';
import { FoodDetailModal } from './FoodDetailModal';

interface RestaurantMenuModalProps {
  restaurant: Restaurant;
  cart: CartItem[];
  isFavorite: boolean;
  favoriteFoodIds: string[];
  onToggleFavorite: () => void;
  onToggleFavoriteFood: (restaurant: Restaurant, item: MenuItem) => void;
  onAddToCart: (payload: {
    restaurant: Restaurant;
    item: MenuItem;
    quantity: number;
    selectedVariant?: MenuVariant;
    selectedAddons?: MenuAddon[];
    spiceLevel?: string;
    notes?: string;
  }) => void;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onViewCart: () => void;
  onClose: () => void;
}

type DetailTab = 'menu' | 'reviews' | 'info';

export function RestaurantMenuModal({
  restaurant,
  cart,
  isFavorite,
  favoriteFoodIds,
  onToggleFavorite,
  onToggleFavoriteFood,
  onAddToCart,
  onUpdateQty,
  onViewCart,
  onClose,
}: RestaurantMenuModalProps) {
  const { user } = useAuth();
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<DetailTab>('menu');
  const [imgFailed, setImgFailed] = useState(false);
  const [detailItem, setDetailItem] = useState<MenuItem | null>(null);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportNotice, setReportNotice] = useState('');

  const eff = getRestaurantEffectiveStatus(restaurant);

  useEffect(() => {
    let cancelled = false;
    async function loadMenuAndReviews() {
      setLoading(true);
      const menuPath = `restaurants/${restaurant.id}/menu_items`;
      try {
        const [menuSnap, revSnap] = await Promise.all([
          getDocs(query(collection(db, menuPath), where('price', '>', 0), limit(60))),
          getDocs(
            query(
              collection(db, 'reviews'),
              where('restaurantId', '==', restaurant.id),
              limit(30)
            )
          ),
        ]);
        if (cancelled) return;
        setMenuItems(menuSnap.docs.map((d) => ({ ...(d.data() as Omit<MenuItem, 'id'>), id: d.id })));
        const sortedReviews = revSnap.docs
          .map((d) => ({ ...(d.data() as Omit<Review, 'id'>), id: d.id }))
          .sort((a, b) => {
            const ta = extractDate(a.createdAt)?.getTime() ?? 0;
            const tb = extractDate(b.createdAt)?.getTime() ?? 0;
            return tb - ta;
          });
        setReviews(sortedReviews);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, menuPath);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadMenuAndReviews();
    return () => {
      cancelled = true;
    };
  }, [restaurant.id]);

  const handleReportReview = async (reviewId: string) => {
    if (!user) return;
    setReportingId(reviewId);
    setReportNotice('');
    try {
      await addDoc(collection(db, 'review_reports'), {
        reviewId,
        reporterId: user.uid,
        reason: 'Flagged by customer for moderation',
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      setReportNotice('Review reported to PICE FAST moderation team.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'review_reports');
    } finally {
      setReportingId(null);
    }
  };

  const restaurantCartItems = cart.filter((c) => c.restaurant.id === restaurant.id);
  const cartCount = restaurantCartItems.reduce((sum, item) => sum + item.quantity, 0);
  const cartTotal = roundCurrency(
    restaurantCartItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-2xl max-h-[94vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl border border-[#F0DCDC]">
        {/* Cover Image */}
        <div className="relative h-48 sm:h-56 bg-[#171717] shrink-0">
          {restaurant.imageUrl && !imgFailed ? (
            <img
              src={restaurant.imageUrl}
              alt={restaurant.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#2A080A] text-white/60">
              <UtensilsCrossed className="w-10 h-10" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/30" />

          <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to restaurants"
              className="w-10 h-10 rounded-full bg-white text-[#171717] flex items-center justify-center shadow-md hover:bg-[#FFF8F8] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={isFavorite ? 'Remove favorite' : 'Add favorite'}
              className="w-10 h-10 rounded-full bg-white text-[#E9232E] flex items-center justify-center shadow-md hover:bg-[#FFF8F8] cursor-pointer"
            >
              <Heart className={`w-5 h-5 ${isFavorite ? 'fill-[#E9232E]' : 'text-[#777777]'}`} />
            </button>
          </div>
        </div>

        {/* Summary + Tabs */}
        <div className="bg-white px-5 pt-4 pb-2 border-b border-[#F0DCDC] shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#171717]">
                  {restaurant.name}
                </h2>
                {!eff.canOrder && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#E9232E] text-white text-[11px] font-bold">
                    {eff.label}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#777777]">
                <span className="inline-flex items-center gap-1 font-bold text-[#171717]">
                  <Star className="w-3.5 h-3.5 fill-[#FF8A24] text-[#FF8A24]" />
                  {restaurant.rating.toFixed(1)} ({restaurant.reviewCount.toLocaleString()}+ reviews)
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#16A34A]">
                  {restaurant.deliveryFee === 0
                    ? 'Free Delivery'
                    : `${formatCurrency(restaurant.deliveryFee)} Base Fee`}
                </span>
                {restaurant.minOrderAmount ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#171717]">
                      Min {formatCurrency(restaurant.minOrderAmount)}
                    </span>
                  </>
                ) : null}
              </div>
            </div>
            <span className="text-xs font-semibold text-[#171717] font-mono-nums shrink-0 inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#E9232E]" />
              {restaurant.prepTimeMin}–{restaurant.prepTimeMin + 10} min
            </span>
          </div>

          {!eff.canOrder && (
            <div className="mt-3 bg-[#FFF8F8] border border-[#E9232E]/40 rounded-xl p-2.5 text-xs text-[#E9232E] font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                This kitchen is currently {eff.label.toLowerCase()} and not accepting orders.
              </span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 mt-4">
            {(['menu', 'reviews', 'info'] as DetailTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`min-h-[40px] text-xs sm:text-sm font-bold capitalize border-b-2 transition-colors cursor-pointer ${
                  activeTab === tab
                    ? 'border-[#E9232E] text-[#E9232E]'
                    : 'border-transparent text-[#777777] hover:text-[#171717]'
                }`}
              >
                {tab === 'reviews' ? `Reviews (${reviews.length})` : tab}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-[#FFF8F8]/50">
          {activeTab === 'menu' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-[#171717]">Our Menu</h3>
              {loading ? (
                <p className="text-sm text-[#777777] py-8 text-center">Loading menu items...</p>
              ) : menuItems.length === 0 ? (
                <p className="text-sm text-[#777777] py-8 text-center">
                  No menu items available for this restaurant right now.
                </p>
              ) : (
                <div className="space-y-3">
                  {menuItems.map((item) => {
                    const effectivePrice =
                      item.discountPrice && item.discountPrice < item.price
                        ? item.discountPrice
                        : item.price;
                    const hasCustomizations =
                      (item.variants?.length ?? 0) > 0 ||
                      (item.addons?.length ?? 0) > 0 ||
                      (item.spiceLevels?.length ?? 0) > 0;
                    const matchingCart = cart.filter((c) => c.menuItem.id === item.id);
                    const totalQty = matchingCart.reduce((s, c) => s + c.quantity, 0);

                    return (
                      <div
                        key={item.id}
                        className="bg-white border border-[#F0DCDC] rounded-2xl p-3 flex items-center justify-between gap-3.5"
                      >
                        <button
                          type="button"
                          onClick={() => setDetailItem(item)}
                          className="w-20 h-20 rounded-xl bg-[#FFF8F8] overflow-hidden shrink-0 border border-[#F0DCDC]/60 cursor-pointer"
                        >
                          {item.imageUrl || restaurant.imageUrl ? (
                            <img
                              src={item.imageUrl || restaurant.imageUrl}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#E9232E]">
                              <UtensilsCrossed className="w-6 h-6" />
                            </div>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setDetailItem(item)}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <h4 className="font-display text-sm sm:text-base font-bold text-[#171717] truncate">
                              {item.name}
                            </h4>
                            {item.isBestSelling && (
                              <span className="text-[10px] font-bold text-[#FF8A24] shrink-0">
                                ★ Best
                              </span>
                            )}
                          </div>
                          {item.description && (
                            <p className="mt-0.5 text-xs text-[#777777] line-clamp-2 leading-snug">
                              {item.description}
                            </p>
                          )}
                          <div className="mt-1.5 flex items-center gap-2">
                            <span className="text-sm font-extrabold text-[#171717] font-mono-nums">
                              {formatCurrency(effectivePrice)}
                            </span>
                            {item.discountPrice && item.discountPrice < item.price && (
                              <span className="text-xs text-[#777777] line-through font-mono-nums">
                                {formatCurrency(item.price)}
                              </span>
                            )}
                            {hasCustomizations && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#E9232E]">
                                <Sliders className="w-2.5 h-2.5" /> Customize
                              </span>
                            )}
                          </div>
                        </button>

                        <div className="shrink-0">
                          {!item.isAvailable ? (
                            <span className="text-xs font-semibold text-[#777777]">Sold Out</span>
                          ) : !eff.canOrder ? (
                            <span className="text-xs font-semibold text-[#777777]">Closed</span>
                          ) : totalQty > 0 && !hasCustomizations ? (
                            <div className="inline-flex items-center gap-1.5 bg-[#FFF8F8] border border-[#E9232E] rounded-xl p-1">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(matchingCart[0].cartKey, -1)}
                                aria-label="Decrease quantity"
                                className="w-8 h-8 rounded-lg bg-white text-[#E9232E] flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-6 text-center text-xs font-bold text-[#171717] font-mono-nums">
                                {totalQty}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(matchingCart[0].cartKey, 1)}
                                aria-label="Increase quantity"
                                className="w-8 h-8 rounded-lg bg-[#E9232E] text-white flex items-center justify-center cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (hasCustomizations) {
                                  setDetailItem(item);
                                } else {
                                  onAddToCart({ restaurant, item, quantity: 1 });
                                }
                              }}
                              aria-label={`Add ${item.name} to cart`}
                              className="w-10 h-10 rounded-xl bg-[#E9232E] hover:bg-[#D71920] text-white flex items-center justify-center shadow-xs transition-colors cursor-pointer relative"
                            >
                              <Plus className="w-5 h-5" />
                              {totalQty > 0 && (
                                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF8A24] text-white text-[10px] font-bold flex items-center justify-center">
                                  {totalQty}
                                </span>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="space-y-3">
              <div className="bg-white border border-[#F0DCDC] rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <p className="font-display text-2xl font-extrabold text-[#171717] font-mono-nums">
                    {restaurant.rating.toFixed(1)} / 5.0
                  </p>
                  <p className="text-xs text-[#777777]">
                    {reviews.length > 0
                      ? `${reviews.length} recent verified order review${reviews.length > 1 ? 's' : ''}`
                      : `Overall rating (${restaurant.reviewCount.toLocaleString()}+ orders)`}
                  </p>
                </div>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${
                        s <= Math.round(restaurant.rating)
                          ? 'fill-[#FF8A24] text-[#FF8A24]'
                          : 'text-[#F0DCDC]'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {reportNotice && (
                <p className="text-xs font-semibold text-[#16A34A] bg-emerald-50 border border-[#16A34A]/30 rounded-xl px-3.5 py-2">
                  {reportNotice}
                </p>
              )}

              {reviews.length === 0 ? (
                <div className="bg-white border border-[#F0DCDC] rounded-2xl p-6 text-center text-xs text-[#777777]">
                  No written customer reviews submitted yet. Verified reviews appear after order delivery.
                </div>
              ) : (
                reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="bg-white border border-[#F0DCDC] rounded-2xl p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#171717]">{rev.customerName}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[#777777]">{formatDhakaDateTime(rev.createdAt)}</span>
                        <button
                          type="button"
                          disabled={reportingId === rev.id}
                          onClick={() => void handleReportReview(rev.id)}
                          aria-label="Report spam review"
                          className="text-[#777777] hover:text-[#E9232E] cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3 h-3 ${
                            s <= rev.rating ? 'fill-[#FF8A24] text-[#FF8A24]' : 'text-[#F0DCDC]'
                          }`}
                        />
                      ))}
                    </div>
                    {rev.comment && (
                      <p className="text-xs text-[#777777] leading-relaxed">{rev.comment}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'info' && (
            <div className="bg-white border border-[#F0DCDC] rounded-2xl p-5 space-y-4 text-sm">
              <div>
                <p className="text-xs font-semibold text-[#777777]">Kitchen Address</p>
                <p className="mt-1 font-semibold text-[#171717] flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#E9232E] shrink-0" />
                  {restaurant.address}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4 pt-3 border-t border-[#F0DCDC]">
                <div>
                  <p className="text-xs text-[#777777]">Cuisine</p>
                  <p className="mt-0.5 font-bold text-[#171717]">{restaurant.cuisine}</p>
                </div>
                <div>
                  <p className="text-xs text-[#777777]">Operational Status</p>
                  <p className={`mt-0.5 font-bold ${eff.canOrder ? 'text-[#16A34A]' : 'text-[#E9232E]'}`}>
                    {eff.label}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#777777]">Opening Hours (Asia/Dhaka)</p>
                  <p className="mt-0.5 font-semibold text-[#171717]">
                    {restaurant.openingHours || '10:00 AM'} – {restaurant.closingHours || '11:00 PM'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#777777]">Minimum Order</p>
                  <p className="mt-0.5 font-semibold text-[#171717] font-mono-nums">
                    {restaurant.minOrderAmount ? formatCurrency(restaurant.minOrderAmount) : 'No Minimum'}
                  </p>
                </div>
              </div>
              {restaurant.description && (
                <div className="pt-3 border-t border-[#F0DCDC]">
                  <p className="text-xs text-[#777777]">{restaurant.description}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Red Bottom View Cart Bar */}
        {cartCount > 0 && (
          <div className="p-3 bg-white border-t border-[#F0DCDC] shrink-0">
            <button
              type="button"
              onClick={onViewCart}
              className="w-full min-h-[48px] px-5 rounded-xl bg-[#E9232E] hover:bg-[#D71920] text-white flex items-center justify-between text-sm font-bold shadow-sm transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 font-mono-nums">
                <ShoppingCart className="w-4 h-4" />
                {cartCount} {cartCount === 1 ? 'item' : 'items'} | {formatCurrency(cartTotal)}
              </span>
              <span className="inline-flex items-center gap-1">
                View Cart
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>
          </div>
        )}
      </div>

      {detailItem && (
        <FoodDetailModal
          restaurant={restaurant}
          item={detailItem}
          isFavoriteFood={favoriteFoodIds.includes(detailItem.id)}
          canOrder={eff.canOrder}
          onToggleFavoriteFood={() => onToggleFavoriteFood(restaurant, detailItem)}
          onAddCustomizedToCart={(payload) => onAddToCart(payload)}
          onClose={() => setDetailItem(null)}
        />
      )}
    </div>
  );
}
