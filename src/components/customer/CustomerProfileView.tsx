import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Bike,
  CheckCircle2,
  ChevronRight,
  Globe,
  Headphones,
  Info,
  KeyRound,
  LogOut,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Store,
  User as UserIcon,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { seedSampleCatalog } from '../../lib/catalogSeed';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  clampString,
  formatCurrency,
  formatDhakaDateTime,
  generateSafeId,
  isValidBangladeshPhone,
  normalizeBangladeshPhone,
  roundCurrency,
} from '../../lib/validation';
import { Order, RiderApplication, RiderPayoutRequest, RiderProfile } from '../../types/domain';
import {
  ConfirmationDialog,
  PasswordInput,
  PrimaryButton,
  SecondaryButton,
  TextInput,
} from '../ui/DesignSystem';

interface CustomerProfileViewProps {
  onOpenJoinRider: () => void;
  onOpenAddresses: () => void;
  onOpenSupport: () => void;
  orders: Order[];
}

export function CustomerProfileView({
  onOpenJoinRider,
  onOpenAddresses,
  onOpenSupport,
  orders,
}: CustomerProfileViewProps) {
  const {
    user,
    userProfile,
    privateInfo,
    roles,
    riderApplication,
    isApprovedRider,
    isAdmin,
    accountStatus,
    isAccountRestricted,
    setActiveMode,
    updateLanguagePreference,
    changePassword,
    logout,
  } = useAuth();
  const { language, setLanguage, t } = useI18n();

  const [displayName, setDisplayName] = useState(userProfile?.displayName ?? '');
  const [phone, setPhone] = useState(privateInfo?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [confirmLogout, setConfirmLogout] = useState(false);

  // Password change state
  const [showPassForm, setShowPassForm] = useState(false);
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState('');
  const [passErr, setPassErr] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  // Account deactivation / deletion request
  const [acctReqType, setAcctReqType] = useState<'deactivate' | 'delete'>('deactivate');
  const [acctReason, setAcctReason] = useState('');
  const [showAcctReq, setShowAcctReq] = useState(false);
  const [acctReqMsg, setAcctReqMsg] = useState('');
  const [submittingAcctReq, setSubmittingAcctReq] = useState(false);

  const [pendingApps, setPendingApps] = useState<RiderApplication[]>([]);
  const [pendingPayouts, setPendingPayouts] = useState<RiderPayoutRequest[]>([]);
  const [adminBusy, setAdminBusy] = useState(false);

  useEffect(() => {
    if (userProfile?.displayName) setDisplayName(userProfile.displayName);
  }, [userProfile?.displayName]);

  useEffect(() => {
    if (privateInfo?.phone) setPhone(privateInfo.phone);
  }, [privateInfo?.phone]);

  useEffect(() => {
    if (!isAdmin) return;
    const q = query(
      collection(db, 'rider_applications'),
      where('status', '==', 'pending'),
      limit(20)
    );
    const unsubApps = onSnapshot(
      q,
      (snap) => {
        setPendingApps(
          snap.docs.map((d) => ({ ...(d.data() as Omit<RiderApplication, 'id'>), id: d.id }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'rider_applications')
    );

    const payoutQuery = query(
      collection(db, 'rider_payout_requests'),
      where('status', '==', 'pending'),
      limit(20)
    );
    const unsubPayouts = onSnapshot(
      payoutQuery,
      (snap) => {
        setPendingPayouts(
          snap.docs.map((d) => ({ ...(d.data() as Omit<RiderPayoutRequest, 'id'>), id: d.id }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'rider_payout_requests')
    );

    return () => {
      unsubApps();
      unsubPayouts();
    };
  }, [isAdmin]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setProfileErr('');
    setSavedMsg('');
    if (phone.trim() && !isValidBangladeshPhone(phone)) {
      setProfileErr('Please enter a valid Bangladesh mobile number (e.g. 01711000000).');
      return;
    }

    setSaving(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.uid), {
        displayName: clampString(displayName, 100),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', user.uid, 'private', 'profile'), {
        phone: phone.trim() ? clampString(normalizeBangladeshPhone(phone), 32) : '',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setSavedMsg('Profile saved to Firebase.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg('');
    setPassErr('');
    if (newPass.length < 6) {
      setPassErr('New password must be at least 6 characters.');
      return;
    }
    setChangingPass(true);
    try {
      await changePassword(currPass, newPass);
      setCurrPass('');
      setNewPass('');
      setPassMsg('Password updated successfully.');
      setShowPassForm(false);
    } catch (err) {
      setPassErr(err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setChangingPass(false);
    }
  };

  const handleSubmitAccountRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || acctReason.trim().length < 3) return;
    setSubmittingAcctReq(true);
    try {
      await addDoc(collection(db, 'account_requests'), {
        userId: user.uid,
        requestType: acctReqType,
        reason: clampString(acctReason, 400),
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      setAcctReason('');
      setAcctReqMsg(
        `Your account ${acctReqType} request has been submitted for Admin review.`
      );
      setShowAcctReq(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'account_requests');
    } finally {
      setSubmittingAcctReq(false);
    }
  };

  const handleReviewApplication = async (
    app: RiderApplication,
    decision: 'approved' | 'rejected'
  ) => {
    if (!isAdmin) return;
    setAdminBusy(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'rider_applications', app.id), {
        status: decision,
        reviewNotes:
          decision === 'approved'
            ? 'Verified & approved by PICE FAST Admin'
            : 'Documents could not be verified',
        updatedAt: serverTimestamp(),
      });

      if (decision === 'approved') {
        const riderDoc: Record<string, unknown> = {
          uid: app.applicantUid,
          fullName: app.fullName,
          phone: app.phone,
          division: app.division || 'Khulna',
          district: app.district || 'Chuadanga',
          upazila: app.upazila || 'Alamdanga',
          zoneId: app.zoneId || 'zone_pourashava',
          zoneName: app.city || 'Alamdanga Pourashava',
          vehicleType: app.vehicleType,
          vehiclePlate: app.vehiclePlate,
          payoutMethod: app.payoutMethod || 'bkash',
          payoutAccount: app.payoutAccount || app.phone,
          status: 'approved',
          isOnline: false,
          totalDeliveries: 0,
          totalEarnings: 0,
          codCashInHand: 0,
          settledAmount: 0,
          failedDeliveries: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, 'riders', app.applicantUid), riderDoc);

        batch.set(doc(db, 'user_roles', app.applicantUid), {
          uid: app.applicantUid,
          roles: ['customer', 'rider'],
          updatedAt: serverTimestamp(),
        });
      }

      const notifId = generateSafeId('ntf');
      batch.set(doc(db, 'notifications', notifId), {
        userId: app.applicantUid,
        title:
          decision === 'approved'
            ? 'Rider Application Approved'
            : 'Rider Application Update',
        body:
          decision === 'approved'
            ? 'Your PICE FAST Rider account is approved. Switch to Rider Mode to go online.'
            : 'Your rider application requires review. Please check Join Rider details.',
        type: 'account',
        isRead: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rider_applications/${app.id}`);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleProcessPayoutRequest = async (
    req: RiderPayoutRequest,
    decision: 'paid' | 'rejected'
  ) => {
    if (!isAdmin) return;
    setAdminBusy(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'rider_payout_requests', req.id), {
        status: decision,
        updatedAt: serverTimestamp(),
      });

      if (decision === 'paid') {
        const riderRef = doc(db, 'riders', req.riderId);
        const riderSnap = await getDoc(riderRef);
        if (riderSnap.exists()) {
          const r = riderSnap.data() as RiderProfile;
          if (req.requestType === 'cod_settlement') {
            batch.update(riderRef, {
              codCashInHand: roundCurrency(Math.max(0, (r.codCashInHand ?? 0) - req.amount)),
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.update(riderRef, {
              settledAmount: roundCurrency((r.settledAmount ?? 0) + req.amount),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      const notifId = generateSafeId('ntf');
      batch.set(doc(db, 'notifications', notifId), {
        userId: req.riderId,
        title:
          decision === 'paid'
            ? req.requestType === 'cod_settlement'
              ? 'COD Settlement Confirmed'
              : 'Rider Payout Paid'
            : 'Payout Request Declined',
        body: `${req.requestType === 'cod_settlement' ? 'COD settlement' : 'Withdrawal'} of ${formatCurrency(req.amount)} via ${req.channel.toUpperCase()} was marked ${decision}.`,
        type: 'wallet',
        isRead: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rider_payout_requests/${req.id}`);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleAdvanceOrderReady = async (orderId: string) => {
    if (!isAdmin) return;
    setAdminBusy(true);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: 'ready_for_pickup',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    } finally {
      setAdminBusy(false);
    }
  };

  const activePlacedOrder = orders.find((o) =>
    ['placed', 'confirmed', 'preparing'].includes(o.status)
  );

  const isPasswordUser = user?.providerData?.some((p) => p.providerId === 'password');

  return (
    <div className="max-w-3xl space-y-6">
      {isAccountRestricted && (
        <div className="bg-[#FFF8F8] border border-[#E9232E] rounded-2xl p-4 flex items-start gap-3 text-xs text-[#E9232E]">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <div>
            <p className="font-bold">Account Status: {accountStatus.toUpperCase()}</p>
            <p className="mt-0.5 text-[#171717]">
              Ordering and reviews are temporarily restricted. Please contact Support below.
            </p>
          </div>
        </div>
      )}

      {/* Quick Action Cards */}
      <div className="grid sm:grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={onOpenAddresses}
          className="bg-white border border-[#F0DCDC] hover:border-[#E9232E] rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FFF8F8] text-[#E9232E] flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </span>
            <div>
              <p className="font-display text-sm font-bold text-[#171717]">Alamdanga Addresses</p>
              <p className="text-xs text-[#777777]">Service zones &amp; saved pins</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#E9232E]" />
        </button>

        <button
          type="button"
          onClick={onOpenSupport}
          className="bg-white border border-[#F0DCDC] hover:border-[#E9232E] rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FFF8F8] text-[#E9232E] flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </span>
            <div>
              <p className="font-display text-sm font-bold text-[#171717]">
                Wallet ({formatCurrency(privateInfo?.walletBalance ?? 0)})
              </p>
              <p className="text-xs text-[#777777] inline-flex items-center gap-1">
                <Headphones className="w-3 h-3" /> Support, Complaints &amp; FAQs
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#E9232E]" />
        </button>
      </div>

      {/* Customer Account Metadata & Form */}
      <form
        onSubmit={(e) => void handleSaveProfile(e)}
        className="bg-white border border-[#F0DCDC] rounded-3xl p-6 space-y-4 shadow-sm"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-full bg-[#FFF8F8] border border-[#F0DCDC] text-[#E9232E] flex items-center justify-center shrink-0">
              <UserIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#171717]">Customer Profile</h2>
              <p className="text-xs text-[#777777] truncate">
                {privateInfo?.email ?? user?.email} · Roles: {roles.join(', ')}
              </p>
            </div>
          </div>

          <SecondaryButton onClick={() => setConfirmLogout(true)} className="min-h-[40px] text-xs shrink-0">
            <LogOut className="w-3.5 h-3.5 text-[#E9232E]" />
            Sign Out
          </SecondaryButton>
        </div>

        <div className="grid sm:grid-cols-3 gap-2.5 bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-3 text-[11px]">
          <div>
            <span className="text-[#777777] block">Customer ID</span>
            <span className="font-mono-nums font-bold text-[#171717] break-all">
              {user?.uid?.slice(0, 12)}...
            </span>
          </div>
          <div>
            <span className="text-[#777777] block">Member Since</span>
            <span className="font-semibold text-[#171717]">
              {formatDhakaDateTime(userProfile?.createdAt) || 'Active'}
            </span>
          </div>
          <div>
            <span className="text-[#777777] block">Last Login (Dhaka)</span>
            <span className="font-semibold text-[#171717]">
              {formatDhakaDateTime(userProfile?.lastLoginAt) || 'Just now'}
            </span>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 pt-1">
          <TextInput
            label="Display Name"
            type="text"
            required
            minLength={1}
            maxLength={100}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <TextInput
            label="Bangladesh Mobile Number"
            type="tel"
            maxLength={32}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="01711-000000"
          />
        </div>

        {profileErr && <p className="text-xs text-[#E9232E]">{profileErr}</p>}
        {savedMsg && <p className="text-xs text-[#16A34A] font-semibold">{savedMsg}</p>}

        <div className="flex flex-wrap items-center gap-3">
          <PrimaryButton type="submit" loading={saving} className="min-h-[44px]">
            {saving ? 'Saving...' : 'Save Changes'}
          </PrimaryButton>

          {isPasswordUser && (
            <SecondaryButton
              onClick={() => setShowPassForm((s) => !s)}
              className="min-h-[44px] text-xs"
            >
              <KeyRound className="w-4 h-4 text-[#E9232E]" />
              {showPassForm ? 'Cancel Password' : 'Change Password'}
            </SecondaryButton>
          )}
        </div>
      </form>

      {showPassForm && isPasswordUser && (
        <form
          onSubmit={(e) => void handleChangePassword(e)}
          className="bg-white border border-[#F0DCDC] rounded-3xl p-5 space-y-3.5 shadow-sm"
        >
          <h3 className="font-display text-sm font-bold text-[#171717]">Update Password</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <PasswordInput
              required
              value={currPass}
              onChange={(e) => setCurrPass(e.target.value)}
              placeholder="Current Password"
            />
            <PasswordInput
              required
              minLength={6}
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="New Password (min 6 chars)"
            />
          </div>
          {passErr && <p className="text-xs text-[#E9232E]">{passErr}</p>}
          {passMsg && <p className="text-xs text-[#16A34A]">{passMsg}</p>}
          <PrimaryButton type="submit" loading={changingPass} className="min-h-[40px] text-xs">
            {changingPass ? 'Updating...' : 'Save New Password'}
          </PrimaryButton>
        </form>
      )}

      {/* App Settings, Language & Spark Free-Tier Security Info */}
      <div className="bg-white border border-[#F0DCDC] rounded-3xl p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-[#E9232E]" />
            <div>
              <h3 className="font-display text-base font-bold text-[#171717]">{t('settings')}</h3>
              <p className="text-xs text-[#777777]">
                Primary: English · Secondary: বাংলা · Currency: BDT (৳) · Timezone: Asia/Dhaka
              </p>
            </div>
          </div>
          <div className="inline-flex bg-[#FFF8F8] border border-[#F0DCDC] rounded-xl p-1">
            {(['en', 'bn'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => {
                  setLanguage(lang);
                  void updateLanguagePreference(lang);
                }}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
                  language === lang ? 'bg-[#E9232E] text-white' : 'text-[#777777]'
                }`}
              >
                {lang === 'en' ? 'English' : 'বাংলা'}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 text-xs space-y-1.5">
          <p className="font-bold text-[#171717] inline-flex items-center gap-1.5">
            <Info className="w-4 h-4 text-[#FF8A24]" />
            Platform Security &amp; Free-Tier Architecture Notes
          </p>
          <p className="text-[#777777] leading-relaxed">
            Running on Firebase Spark (free tier without Blaze Cloud Functions): delivery fees use Admin-configured Alamdanga zones (no paid Map/Distance APIs required), authentication uses Email verification + Google Sign-In (no paid SMS OTP), and notifications stream in-app via Firestore rules.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F0DCDC]">
          <span className="text-xs text-[#777777]">App Version: 1.1.0-bd (Alamdanga Release)</span>
          <button
            type="button"
            onClick={() => setShowAcctReq((s) => !s)}
            className="text-xs font-bold text-[#E9232E] hover:underline cursor-pointer"
          >
            {showAcctReq ? 'Hide Account Request' : 'Request Account Deactivation / Deletion'}
          </button>
        </div>

        {acctReqMsg && <p className="text-xs font-semibold text-[#16A34A]">{acctReqMsg}</p>}

        {showAcctReq && (
          <form
            onSubmit={(e) => void handleSubmitAccountRequest(e)}
            className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 space-y-3"
          >
            <div className="flex gap-2">
              {(['deactivate', 'delete'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setAcctReqType(type)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-bold border capitalize cursor-pointer ${
                    acctReqType === type
                      ? 'bg-[#E9232E] text-white border-[#E9232E]'
                      : 'bg-white text-[#171717] border-[#F0DCDC]'
                  }`}
                >
                  {type} Account
                </button>
              ))}
            </div>
            <input
              type="text"
              required
              minLength={3}
              maxLength={400}
              value={acctReason}
              onChange={(e) => setAcctReason(e.target.value)}
              placeholder="Reason for deactivation or data removal request..."
              className="w-full min-h-[42px] px-3.5 bg-white border border-[#F0DCDC] rounded-xl text-xs"
            />
            <PrimaryButton type="submit" loading={submittingAcctReq} className="min-h-[40px] text-xs">
              {submittingAcctReq ? 'Submitting...' : 'Submit Request'}
            </PrimaryButton>
          </form>
        )}
      </div>

      {/* Join Rider / Rider Mode Card */}
      <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#E9232E] text-white flex items-center justify-center shrink-0">
            <Bike className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-[#171717]">
              {isApprovedRider ? 'Approved Rider Access Unlocked' : 'Join PICE FAST Rider Fleet'}
            </h3>
            <p className="mt-1 text-xs text-[#777777] leading-relaxed">
              {isApprovedRider
                ? 'Switch seamlessly between Customer ordering and your Rider delivery dashboard.'
                : riderApplication
                ? `Application status: ${riderApplication.status}. Only approved riders access the Rider Dashboard.`
                : 'Submit your license, vehicle registration, and NID for Admin approval.'}
            </p>
          </div>
        </div>

        {isApprovedRider ? (
          <PrimaryButton onClick={() => void setActiveMode('rider')} className="min-h-[44px] shrink-0">
            Switch to Rider Mode
          </PrimaryButton>
        ) : (
          <PrimaryButton onClick={onOpenJoinRider} className="min-h-[44px] shrink-0">
            {riderApplication ? 'View Application Status' : 'Join Rider'}
          </PrimaryButton>
        )}
      </div>

      {/* Admin Verification Controls */}
      {isAdmin && (
        <div className="bg-white border border-[#F0DCDC] rounded-3xl p-6 space-y-5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#E9232E]" />
            <div>
              <h3 className="font-display text-base font-bold text-[#171717]">
                Admin Verification &amp; Alamdanga Catalog Seed
              </h3>
              <p className="text-xs text-[#777777]">
                Publish Alamdanga zones, banners, categories, coupons &amp; restaurants, or approve pending riders.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <SecondaryButton
              disabled={adminBusy}
              onClick={() => {
                setAdminBusy(true);
                void seedSampleCatalog().finally(() => setAdminBusy(false));
              }}
              className="min-h-[40px] text-xs"
            >
              <Store className="w-4 h-4 text-[#E9232E]" />
              Seed Alamdanga Catalog, Zones &amp; Coupons
            </SecondaryButton>

            {activePlacedOrder && (
              <PrimaryButton
                disabled={adminBusy}
                onClick={() => void handleAdvanceOrderReady(activePlacedOrder.id)}
                className="min-h-[40px] text-xs"
              >
                Mark {activePlacedOrder.orderNumber} Ready for Pickup
              </PrimaryButton>
            )}
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-bold text-[#171717]">
              Pending Join Rider Applications ({pendingApps.length})
            </h4>
            {pendingApps.length === 0 ? (
              <p className="text-xs text-[#777777]">No pending rider applications right now.</p>
            ) : (
              <div className="space-y-2.5">
                {pendingApps.map((app) => (
                  <div
                    key={app.id}
                    className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="text-xs space-y-0.5">
                      <p className="font-bold text-[#171717]">
                        {app.fullName} · {app.vehicleType} ({app.vehiclePlate || 'No plate'})
                      </p>
                      <p className="text-[#777777]">
                        {app.email} · {app.phone} · License: {app.licenseNumber}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={adminBusy}
                        onClick={() => void handleReviewApplication(app, 'approved')}
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve Rider
                      </button>
                      <button
                        type="button"
                        disabled={adminBusy}
                        onClick={() => void handleReviewApplication(app, 'rejected')}
                        className="min-h-[38px] px-3 rounded-xl border border-[#E9232E]/40 text-[#E9232E] hover:bg-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#F0DCDC]">
            <h4 className="text-xs font-bold text-[#171717]">
              Pending Rider Payout &amp; COD Settlements ({pendingPayouts.length})
            </h4>
            {pendingPayouts.length === 0 ? (
              <p className="text-xs text-[#777777]">No pending rider payout or COD requests.</p>
            ) : (
              <div className="space-y-2.5">
                {pendingPayouts.map((req) => (
                  <div
                    key={req.id}
                    className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="text-xs space-y-0.5">
                      <p className="font-bold text-[#171717]">
                        {req.riderName} · {req.requestType === 'cod_settlement' ? 'COD Settlement' : 'Withdrawal'} ·{' '}
                        <span className="font-mono-nums text-[#E9232E]">{formatCurrency(req.amount)}</span>
                      </p>
                      <p className="text-[#777777]">
                        {req.channel.toUpperCase()} ({req.accountNumber})
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={adminBusy}
                        onClick={() => void handleProcessPayoutRequest(req, 'paid')}
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark Paid
                      </button>
                      <button
                        type="button"
                        disabled={adminBusy}
                        onClick={() => void handleProcessPayoutRequest(req, 'rejected')}
                        className="min-h-[38px] px-3 rounded-xl border border-[#E9232E]/40 text-[#E9232E] hover:bg-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmationDialog
        open={confirmLogout}
        title="Sign Out of PICE FAST?"
        message="You can sign back in anytime with your email or Google account."
        confirmLabel="Sign Out"
        onConfirm={() => {
          setConfirmLogout(false);
          void logout();
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
}
