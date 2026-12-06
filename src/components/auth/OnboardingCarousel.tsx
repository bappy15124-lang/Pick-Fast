import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Bike,
  LocateFixed,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { PiceFastLogo, TopCornerWave } from '../ui/BrandAssets';
import { PrimaryButton, SecondaryButton } from '../ui/DesignSystem';

interface OnboardingCarouselProps {
  onComplete: () => void;
  onSkip: () => void;
}

const SLIDES = [
  {
    id: 'discover',
    icon: UtensilsCrossed,
    titleEn: 'Discover Alamdanga Kitchens',
    titleBn: 'আলমডাঙ্গার সেরা খাবার খুঁজুন',
    descEn:
      'Browse local restaurants across Alamdanga Pourashava, Station Road, College Para, and Bus Stand with real menus and live availability.',
    descBn:
      'আলমডাঙ্গা পৌরসভা, স্টেশন রোড, কলেজ পাড়া এবং বাস স্ট্যান্ডের পছন্দের রেস্টুরেন্ট থেকে লাইভ মেনু দেখে অর্ডার করুন।',
    badgeEn: 'Local Bangladesh Catalog',
  },
  {
    id: 'customize',
    icon: ShoppingBag,
    titleEn: 'Customize & Apply Promos',
    titleBn: 'পছন্দমতো কাস্টমাইজ ও প্রোমো কোড',
    descEn:
      'Choose portion sizes, add-ons, spice levels, and apply Alamdanga promo codes with transparent BDT pricing.',
    descBn:
      'খাবারের সাইজ, অতিরিক্ত টপিং ও ঝালের মাত্রা বেছে নিন এবং প্রোমো কোড ব্যবহার করে সাশ্রয় করুন।',
    badgeEn: 'BDT (৳) Transparent Pricing',
  },
  {
    id: 'delivery',
    icon: Bike,
    titleEn: 'Fast Doorstep Delivery',
    titleBn: 'দ্রুত ডোরস্টেপ ডেলিভারি ও লাইভ ট্র্যাকিং',
    descEn:
      'Follow your order step-by-step from kitchen preparation to rider pickup and doorstep arrival in Asia/Dhaka time.',
    descBn:
      'রান্না শুরু থেকে রাইডার পিকআপ ও ডেলিভারি পর্যন্ত প্রতিটি ধাপ লাইভ ট্র্যাক করুন।',
    badgeEn: 'Verified Rider Fleet',
  },
  {
    id: 'payment',
    icon: Banknote,
    titleEn: 'Cash on Delivery & Wallet',
    titleBn: 'ক্যাশ অন ডেলিভারি ও ওয়ালেট সুবিধা',
    descEn:
      'Pay conveniently in Cash on Delivery at your doorstep or pay instantly using your PICE Wallet balance.',
    descBn:
      'ডেলিভারির সময় নগদ টাকা (COD) অথবা পিস ওয়ালেট ব্যালেন্সের মাধ্যমে সহজেই পেমেন্ট করুন।',
    badgeEn: 'COD First',
  },
  {
    id: 'location',
    icon: LocateFixed,
    titleEn: 'Location & Zone Permission',
    titleBn: 'লোকেশন ও ডেলিভারি জোন সুবিধা',
    descEn:
      'We only ask for GPS location when you choose to auto-pin your address. You can always select your Alamdanga area manually without GPS.',
    descBn:
      'ঠিকানা পিন করার সময়ই কেবল লোকেশন অনুমতি চাওয়া হয়। চাইলে ম্যানুয়ালিও আপনার এলাকা নির্বাচন করতে পারবেন।',
    badgeEn: 'Privacy First',
  },
];

export function OnboardingCarousel({ onComplete, onSkip }: OnboardingCarouselProps) {
  const { language, setLanguage } = useI18n();
  const [index, setIndex] = useState(0);

  const slide = SLIDES[index];
  const Icon = slide.icon;
  const isLast = index === SLIDES.length - 1;

  return (
    <div className="min-h-screen bg-white flex flex-col justify-between relative overflow-hidden">
      <div className="relative flex items-center justify-between px-5 pt-4 z-20">
        <div className="absolute top-0 left-0 w-44 pointer-events-none">
          <TopCornerWave position="left" />
        </div>
        <div className="relative z-10 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
            className="min-h-[36px] px-3 rounded-xl bg-white/95 border border-[#F0DCDC] text-xs font-bold text-[#171717] shadow-xs cursor-pointer"
          >
            {language === 'en' ? 'বাংলা' : 'English'}
          </button>
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="relative z-10 min-h-[36px] px-3 rounded-xl text-xs font-bold text-[#E9232E] hover:bg-[#FFF8F8] cursor-pointer"
        >
          {language === 'bn' ? 'এড়িয়ে যান' : 'Skip'}
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center px-5 py-6 relative z-10">
        <div className="w-full max-w-md bg-white border border-[#F0DCDC] rounded-3xl p-6 sm:p-8 shadow-sm text-center space-y-6">
          <PiceFastLogo size="sm" showTagline={false} />

          <div className="w-20 h-20 rounded-3xl bg-[#FFF8F8] border border-[#F0DCDC] text-[#E9232E] flex items-center justify-center mx-auto shadow-xs">
            <Icon className="w-9 h-9" />
          </div>

          <div className="space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF8A24]">
              {slide.badgeEn} · {index + 1}/{SLIDES.length}
            </p>
            <h1 className="font-display text-2xl font-extrabold text-[#171717] leading-snug">
              {language === 'bn' ? slide.titleBn : slide.titleEn}
            </h1>
            <p className="text-sm text-[#777777] leading-relaxed">
              {language === 'bn' ? slide.descBn : slide.descEn}
            </p>
          </div>

          <div className="flex items-center justify-center gap-2">
            {SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Slide ${idx + 1}`}
                onClick={() => setIndex(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === index ? 'w-7 bg-[#E9232E]' : 'w-2 bg-[#F0DCDC]'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-3 pt-1">
            {index > 0 && (
              <SecondaryButton onClick={() => setIndex((i) => Math.max(0, i - 1))}>
                <ArrowLeft className="w-4 h-4" />
              </SecondaryButton>
            )}
            <PrimaryButton
              fullWidth
              onClick={() => {
                if (isLast) {
                  onComplete();
                } else {
                  setIndex((i) => Math.min(SLIDES.length - 1, i + 1));
                }
              }}
            >
              <span>
                {isLast
                  ? language === 'bn'
                    ? 'শুরু করুন'
                    : 'Get Started'
                  : language === 'bn'
                  ? 'পরবর্তী'
                  : 'Next'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </PrimaryButton>
          </div>
        </div>
      </div>

      <div className="h-2.5 bg-gradient-to-r from-[#E9232E] via-[#FF8A24] to-[#D71920]" />
    </div>
  );
}
