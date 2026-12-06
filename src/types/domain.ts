export type UserRole =
  | 'customer'
  | 'rider'
  | 'restaurant'
  | 'dispatcher'
  | 'admin'
  | 'super_admin';

export type ActiveMode = 'customer' | 'rider' | 'restaurant';
export type AccountStatus = 'active' | 'suspended' | 'blocked';
export type AppLanguage = 'en' | 'bn';

export type VehicleType = 'bicycle' | 'motorbike' | 'scooter' | 'car';

export type RiderApplicationStatus = 'pending' | 'approved' | 'rejected';
export type RestaurantApplicationStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'suspended'
  | 'blocked';

export type RestaurantOperationalStatus =
  | 'open'
  | 'closed'
  | 'temporarily_unavailable'
  | 'busy'
  | 'paused_by_admin'
  | 'suspended';

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'rider_assigned'
  | 'picked_up'
  | 'on_the_way'
  | 'delivered'
  | 'cancellation_requested'
  | 'cancelled'
  | 'delivery_failed'
  | 'rejected';

export type PaymentMethod = 'cod' | 'wallet';
export type PaymentStatus = 'pending' | 'paid' | 'refunded';

export interface UserProfile {
  uid: string;
  displayName: string;
  photoUrl?: string;
  activeMode: ActiveMode;
  status?: AccountStatus;
  language?: AppLanguage;
  lastLoginAt?: unknown;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  defaultAddressId?: string;
  walletBalance: number;
  acceptedTerms?: boolean;
  updatedAt: unknown;
}

