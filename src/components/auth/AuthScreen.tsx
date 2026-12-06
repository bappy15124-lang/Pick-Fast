import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  CheckCircle2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { db } from '../../lib/firebase';
import {
  clampString,
  isValidBangladeshPhone,
  normalizeBangladeshPhone,
} from '../../lib/validation';
import { PiceFastLogo, TopCornerWave } from '../ui/BrandAssets';
import {
  PasswordInput,
  PrimaryButton,
  SecondaryButton,
  TextInput,
} from '../ui/DesignSystem';

interface AuthScreenProps {
  initialMode?: 'login' | 'register';
  onBack?: () => void;
  onOpenJoinRider: () => void;
}

export function AuthScreen({
  initialMode = 'login',
  onBack,
  onOpenJoinRider,
}: AuthScreenProps) {
  const { language } = useI18n();
  const {
    user,
    needsEmailVerification,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resetPassword,
    resendVerificationEmail,
    refreshVerification,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else if (mode === 'forgot') {
        await resetPassword(email);
        setInfoMsg(
          language === 'bn'
            ? 'আপনার ইমেইলে পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে।'
            : 'Password reset instructions sent to your email address.'
        );
      } else {
        if (displayName.trim().length < 2) {
          throw new Error('Please enter your full name (at least 2 characters).');
        }
        if (!isValidBangladeshPhone(phone)) {
          throw new Error(
            'Please enter a valid Bangladesh mobile number (e.g., 01711-000000 or +8801711000000).'
          );
        }
        if (!acceptedTerms) {
          throw new Error('Please accept the Terms & Conditions and Privacy Policy to continue.');
        }

        const normalizedPhone = clampString(normalizeBangladeshPhone(phone), 32);
        localStorage.setItem('pice_pending_phone', normalizedPhone);
        localStorage.setItem('pice_pending_terms', 'true');

        await registerWithEmail(displayName, email, password);
        setInfoMsg(
          language === 'bn'
            ? 'ভেরিফিকেশন ইমেইল পাঠানো হয়েছে। অ্যাকাউন্ট সক্রিয় করতে ইমেইল যাচাই করুন।'
            : 'Verification email sent. Please verify your email address to activate your account.'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const verified = await refreshVerification();
      if (!verified) {
        setErrorMsg('Email is not verified yet. Please click the verification link in your inbox.');
      } else {
        const pendingPhone = localStorage.getItem('pice_pending_phone');
        if (pendingPhone && user) {
          await setDoc(
            doc(db, 'users', user.uid, 'private', 'profile'),
            {
              phone: pendingPhone,
              acceptedTerms: true,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          localStorage.removeItem('pice_pending_phone');
          localStorage.removeItem('pice_pending_terms');
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to refresh verification status.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col justify-between relative overflow-hidden">
      {/* Top-left red swoosh */}
      <div className="relative">
        <div className="max-w-md">
          <TopCornerWave position="left" />
        </div>
        {onBack && !needsEmailVerification && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to welcome"
            className="absolute top-4 left-4 w-10 h-10 rounded-xl bg-white/95 text-[#171717] shadow-sm flex items-center justify-center hover:bg-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Main Auth Column */}
      <div className="flex-1 flex items-center justify-center px-5 py-4">
        <div className="w-full max-w-md space-y-5">
          {needsEmailVerification && user ? (
            <div className="bg-white border border-[#F0DCDC] rounded-3xl p-6 sm:p-7 shadow-sm space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#FFF8F8] border border-[#F0DCDC] text-[#E9232E] flex items-center justify-center">
                <Mail className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-[#171717]">
                  Verify your email address
                </h2>
                <p className="mt-1.5 text-sm text-[#777777]">
                  We sent a verification link to{' '}
                  <span className="font-semibold text-[#171717]">{user.email}</span>. Verify your email to unlock Alamdanga ordering and rider features.
                </p>
              </div>
              {errorMsg && (
                <p className="text-xs text-[#E9232E] bg-[#FFF8F8] border border-[#E9232E]/30 rounded-xl px-3.5 py-2.5">
                  {errorMsg}
                </p>
              )}
              {infoMsg && (
                <p className="text-xs text-[#16A34A] bg-emerald-50 border border-[#16A34A]/30 rounded-xl px-3.5 py-2.5">
                  {infoMsg}
                </p>
              )}
              <div className="space-y-2.5">
                <PrimaryButton
                  fullWidth
                  loading={loading}
                  onClick={() => void handleCheckVerification()}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {loading ? 'Checking...' : "I've Verified — Continue"}
                </PrimaryButton>
                <SecondaryButton
                  fullWidth
                  onClick={() => {
                    void resendVerificationEmail().then(() =>
                      setInfoMsg('Verification email resent.')
                    );
                  }}
                >
                  <RefreshCw className="w-4 h-4 text-[#E9232E]" />
                  Resend Verification Email
                </SecondaryButton>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="w-full min-h-[40px] text-xs font-medium text-[#777777] hover:text-[#171717] cursor-pointer"
                >
                  Sign out and use another account
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="text-center">
                <PiceFastLogo size="md" showTagline />
                <h1 className="mt-4 font-display text-2xl font-extrabold text-[#171717]">
                  {mode === 'login'
                    ? language === 'bn'
                      ? 'আপনার অ্যাকাউন্টে লগইন করুন'
                      : 'Login to Your Account'
                    : mode === 'register'
                    ? language === 'bn'
                      ? 'কাস্টমার অ্যাকাউন্ট তৈরি করুন'
                      : 'Create Customer Account'
                    : language === 'bn'
                    ? 'পাসওয়ার্ড রিসেট করুন'
                    : 'Reset Your Password'}
                </h1>
              </div>

              <div className="bg-white md:border md:border-[#F0DCDC] md:rounded-3xl md:p-6 md:shadow-sm space-y-4">
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
                  {mode === 'register' && (
                    <>
                      <TextInput
                        type="text"
                        required
                        minLength={2}
                        maxLength={100}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Full Name"
                        icon={<UserIcon className="w-4 h-4" />}
                      />
                      <TextInput
                        type="tel"
                        required
                        maxLength={32}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Bangladesh Mobile (e.g. 01711000000)"
                        icon={<Phone className="w-4 h-4" />}
                      />
                    </>
                  )}

                  <TextInput
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email Address"
                    icon={<Mail className="w-4 h-4" />}
                  />

                  {mode !== 'forgot' && (
                    <PasswordInput
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      icon={<Lock className="w-4 h-4" />}
                    />
                  )}

                  {mode === 'register' && (
                    <label className="flex items-start gap-2.5 text-xs text-[#777777] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="mt-0.5 accent-[#E9232E] w-4 h-4 rounded shrink-0"
                      />
                      <span>
                        I agree to PICE FAST{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            setTermsModalOpen(true);
                          }}
                          className="font-bold text-[#E9232E] underline cursor-pointer"
                        >
                          Terms &amp; Conditions and Privacy Policy
                        </button>
                        .
                      </span>
                    </label>
                  )}

                  {mode === 'login' && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setErrorMsg('');
                          setInfoMsg('');
                        }}
                        className="text-xs font-semibold text-[#E9232E] hover:text-[#D71920] cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                  )}

                  {errorMsg && (
                    <p className="text-xs text-[#E9232E] bg-[#FFF8F8] border border-[#E9232E]/30 rounded-xl px-3.5 py-2.5">
                      {errorMsg}
                    </p>
                  )}
                  {infoMsg && (
                    <p className="text-xs text-[#16A34A] bg-emerald-50 border border-[#16A34A]/30 rounded-xl px-3.5 py-2.5">
                      {infoMsg}
                    </p>
                  )}

                  <PrimaryButton type="submit" fullWidth loading={loading}>
                    {loading
                      ? 'Please wait...'
                      : mode === 'login'
                      ? 'Login'
                      : mode === 'register'
                      ? 'Create Account'
                      : 'Send Reset Link'}
                  </PrimaryButton>
                </form>

                {mode !== 'forgot' ? (
                  <>
                    <div className="relative py-1">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-[#F0DCDC]" />
                      </div>
                      <div className="relative flex justify-center text-[11px] font-semibold uppercase">
                        <span className="bg-white px-3 text-[#777777]">OR</span>
                      </div>
                    </div>

                    <SecondaryButton
                      fullWidth
                      disabled={loading}
                      onClick={() => void handleGoogle()}
                    >
                      <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                        <path
                          fill="#EA4335"
                          d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c6.9 0 9.1-4.8 9.1-7.3 0-.5 0-.9-.1-1.3H12Z"
                        />
                      </svg>
                      <span>Continue with Google</span>
                    </SecondaryButton>

                    <p className="text-center text-xs text-[#777777] pt-1">
                      {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
                      <button
                        type="button"
                        onClick={() => {
                          setMode(mode === 'login' ? 'register' : 'login');
                          setErrorMsg('');
                          setInfoMsg('');
                        }}
                        className="font-bold text-[#E9232E] hover:text-[#D71920] cursor-pointer"
                      >
                        {mode === 'login' ? 'Sign Up' : 'Login'}
                      </button>
                    </p>
                  </>
                ) : (
                  <p className="text-center text-xs text-[#777777]">
                    Remembered your password?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setErrorMsg('');
                        setInfoMsg('');
                      }}
                      className="font-bold text-[#E9232E] cursor-pointer"
                    >
                      Back to Login
                    </button>
                  </p>
                )}
              </div>

              {/* Clearly visible JOIN RIDER option on Customer Login / Registration screen */}
              <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#E9232E] text-white flex items-center justify-center shrink-0">
                    <Bike className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#171717]">Earn as a PICE FAST Rider</p>
                    <p className="text-xs text-[#777777]">Apply &amp; submit vehicle verification</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenJoinRider}
                  className="min-h-[42px] px-4 rounded-xl bg-[#E9232E] hover:bg-[#D71920] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <span>Join Rider</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Terms Modal */}
      {termsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#F0DCDC] rounded-3xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#E9232E]" />
                <h3 className="font-display text-base font-bold text-[#171717]">
                  Terms &amp; Privacy (Bangladesh)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTermsModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-[#FFF8F8] flex items-center justify-center text-[#777777] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-[#777777] space-y-2 leading-relaxed max-h-60 overflow-y-auto">
              <p>
                1. <strong className="text-[#171717]">Service Coverage:</strong> Initial food delivery covers approved Alamdanga Upazila zones in Chuadanga, Bangladesh (Asia/Dhaka time).
              </p>
              <p>
                2. <strong className="text-[#171717]">Orders &amp; Cancellation:</strong> Orders may be cancelled immediately while &ldquo;Placed&rdquo;. Once confirmed or preparing, cancellation requires kitchen/admin approval.
              </p>
              <p>
                3. <strong className="text-[#171717]">Privacy &amp; Free-Tier Auth:</strong> Phone numbers and delivery addresses are isolated under your private account record. Email verification protects account safety without paid SMS fees.
              </p>
            </div>
            <PrimaryButton fullWidth onClick={() => setTermsModalOpen(false)}>
              Close
            </PrimaryButton>
          </div>
        </div>
      )}

      {/* Subtle bottom-right accent */}
      <div className="h-3 bg-gradient-to-r from-[#E9232E] via-[#FF8A24] to-[#D71920]" />
    </div>
  );
}
