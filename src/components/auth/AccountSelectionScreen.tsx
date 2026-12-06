import { ArrowLeft, ChevronRight } from 'lucide-react';
import {
  CustomerRoleBadgeIcon,
  RiderRoleBadgeIcon,
} from '../ui/BrandAssets';

interface AccountSelectionScreenProps {
  onBack: () => void;
  onSelectCustomer: () => void;
  onSelectJoinRider: () => void;
  onGoToLogin: () => void;
}

export function AccountSelectionScreen({
  onBack,
  onSelectCustomer,
  onSelectJoinRider,
  onGoToLogin,
}: AccountSelectionScreenProps) {
  return (
    <div className="min-h-screen bg-white flex flex-col justify-between relative overflow-hidden">
      {/* Top Bar */}
      <div className="relative z-10 max-w-lg w-full mx-auto px-5 pt-5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="w-11 h-11 rounded-xl border border-[#F0DCDC] bg-white hover:bg-[#FFF8F8] flex items-center justify-center text-[#171717] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
      </div>

      {/* Role Cards */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 py-8">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center space-y-1.5">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#171717]">
              Create Account
            </h1>
            <p className="text-sm text-[#777777]">Choose your role</p>
          </div>

          <div className="space-y-4">
            <button
              type="button"
              onClick={onSelectCustomer}
              className="w-full p-5 rounded-2xl bg-[#FFF8F8] border border-[#F0DCDC] hover:border-[#E9232E] hover:shadow-sm transition-all flex items-center justify-between gap-4 text-left cursor-pointer group"
            >
              <div className="flex items-center gap-4">
                <CustomerRoleBadgeIcon />
                <div>
                  <h2 className="font-display text-base font-bold text-[#171717]">Customer</h2>
                  <p className="text-xs text-[#777777] mt-0.5">Order Food &amp; Enjoy</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#E9232E] group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={onSelectJoinRider}
              className="w-full p-5 rounded-2xl bg-[#FFF8F8] border border-[#F0DCDC] hover:border-[#E9232E] hover:shadow-sm transition-all flex items-center justify-between gap-4 text-left cursor-pointer group"
            >
              <div className="flex items-center gap-4">
                <RiderRoleBadgeIcon />
                <div>
                  <h2 className="font-display text-base font-bold text-[#171717]">Join Rider</h2>
                  <p className="text-xs text-[#777777] mt-0.5">Earn &amp; Deliver</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#E9232E] group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>

          <p className="text-center text-sm text-[#777777] pt-2">
            Already have an account?{' '}
            <button
              type="button"
              onClick={onGoToLogin}
              className="font-bold text-[#E9232E] hover:text-[#D71920] cursor-pointer"
            >
              Login
            </button>
          </p>
        </div>
      </div>

      {/* Bottom-right curved accent */}
      <svg
        viewBox="0 0 360 72"
        className="w-full h-14 pointer-events-none select-none"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M120 72C225 56 300 32 360 0V72H120Z" fill="#FF8A24" opacity="0.85" />
        <path d="M180 72C255 60 315 40 360 16V72H180Z" fill="#E9232E" />
      </svg>
    </div>
  );
}
