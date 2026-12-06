import { HERO_BANNER_IMAGE } from '../../lib/catalogSeed';
import { CitySkylineSilhouette, PiceFastLogo, TopCornerWave } from '../ui/BrandAssets';

interface SplashScreenProps {
  onContinue?: () => void;
}

export function SplashScreen({ onContinue }: SplashScreenProps) {
  return (
    <div
      onClick={onContinue}
      className="min-h-screen bg-white flex flex-col justify-between relative overflow-hidden select-none cursor-pointer"
    >
      {/* Top-right red/orange wave */}
      <div className="w-full">
        <TopCornerWave position="right" />
      </div>

      {/* Center Logo & Tagline */}
      <div className="relative z-20 flex flex-col items-center justify-center px-6 py-4 text-center">
        <PiceFastLogo size="lg" showTagline />
      </div>

      {/* Bottom Cityscape + Food Showcase + Red Loading Wave */}
      <div className="relative mt-auto">
        <div className="relative h-56 sm:h-72 w-full overflow-hidden">
          <CitySkylineSilhouette className="absolute -top-6 left-0 right-0 text-[#F0DCDC]/60 h-20" />
          <img
            src={HERO_BANNER_IMAGE}
            alt="Delicious burger, fries, and gourmet meals from PICE FAST"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#D71920] via-[#E9232E]/35 to-white/60" />
        </div>

        <div className="bg-gradient-to-b from-[#E9232E] to-[#D71920] text-white py-6 px-6 flex flex-col items-center justify-center gap-2.5">
          <div className="w-7 h-7 rounded-full border-3 border-white/30 border-t-white animate-spin" />
          <p className="text-xs font-semibold tracking-wide text-white/95">Loading...</p>
        </div>
      </div>
    </div>
  );
}
