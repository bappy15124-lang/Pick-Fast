import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Bike,
  CheckCircle2,
  Globe,
  Headphones,
  Info,
  LogOut,
  MapPin,
  Save,
  ShieldCheck,
  ShoppingBag,
  Star,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { SEED_SERVICE_AREAS } from '../../lib/catalogSeed';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  clampString,
  formatCurrency,
  isValidBangladeshPhone,
  normalizeBangladeshPhone,
} from '../../lib/validation';
import { PayoutChannel, ServiceArea } from '../../types/domain';
import { ConfirmationDialog, PrimaryButton, SecondaryButton } from '../ui/DesignSystem';

interface RiderProfileViewProps {
  onOpenSupport: () => void;
}

const CHANNEL_LABELS: Record<PayoutChannel, { en: string; bn: string }> = {
  bkash: { en: 'bKash', bn: 'বিকাশ (bKash)' },
  nagad: { en: 'Nagad', bn: 'নগদ (Nagad)' },
  rocket: { en: 'Rocket', bn: 'রকেট (Rocket)' },
  bank: { en: 'Bank Transfer', bn: 'ব্যাংক ট্রান্সফার' },
  office_cash: { en: 'Alamdanga Hub Cash', bn: 'আলমডাঙ্গা অফিস ক্যাশ' },
};

