import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  CheckCircle2,
  Clock,
  FileCheck2,
  Globe,
  MapPin,
  ShieldAlert,
  Upload,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { SEED_SERVICE_AREAS } from '../../lib/catalogSeed';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  clampString,
  isValidBangladeshPhone,
  normalizeBangladeshPhone,
} from '../../lib/validation';
import { PayoutChannel, ServiceArea, VehicleType } from '../../types/domain';
import { PiceFastLogo } from '../ui/BrandAssets';
import {
  PasswordInput,
  PrimaryButton,
  SecondaryButton,
  TextInput,
} from '../ui/DesignSystem';

interface JoinRiderScreenProps {
  onBack: () => void;
}

export function JoinRiderScreen({ onBack }: JoinRiderScreenProps) {
  const {
    user,
    needsEmailVerification,
    riderApplication,
    isApprovedRider,
    signInWithGoogle,
    registerWithEmail,
    signInWithEmail,
    resendVerificationEmail,
    refreshVerification,
    setActiveMode,
  } = useAuth();
  const { language, setLanguage, t } = useI18n();

  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [serviceAreas, setServiceAreas] = useState<ServiceArea[]>([]);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [division, setDivision] = useState('Khulna');
  const [district, setDistrict] = useState('Chuadanga');
  const [upazila, setUpazila] = useState('Alamdanga');
  const [zoneId, setZoneId] = useState('zone_pourashava');
  const [vehicleType, setVehicleType] = useState<VehicleType>('motorbike');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [nationalIdNumber, setNationalIdNumber] = useState('');
  const [licenseDocName, setLicenseDocName] = useState('');
  const [vehicleDocName, setVehicleDocName] = useState('');
  const [identityDocName, setIdentityDocName] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<PayoutChannel>('bkash');
  const [payoutAccount, setPayoutAccount] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');

  const isBn = language === 'bn';

  useEffect(() => {
    const q = query(
      collection(db, 'service_areas'),
      where('isActive', '==', true),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const areas = snap.docs.map((d) => ({
          ...(d.data() as Omit<ServiceArea, 'id'>),
          id: d.id,
        }));
        setServiceAreas(areas);
      },
      () => {
        setServiceAreas([]);
      }
    );
    return unsub;
  }, []);

  const availableZones: ServiceArea[] =
    serviceAreas.length > 0 ? serviceAreas : SEED_SERVICE_AREAS;

  useEffect(() => {
    if (riderApplication) {
      setFullName(riderApplication.fullName);
      setPhone(riderApplication.phone);
      setEmergencyPhone(riderApplication.emergencyPhone || '');
      setDivision(riderApplication.division || 'Khulna');
      setDistrict(riderApplication.district || 'Chuadanga');
      setUpazila(riderApplication.upazila || 'Alamdanga');
      setZoneId(riderApplication.zoneId || 'zone_pourashava');
      setVehicleType(riderApplication.vehicleType);
      setVehiclePlate(riderApplication.vehiclePlate);
      setLicenseNumber(riderApplication.licenseNumber);
      setNationalIdNumber(riderApplication.nationalIdNumber);
      setLicenseDocName(riderApplication.licenseDocName);
      setVehicleDocName(riderApplication.vehicleDocName);
      setIdentityDocName(riderApplication.identityDocName);
      setPayoutMethod(riderApplication.payoutMethod || 'bkash');
      setPayoutAccount(riderApplication.payoutAccount || '');
    } else if (user?.displayName && !fullName) {
      setFullName(user.displayName);
    }
  }, [riderApplication, user?.displayName]);

  const handleInlineAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (authMode === 'register' && authPassword !== authConfirmPassword) {
      setAuthError(isBn ? 'পাসওয়ার্ড দুটি মিলছে না।' : 'Passwords do not match.');
      return;
    }
    setAuthLoading(true);
    try {
      if (authMode === 'register') {
        await registerWithEmail(authName, authEmail, authPassword);
      } else {
        await signInWithEmail(authEmail, authPassword);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to authenticate.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) return;
    setSubmitError('');
    setSubmitSuccess('');

    if (!isValidBangladeshPhone(phone)) {
      setSubmitError(
        isBn
          ? 'সঠিক বাংলাদেশী মোবাইল নম্বর দিন (যেমন 017XXXXXXXX)।'
          : 'Please enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX).'
      );
      return;
    }

    if (emergencyPhone.trim() && !isValidBangladeshPhone(emergencyPhone)) {
      setSubmitError(
        isBn
          ? 'সঠিক জরুরি যোগাযোগের বাংলাদেশী নম্বর দিন।'
          : 'Please enter a valid Bangladesh emergency contact number.'
      );
      return;
    }

    if (payoutMethod !== 'office_cash' && !payoutAccount.trim()) {
      setSubmitError(
        isBn
          ? 'পেমেন্ট গ্রহণের অ্যাকাউন্ট / মোবাইল নম্বর দিন।'
          : 'Please enter your payout account or mobile banking number.'
      );
      return;
    }

    if (!licenseDocName || !vehicleDocName || !identityDocName) {
      setSubmitError(
        isBn
          ? 'ড্রাইভিং লাইসেন্স, গাড়ির কাগজ ও জাতীয় পরিচয়পত্র/ছবি নির্বাচন করুন।'
          : 'Please attach your License, Vehicle Registration, and NID / Profile document.'
      );
      return;
    }

    const selectedZone = availableZones.find((z) => z.id === zoneId) ?? availableZones[0];
    const cityLabel = `${selectedZone?.name || upazila}, ${district}`;
    const normalizedPhone = normalizeBangladeshPhone(phone);
    const normalizedEmergency = emergencyPhone.trim()
      ? normalizeBangladeshPhone(emergencyPhone)
      : '';

    setSubmitting(true);
    const docId = user.uid;
    const appRef = doc(db, 'rider_applications', docId);

    try {
      if (riderApplication && riderApplication.status === 'pending') {
        await updateDoc(appRef, {
          phone: clampString(normalizedPhone, 32),
          emergencyPhone: clampString(normalizedEmergency, 32),
          city: clampString(cityLabel, 80),
          division: clampString(division, 80),
          district: clampString(district, 80),
          upazila: clampString(upazila, 80),
          zoneId: clampString(selectedZone?.id || 'zone_pourashava', 128),
          vehicleType,
          vehiclePlate: clampString(vehicleType === 'bicycle' ? 'BICYCLE' : vehiclePlate, 32),
          payoutMethod,
          payoutAccount: clampString(
            payoutMethod === 'office_cash' ? 'Alamdanga Hub Office' : payoutAccount,
            80
          ),
          licenseDocName: clampString(licenseDocName, 160),
          vehicleDocName: clampString(vehicleDocName, 160),
          identityDocName: clampString(identityDocName, 160),
          updatedAt: serverTimestamp(),
        });
        setSubmitSuccess(
          isBn
            ? 'আবেদন আপডেট করা হয়েছে। অ্যাডমিন যাচাইকরণ না হওয়া পর্যন্ত আপনার অ্যাকাউন্ট পেন্ডিং থাকবে।'
            : 'Application updated. Your rider account remains pending Admin verification.'
        );
      } else {
        await setDoc(appRef, {
          applicantUid: user.uid,
          fullName: clampString(fullName, 120),
          email: clampString(user.email || 'rider@picefast.local', 200),
          phone: clampString(normalizedPhone, 32),
          ...(normalizedEmergency ? { emergencyPhone: clampString(normalizedEmergency, 32) } : {}),
          city: clampString(cityLabel, 80),
          division: clampString(division, 80),
          district: clampString(district, 80),
          upazila: clampString(upazila, 80),
          zoneId: clampString(selectedZone?.id || 'zone_pourashava', 128),
          vehicleType,
          vehiclePlate: clampString(vehicleType === 'bicycle' ? 'BICYCLE' : vehiclePlate, 32),
          licenseNumber: clampString(licenseNumber, 64),
          nationalIdNumber: clampString(nationalIdNumber, 64),
          licenseDocName: clampString(licenseDocName, 160),
          vehicleDocName: clampString(vehicleDocName, 160),
          identityDocName: clampString(identityDocName, 160),
          payoutMethod,
          payoutAccount: clampString(
            payoutMethod === 'office_cash' ? 'Alamdanga Hub Office' : payoutAccount,
            80
          ),
          status: 'pending',
          reviewNotes: 'Awaiting Admin verification',
          submittedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setSubmitSuccess(
          isBn
            ? 'অ্যাডমিন অনুমোদনের জন্য আবেদন জমা হয়েছে। অনুমোদনের পর রাইডার ড্যাশবোর্ড আনলক হবে।'
            : 'Application submitted for Admin verification. Rider access unlocks once approved.'
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rider_applications/${docId}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF8F8] pb-12">
      {/* Red Header */}
      <div className="bg-gradient-to-r from-[#E9232E] to-[#D71920] text-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {isBn ? 'ফিরে যান' : 'Back'}
          </button>

          <PiceFastLogo size="sm" showTagline={false} inverted />

          <button
            type="button"
            onClick={() => setLanguage(isBn ? 'en' : 'bn')}
            className="min-h-[38px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            {isBn ? 'EN' : 'বাংলা'}
          </button>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Banner Card */}
        <div className="bg-white border border-[#F0DCDC] rounded-3xl p-6 shadow-sm flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E9232E] text-white flex items-center justify-center shrink-0">
            <Bike className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#171717]">
              {t('joinRiderTitle')}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#777777] leading-relaxed">
              {t('joinRiderSubtitle')}
            </p>
          </div>
        </div>

        {/* Already Approved */}
        {isApprovedRider && (
          <div className="bg-emerald-50 border border-[#16A34A]/40 rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#16A34A] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-base font-bold text-[#171717]">
                  {isBn ? 'আপনার রাইডার অ্যাকাউন্ট অনুমোদিত হয়েছে' : 'Your Rider Account is Approved'}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#777777]">
                  {isBn
                    ? 'আপনি এখন রাইডার ড্যাশবোর্ডে প্রবেশ করে অর্ডার গ্রহণ করতে পারবেন।'
                    : 'You can now open the Rider Dashboard and accept orders.'}
                </p>
              </div>
            </div>
            <PrimaryButton
              onClick={() => {
                void setActiveMode('rider').then(onBack);
              }}
              className="min-h-[44px] bg-[#16A34A] hover:bg-emerald-700"
            >
              {isBn ? 'রাইডার ড্যাশবোর্ড খুলুন' : 'Open Rider Dashboard'}
            </PrimaryButton>
          </div>
        )}

        {/* Step 1: Inline Account Sign-In / Registration */}
        {!user && (
          <div className="bg-white border border-[#F0DCDC] rounded-3xl p-6 space-y-4 shadow-sm">
            <div>
              <h2 className="font-display text-lg font-bold text-[#171717]">
                {isBn
                  ? 'ধাপ ১. নতুন অ্যাকাউন্ট খুলুন অথবা লগইন করুন'
                  : 'Step 1. Create or Sign In to Your Account'}
              </h2>
              <p className="mt-1 text-xs text-[#777777]">
                {isBn
                  ? 'নিরাপদে আপনার ডকুমেন্ট ও পেমেন্ট প্রোফাইল যুক্ত করতে প্রথমে সাইন ইন করুন।'
                  : 'Authenticate first so your rider documents bind securely to your verified profile.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-[#FFF8F8] border border-[#F0DCDC] rounded-xl max-w-xs">
              <button
                type="button"
                onClick={() => setAuthMode('register')}
                className={`min-h-[38px] rounded-lg text-xs font-bold cursor-pointer ${
                  authMode === 'register'
                    ? 'bg-[#E9232E] text-white'
                    : 'text-[#777777] hover:text-[#171717]'
                }`}
              >
                {isBn ? 'নতুন অ্যাকাউন্ট' : 'New Account'}
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className={`min-h-[38px] rounded-lg text-xs font-bold cursor-pointer ${
                  authMode === 'login'
                    ? 'bg-[#E9232E] text-white'
                    : 'text-[#777777] hover:text-[#171717]'
                }`}
              >
                {isBn ? 'পুরাতন অ্যাকাউন্ট' : 'Existing Account'}
              </button>
            </div>

            <SecondaryButton onClick={() => void signInWithGoogle()} className="w-full sm:w-auto">
              {isBn ? 'Google দিয়ে চালিয়ে যান' : 'Continue with Google'}
            </SecondaryButton>

            <form onSubmit={(e) => void handleInlineAuth(e)} className="grid sm:grid-cols-2 gap-3.5 pt-2">
              {authMode === 'register' && (
                <TextInput
                  type="text"
                  required
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder={isBn ? 'পূর্ণ নাম (এনআইডি অনুযায়ী)' : 'Full Legal Name'}
                />
              )}
              <TextInput
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder={isBn ? 'ইমেইল ঠিকানা' : 'Email Address'}
              />
              <PasswordInput
                required
                minLength={6}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder={isBn ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'Password (min 6 chars)'}
              />
              {authMode === 'register' && (
                <PasswordInput
                  required
                  minLength={6}
                  value={authConfirmPassword}
                  onChange={(e) => setAuthConfirmPassword(e.target.value)}
                  placeholder={isBn ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
                />
              )}
              <div className="sm:col-span-2">
                <PrimaryButton type="submit" fullWidth loading={authLoading}>
                  {authLoading
                    ? isBn
                      ? 'যাচাই করা হচ্ছে...'
                      : 'Authenticating...'
                    : authMode === 'register'
                    ? isBn
                      ? 'রেজিস্টার করে এগিয়ে যান'
                      : 'Register & Continue'
                    : isBn
                    ? 'লগইন করে এগিয়ে যান'
                    : 'Sign In & Continue'}
                </PrimaryButton>
              </div>
            </form>
            {authError && <p className="text-xs text-[#E9232E]">{authError}</p>}
          </div>
        )}

        {/* Email Verification Gate */}
        {user && needsEmailVerification && (
          <div className="bg-amber-50 border border-[#FF8A24]/40 rounded-3xl p-6 space-y-3">
            <div className="flex items-center gap-2.5 text-[#171717] font-bold">
              <ShieldAlert className="w-5 h-5 text-[#FF8A24]" />
              {isBn ? 'ইমেইল ভেরিফিকেশন প্রয়োজন' : 'Email Verification Required'}
            </div>
            <p className="text-sm text-[#777777]">
              {isBn ? 'অনুগ্রহ করে আপনার ইমেইল ' : 'Please verify '}
              <span className="font-semibold text-[#171717]">{user.email}</span>
              {isBn
                ? ' ইনবক্স থেকে ভেরিফাই লিংকে ক্লিক করে চালিয়ে যান।'
                : ' using the link in your inbox, then tap Continue.'}
            </p>
            <div className="flex flex-wrap gap-3">
              <PrimaryButton onClick={() => void refreshVerification()} className="min-h-[44px]">
                {isBn ? 'ভেরিফাই সম্পন্ন — এগিয়ে যান' : "I've Verified — Continue"}
              </PrimaryButton>
              <SecondaryButton onClick={() => void resendVerificationEmail()}>
                {isBn ? 'ভেরিফিকেশন লিংক পুনরায় পাঠান' : 'Resend Verification Email'}
              </SecondaryButton>
            </div>
          </div>
        )}

        {/* Existing Application Status Card */}
        {riderApplication && !isApprovedRider && (
          <div
            className={`rounded-3xl border p-5 flex items-start gap-3.5 ${
              riderApplication.status === 'rejected'
                ? 'bg-[#FFF8F8] border-[#E9232E]/40'
                : 'bg-amber-50 border-[#FF8A24]/40'
            }`}
          >
            {riderApplication.status === 'rejected' ? (
              <XCircle className="w-5 h-5 text-[#E9232E] mt-0.5 shrink-0" />
            ) : (
              <Clock className="w-5 h-5 text-[#FF8A24] mt-0.5 shrink-0" />
            )}
            <div>
              <h3 className="font-display text-sm font-bold text-[#171717]">
                {isBn ? 'আবেদনের অবস্থা: ' : 'Application Status: '}
                <span className="capitalize">
                  {riderApplication.status === 'pending'
                    ? isBn
                      ? 'যাচাইয়ের অপেক্ষায় (Pending)'
                      : 'Pending Verification'
                    : riderApplication.status}
                </span>
              </h3>
              <p className="mt-1 text-xs text-[#777777] leading-relaxed">
                {riderApplication.status === 'pending'
                  ? isBn
                    ? 'আপনার আবেদন অ্যাডমিন যাচাইকরণের অপেক্ষায় রয়েছে। অনুমোদিত রাইডাররাই কেবল রাইডার ড্যাশবোর্ডে প্রবেশ করতে পারেন।'
                    : 'Your rider profile is waiting for Admin verification. Only approved riders can open the Rider Dashboard.'
                  : riderApplication.reviewNotes || 'Your application was not approved.'}
              </p>
            </div>
          </div>
        )}

        {/* Rider Form */}
        {user && !needsEmailVerification && !isApprovedRider && (
          <form
            onSubmit={(e) => void handleSubmitApplication(e)}
            className="bg-white border border-[#F0DCDC] rounded-3xl p-6 sm:p-7 space-y-6 shadow-sm"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-[#171717]">
                {isBn ? 'ব্যক্তিগত, এলাকা, যানবাহন ও ডকুমেন্ট তথ্য' : 'Personal, Zone, Vehicle & Document Details'}
              </h2>
              <p className="mt-1 text-xs text-[#777777]">
                {isBn
                  ? 'সকল তথ্য নিরাপদভাবে অ্যাডমিন রিভিউয়ের জন্য সংরক্ষিত হবে।'
                  : 'All details are validated and stored securely for Admin review.'}
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <TextInput
                label={isBn ? 'পূর্ণ নাম' : 'Full Name'}
                type="text"
                required
                minLength={2}
                maxLength={120}
                disabled={riderApplication?.status === 'pending'}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />

              <TextInput
                label={isBn ? 'মোবাইল নম্বর (বাংলাদেশ)' : 'Mobile Number (Bangladesh)'}
                type="tel"
                required
                minLength={11}
                maxLength={32}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017XXXXXXXX"
              />

              <TextInput
                label={isBn ? 'জরুরি যোগাযোগ নম্বর (ঐচ্ছিক)' : 'Emergency Phone (Optional)'}
                type="tel"
                maxLength={32}
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                placeholder="018XXXXXXXX"
              />

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#171717]">
                  {isBn ? 'যানবাহনের ধরন' : 'Vehicle Type'}
                </label>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                  className="w-full min-h-[46px] px-3.5 border border-[#F0DCDC] rounded-xl text-sm bg-white text-[#171717]"
                >
                  <option value="motorbike">{isBn ? 'মোটরসাইকেল (Motorbike)' : 'Motorbike'}</option>
                  <option value="scooter">{isBn ? 'স্কুটার (Scooter)' : 'Scooter'}</option>
                  <option value="bicycle">{isBn ? 'বাইসাইকেল / ই-বাইক (Bicycle)' : 'Bicycle / E-Bike'}</option>
                  <option value="car">{isBn ? 'কার (Car)' : 'Car'}</option>
                </select>
              </div>
            </div>

            {/* Expandable Bangladesh Location Section */}
            <div className="border-t border-[#F0DCDC] pt-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#171717]">
                <MapPin className="w-4 h-4 text-[#E9232E]" />
                <span>{isBn ? 'ডেলিভারি এলাকা নির্বাচন (বাংলাদেশ)' : 'Service Location (Bangladesh)'}</span>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#171717]">
                    {isBn ? 'বিভাগ (Division)' : 'Division'}
                  </label>
                  <select
                    value={division}
                    onChange={(e) => setDivision(e.target.value)}
                    className="w-full min-h-[44px] px-3 border border-[#F0DCDC] rounded-xl text-sm bg-white text-[#171717]"
                  >
                    <option value="Khulna">{isBn ? 'খুলনা (Khulna)' : 'Khulna'}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#171717]">
                    {isBn ? 'জেলা (District)' : 'District'}
                  </label>
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full min-h-[44px] px-3 border border-[#F0DCDC] rounded-xl text-sm bg-white text-[#171717]"
                  >
                    <option value="Chuadanga">{isBn ? 'চুয়াডাঙ্গা (Chuadanga)' : 'Chuadanga'}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#171717]">
                    {isBn ? 'উপজেলা (Upazila)' : 'Upazila'}
                  </label>
                  <select
                    value={upazila}
                    onChange={(e) => setUpazila(e.target.value)}
                    className="w-full min-h-[44px] px-3 border border-[#F0DCDC] rounded-xl text-sm bg-white text-[#171717]"
                  >
                    <option value="Alamdanga">{isBn ? 'আলমডাঙ্গা (Alamdanga)' : 'Alamdanga'}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#171717]">
                    {t('operatingArea')}
                  </label>
                  <select
                    value={zoneId}
                    onChange={(e) => setZoneId(e.target.value)}
                    className="w-full min-h-[44px] px-3 border border-[#F0DCDC] rounded-xl text-sm bg-white text-[#171717]"
                  >
                    {availableZones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {isBn && z.nameBn ? z.nameBn : z.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4 border-t border-[#F0DCDC] pt-5">
              <TextInput
                label={
                  isBn
                    ? `গাড়ির রেজিস্ট্রেশন নম্বর ${vehicleType === 'bicycle' ? '(ঐচ্ছিক)' : ''}`
                    : `Vehicle Registration ${vehicleType === 'bicycle' ? '(Optional)' : ''}`
                }
                type="text"
                required={vehicleType !== 'bicycle'}
                maxLength={32}
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value)}
                placeholder={vehicleType === 'bicycle' ? 'N/A' : 'CHUADANGA-LA-11-2045'}
                className="uppercase"
              />

              <TextInput
                label={isBn ? 'ড্রাইভিং লাইসেন্স নম্বর' : 'Driving License Number'}
                type="text"
                required
                minLength={3}
                maxLength={64}
                disabled={riderApplication?.status === 'pending'}
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                placeholder="DL-904821"
              />

              <TextInput
                label={isBn ? 'জাতীয় পরিচয়পত্র (NID) নম্বর' : 'National ID (NID) Number'}
                type="text"
                required
                minLength={3}
                maxLength={64}
                disabled={riderApplication?.status === 'pending'}
                value={nationalIdNumber}
                onChange={(e) => setNationalIdNumber(e.target.value)}
                placeholder="NID-5510293847"
              />
            </div>

            {/* Payout Account Setup */}
            <div className="border-t border-[#F0DCDC] pt-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#171717]">
                <Wallet className="w-4 h-4 text-[#E9232E]" />
                <span>{isBn ? 'আয় গ্রহণের মাধ্যম' : 'Payout Settlement Channel'}</span>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#171717]">
                    {t('payoutChannel')}
                  </label>
                  <select
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value as PayoutChannel)}
                    className="w-full min-h-[46px] px-3.5 border border-[#F0DCDC] rounded-xl text-sm bg-white text-[#171717]"
                  >
                    <option value="bkash">bKash (বিকাশ)</option>
                    <option value="nagad">Nagad (নগদ)</option>
                    <option value="rocket">Rocket (রকেট)</option>
                    <option value="bank">{isBn ? 'ব্যাংক ট্রান্সফার' : 'Bank Transfer'}</option>
                    <option value="office_cash">
                      {isBn ? 'আলমডাঙ্গা হাব অফিস (নগদ)' : 'Alamdanga Hub Office Cash'}
                    </option>
                  </select>
                </div>
                {payoutMethod !== 'office_cash' && (
                  <TextInput
                    label={isBn ? 'অ্যাকাউন্ট / মোবাইল নম্বর' : 'Account / Wallet Number'}
                    type="text"
                    required
                    maxLength={80}
                    value={payoutAccount}
                    onChange={(e) => setPayoutAccount(e.target.value)}
                    placeholder="017XXXXXXXX"
                  />
                )}
              </div>
            </div>

            {/* Document Metadata Uploads (Spark Free-Tier Safe) */}
            <div className="border-t border-[#F0DCDC] pt-5 space-y-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#171717]">
                  {isBn ? 'ডকুমেন্ট ও ছবি সংযুক্তি' : 'Document & Photo Uploads'}
                </h3>
                <p className="text-xs text-[#777777] mt-0.5">
                  {isBn
                    ? 'JPG, PNG বা PDF (সর্বোচ্চ ৫ মেগাবাইট) নির্বাচন করুন। Spark ফ্রি প্ল্যানে ফাইল মেটাডেটা সংরক্ষণ করা হয় এবং হাব অফিসে মূল কপি যাচাই করা হয়।'
                    : 'Select JPG, PNG, or PDF (max 5 MB). On Spark free tier, validated file metadata is stored in Firestore and originals are verified at onboarding.'}
                </p>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <DocumentUploadField
                  label={isBn ? 'ড্রাইভিং লাইসেন্স' : 'Driving License'}
                  fileName={licenseDocName}
                  chooseLabel={isBn ? 'ফাইল নির্বাচন করুন...' : 'Choose file...'}
                  onError={(msg) => setSubmitError(msg)}
                  onSelect={(name) => setLicenseDocName(name)}
                />
                <DocumentUploadField
                  label={isBn ? 'গাড়ির রেজিস্ট্রেশন' : 'Vehicle Registration'}
                  fileName={vehicleDocName}
                  chooseLabel={isBn ? 'ফাইল নির্বাচন করুন...' : 'Choose file...'}
                  onError={(msg) => setSubmitError(msg)}
                  onSelect={(name) => setVehicleDocName(name)}
                />
                <DocumentUploadField
                  label={isBn ? 'প্রোফাইল ছবি / NID' : 'Profile Photo / NID'}
                  fileName={identityDocName}
                  chooseLabel={isBn ? 'ফাইল নির্বাচন করুন...' : 'Choose file...'}
                  onError={(msg) => setSubmitError(msg)}
                  onSelect={(name) => setIdentityDocName(name)}
                />
              </div>
            </div>

            {submitError && (
              <p className="text-xs text-[#E9232E] bg-[#FFF8F8] border border-[#E9232E]/30 rounded-xl px-3.5 py-2.5">
                {submitError}
              </p>
            )}
            {submitSuccess && (
              <p className="text-xs text-[#16A34A] bg-emerald-50 border border-[#16A34A]/30 rounded-xl px-3.5 py-2.5">
                {submitSuccess}
              </p>
            )}

            <PrimaryButton
              type="submit"
              fullWidth
              loading={submitting}
              disabled={riderApplication?.status === 'rejected'}
            >
              {submitting
                ? isBn
                  ? 'আবেদন জমা হচ্ছে...'
                  : 'Submitting Application...'
                : riderApplication?.status === 'pending'
                ? isBn
                  ? 'পেন্ডিং আবেদন আপডেট করুন'
                  : 'Update Pending Application'
                : isBn
                ? 'রাইডার আবেদন জমা দিন'
                : 'Submit Rider Application'}
            </PrimaryButton>
          </form>
        )}
      </div>
    </div>
  );
}

function DocumentUploadField({
  label,
  fileName,
  chooseLabel,
  onSelect,
  onError,
}: {
  label: string;
  fileName: string;
  chooseLabel: string;
  onSelect: (name: string) => void;
  onError: (msg: string) => void;
}) {
  return (
    <label className="border border-dashed border-[#F0DCDC] hover:border-[#E9232E] rounded-2xl p-3.5 flex flex-col items-start gap-2 cursor-pointer transition-colors bg-[#FFF8F8]/70">
      <div className="flex items-center gap-2 text-xs font-bold text-[#171717]">
        {fileName ? (
          <FileCheck2 className="w-4 h-4 text-[#16A34A] shrink-0" />
        ) : (
          <Upload className="w-4 h-4 text-[#E9232E] shrink-0" />
        )}
        <span>{label}</span>
      </div>
      <span className="text-[11px] text-[#777777] truncate w-full">
        {fileName || chooseLabel}
      </span>
      <input
        type="file"
        accept="image/*,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          if (file.size > 5 * 1024 * 1024) {
            onError(`"${file.name}" exceeds 5 MB limit.`);
            return;
          }
          onSelect(`${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`);
        }}
      />
    </label>
  );
}
