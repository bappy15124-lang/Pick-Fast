import React, { useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  ShoppingCart,
  Tag,
  Trash2,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  clampString,
  formatCurrency,
  generateSafeId,
  isValidBangladeshPhone,
  normalizeBangladeshPhone,
  roundCurrency,
} from '../../lib/validation';
import {
  CartItem,
  Coupon,
  CustomerAddress,
  MenuItem,
  PaymentMethod,
  PlatformSetting,
  Restaurant,
  ServiceArea,
} from '../../types/domain';
import { PrimaryButton } from '../ui/DesignSystem';
import { getRestaurantEffectiveStatus } from './BrowseRestaurants';

interface CartCheckoutDrawerProps {
  open: boolean;
  cart: CartItem[];
  addresses: CustomerAddress[];
  serviceAreas: ServiceArea[];
  coupons: Coupon[];
  platformSetting: PlatformSetting | null;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onClearCart: () => void;
  onOrderPlaced: (orderId: string) => void;
  onClose: () => void;
}

type CheckoutStep = 'cart' | 'address' | 'payment';

export function CartCheckoutDrawer({
  open,
  cart,
  addresses,
  serviceAreas,
  coupons,
  platformSetting,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOrderPlaced,
  onClose,
}: CartCheckoutDrawerProps) {
  const { user, userProfile, privateInfo, isAccountRestricted } = useAuth();
  const { t } = useI18n();
  const isOnline = useOnlineStatus();

  const [step, setStep] = useState<CheckoutStep>('cart');
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const [toppingUp, setToppingUp] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Promo coupon state
  const [promoInput, setPromoInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [promoMsg, setPromoMsg] = useState('');
  const [applyingPromo, setApplyingPromo] = useState(false);

  // Quick Add Address in Step 2 (Zone-first, zero paid API dependency)
  const [addingAddress, setAddingAddress] = useState(false);
  const [newLabel, setNewLabel] = useState('Home');
  const [newZoneId, setNewZoneId] = useState(serviceAreas[0]?.id ?? '');
  const [newRoad, setNewRoad] = useState('');
  const [newHouse, setNewHouse] = useState('');
  const [newPhone, setNewPhone] = useState(privateInfo?.phone ?? '');
  const [savingAddr, setSavingAddr] = useState(false);

  // Idempotency key per cart checkout attempt
  const idempotencyKeyRef = useRef<string>(generateSafeId('req'));

  const restaurant = cart[0]?.restaurant ?? null;
  const subtotal = roundCurrency(
    cart.reduce((sum, entry) => sum + entry.unitPrice * entry.quantity, 0)
  );

  const activeAddress =
    addresses.find((a) => a.id === selectedAddressId) ||
    addresses.find((a) => a.isDefault) ||
    addresses[0] ||
    null;

  const activeZone =
    (activeAddress?.zoneId && serviceAreas.find((z) => z.id === activeAddress.zoneId)) ||
    serviceAreas[0] ||
    null;

  const freeThreshold =
    activeZone?.freeDeliveryThreshold ?? platformSetting?.freeDeliveryThreshold ?? 500;

  const deliveryFee = useMemo(() => {
    if (!restaurant) return 0;
    if (restaurant.deliveryFee === 0) return 0;
    if (subtotal >= freeThreshold) return 0;
    return activeZone ? activeZone.deliveryFee : restaurant.deliveryFee;
  }, [restaurant, activeZone, subtotal, freeThreshold]);

  const discount = useMemo(() => {
    if (!appliedCoupon) return 0;
    if (subtotal < appliedCoupon.minOrderAmount) return 0;
    const raw =
      appliedCoupon.discountType === 'percent'
        ? (subtotal * appliedCoupon.value) / 100
        : appliedCoupon.value;
    const capped = appliedCoupon.maxDiscount > 0 ? Math.min(raw, appliedCoupon.maxDiscount) : raw;
    return roundCurrency(Math.min(subtotal, Math.max(0, capped)));
  }, [appliedCoupon, subtotal]);

  const total = roundCurrency(Math.max(0, subtotal + deliveryFee - discount));

  if (!open) return null;

  const walletBalance = privateInfo?.walletBalance ?? 0;
  const insufficientWallet = paymentMethod === 'wallet' && walletBalance < total;
  const minOrderAmount = restaurant?.minOrderAmount ?? 0;
  const belowMinOrder = Boolean(restaurant && minOrderAmount > 0 && subtotal < minOrderAmount);

  const addressOutsideCoverage = Boolean(
    activeAddress &&
      serviceAreas.length > 0 &&
      activeAddress.zoneId &&
      !serviceAreas.some((z) => z.id === activeAddress.zoneId && z.isActive)
  );

  const restaurantRejectsZone = Boolean(
    restaurant &&
      activeZone &&
      restaurant.allowedZoneIds &&
      restaurant.allowedZoneIds.length > 0 &&
      !restaurant.allowedZoneIds.includes(activeZone.id)
  );

  const handleClose = () => {
    setStep('cart');
    setAddingAddress(false);
    setErrorMsg('');
    onClose();
  };

  const handleApplyPromo = async (explicitCode?: string) => {
    const code = (explicitCode ?? promoInput).trim().toUpperCase();
    if (!code) return;
    setPromoMsg('');
    setApplyingPromo(true);
    try {
      const snap = await getDoc(doc(db, 'coupons', code));
      if (!snap.exists()) {
        setAppliedCoupon(null);
        setPromoMsg('Promo code not found.');
        return;
      }
      const coupon = { ...(snap.data() as Omit<Coupon, 'id'>), id: snap.id };
      if (!coupon.isActive) {
        setAppliedCoupon(null);
        setPromoMsg('This promo code is currently inactive.');
        return;
      }
      if (subtotal < coupon.minOrderAmount) {
        setAppliedCoupon(null);
        setPromoMsg(
          `Minimum order of ${formatCurrency(coupon.minOrderAmount)} required for ${coupon.code}.`
        );
        return;
      }
      setAppliedCoupon(coupon);
      setPromoInput(coupon.code);
      setPromoMsg(`Applied ${coupon.code} (${coupon.title})!`);
    } catch (err) {
      setPromoMsg(err instanceof Error ? err.message : 'Failed to validate promo code.');
    } finally {
      setApplyingPromo(false);
    }
  };

  const handleSaveNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const z = serviceAreas.find((a) => a.id === newZoneId) || serviceAreas[0] || null;
    if (!z) {
      setErrorMsg('No active Alamdanga service zones available.');
      return;
    }
    if (newRoad.trim().length < 2) {
      setErrorMsg('Please enter your road or para name.');
      return;
    }
    if (newPhone.trim() && !isValidBangladeshPhone(newPhone)) {
      setErrorMsg('Enter a valid Bangladesh phone number (e.g. 01711000000).');
      return;
    }

    setErrorMsg('');
    setSavingAddr(true);
    const addrId = generateSafeId('addr');
    const isDefault = addresses.length === 0;
    const formatted = [newHouse.trim(), newRoad.trim(), z.name, 'Alamdanga, Chuadanga']
      .filter(Boolean)
      .join(', ');

    try {
      const payload: Record<string, unknown> = {
        userId: user.uid,
        label: clampString(newLabel || 'Home', 40),
        zoneId: z.id,
        areaName: z.name,
        road: clampString(newRoad, 120),
        formattedAddress: clampString(formatted, 300),
        lat: z.lat,
        lng: z.lng,
        isDefault,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (newHouse.trim()) payload.house = clampString(newHouse, 120);
      if (newPhone.trim()) {
        payload.contactPhone = clampString(normalizeBangladeshPhone(newPhone), 32);
      }
      if (deliveryNotes.trim()) payload.instructions = clampString(deliveryNotes, 250);

      await setDoc(doc(db, 'users', user.uid, 'addresses', addrId), payload);
      if (isDefault) {
        await updateDoc(doc(db, 'users', user.uid, 'private', 'profile'), {
          defaultAddressId: addrId,
          updatedAt: serverTimestamp(),
        });
      }
      setSelectedAddressId(addrId);
      setNewRoad('');
      setNewHouse('');
      setAddingAddress(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/addresses/${addrId}`);
    } finally {
      setSavingAddr(false);
    }
  };

  const handleQuickWalletTopUp = async (amount: number) => {
    if (!user || !privateInfo) return;
    setToppingUp(true);
    setErrorMsg('');
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.uid, 'private', 'profile'), {
        walletBalance: roundCurrency(privateInfo.walletBalance + amount),
        updatedAt: serverTimestamp(),
      });
      const txId = generateSafeId('tx');
      batch.set(doc(db, 'wallet_transactions', txId), {
        userId: user.uid,
        type: 'credit',
        amount,
        description: 'Quick PICE Wallet top-up at checkout',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/private/profile`);
    } finally {
      setToppingUp(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!user || !restaurant || cart.length === 0 || placing) return;
    setErrorMsg('');

    if (!isOnline) {
      setErrorMsg(t('offlineNotice'));
      return;
    }

    if (isAccountRestricted) {
      setErrorMsg('Your account is currently suspended/blocked from placing new orders.');
      return;
    }

    if (!activeAddress) {
      setErrorMsg('Please select or add a delivery address.');
      setStep('address');
      return;
    }

    if (addressOutsideCoverage || restaurantRejectsZone) {
      setErrorMsg(t('outsideServiceArea'));
      setStep('address');
      return;
    }

    if (belowMinOrder) {
      setErrorMsg(
        `Minimum order for ${restaurant.name} is ${formatCurrency(minOrderAmount)}.`
      );
      setStep('cart');
      return;
    }

    if (insufficientWallet) {
      setErrorMsg('Insufficient PICE Wallet balance. Top up or switch to Cash on Delivery.');
      return;
    }

    setPlacing(true);
    const reqKey = idempotencyKeyRef.current;

    try {
      // Idempotency guard: check if this checkout attempt already produced an order
      const dupSnap = await getDocs(
        query(
          collection(db, 'orders'),
          where('customerId', '==', user.uid),
          where('clientRequestId', '==', reqKey),
          limit(1)
        )
      );
      if (!dupSnap.empty) {
        onClearCart();
        onOrderPlaced(dupSnap.docs[0].id);
        handleClose();
        return;
      }

      // Live revalidation against Firestore restaurant & menu items before commit
      const liveRestSnap = await getDoc(doc(db, 'restaurants', restaurant.id));
      if (!liveRestSnap.exists()) {
        throw new Error('This restaurant is no longer active.');
      }
      const liveRest = { ...(liveRestSnap.data() as Omit<Restaurant, 'id'>), id: liveRestSnap.id };
      const eff = getRestaurantEffectiveStatus(liveRest);
      if (!eff.canOrder) {
        throw new Error(`${liveRest.name} is currently ${eff.label.toLowerCase()}.`);
      }

      const menuSnaps = await Promise.all(
        cart.map((c) =>
          getDoc(doc(db, 'restaurants', restaurant.id, 'menu_items', c.menuItem.id))
        )
      );
      for (let i = 0; i < menuSnaps.length; i += 1) {
        const ms = menuSnaps[i];
        if (!ms.exists()) {
          throw new Error(`Item "${cart[i].menuItem.name}" is no longer on the menu.`);
        }
        const liveItem = ms.data() as MenuItem;
        if (!liveItem.isAvailable) {
          throw new Error(`"${liveItem.name}" just sold out. Please remove it from cart.`);
        }
      }

      const orderId = generateSafeId('ord');
      const orderNumber = `PF-${Math.floor(100000 + Math.random() * 900000)}`;
      const deliveryPin = String(Math.floor(1000 + Math.random() * 9000));

      const batch = writeBatch(db);
      const orderRef = doc(db, 'orders', orderId);

      const orderPayload: Record<string, unknown> = {
        orderNumber,
        clientRequestId: reqKey,
        customerId: user.uid,
        customerName: clampString(userProfile?.displayName || user.displayName || 'Customer', 120),
        customerPhone: clampString(
          activeAddress.contactPhone || privateInfo?.phone || '',
          32
        ),
        restaurantId: restaurant.id,
        restaurantName: clampString(restaurant.name, 120),
        restaurantAddress: clampString(restaurant.address, 300),
        restaurantLat: restaurant.lat,
        restaurantLng: restaurant.lng,
        riderId: '',
        items: cart.map((c) => {
          const itemPayload: Record<string, unknown> = {
            menuItemId: c.menuItem.id,
            name: clampString(c.menuItem.name, 120),
            price: c.unitPrice,
            quantity: c.quantity,
          };
          if (c.selectedVariant) itemPayload.variantName = c.selectedVariant.name;
          if (c.selectedAddons && c.selectedAddons.length > 0) {
            itemPayload.addonNames = c.selectedAddons.map((a) => a.name);
          }
          if (c.spiceLevel) itemPayload.spiceLevel = c.spiceLevel;
          if (c.notes) itemPayload.notes = c.notes;
          return itemPayload;
        }),
        subtotal,
        deliveryFee,
        discount,
        total,
        paymentMethod,
        paymentStatus: paymentMethod === 'wallet' ? 'paid' : 'pending',
        deliveryAddress: clampString(activeAddress.formattedAddress, 300),
        deliveryLat: activeAddress.lat,
        deliveryLng: activeAddress.lng,
        deliveryNotes: clampString(deliveryNotes || activeAddress.instructions || '', 250),
        deliveryPin,
        status: 'placed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (activeZone) {
        orderPayload.zoneId = activeZone.id;
        orderPayload.areaName = activeZone.name;
      }
      if (appliedCoupon && discount > 0) {
        orderPayload.couponCode = appliedCoupon.code;
        const redId = generateSafeId('red');
        batch.set(doc(db, 'coupon_redemptions', redId), {
          userId: user.uid,
          couponCode: appliedCoupon.code,
          orderId,
          discountAmount: discount,
          createdAt: serverTimestamp(),
        });
      }

      batch.set(orderRef, orderPayload);

      if (paymentMethod === 'wallet') {
        const privRef = doc(db, 'users', user.uid, 'private', 'profile');
        batch.update(privRef, {
          walletBalance: roundCurrency(walletBalance - total),
          updatedAt: serverTimestamp(),
        });

        const txId = generateSafeId('tx');
        batch.set(doc(db, 'wallet_transactions', txId), {
          userId: user.uid,
          orderId,
          type: 'debit',
          amount: total,
          description: clampString(`Order ${orderNumber} · ${restaurant.name}`, 200),
          createdAt: serverTimestamp(),
        });
      }

      // Create in-app Notification for order placement (Spark-safe replacement for Blaze FCM triggers)
      const notifId = generateSafeId('ntf');
      batch.set(doc(db, 'notifications', notifId), {
        userId: user.uid,
        title: `Order ${orderNumber} Placed`,
        body: `${restaurant.name} received your order (${formatCurrency(total)}). Handover PIN: ${deliveryPin}`,
        type: 'order',
        orderId,
        isRead: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      idempotencyKeyRef.current = generateSafeId('req');
      onClearCart();
      onOrderPlaced(orderId);
      handleClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not place order. Please review your cart.'
      );
      if (err instanceof Error && err.message.includes('PERMISSION_DENIED')) {
        handleFirestoreError(err, OperationType.WRITE, 'orders');
      }
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-[#F0DCDC]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#F0DCDC] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (step === 'cart') {
                  handleClose();
                } else {
                  setErrorMsg('');
                  setStep(step === 'payment' ? 'address' : 'cart');
                }
              }}
              aria-label="Back"
              className="w-9 h-9 rounded-xl hover:bg-[#FFF8F8] flex items-center justify-center text-[#171717] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="font-display text-lg font-extrabold text-[#171717]">
              {step === 'cart'
                ? 'Your Cart'
                : step === 'address'
                ? 'Select Delivery Address'
                : 'Payment & Review'}
            </h2>
          </div>

          {step === 'cart' && cart.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setAppliedCoupon(null);
                setPromoMsg('');
                onClearCart();
              }}
              className="text-xs font-bold text-[#E9232E] hover:text-[#D71920] cursor-pointer"
            >
              Clear All
            </button>
          ) : (
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close drawer"
              className="w-9 h-9 rounded-xl hover:bg-[#FFF8F8] flex items-center justify-center text-[#777777] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Step Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {cart.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-[#FFF8F8] border border-[#F0DCDC] text-[#E9232E] flex items-center justify-center mx-auto">
                <ShoppingCart className="w-6 h-6" />
              </div>
              <p className="font-display text-base font-bold text-[#171717]">Your cart is empty</p>
              <p className="text-xs text-[#777777] max-w-xs mx-auto">
                Add items from any restaurant in Alamdanga to start your order.
              </p>
            </div>
          ) : step === 'cart' ? (
            <>
              {restaurant && (
                <div className="flex items-center justify-between text-xs">
                  <p className="font-semibold text-[#777777]">
                    From <span className="text-[#171717] font-bold">{restaurant.name}</span>
                  </p>
                  {minOrderAmount > 0 && (
                    <span className="font-mono-nums font-bold text-[#777777]">
                      Min {formatCurrency(minOrderAmount)}
                    </span>
                  )}
                </div>
              )}

              {belowMinOrder && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#FF8A24]" />
                  <span>
                    Add {formatCurrency(minOrderAmount - subtotal)} more to meet the minimum order of{' '}
                    {formatCurrency(minOrderAmount)}.
                  </span>
                </div>
              )}

              <div className="space-y-3">
                {cart.map((entry) => (
                  <div
                    key={entry.cartKey}
                    className="bg-white border border-[#F0DCDC] rounded-2xl p-3 flex items-center gap-3"
                  >
                    <div className="w-16 h-16 rounded-xl bg-[#FFF8F8] overflow-hidden shrink-0 border border-[#F0DCDC]/60">
                      {entry.menuItem.imageUrl || entry.restaurant.imageUrl ? (
                        <img
                          src={entry.menuItem.imageUrl || entry.restaurant.imageUrl}
                          alt={entry.menuItem.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#E9232E]">
                          <UtensilsCrossed className="w-5 h-5" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="font-display text-sm font-bold text-[#171717] truncate">
                        {entry.menuItem.name}
                      </p>
                      {(entry.selectedVariant || entry.spiceLevel || (entry.selectedAddons?.length ?? 0) > 0) && (
                        <p className="text-[11px] text-[#777777] truncate">
                          {[
                            entry.selectedVariant?.name,
                            entry.spiceLevel,
                            ...(entry.selectedAddons?.map((a) => `+${a.name}`) ?? []),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                      <p className="text-xs font-semibold text-[#777777] font-mono-nums mt-0.5">
                        {formatCurrency(entry.unitPrice)}
                      </p>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-[#F0DCDC] rounded-xl bg-[#FFF8F8]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.cartKey, -1)}
                            aria-label="Decrease quantity"
                            className="w-8 h-8 flex items-center justify-center text-[#171717] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold text-[#171717] font-mono-nums">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.cartKey, 1)}
                            aria-label="Increase quantity"
                            className="w-8 h-8 flex items-center justify-center text-[#171717] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(entry.cartKey)}
                          aria-label={`Remove ${entry.menuItem.name}`}
                          className="w-8 h-8 rounded-lg text-[#E9232E] hover:bg-[#FFF8F8] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Promo Code Input */}
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder={t('promoPlaceholder')}
                    className="flex-1 min-h-[42px] px-3.5 border border-[#F0DCDC] rounded-xl text-xs uppercase font-mono-nums"
                  />
                  <button
                    type="button"
                    disabled={applyingPromo || !promoInput.trim()}
                    onClick={() => void handleApplyPromo()}
                    className="min-h-[42px] px-4 rounded-xl bg-[#171717] hover:bg-black text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {applyingPromo ? '...' : t('applyPromo')}
                  </button>
                </div>

                {coupons.filter((c) => c.isActive).length > 0 && !appliedCoupon && (
                  <div className="flex flex-wrap gap-1.5">
                    {coupons
                      .filter((c) => c.isActive)
                      .slice(0, 3)
                      .map((c) => (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => void handleApplyPromo(c.code)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF8F8] border border-[#F0DCDC] hover:border-[#E9232E] text-[11px] font-bold text-[#E9232E] cursor-pointer"
                        >
                          <Tag className="w-3 h-3" />
                          {c.code}
                        </button>
                      ))}
                  </div>
                )}

                {promoMsg && (
                  <p
                    className={`text-xs font-semibold ${
                      appliedCoupon ? 'text-[#16A34A]' : 'text-[#E9232E]'
                    }`}
                  >
                    {promoMsg}
                  </p>
                )}
              </div>

              {/* Order Summary */}
              <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 space-y-2.5 text-sm">
                <div className="flex justify-between text-[#777777]">
                  <span>Subtotal</span>
                  <span className="font-mono-nums text-[#171717] font-semibold">
                    {formatCurrency(subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-[#777777]">
                  <span>
                    Zone Delivery Fee {activeZone ? `(${activeZone.name})` : ''}
                  </span>
                  <span className="font-mono-nums text-[#171717] font-semibold">
                    {deliveryFee === 0 ? 'Free' : formatCurrency(deliveryFee)}
                  </span>
                </div>
                {deliveryFee > 0 && (
                  <p className="text-[11px] text-[#777777]">
                    Add {formatCurrency(Math.max(0, freeThreshold - subtotal))} more for free delivery!
                  </p>
                )}
                <div className="flex justify-between text-[#777777]">
                  <span>Promo Discount {appliedCoupon ? `(${appliedCoupon.code})` : ''}</span>
                  <span className="font-mono-nums text-[#16A34A] font-semibold">
                    -{formatCurrency(discount)}
                  </span>
                </div>
                <div className="flex justify-between font-extrabold text-base text-[#171717] pt-2.5 border-t border-[#F0DCDC]">
                  <span>Total</span>
                  <span className="font-mono-nums text-[#E9232E]">{formatCurrency(total)}</span>
                </div>
              </div>
            </>
          ) : step === 'address' ? (
            <>
              <button
                type="button"
                onClick={() => setAddingAddress((s) => !s)}
                className="w-full min-h-[46px] px-4 rounded-xl border border-[#F0DCDC] bg-[#FFF8F8] hover:border-[#E9232E] text-sm font-bold text-[#E9232E] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" />
                {addingAddress ? 'Cancel New Address' : 'Add Alamdanga Address'}
              </button>

              {addingAddress && (
                <form
                  onSubmit={(e) => void handleSaveNewAddress(e)}
                  className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 space-y-3"
                >
                  <select
                    value={newZoneId || serviceAreas[0]?.id || ''}
                    onChange={(e) => setNewZoneId(e.target.value)}
                    className="w-full min-h-[42px] px-3 bg-white border border-[#F0DCDC] rounded-xl text-xs font-semibold"
                  >
                    {serviceAreas.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name} — Delivery {formatCurrency(z.deliveryFee)}
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-3 gap-2">
                    {['Home', 'Office', 'Other'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setNewLabel(preset)}
                        className={`min-h-[38px] rounded-xl text-xs font-bold border cursor-pointer ${
                          newLabel === preset
                            ? 'bg-[#E9232E] text-white border-[#E9232E]'
                            : 'bg-white text-[#171717] border-[#F0DCDC]'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={newRoad}
                    onChange={(e) => setNewRoad(e.target.value)}
                    placeholder="Road / Para (e.g. Station Road)..."
                    className="w-full min-h-[42px] px-3.5 bg-white border border-[#F0DCDC] rounded-xl text-xs"
                  />
                  <input
                    type="text"
                    maxLength={120}
                    value={newHouse}
                    onChange={(e) => setNewHouse(e.target.value)}
                    placeholder="House / Holding / Floor (optional)..."
                    className="w-full min-h-[42px] px-3.5 bg-white border border-[#F0DCDC] rounded-xl text-xs"
                  />
                  <input
                    type="tel"
                    maxLength={32}
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="Contact Phone (017XXXXXXXX)"
                    className="w-full min-h-[42px] px-3.5 bg-white border border-[#F0DCDC] rounded-xl text-xs"
                  />
                  <PrimaryButton type="submit" fullWidth loading={savingAddr}>
                    {savingAddr ? 'Saving...' : 'Save Address'}
                  </PrimaryButton>
                </form>
              )}

              {(addressOutsideCoverage || restaurantRejectsZone) && (
                <div className="bg-[#FFF8F8] border border-[#E9232E]/40 rounded-2xl p-3 text-xs text-[#E9232E] font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{t('outsideServiceArea')}</span>
                </div>
              )}

              {addresses.length === 0 && !addingAddress ? (
                <div className="bg-[#FFF8F8] border border-dashed border-[#E9232E]/40 rounded-2xl p-6 text-center space-y-2">
                  <MapPin className="w-6 h-6 text-[#E9232E] mx-auto" />
                  <p className="text-sm font-bold text-[#171717]">No saved addresses yet</p>
                  <p className="text-xs text-[#777777]">
                    Add your Alamdanga zone and road above to proceed.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {addresses.map((addr) => {
                    const selected = activeAddress?.id === addr.id;
                    const addrZone = serviceAreas.find((z) => z.id === addr.zoneId);
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => setSelectedAddressId(addr.id)}
                        className={`w-full text-left p-4 rounded-2xl border flex items-center gap-3.5 transition-all cursor-pointer ${
                          selected
                            ? 'bg-[#FFF8F8] border-[#E9232E]'
                            : 'bg-white border-[#F0DCDC] hover:bg-[#FFF8F8]/50'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            selected ? 'border-[#E9232E]' : 'border-[#777777]/40'
                          }`}
                        >
                          {selected && <span className="w-2.5 h-2.5 rounded-full bg-[#E9232E]" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-display text-sm font-bold text-[#171717]">
                              {addr.label}
                            </p>
                            {addrZone && (
                              <span className="text-[11px] font-bold text-[#FF8A24]">
                                {addrZone.name} · {formatCurrency(addrZone.deliveryFee)}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#777777] truncate">{addr.formattedAddress}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#171717] mb-1">
                  Delivery Instructions
                </label>
                <input
                  type="text"
                  maxLength={250}
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder="Call on arrival, landmark directions..."
                  className="w-full min-h-[44px] px-3.5 border border-[#F0DCDC] rounded-xl text-xs text-[#171717]"
                />
              </div>
            </>
          ) : (
            <>
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#777777]">
                  Select payment method (Initial Bangladesh release prioritizes Cash on Delivery)
                </p>

                {/* Cash on Delivery */}
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  className={`w-full p-4 rounded-2xl border flex items-center justify-between gap-3 transition-all cursor-pointer ${
                    paymentMethod === 'cod'
                      ? 'bg-[#FFF8F8] border-[#E9232E]'
                      : 'bg-white border-[#F0DCDC] hover:bg-[#FFF8F8]/50'
                  }`}
                >
                  <div className="flex items-center gap-3.5 text-left">
                    <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#16A34A] flex items-center justify-center shrink-0">
                      <Banknote className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-[#171717]">
                        {t('cod')}
                      </p>
                      <p className="text-xs text-[#777777]">Pay cash to rider at your doorstep</p>
                    </div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      paymentMethod === 'cod' ? 'border-[#E9232E]' : 'border-[#777777]/40'
                    }`}
                  >
                    {paymentMethod === 'cod' && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#E9232E]" />
                    )}
                  </span>
                </button>

                {/* PICE Wallet */}
                <button
                  type="button"
                  onClick={() => setPaymentMethod('wallet')}
                  className={`w-full p-4 rounded-2xl border flex items-center justify-between gap-3 transition-all cursor-pointer ${
                    paymentMethod === 'wallet'
                      ? 'bg-[#FFF8F8] border-[#E9232E]'
                      : 'bg-white border-[#F0DCDC] hover:bg-[#FFF8F8]/50'
                  }`}
                >
                  <div className="flex items-center gap-3.5 text-left">
                    <div className="w-11 h-11 rounded-xl bg-[#FF8A24]/15 text-[#FF8A24] flex items-center justify-center shrink-0">
                      <Wallet className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-[#171717]">{t('wallet')}</p>
                      <p className="text-xs text-[#777777] font-mono-nums">
                        Balance: {formatCurrency(walletBalance)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      paymentMethod === 'wallet' ? 'border-[#E9232E]' : 'border-[#777777]/40'
                    }`}
                  >
                    {paymentMethod === 'wallet' && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#E9232E]" />
                    )}
                  </span>
                </button>

                {insufficientWallet && (
                  <div className="bg-[#FFF8F8] border border-[#E9232E]/30 rounded-2xl p-3.5 space-y-2">
                    <p className="text-xs font-semibold text-[#E9232E]">
                      Wallet balance is below {formatCurrency(total)}. Add funds or switch to Cash on Delivery:
                    </p>
                    <div className="flex gap-2">
                      {[500, 1000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          disabled={toppingUp}
                          onClick={() => void handleQuickWalletTopUp(amt)}
                          className="min-h-[38px] px-3 rounded-xl bg-[#E9232E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          +{formatCurrency(amt)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 space-y-2 text-xs">
                <div className="flex justify-between text-[#777777]">
                  <span>Delivering to</span>
                  <span className="font-semibold text-[#171717] truncate max-w-[200px]">
                    {activeAddress?.label} · {activeAddress?.formattedAddress}
                  </span>
                </div>
                <div className="flex justify-between text-[#777777]">
                  <span>Est. Arrival</span>
                  <span className="font-semibold text-[#16A34A]">
                    {activeZone ? `${activeZone.estimatedMinutes}–${activeZone.estimatedMinutes + 10} min` : '25–35 min'}
                  </span>
                </div>
                <div className="flex justify-between font-extrabold text-sm text-[#171717] pt-2 border-t border-[#F0DCDC]">
                  <span>Payable Total</span>
                  <span className="font-mono-nums text-[#E9232E]">{formatCurrency(total)}</span>
                </div>
              </div>

              <div className="bg-emerald-50 border border-[#16A34A]/25 rounded-2xl p-3 text-[11px] text-[#171717] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                <span>
                  A 4-digit handover PIN will be attached to your order receipt for doorstep confirmation with your rider.
                </span>
              </div>
            </>
          )}

          {errorMsg && (
            <p className="text-xs text-[#E9232E] bg-[#FFF8F8] border border-[#E9232E]/30 rounded-xl px-3.5 py-2.5">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Sticky Bottom CTA */}
        {cart.length > 0 && (
          <div className="p-4 border-t border-[#F0DCDC] bg-white shrink-0">
            {step === 'cart' ? (
              <PrimaryButton
                fullWidth
                disabled={belowMinOrder}
                onClick={() => {
                  setErrorMsg('');
                  setStep('address');
                }}
              >
                <span>{t('proceedCheckout')}</span>
                <ArrowRight className="w-4 h-4" />
              </PrimaryButton>
            ) : step === 'address' ? (
              <PrimaryButton
                fullWidth
                disabled={!activeAddress || addressOutsideCoverage || restaurantRejectsZone}
                onClick={() => {
                  if (!activeAddress) {
                    setErrorMsg('Please add and select a delivery address first.');
                    return;
                  }
                  setErrorMsg('');
                  setStep('payment');
                }}
              >
                <span>Continue to Payment</span>
                <ArrowRight className="w-4 h-4" />
              </PrimaryButton>
            ) : (
              <PrimaryButton
                fullWidth
                loading={placing}
                disabled={
                  !activeAddress ||
                  insufficientWallet ||
                  isAccountRestricted ||
                  !isOnline
                }
                onClick={() => void handlePlaceOrder()}
              >
                <span>{placing ? 'Confirming Order...' : `${t('placeOrder')} · ${formatCurrency(total)}`}</span>
                <ArrowRight className="w-4 h-4" />
              </PrimaryButton>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
