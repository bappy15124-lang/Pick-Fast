import React, { createContext, useCallback, useContext, useState } from 'react';
import { AppLanguage } from '../types/domain';

const TRANSLATIONS = {
  en: {
    appName: 'PICE FAST',
    tagline: 'Food Delivery Made Easy!',
    home: 'Home',
    orders: 'Orders',
    favorites: 'Favorites',
    profile: 'Profile',
    addresses: 'Addresses',
    support: 'Support',
    cart: 'Cart',
    searchPlaceholder: 'Search restaurants, biryani, pizza, snacks...',
    popularRestaurants: 'Popular Restaurants',
    featuredRestaurants: 'Featured in Alamdanga',
    nearbyRestaurants: 'Serving Your Zone',
    specialOffers: 'Special Offers & Deals',
    recentlyOrdered: 'Order Again',
    recommended: 'Recommended For You',
    newKitchens: 'New Arrivals',
    seeAll: 'See All',
    showLess: 'Show Less',
    freeDelivery: 'Free Delivery',
    openNow: 'Open Now',
    closed: 'Closed',
    busy: 'High Demand',
    unavailable: 'Temporarily Unavailable',
    pausedByAdmin: 'Paused',
    minOrder: 'Min Order',
    addToCart: 'Add to Cart',
    viewCart: 'View Cart',
    proceedCheckout: 'Proceed to Checkout',
    placeOrder: 'Confirm Order',
    cod: 'Cash on Delivery',
    wallet: 'PICE Wallet',
    applyPromo: 'Apply',
    promoPlaceholder: 'Enter promo code (e.g. ALAMDANGA50)',
    offlineNotice: 'You are currently offline. Live menus and order placement require internet.',
    outsideServiceArea: 'Selected location is outside active Alamdanga delivery coverage.',
    settings: 'App Settings & Language',
    privacySecurity: 'Privacy, Terms & Account Safety',
    helpFaq: 'Help & FAQs',
    notifications: 'Notifications',
    reorder: 'Reorder',
    cancelOrder: 'Cancel Order',
    requestCancel: 'Request Cancellation',
    leaveReview: 'Rate & Review',
    requestRefund: 'Request Refund',
    fileComplaint: 'File Complaint',
    serviceAreaTitle: 'Alamdanga Upazila Service Area',
    // Rider App keys
    riderPortal: 'Rider App',
    riderDashboard: 'Rider Dashboard',
    riderLocationBanner: 'Alamdanga Upazila, Chuadanga · Khulna Division',
    online: 'Online',
    offline: 'Offline',
    onlineHint: 'Ready to receive nearby delivery orders',
    offlineHint: 'Switch Online to receive incoming delivery orders',
    todaysDeliveries: "Today's Deliveries",
    todaysEarnings: "Today's Earnings",
    weeklyEarnings: 'Weekly (7d)',
    monthlyEarnings: 'Monthly (30d)',
    totalEarnings: 'Total Earnings',
    completedDeliveries: 'Completed Deliveries',
    codCashInHand: 'COD Cash in Hand',
    availableOrders: 'Available Orders',
    activeDelivery: 'Active Delivery',
    viewAvailableOrders: 'View Available Orders',
    acceptOrder: 'Accept Order',
    skipOrder: 'Skip',
    releaseOrder: 'Release Order',
    confirmPickup: 'Confirm Pickup at Restaurant',
    startDelivery: 'Start Delivery Trip',
    markDelivered: 'Mark Delivered & Complete',
    reportFailed: 'Report Delivery Issue',
    deliveryPinPrompt: 'Customer Handover PIN (4 digits)',
    callCustomer: 'Call Customer',
    openGoogleMapsNav: 'Navigate in Maps',
    broadcastGps: 'Update Live GPS',
    riderEarnings: 'Earnings & Settlements',
    payoutHistory: 'Payout Ledger',
    requestPayout: 'Request Withdrawal / COD Settlement',
    riderHistory: 'Delivery History',
    riderProfile: 'Rider Profile',
    riderSupport: 'Rider Support',
    customerMode: 'Customer Mode',
    switchToCustomer: 'Switch to Customer App',
    joinRiderTitle: 'Join PICE FAST Rider Fleet',
    joinRiderSubtitle: 'Alamdanga Upazila, Chuadanga (Khulna Division) · Verified riders earn per delivery.',
    operatingArea: 'Operating Zone',
    payoutChannel: 'Payout Channel',
    earningsNav: 'Earnings',
    historyNav: 'History',
    noOrdersWaiting: 'No orders waiting right now',
    noOrdersWaitingDesc: 'New orders marked ready by partner restaurants in Alamdanga appear here automatically.',
    youAreOffline: 'You are currently offline',
    youAreOfflineDesc: 'Turn on the Online switch above to receive delivery requests in your Alamdanga zone.',
    // Restaurant Panel keys
    restaurantPortal: 'Restaurant Panel',
    restaurantLogin: 'Restaurant Login',
    menuManagement: 'Menu Management',
    ordersManagement: 'Orders Management',
    financialReport: 'Financial Report',
    profileSettings: 'Profile Settings',
    restaurantDashboard: 'Kitchen Overview',
    restaurantOpen: 'Open',
    restaurantClosed: 'Closed',
    todaysOrders: "Today's Orders",
    todaysSales: "Today's Sales",
    totalSales: 'Total Sales',
    estimatedCommission: 'Est. Commission',
    pendingSettlement: 'Pending Settlement',
    completedSettlement: 'Settled Payouts',
    availableFoods: 'Available Foods',
    unavailableFoods: 'Unavailable Foods',
  },
  bn: {
    appName: 'পিস ফাস্ট',
    tagline: 'সহজ ও দ্রুত খাবার ডেলিভারি!',
    home: 'হোম',
    orders: 'অর্ডার',
    favorites: 'পছন্দ',
    profile: 'প্রোফাইল',
    addresses: 'ঠিকানা',
    support: 'সাপোর্ট',
    cart: 'কার্ট',
    searchPlaceholder: 'রেস্টুরেন্ট, বিরিয়ানি, পিৎজা বা খাবার খুঁজুন...',
    popularRestaurants: 'জনপ্রিয় রেস্টুরেন্ট',
    featuredRestaurants: 'আলমডাঙ্গার সেরা',
    nearbyRestaurants: 'আপনার এলাকায় ডেলিভারি',
    specialOffers: 'বিশেষ অফার ও ছাড়',
    recentlyOrdered: 'পুনরায় অর্ডার করুন',
    recommended: 'আপনার জন্য বাছাইকৃত',
    newKitchens: 'নতুন রেস্টুরেন্ট',
    seeAll: 'সব দেখুন',
    showLess: 'কম দেখুন',
    freeDelivery: 'ফ্রি ডেলিভারি',
    openNow: 'এখন খোলা',
    closed: 'বন্ধ আছে',
    busy: 'ব্যস্ত সময়',
    unavailable: 'সাময়িক বন্ধ',
    pausedByAdmin: 'স্থগিত',
    minOrder: 'সর্বনিম্ন অর্ডার',
    addToCart: 'কার্টে যোগ করুন',
    viewCart: 'কার্ট দেখুন',
    proceedCheckout: 'চেকআউট করুন',
    placeOrder: 'অর্ডার নিশ্চিত করুন',
    cod: 'ক্যাশ অন ডেলিভারি',
    wallet: 'পিস ওয়ালেট',
    applyPromo: 'প্রয়োগ করুন',
    promoPlaceholder: 'প্রোমো কোড লিখুন (যেমন ALAMDANGA50)',
    offlineNotice: 'আপনি এখন অফলাইনে আছেন। অর্ডার করতে ইন্টারনেট সংযোগ প্রয়োজন।',
    outsideServiceArea: 'নির্বাচিত ঠিকানাটি বর্তমানে আলমডাঙ্গা ডেলিভারি জোনের বাইরে।',
    settings: 'অ্যাপ সেটিংস ও ভাষা',
    privacySecurity: 'গোপনীয়তা, শর্তাবলী ও অ্যাকাউন্ট নিরাপত্তা',
    helpFaq: 'সহায়তা ও সাধারণ প্রশ্ন',
    notifications: 'নোটিফিকেশন',
    reorder: 'আবার অর্ডার করুন',
    cancelOrder: 'অর্ডার বাতিল করুন',
    requestCancel: 'বাতিলের অনুরোধ পাঠান',
    leaveReview: 'রেটিং ও রিভিউ দিন',
    requestRefund: 'রিফান্ডের অনুরোধ',
    fileComplaint: 'অভিযোগ জানান',
    serviceAreaTitle: 'আলমডাঙ্গা উপজেলা ডেলিভারি এলাকা',
    // Rider App keys (Bengali Primary)
    riderPortal: 'রাইডার অ্যাপ',
    riderDashboard: 'রাইডার ড্যাশবোর্ড',
    riderLocationBanner: 'আলমডাঙ্গা উপজেলা, চুয়াডাঙ্গা · খুলনা বিভাগ',
    online: 'অনলাইন',
    offline: 'অফলাইন',
    onlineHint: 'নতুন ডেলিভারি অর্ডার গ্রহণের জন্য প্রস্তুত',
    offlineHint: 'ডেলিভারি অর্ডার পেতে অনলাইন সুইচ চালু করুন',
    todaysDeliveries: 'আজকের ডেলিভারি',
    todaysEarnings: 'আজকের আয়',
    weeklyEarnings: 'সাপ্তাহিক আয় (৭ দিন)',
    monthlyEarnings: 'মাসিক আয় (৩০ দিন)',
    totalEarnings: 'মোট আয়',
    completedDeliveries: 'সম্পন্ন ডেলিভারি',
    codCashInHand: 'হাতে থাকা COD নগদ',
    availableOrders: 'প্রাপ্ত অর্ডারসমূহ',
    activeDelivery: 'চলমান ডেলিভারি',
    viewAvailableOrders: 'অর্ডার তালিকা দেখুন',
    acceptOrder: 'অর্ডার গ্রহণ করুন',
    skipOrder: 'এড়িয়ে যান',
    releaseOrder: 'অর্ডার ছেড়ে দিন',
    confirmPickup: 'রেস্টুরেন্ট থেকে খাবার সংগ্রহ নিশ্চিত করুন',
    startDelivery: 'ডেলিভারি যাত্রা শুরু করুন',
    markDelivered: 'ডেলিভারি সম্পন্ন করুন',
    reportFailed: 'ডেলিভারি সমস্যা জানান',
    deliveryPinPrompt: 'কাস্টমারের ৪ সংখ্যার হ্যান্ডওভার পিন',
    callCustomer: 'কাস্টমারকে কল করুন',
    openGoogleMapsNav: 'ম্যাপে দিকনির্দেশনা',
    broadcastGps: 'লাইভ জিপিএস আপডেট করুন',
    riderEarnings: 'আয় ও পেমেন্ট সেটেলমেন্ট',
    payoutHistory: 'আয়ের হিসাব',
    requestPayout: 'টাকা উত্তোলন / COD জমা অনুরোধ',
    riderHistory: 'ডেলিভারি ইতিহাস',
    riderProfile: 'রাইডার প্রোফাইল',
    riderSupport: 'রাইডার সাপোর্ট',
    customerMode: 'কাস্টমার মোড',
    switchToCustomer: 'কাস্টমার অ্যাপে ফিরুন',
    joinRiderTitle: 'পিস ফাস্ট রাইডার হিসেবে যোগ দিন',
    joinRiderSubtitle: 'আলমডাঙ্গা উপজেলা, চুয়াডাঙ্গা (খুলনা বিভাগ) · যাচাইকৃত রাইডাররা প্রতিটি ডেলিভারিতে আয় করেন।',
    operatingArea: 'কাজের এলাকা (জোন)',
    payoutChannel: 'পেমেন্ট মাধ্যম',
    earningsNav: 'আয়',
    historyNav: 'ইতিহাস',
    noOrdersWaiting: 'এই মুহূর্তে কোনো অর্ডার অপেক্ষমান নেই',
    noOrdersWaitingDesc: 'আলমডাঙ্গার রেস্টুরেন্টগুলো খাবার প্রস্তুত করলে নতুন অর্ডার এখানে সাথে সাথে দেখা যাবে।',
    youAreOffline: 'আপনি এখন অফলাইনে আছেন',
    youAreOfflineDesc: 'আপনার আলমডাঙ্গা জোনের ডেলিভারি অনুরোধ পেতে উপরের অনলাইন সুইচটি চালু করুন।',
    // Restaurant Panel keys
    restaurantPortal: 'রেস্টুরেন্ট প্যানেল',
    restaurantLogin: 'রেস্টুরেন্ট লগইন',
    menuManagement: 'মেনু ম্যানেজমেন্ট',
    ordersManagement: 'অর্ডার ম্যানেজমেন্ট',
    financialReport: 'আর্থিক প্রতিবেদন',
    profileSettings: 'প্রোফাইল সেটিংস',
    restaurantDashboard: 'কিচেন ড্যাশবোর্ড',
    restaurantOpen: 'খোলা',
    restaurantClosed: 'বন্ধ',
    todaysOrders: 'আজকের অর্ডার',
    todaysSales: 'আজকের বিক্রি',
    totalSales: 'মোট বিক্রি',
    estimatedCommission: 'আনুমানিক কমিশন',
    pendingSettlement: 'বকেয়া সেটেলমেন্ট',
    completedSettlement: 'পরিশোধিত আয়',
    availableFoods: 'উপলব্ধ খাবার',
    unavailableFoods: 'অপ্রাপ্য খাবার',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.en;

interface I18nContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage, explicit?: boolean) => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem('pice_lang');
      return saved === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });

  const setLanguage = useCallback((lang: AppLanguage, explicit = true) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('pice_lang', lang);
      if (explicit) {
        localStorage.setItem('pice_lang_explicit', 'true');
      }
    } catch {
      // Ignore storage failures
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey) => {
      return TRANSLATIONS[language][key] ?? TRANSLATIONS.en[key];
    },
    [language]
  );

  return (
    <I18nContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
