import { useState } from 'react';
import { ArrowRight, Bike, Compass, Globe, Store, X } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import {
  CitySkylineSilhouette,
  PiceFastLogo,
  TopCornerWave,
} from '../ui/BrandAssets';
import { PrimaryButton, SecondaryButton } from '../ui/DesignSystem';

interface WelcomeScreenProps {
  onGetStarted: () => void;
  onJoinRider: () => void;
  onLoginDirectly: () => void;
  onOpenOnboarding?: () => void;
}

export function WelcomeScreen({
  onGetStarted,
  onJoinRider,
  onLoginDirectly,
  onOpenOnboarding,
}: WelcomeScreenProps) {
  const { language, setLanguage } = useI18n();
  const [restaurantModalOpen, setRestaurantModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-white flex flex-col justify-between relative overflow-hidden">
      {/* Top-left red corner swoosh + language switch */}
      <div className="relative flex items-start justify-between pr-4 pt-4">
        <div className="w-full max-w-md -mt-4">
          <TopCornerWave position="left" />
        </div>
        <button
          type="button"
          onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
          className="relative z-10 min-h-[38px] px-3 rounded-xl bg-white border border-[#F0DCDC] text-xs font-bold text-[#171717] inline-flex items-center gap-1.5 shadow-xs cursor-pointer shrink-0"
        >
          <Globe className="w-3.5 h-3.5 text-[#E9232E]" />
          {language === 'en' ? 'বাংলা' : 'English'}
        </button>
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-4">
        <div className="w-full max-w-md bg-white md:border md:border-[#F0DCDC] md:rounded-3xl md:p-8 md:shadow-sm flex flex-col items-center text-center">
          <PiceFastLogo size="lg" showTagline />

          <div className="mt-7 space-y-1.5">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#171717] tracking-tight">
              {language === 'bn' ? 'স্বাগতম' : 'Welcome to'}
              <span className="block text-[#E9232E]">PICE FAST</span>
            </h1>
            <p className="text-sm text-[#777777]">
              {language === 'bn'
                ? 'আলমডাঙ্গা, চুয়াডাঙ্গায় দ্রুত খাবার ডেলিভারি!'
                : 'Fast food delivery across Alamdanga, Chuadanga!'}
            </p>
          </div>

          <div className="w-full mt-7 space-y-3">
            <PrimaryButton fullWidth onClick={onGetStarted}>
              <span>{language === 'bn' ? 'শুরু করুন' : 'Get Started'}</span>
              <ArrowRight className="w-4 h-4" />
            </PrimaryButton>

            <div className="relative py-2">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#F0DCDC]" />
              </div>
              <div className="relative flex justify-center text-[11px] font-semibold uppercase tracking-wider">
                <span className="bg-white px-3 text-[#777777]">OR</span>
              </div>
            </div>

            <SecondaryButton fullWidth onClick={onJoinRider}>
              <Bike className="w-4 h-4 text-[#E9232E]" />
              <span>{language === 'bn' ? 'রাইডার হিসেবে যোগ দিন' : 'Join Rider'}</span>
            </SecondaryButton>

            <SecondaryButton fullWidth onClick={() => setRestaurantModalOpen(true)}>
              <Store className="w-4 h-4 text-[#E9232E]" />
              <span>Restaurant Login</span>
            </SecondaryButton>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs text-[#777777]">
            <span>
              {language === 'bn' ? 'ইতিমধ্যে অ্যাকাউন্ট আছে? ' : 'Already registered? '}
              <button
                type="button"
                onClick={onLoginDirectly}
                className="font-bold text-[#E9232E] hover:text-[#D71920] cursor-pointer"
              >
                {language === 'bn' ? 'লগইন করুন' : 'Sign In'}
              </button>
            </span>

            {onOpenOnboarding && (
              <button
                type="button"
                onClick={onOpenOnboarding}
                className="inline-flex items-center gap-1 font-semibold text-[#FF8A24] hover:underline cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                {language === 'bn' ? 'অ্যাপ গাইড' : 'App Guide'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Red Cityscape Silhouette */}
      <div className="w-full text-[#E9232E]/85 mt-4">
        <CitySkylineSilhouette className="h-16 sm:h-20" />
      </div>

      {/* Phase 2 Restaurant App Info Modal */}
      {restaurantModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#F0DCDC] rounded-3xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#FFF8F8] border border-[#F0DCDC] text-[#E9232E] flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-[#171717]">
                    PICE FAST Partner Kitchen
                  </h2>
                  <p className="text-xs text-[#777777]">Dedicated Restaurant App (Phase 2)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRestaurantModalOpen(false)}
                aria-label="Close dialog"
                className="w-9 h-9 rounded-xl hover:bg-[#FFF8F8] flex items-center justify-center text-[#777777] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-[#777777] leading-relaxed">
              The <strong className="text-[#171717]">Restaurant Management App</strong> connects to the same shared PICE FAST Firebase project in Phase 2 as a dedicated partner app for menu control, kitchen prep, and payouts.
            </p>

            <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-3.5 text-xs text-[#171717] space-y-1">
              <p className="font-semibold">Active in Phase 1:</p>
              <p className="text-[#777777]">
                Alamdanga Customer Ordering, Zone Delivery Engine, Live Tracking &amp; Verified Rider Fleet.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <SecondaryButton onClick={() => setRestaurantModalOpen(false)}>Close</SecondaryButton>
              <PrimaryButton
                onClick={() => {
                  setRestaurantModalOpen(false);
                  onLoginDirectly();
                }}
              >
                Customer / Rider Login
              </PrimaryButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
