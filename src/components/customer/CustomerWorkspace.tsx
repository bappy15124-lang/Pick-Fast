import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Heart, Home, Package, ShoppingBag, User as UserIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { extractDate, roundCurrency } from '../../lib/validation';
import {
  AppNotification,
  Banner,
  CartItem,
  Category,
  Coupon,
  CustomerAddress,
  MenuAddon,
  MenuItem,
  MenuVariant,
  Order,
  PlatformSetting,
  RefundRequest,
  Restaurant,
  ServiceArea,
  UserFavorite,
} from '../../types/domain';
import { PiceFastLogo } from '../ui/BrandAssets';
import { ConfirmationDialog } from '../ui/DesignSystem';
import { AddressBookView } from './AddressBookView';
import { BrowseRestaurants, getRestaurantEffectiveStatus } from './BrowseRestaurants';
import { CartCheckoutDrawer } from './CartCheckoutDrawer';
import { CustomerProfileView } from './CustomerProfileView';
import { FavoritesView } from './FavoritesView';
import { OrdersTrackingView } from './OrdersTrackingView';
import { RestaurantMenuModal } from './RestaurantMenuModal';
import { WalletAndSupportView } from './WalletAndSupportView';

type CustomerTab = 'home' | 'orders' | 'favorites' | 'profile' | 'addresses' | 'support';

interface CustomerWorkspaceProps {
  onOpenJoinRider: () => void;
}

interface PendingCartAddition {
  restaurant: Restaurant;
  item: MenuItem;
  quantity: number;
  selectedVariant?: MenuVariant;
  selectedAddons?: MenuAddon[];
  spiceLevel?: string;
  notes?: string;
}