export function RiderProfileView({ onOpenSupport }: RiderProfileViewProps) {
  const { user, riderProfile, riderApplication, setActiveMode, logout } = useAuth();
  const { language, setLanguage, t } = useI18n();
  const isBn = language === 'bn';

  const [serviceAreas, setServiceAreas] = useState<ServiceArea[]>(
    SEED_SERVICE_AREAS.map((a) => ({ ...a }))
  );
  const [phone, setPhone] = useState(riderProfile?.phone ?? '');
  const [zoneId, setZoneId] = useState(riderProfile?.zoneId ?? 'zone_pourashava');
  const [payoutMethod, setPayoutMethod] = useState<PayoutChannel>(
    riderProfile?.payoutMethod ?? 'bkash'
  );
  const [payoutAccount, setPayoutAccount] = useState(
    riderProfile?.payoutAccount ?? riderProfile?.phone ?? ''
  );

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');
  const [confirmLogout, setConfirmLogout] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'service_areas'), where('isActive', '==', true));
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!snap.empty) {
          setServiceAreas(
            snap.docs.map((d) => ({ ...(d.data() as Omit<ServiceArea, 'id'>), id: d.id }))
          );
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'service_areas')
    );
    return unsub;
  }, []);

  useEffect(() => {
    if (!riderProfile) return;
    setPhone(riderProfile.phone ?? '');
    if (riderProfile.zoneId) setZoneId(riderProfile.zoneId);
    if (riderProfile.payoutMethod) setPayoutMethod(riderProfile.payoutMethod);
    setPayoutAccount(riderProfile.payoutAccount ?? riderProfile.phone ?? '');
  }, [riderProfile]);

  if (!riderProfile) return null;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');
    setSaveSuccess('');

    if (!isValidBangladeshPhone(phone)) {
      setSaveError(
        isBn
          ? 'সঠিক বাংলাদেশী মোবাইল নম্বর দিন (যেমন 017XXXXXXXX)।'
          : 'Enter a valid Bangladesh phone number (e.g. 017XXXXXXXX).'
      );
      return;
    }

    const normalizedPhone = normalizeBangladeshPhone(phone);
    const cleanPayoutAccount = clampString(payoutAccount || normalizedPhone, 80);
    if (cleanPayoutAccount.length < 3) {
      setSaveError(
        isBn ? 'সঠিক পেমেন্ট অ্যাকাউন্ট নম্বর দিন।' : 'Please enter a valid payout account.'
      );
      return;
    }

    const selectedZone = serviceAreas.find((z) => z.id === zoneId) ?? serviceAreas[0];
    const resolvedZoneId = selectedZone?.id ?? zoneId;
    const resolvedZoneName = clampString(
      selectedZone ? `${selectedZone.name}, ${selectedZone.upazila}` : riderProfile.zoneName || 'Alamdanga',
      120
    );

    setSaving(true);
    try {
      await updateDoc(doc(db, 'riders', riderProfile.uid), {
        phone: normalizedPhone,
        zoneId: resolvedZoneId,
        zoneName: resolvedZoneName,
        payoutMethod,
        payoutAccount: cleanPayoutAccount,
        updatedAt: serverTimestamp(),
      });
      setSaveSuccess(
        isBn ? 'রাইডার সেটিংস সংরক্ষিত হয়েছে।' : 'Rider profile settings saved.'
      );
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : isBn
          ? 'তথ্য সংরক্ষণ করা যায়নি।'
          : 'Could not save settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* Main Identity & Stats Card */}
      <div className="bg-white border border-[#F0DCDC] rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF8F8] border border-[#F0DCDC] text-[#E9232E] flex items-center justify-center shrink-0">
              <Bike className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#171717]">
                {riderProfile.fullName}
              </h2>
              <p className="text-xs text-[#777777]">
                {user?.email} · {riderProfile.phone}
              </p>
              <p className="text-[11px] text-[#777777] mt-0.5 inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#E9232E]" />
                {riderProfile.zoneName ||
                  `${riderProfile.upazila || 'Alamdanga'}, ${riderProfile.district || 'Chuadanga'}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {typeof riderProfile.rating === 'number' && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#171717] bg-[#FFF8F8] border border-[#F0DCDC] rounded-xl px-2.5 py-1.5">
                <Star className="w-3.5 h-3.5 text-[#FF8A24] fill-[#FF8A24]" />
                {riderProfile.rating.toFixed(1)}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16A34A] shrink-0">
              <CheckCircle2 className="w-4 h-4" />
              {isBn ? 'অনুমোদিত রাইডার' : 'Approved Rider'}
            </span>
          </div>
        </div>

        {/* Performance Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#F0DCDC] text-xs">
          <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-3">
            <p className="text-[#777777]">{t('completedDeliveries')}</p>
            <p className="mt-1 font-mono-nums text-base font-extrabold text-[#171717]">
              {riderProfile.totalDeliveries}
            </p>
          </div>
          <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-3">
            <p className="text-[#777777]">{t('totalEarnings')}</p>
            <p className="mt-1 font-mono-nums text-base font-extrabold text-[#16A34A]">
              {formatCurrency(riderProfile.totalEarnings)}
            </p>
          </div>
          <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-3">
            <p className="text-[#777777]">{t('codCashInHand')}</p>
            <p className="mt-1 font-mono-nums text-base font-extrabold text-[#E9232E]">
              {formatCurrency(riderProfile.codCashInHand ?? 0)}
            </p>
          </div>
          <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-3">
            <p className="text-[#777777]">{isBn ? 'ব্যর্থ ডেলিভারি' : 'Failed Trips'}</p>
            <p className="mt-1 font-mono-nums text-base font-extrabold text-[#171717]">
              {riderProfile.failedDeliveries ?? 0}
            </p>
          </div>
        </div>

        {/* Vehicle & Verification Info */}
        <div className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-[#F0DCDC] text-xs">
          <div>
            <p className="text-[#777777]">{isBn ? 'যানবাহনের ধরন' : 'Vehicle Type'}</p>
            <p className="mt-1 font-bold text-[#171717] capitalize">{riderProfile.vehicleType}</p>
          </div>
          <div>
            <p className="text-[#777777]">
              {isBn ? 'যানবাহনের নম্বর প্লেট' : 'Vehicle Registration'}
            </p>
            <p className="mt-1 font-bold text-[#171717] font-mono-nums">
              {riderProfile.vehiclePlate || 'N/A'}
            </p>
          </div>
          {riderApplication && (
            <>
              <div>
                <p className="text-[#777777]">
                  {isBn ? 'ড্রাইভিং লাইসেন্স নম্বর' : 'Driving License'}
                </p>
                <p className="mt-1 font-bold text-[#171717] font-mono-nums">
                  {riderApplication.licenseNumber}
                </p>
              </div>
              <div>
                <p className="text-[#777777]">{isBn ? 'অঞ্চল' : 'Location'}</p>
                <p className="mt-1 font-bold text-[#171717]">
                  {riderProfile.upazila || 'Alamdanga'}, {riderProfile.district || 'Chuadanga'} (
                  {riderProfile.division || 'Khulna'})
                </p>
              </div>
            </>
          )}
        </div>

        {riderApplication && (
          <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 space-y-1.5 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-[#171717]">
              <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
              {isBn ? 'যাচাইকৃত নথিপত্র' : 'Verified Documents on File'}
            </div>
            <p className="text-[#777777] break-words">
              {isBn ? 'লাইসেন্স' : 'License'}: {riderApplication.licenseDocName} ·{' '}
              {isBn ? 'যানবাহন' : 'Vehicle'}: {riderApplication.vehicleDocName} ·{' '}
              {isBn ? 'এনআইডি' : 'NID'}: {riderApplication.identityDocName}
            </p>
          </div>
        )}

        {/* Language Preference */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#F0DCDC]">
          <div className="flex items-center gap-2 text-xs">
            <Globe className="w-4 h-4 text-[#E9232E]" />
            <div>
              <p className="font-bold text-[#171717]">
                {isBn ? 'রাইডার অ্যাপের ভাষা' : 'Rider App Language'}
              </p>
              <p className="text-[#777777]">
                {isBn ? 'বাংলা (প্রাথমিক) অথবা English' : 'Bengali (Primary) or English'}
              </p>
            </div>
          </div>

          <div className="inline-flex p-1 bg-[#FFF8F8] border border-[#F0DCDC] rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setLanguage('bn', true)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
                language === 'bn' ? 'bg-[#E9232E] text-white' : 'text-[#777777]'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en', true)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
                language === 'en' ? 'bg-[#E9232E] text-white' : 'text-[#777777]'
              }`}
            >
              English
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#F0DCDC]">
          <PrimaryButton
            onClick={() => void setActiveMode('customer')}
            className="min-h-[44px] text-xs sm:text-sm"
          >
            <ShoppingBag className="w-4 h-4" />
            {t('switchToCustomer')}
          </PrimaryButton>

          <SecondaryButton onClick={onOpenSupport} className="min-h-[44px] text-xs sm:text-sm">
            <Headphones className="w-4 h-4 text-[#E9232E]" />
            {t('riderSupport')}
          </SecondaryButton>

          <SecondaryButton
            onClick={() => setConfirmLogout(true)}
            className="min-h-[44px] text-xs sm:text-sm text-[#E9232E]"
          >
            <LogOut className="w-4 h-4" />
            {isBn ? 'লগআউট' : 'Logout'}
          </SecondaryButton>
        </div>
      </div>

      {/* Editable Zone, Contact & Payout Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white border border-[#F0DCDC] rounded-3xl p-5 sm:p-6 space-y-4 shadow-sm"
      >
        <div>
          <h3 className="font-display text-base font-bold text-[#171717]">
            {isBn ? 'জোন, যোগাযোগ ও পেমেন্ট সেটিংস' : 'Zone, Contact & Payout Settings'}
          </h3>
          <p className="text-xs text-[#777777]">
            {isBn
              ? 'আলমডাঙ্গার কাজের জোন এবং বিকাশ/নগদ পেমেন্ট নম্বর হালনাগাদ করুন'
              : 'Update your Alamdanga operating zone and bKash/Nagad payout details'}
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#171717] mb-1">
              {isBn ? 'মোবাইল নম্বর' : 'Mobile Phone'}
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="017XXXXXXXX"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FFF8F8] border border-[#F0DCDC] text-xs sm:text-sm text-[#171717] font-mono-nums focus:outline-none focus:border-[#E9232E]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#171717] mb-1">
              {t('operatingArea')}
            </label>
            <select
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FFF8F8] border border-[#F0DCDC] text-xs sm:text-sm text-[#171717] focus:outline-none focus:border-[#E9232E]"
            >
              {serviceAreas.map((area) => (
                <option key={area.id} value={area.id}>
                  {isBn && area.nameBn ? `${area.nameBn} (${area.upazila})` : `${area.name} (${area.upazila})`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#171717] mb-1">
              {t('payoutChannel')}
            </label>
            <select
              value={payoutMethod}
              onChange={(e) => setPayoutMethod(e.target.value as PayoutChannel)}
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
              {isBn ? 'পেমেন্ট অ্যাকাউন্ট নম্বর' : 'Payout Account Number'}
            </label>
            <input
              type="text"
              value={payoutAccount}
              onChange={(e) => setPayoutAccount(e.target.value)}
              placeholder="017XXXXXXXX"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FFF8F8] border border-[#F0DCDC] text-xs sm:text-sm text-[#171717] font-mono-nums focus:outline-none focus:border-[#E9232E]"
              required
            />
          </div>
        </div>

        {saveError && (
          <p className="text-xs font-semibold text-[#E9232E]">{saveError}</p>
        )}
        {saveSuccess && (
          <p className="text-xs font-semibold text-[#16A34A]">{saveSuccess}</p>
        )}

        <PrimaryButton type="submit" disabled={saving} className="text-xs sm:text-sm">
          <Save className="w-4 h-4" />
          {saving
            ? isBn
              ? 'সংরক্ষণ হচ্ছে...'
              : 'Saving...'
            : isBn
            ? 'সেটিংস সংরক্ষণ করুন'
            : 'Save Settings'}
        </PrimaryButton>
      </form>

      {/* Spark Free Tier Operational Note */}
      <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-3xl p-4 sm:p-5 flex items-start gap-3 text-xs text-[#777777]">
        <Info className="w-4 h-4 text-[#E9232E] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          {isBn
            ? 'স্পার্ক ফ্রি-টিয়ার নীতি: লাইভ জিপিএস ট্র্যাকিং ও দূরত্ব হিসাব ডিভাইসের লোকেশন এবং হেভারসাইন সূত্র ব্যবহার করে কোনো পেইড এপিআই ছাড়াই পরিচালিত হয়। নথিপত্র ও পেমেন্ট অ্যাডমিনের মাধ্যমে যাচাই ও নিষ্পত্তি হয়।'
            : 'Spark Free-Tier Operation: Live GPS tracking and distance/ETA run via browser geolocation and Haversine math without paid routing APIs, and payout/COD settlements are verified directly by PICE FAST Finance Admin.'}
        </p>
      </div>

      <ConfirmationDialog
        open={confirmLogout}
        title={isBn ? 'রাইডার অ্যাপ থেকে লগআউট করবেন?' : 'Log out of Rider App?'}
        message={
          isBn
            ? 'আপনার পিস ফাস্ট রাইডার সেশন থেকে সাইন আউট করা হবে।'
            : 'You will be signed out of your PICE FAST Rider session.'
        }
        confirmLabel={isBn ? 'লগআউট' : 'Logout'}
        cancelLabel={isBn ? 'থাকুন' : 'Cancel'}
        onConfirm={() => {
          setConfirmLogout(false);
          void logout();
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
}