export interface CustomerAddress {
  id: string;
  userId: string;
  label: string;
  zoneId?: string;
  areaName?: string;
  road?: string;
  house?: string;
  landmark?: string;
  contactPhone?: string;
  formattedAddress: string;
  placeId?: string;
  lat: number;
  lng: number;
  instructions?: string;
  isDefault: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface UserFavorite {
  id: string;
  userId: string;
  targetType: 'restaurant' | 'food';
  targetId: string;
  restaurantId: string;
  name: string;
  imageUrl?: string;
  price?: number;
  createdAt?: unknown;
}

export interface UserRoleRecord {
  uid: string;
  roles: UserRole[];
  updatedAt: unknown;
}

export interface ServiceArea {
  id: string;
  name: string;
  nameBn?: string;
  upazila: string;
  district: string;
  division?: string;
  deliveryFee: number;
  freeDeliveryThreshold?: number;
  estimatedMinutes: number;
  lat: number;
  lng: number;
  isActive: boolean;
  updatedAt?: unknown;
}

export interface PlatformSetting {
  id: string;
  freeDeliveryThreshold: number;
  codEnabled: boolean;
  walletEnabled: boolean;
  supportPhone?: string;
  serviceNotice?: string;
  cancellationWindowMinutes?: number;
  updatedAt?: unknown;
}

export interface Banner {
  id: string;
  title: string;
  titleBn?: string;
  subtitle?: string;
  subtitleBn?: string;
  badgeText?: string;
  ctaLabel?: string;
  imageUrl?: string;
  targetRestaurantId?: string;
  priority: number;
  isActive: boolean;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  nameBn?: string;
  iconKey?: string;
  sortOrder: number;
  isActive: boolean;
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  titleBn?: string;
  discountType: 'percent' | 'flat';
  value: number;
  minOrderAmount: number;
  maxDiscount: number;
  isActive: boolean;
  expiresAt?: unknown;
  updatedAt?: unknown;
}

export interface CouponRedemption {
  id: string;
  userId: string;
  couponCode: string;
  orderId: string;
  discountAmount: number;
  createdAt: unknown;
}

export interface Restaurant {
  id: string;
  ownerId: string;
  name: string;
  cuisine: string;
  description?: string;
  phone?: string;
  areaName?: string;
  upazila?: string;
  district?: string;
  rating: number;
  reviewCount: number;
  prepTimeMin: number;
  deliveryFee: number;
  minOrderAmount?: number;
  commissionRate?: number;
  openingHours?: string;
  closingHours?: string;
  status?: RestaurantOperationalStatus;
  allowedZoneIds?: string[];
  offerBadge?: string;
  isFeatured?: boolean;
  isNew?: boolean;
  isDeliveryEnabled?: boolean;
  address: string;
  lat: number;
  lng: number;
  isOpen: boolean;
  imageUrl?: string;
  logoUrl?: string;
  coverImageUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MenuVariant {
  id: string;
  name: string;
  priceDelta: number;
}

export interface MenuAddon {
  id: string;
  name: string;
  price: number;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  name: string;
  description?: string;
  ingredients?: string;
  price: number;
  discountPrice?: number;
  prepTimeMin?: number;
  category: string;
  isAvailable: boolean;
  isBestSelling?: boolean;
  isSpecialOffer?: boolean;
  rating?: number;
  variants?: MenuVariant[];
  addons?: MenuAddon[];
  spiceLevels?: string[];
  imageUrl?: string;
}

export interface CartItem {
  cartKey: string;
  menuItem: MenuItem;
  restaurant: Restaurant;
  quantity: number;
  selectedVariant?: MenuVariant;
  selectedAddons?: MenuAddon[];
  spiceLevel?: string;
  unitPrice: number;
  notes?: string;
}

export interface OrderItemSnapshot {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  variantName?: string;
  addonNames?: string[];
  spiceLevel?: string;
  notes?: string;
}

export type PayoutChannel = 'bkash' | 'nagad' | 'rocket' | 'bank' | 'office_cash';

export interface RiderApplication {
  id: string;
  applicantUid: string;
  fullName: string;
  email: string;
  phone: string;
  emergencyPhone?: string;
  city: string;
  division?: string;
  district?: string;
  upazila?: string;
  zoneId?: string;
  vehicleType: VehicleType;
  vehiclePlate: string;
  licenseNumber: string;
  nationalIdNumber: string;
  licenseDocName: string;
  vehicleDocName: string;
  identityDocName: string;
  payoutMethod?: PayoutChannel;
  payoutAccount?: string;
  status: RiderApplicationStatus;
  reviewNotes?: string;
  submittedAt: unknown;
  updatedAt: unknown;
}

export interface RiderProfile {
  uid: string;
  fullName: string;
  phone: string;
  division?: string;
  district?: string;
  upazila?: string;
  zoneId?: string;
  zoneName?: string;
  vehicleType: VehicleType;
  vehiclePlate: string;
  payoutMethod?: PayoutChannel;
  payoutAccount?: string;
  status: 'approved' | 'suspended';
  isOnline: boolean;
  currentLat?: number;
  currentLng?: number;
  totalDeliveries: number;
  totalEarnings: number;
  codCashInHand?: number;
  settledAmount?: number;
  failedDeliveries?: number;
  rating?: number;
  ratingCount?: number;
  lastOnlineAt?: unknown;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface RiderPayoutRequest {
  id: string;
  riderId: string;
  riderName: string;
  requestType: 'withdrawal' | 'cod_settlement';
  amount: number;
  channel: PayoutChannel;
  accountNumber: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Order {
  id: string;
  orderNumber: string;
  clientRequestId?: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  restaurantId: string;
  restaurantName: string;
  restaurantAddress: string;
  restaurantLat: number;
  restaurantLng: number;
  riderId: string;
  riderName?: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  deliveryFee: number;
  discount?: number;
  couponCode?: string;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  zoneId?: string;
  areaName?: string;
  deliveryAddress: string;
  deliveryLat: number;
  deliveryLng: number;
  deliveryNotes?: string;
  deliveryPin?: string;
  cancellationReason?: string;
  status: OrderStatus;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface OrderLiveTracking {
  orderId: string;
  riderId: string;
  lat: number;
  lng: number;
  heading?: number;
  etaMinutes: number;
  updatedAt: unknown;
}

export interface Review {
  id: string;
  orderId: string;
  restaurantId: string;
  customerId: string;
  customerName: string;
  rating: number;
  foodRating?: number;
  deliveryRating?: number;
  comment?: string;
  createdAt: unknown;
}

export interface ReviewReport {
  id: string;
  reviewId: string;
  reporterId: string;
  reason: string;
  status: 'pending' | 'reviewed';
  createdAt: unknown;
}

export interface RefundRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  customerId: string;
  amount: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: 'order' | 'promo' | 'wallet' | 'account' | 'support';
  orderId?: string;
  isRead: boolean;
  createdAt: unknown;
}

export interface Complaint {
  id: string;
  userId: string;
  orderId?: string;
  targetType: 'food_quality' | 'rider_behavior' | 'missing_item' | 'late_delivery' | 'app_issue';
  subject: string;
  description: string;
  status: 'submitted' | 'under_review' | 'resolved';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface AccountRequest {
  id: string;
  userId: string;
  requestType: 'deactivate' | 'delete';
  reason: string;
  status: 'pending' | 'processed';
  createdAt: unknown;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  orderId?: string;
  type: 'credit' | 'debit' | 'rider_earning';
  amount: number;
  description: string;
  createdAt: unknown;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userRole: 'customer' | 'rider' | 'restaurant';
  orderId?: string;
  subject: string;
  category: 'order_issue' | 'delivery_delay' | 'payment' | 'account' | 'other';
  status: 'open' | 'in_progress' | 'resolved';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface SupportMessage {
  id: string;
  ticketId: string;
  senderId: string;
  senderRole: 'customer' | 'rider' | 'restaurant' | 'support';
  body: string;
  createdAt: unknown;
}

export interface RestaurantApplication {
  id: string;
  applicantUid: string;
  restaurantName: string;
  ownerName: string;
  phone: string;
  email: string;
  address: string;
  areaName: string;
  upazila: string;
  district: string;
  zoneId?: string;
  cuisine: string;
  description: string;
  openingHours: string;
  closingHours: string;
  nidNumber: string;
  tradeLicenseNumber: string;
  payoutMethod: PayoutChannel;
  payoutAccount: string;
  identityDocName: string;
  businessDocName: string;
  restaurantPhotoName: string;
  logoUrl?: string;
  coverImageUrl?: string;
  lat?: number;
  lng?: number;
  status: RestaurantApplicationStatus;
  reviewNotes?: string;
  submittedAt: unknown;
  updatedAt: unknown;
}

export interface RestaurantStaffMember {
  uid: string;
  restaurantId: string;
  displayName: string;
  email?: string;
  role: 'manager' | 'kitchen';
  isActive: boolean;
  addedBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface RestaurantSettlementRequest {
  id: string;
  restaurantId: string;
  ownerId: string;
  restaurantName: string;
  grossSales: number;
  commissionDeducted: number;
  amount: number;
  channel: PayoutChannel;
  accountNumber: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  createdAt: unknown;
  updatedAt: unknown;
}