export function CustomerWorkspace({ onOpenJoinRider }: CustomerWorkspaceProps) {
  const { user } = useAuth();
  const { t } = useI18n();

  const [activeTab, setActiveTab] = useState<CustomerTab>('home');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loadingRestaurants, setLoadingRestaurants] = useState(true);
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);

  const [serviceAreas, setServiceAreas] = useState<ServiceArea[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState<string>('');
  const [banners, setBanners] = useState<Banner[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [platformSetting, setPlatformSetting] = useState<PlatformSetting | null>(null);

  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [favorites, setFavorites] = useState<UserFavorite[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [refundRequests, setRefundRequests] = useState<RefundRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [pendingSwitchAddition, setPendingSwitchAddition] =
    useState<PendingCartAddition | null>(null);
  const [reorderToast, setReorderToast] = useState('');

  const uid = user?.uid ?? null;

  // Public catalog, Alamdanga zones, banners, categories, coupons & platform settings
  useEffect(() => {
    const unsubRest = onSnapshot(
      query(collection(db, 'restaurants'), where('rating', '>=', 0), limit(40)),
      (snap) => {
        setRestaurants(
          snap.docs.map((d) => ({ ...(d.data() as Omit<Restaurant, 'id'>), id: d.id }))
        );
        setLoadingRestaurants(false);
      },
      (err) => {
        setLoadingRestaurants(false);
        handleFirestoreError(err, OperationType.LIST, 'restaurants');
      }
    );

    const unsubZones = onSnapshot(
      query(collection(db, 'service_areas'), where('isActive', '==', true), limit(30)),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<ServiceArea, 'id'>), id: d.id }));
        setServiceAreas(list);
        setSelectedZoneId((prev) => prev || list[0]?.id || '');
      },
      () => {}
    );

    const unsubBanners = onSnapshot(
      query(collection(db, 'banners'), where('isActive', '==', true), limit(10)),
      (snap) => {
        setBanners(snap.docs.map((d) => ({ ...(d.data() as Omit<Banner, 'id'>), id: d.id })));
      },
      () => {}
    );

    const unsubCats = onSnapshot(
      query(collection(db, 'categories'), where('isActive', '==', true), limit(20)),
      (snap) => {
        setCategories(snap.docs.map((d) => ({ ...(d.data() as Omit<Category, 'id'>), id: d.id })));
      },
      () => {}
    );

    const unsubCoupons = onSnapshot(
      query(collection(db, 'coupons'), where('isActive', '==', true), limit(20)),
      (snap) => {
        setCoupons(snap.docs.map((d) => ({ ...(d.data() as Omit<Coupon, 'id'>), id: d.id })));
      },
      () => {}
    );

    const unsubSettings = onSnapshot(
      doc(db, 'platform_settings', 'delivery'),
      (snap) => {
        setPlatformSetting(
          snap.exists()
            ? ({ ...(snap.data() as Omit<PlatformSetting, 'id'>), id: snap.id })
            : null
        );
      },
      () => {}
    );

    return () => {
      unsubRest();
      unsubZones();
      unsubBanners();
      unsubCats();
      unsubCoupons();
      unsubSettings();
    };
  }, []);

  // User-scoped subscriptions
  useEffect(() => {
    if (!uid) return;

    const addrPath = `users/${uid}/addresses`;
    const unsubAddr = onSnapshot(
      query(collection(db, addrPath), limit(20)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as Omit<CustomerAddress, 'id'>),
          id: d.id,
        }));
        setAddresses(list);
        const def = list.find((a) => a.isDefault) || list[0];
        if (def?.zoneId) setSelectedZoneId(def.zoneId);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, addrPath)
    );

    const favPath = `users/${uid}/favorites`;
    const unsubFav = onSnapshot(
      query(collection(db, favPath), limit(50)),
      (snap) => {
        setFavorites(
          snap.docs.map((d) => ({ ...(d.data() as Omit<UserFavorite, 'id'>), id: d.id }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, favPath)
    );

    const ordQuery = query(
      collection(db, 'orders'),
      where('customerId', '==', uid),
      limit(40)
    );
    const unsubOrders = onSnapshot(
      ordQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<Order, 'id'>), id: d.id }))
          .sort((a, b) => {
            const ta = extractDate(a.createdAt)?.getTime() ?? 0;
            const tb = extractDate(b.createdAt)?.getTime() ?? 0;
            return tb - ta;
          });
        setOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubRefunds = onSnapshot(
      query(
        collection(db, 'refund_requests'),
        where('customerId', '==', uid),
        limit(25)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<RefundRequest, 'id'>), id: d.id }))
          .sort((a, b) => {
            const ta = extractDate(a.createdAt)?.getTime() ?? 0;
            const tb = extractDate(b.createdAt)?.getTime() ?? 0;
            return tb - ta;
          });
        setRefundRequests(list);
      },
      () => {}
    );

    const unsubNotifs = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('userId', '==', uid),
        limit(30)
      ),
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
      () => {}
    );

    return () => {
      unsubAddr();
      unsubFav();
      unsubOrders();
      unsubRefunds();
      unsubNotifs();
    };
  }, [uid]);

  const favoriteRestaurantIds = favorites
    .filter((f) => f.targetType === 'restaurant')
    .map((f) => f.targetId);

  const favoriteFoodIds = favorites
    .filter((f) => f.targetType === 'food')
    .map((f) => f.targetId);

  const handleToggleFavoriteRestaurant = async (restaurant: Restaurant) => {
    if (!uid) return;
    const favId = `rest_${restaurant.id}`;
    const existing = favorites.find((f) => f.id === favId);
    try {
      if (existing) {
        await deleteDoc(doc(db, 'users', uid, 'favorites', favId));
      } else {
        await setDoc(doc(db, 'users', uid, 'favorites', favId), {
          userId: uid,
          targetType: 'restaurant',
          targetId: restaurant.id,
          restaurantId: restaurant.id,
          name: restaurant.name.slice(0, 120),
          imageUrl: restaurant.imageUrl || '',
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/favorites/${favId}`);
    }
  };

  const handleToggleFavoriteFood = async (restaurant: Restaurant, item: MenuItem) => {
    if (!uid) return;
    const favId = `food_${item.id}`;
    const existing = favorites.find((f) => f.id === favId);
    const effectivePrice =
      item.discountPrice && item.discountPrice < item.price ? item.discountPrice : item.price;
    try {
      if (existing) {
        await deleteDoc(doc(db, 'users', uid, 'favorites', favId));
      } else {
        await setDoc(doc(db, 'users', uid, 'favorites', favId), {
          userId: uid,
          targetType: 'food',
          targetId: item.id,
          restaurantId: restaurant.id,
          name: item.name.slice(0, 120),
          imageUrl: item.imageUrl || restaurant.imageUrl || '',
          price: effectivePrice,
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/favorites/${favId}`);
    }
  };

  const handleRemoveFavoriteDoc = async (favId: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'users', uid, 'favorites', favId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/favorites/${favId}`);
    }
  };

  const commitAddToCart = (addition: PendingCartAddition, resetExisting: boolean) => {
    const {
      restaurant,
      item,
      quantity,
      selectedVariant,
      selectedAddons = [],
      spiceLevel,
      notes,
    } = addition;

    const basePrice =
      item.discountPrice && item.discountPrice < item.price ? item.discountPrice : item.price;
    const unitPrice = roundCurrency(
      basePrice +
        (selectedVariant?.priceDelta ?? 0) +
        selectedAddons.reduce((s, a) => s + a.price, 0)
    );
    const addonKey = selectedAddons
      .map((a) => a.id)
      .sort()
      .join(',');
    const cartKey = `${item.id}::${selectedVariant?.id ?? 'base'}::${addonKey}::${
      spiceLevel ?? 'std'
    }::${notes ?? ''}`;

    setCart((prev) => {
      const base = resetExisting ? [] : prev;
      const existing = base.find((c) => c.cartKey === cartKey);
      if (existing) {
        return base.map((c) =>
          c.cartKey === cartKey ? { ...c, quantity: c.quantity + quantity } : c
        );
      }
      return [
        ...base,
        {
          cartKey,
          restaurant,
          menuItem: item,
          quantity,
          selectedVariant,
          selectedAddons,
          spiceLevel,
          unitPrice,
          notes,
        },
      ];
    });
  };

  const handleAddToCart = (addition: PendingCartAddition) => {
    if (cart.length > 0 && cart[0].restaurant.id !== addition.restaurant.id) {
      setPendingSwitchAddition(addition);
      return;
    }
    commitAddToCart(addition, false);
  };

  const handleUpdateQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.cartKey === cartKey ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const handleRemoveItem = (cartKey: string) => {
    setCart((prev) => prev.filter((c) => c.cartKey !== cartKey));
  };

  const handleReorder = async (order: Order) => {
    setReorderToast('');
    try {
      const restSnap = await getDoc(doc(db, 'restaurants', order.restaurantId));
      if (!restSnap.exists()) {
        setReorderToast('This restaurant is no longer available.');
        return;
      }
      const liveRest = { ...(restSnap.data() as Omit<Restaurant, 'id'>), id: restSnap.id };
      const eff = getRestaurantEffectiveStatus(liveRest);
      if (!eff.canOrder) {
        setReorderToast(`${liveRest.name} is currently ${eff.label.toLowerCase()}.`);
        return;
      }

      const menuSnap = await getDocs(
        query(collection(db, 'restaurants', liveRest.id, 'menu_items'), where('price', '>', 0), limit(60))
      );
      const liveItems = menuSnap.docs.map((d) => ({
        ...(d.data() as Omit<MenuItem, 'id'>),
        id: d.id,
      }));

      const nextCart: CartItem[] = [];
      let skipped = 0;

      for (const oldItem of order.items) {
        const matched = liveItems.find((m) => m.id === oldItem.menuItemId);
        if (!matched || !matched.isAvailable) {
          skipped += 1;
          continue;
        }
        const effectivePrice =
          matched.discountPrice && matched.discountPrice < matched.price
            ? matched.discountPrice
            : matched.price;
        nextCart.push({
          cartKey: `${matched.id}::reorder`,
          menuItem: matched,
          restaurant: liveRest,
          quantity: oldItem.quantity,
          unitPrice: effectivePrice,
          notes: oldItem.notes,
        });
      }

      if (nextCart.length === 0) {
        setReorderToast('None of the items from that order are currently available.');
        return;
      }

      setCart(nextCart);
      setCartOpen(true);
      if (skipped > 0) {
        setReorderToast(
          `${skipped} item(s) were unavailable and skipped; active prices revalidated.`
        );
      }
    } catch {
      setReorderToast('Unable to revalidate previous order items.');
    }
  };

  const handleMarkNotificationRead = async (notifId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
    } catch {
      // Ignore transient errors
    }
  };

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const n of unread) {
        batch.update(doc(db, 'notifications', n.id), { isRead: true });
      }
      await batch.commit();
    } catch {
      // Ignore transient errors
    }
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const bottomNavItems: { id: CustomerTab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: t('home'), icon: Home },
    { id: 'orders', label: t('orders'), icon: Package },
    { id: 'favorites', label: t('favorites'), icon: Heart },
    { id: 'profile', label: t('profile'), icon: UserIcon },
  ];

  const desktopNavItems: { id: CustomerTab; label: string }[] = [
    { id: 'home', label: t('home') },
    { id: 'orders', label: t('orders') },
    { id: 'favorites', label: t('favorites') },
    { id: 'addresses', label: t('addresses') },
    { id: 'support', label: t('support') },
    { id: 'profile', label: t('profile') },
  ];

  return (
    <div className="min-h-screen bg-[#FFF8F8] pb-24 md:pb-10">
      {/* Desktop Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#F0DCDC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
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

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="min-h-[40px] px-4 rounded-xl bg-[#E9232E] hover:bg-[#D71920] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 shadow-xs transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>{t('cart')}</span>
            <span className="font-mono-nums">({cartCount})</span>
          </button>
        </div>
      </header>

      {reorderToast && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3">
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between">
            <span>{reorderToast}</span>
            <button
              type="button"
              onClick={() => setReorderToast('')}
              className="underline font-bold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7">
        {activeTab === 'home' && (
          <BrowseRestaurants
            restaurants={restaurants}
            loading={loadingRestaurants}
            serviceAreas={serviceAreas}
            selectedZoneId={selectedZoneId}
            onSelectZone={setSelectedZoneId}
            banners={banners}
            categories={categories}
            addresses={addresses}
            orders={orders}
            notifications={notifications}
            favoriteRestaurantIds={favoriteRestaurantIds}
            onToggleFavorite={(r) => void handleToggleFavoriteRestaurant(r)}
            onSelectRestaurant={(r) => setSelectedRestaurant(r)}
            onOpenAddresses={() => setActiveTab('addresses')}
            onSelectOrder={(orderId) => {
              setSelectedOrderId(orderId);
              setActiveTab('orders');
            }}
            onMarkNotificationRead={(id) => void handleMarkNotificationRead(id)}
            onMarkAllRead={() => void handleMarkAllRead()}
            onQuickReorder={(ord) => void handleReorder(ord)}
          />
        )}

        {activeTab === 'orders' && (
          <OrdersTrackingView
            orders={orders}
            refundRequests={refundRequests}
            selectedOrderId={selectedOrderId}
            onSelectOrder={(id) => setSelectedOrderId(id)}
            onContactSupport={() => setActiveTab('support')}
            onReorder={(ord) => void handleReorder(ord)}
          />
        )}

        {activeTab === 'favorites' && (
          <FavoritesView
            restaurants={restaurants}
            favorites={favorites}
            onToggleFavoriteRestaurant={(r) => void handleToggleFavoriteRestaurant(r)}
            onRemoveFavoriteDoc={(favId) => void handleRemoveFavoriteDoc(favId)}
            onSelectRestaurant={(r) => setSelectedRestaurant(r)}
            onBrowseHome={() => setActiveTab('home')}
          />
        )}

        {activeTab === 'addresses' && (
          <AddressBookView addresses={addresses} serviceAreas={serviceAreas} />
        )}

        {activeTab === 'support' && <WalletAndSupportView userRole="customer" orders={orders} />}

        {activeTab === 'profile' && (
          <CustomerProfileView
            onOpenJoinRider={onOpenJoinRider}
            onOpenAddresses={() => setActiveTab('addresses')}
            onOpenSupport={() => setActiveTab('support')}
            orders={orders}
          />
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#F0DCDC] pb-safe shadow-sm">
        <div className="grid grid-cols-4 h-16">
          {bottomNavItems.map((item) => {
            const Icon = item.icon;
            const active =
              activeTab === item.id ||
              (item.id === 'profile' && (activeTab === 'addresses' || activeTab === 'support'));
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

      {/* Restaurant Menu & Customization Modal */}
      {selectedRestaurant && (
        <RestaurantMenuModal
          restaurant={selectedRestaurant}
          cart={cart}
          isFavorite={favoriteRestaurantIds.includes(selectedRestaurant.id)}
          favoriteFoodIds={favoriteFoodIds}
          onToggleFavorite={() => void handleToggleFavoriteRestaurant(selectedRestaurant)}
          onToggleFavoriteFood={(r, it) => void handleToggleFavoriteFood(r, it)}
          onAddToCart={handleAddToCart}
          onUpdateQty={handleUpdateQty}
          onViewCart={() => {
            setSelectedRestaurant(null);
            setCartOpen(true);
          }}
          onClose={() => setSelectedRestaurant(null)}
        />
      )}

      {/* Checkout Drawer */}
      <CartCheckoutDrawer
        open={cartOpen}
        cart={cart}
        addresses={addresses}
        serviceAreas={serviceAreas}
        coupons={coupons}
        platformSetting={platformSetting}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onOrderPlaced={(orderId) => {
          setSelectedOrderId(orderId);
          setActiveTab('orders');
        }}
        onClose={() => setCartOpen(false)}
      />

      {/* Single-Restaurant Cart Switch Confirmation Dialog */}
      <ConfirmationDialog
        open={Boolean(pendingSwitchAddition)}
        title="Start a New Cart?"
        message={`Your cart already contains items from ${
          cart[0]?.restaurant.name ?? 'another kitchen'
        }. Adding from ${
          pendingSwitchAddition?.restaurant.name ?? 'this restaurant'
        } will clear your previous items.`}
        confirmLabel="Replace Cart"
        onConfirm={() => {
          if (pendingSwitchAddition) {
            commitAddToCart(pendingSwitchAddition, true);
          }
          setPendingSwitchAddition(null);
        }}
        onCancel={() => setPendingSwitchAddition(null)}
      />
    </div>
  );
}
