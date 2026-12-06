import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Search, X } from 'lucide-react';
import { PiceFastLogo } from './BrandAssets';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  fullWidth?: boolean;
}

export function PrimaryButton({
  children,
  className = '',
  loading = false,
  fullWidth = false,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${
        fullWidth ? 'w-full' : ''
      } min-h-[48px] px-5 py-2.5 rounded-xl bg-[#E9232E] hover:bg-[#D71920] active:scale-[0.99] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm shadow-[#E9232E]/20 transition-all duration-150 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  className = '',
  fullWidth = false,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${
        fullWidth ? 'w-full' : ''
      } min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#F0DCDC] hover:bg-[#FFF8F8] active:scale-[0.99] text-[#171717] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

interface TextInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  icon?: React.ReactNode;
  error?: string;
}

export function TextInput({
  label,
  icon,
  error,
  className = '',
  ...rest
}: TextInputProps) {
  return (
    <div className="space-y-1">
      {label && <label className="block text-xs font-semibold text-[#171717]">{label}</label>}
      <div className="relative">
        {icon && (
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777777] pointer-events-none">
            {icon}
          </span>
        )}
        <input
          className={`w-full min-h-[46px] ${
            icon ? 'pl-10' : 'pl-3.5'
          } pr-3.5 bg-white border ${
            error ? 'border-[#E9232E]' : 'border-[#F0DCDC]'
          } rounded-xl text-sm text-[#171717] placeholder:text-[#777777]/75 focus:outline-none focus:ring-2 focus:ring-[#E9232E]/25 focus:border-[#E9232E] transition-colors ${className}`}
          {...rest}
        />
      </div>
      {error && <p className="text-xs text-[#E9232E]">{error}</p>}
    </div>
  );
}

export function PasswordInput({
  label,
  icon,
  error,
  className = '',
  ...rest
}: TextInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-1">
      {label && <label className="block text-xs font-semibold text-[#171717]">{label}</label>}
      <div className="relative">
        {icon && (
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777777] pointer-events-none">
            {icon}
          </span>
        )}
        <input
          type={visible ? 'text' : 'password'}
          className={`w-full min-h-[46px] ${
            icon ? 'pl-10' : 'pl-3.5'
          } pr-11 bg-white border ${
            error ? 'border-[#E9232E]' : 'border-[#F0DCDC]'
          } rounded-xl text-sm text-[#171717] placeholder:text-[#777777]/75 focus:outline-none focus:ring-2 focus:ring-[#E9232E]/25 focus:border-[#E9232E] transition-colors ${className}`}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center text-[#777777] hover:text-[#171717] cursor-pointer"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {error && <p className="text-xs text-[#E9232E]">{error}</p>}
    </div>
  );
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search for food...',
  className = '',
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 text-[#777777] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full min-h-[44px] pl-10 pr-9 bg-white border border-[#F0DCDC] rounded-xl text-sm text-[#171717] placeholder:text-[#777777] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#FF8A24]/30 focus:border-[#FF8A24]"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-[#777777] hover:text-[#171717] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export function StatusText({
  tone,
  children,
}: {
  tone: 'success' | 'active' | 'warning' | 'muted';
  children: React.ReactNode;
}) {
  const styles = {
    success: 'text-[#16A34A]',
    active: 'text-[#E9232E]',
    warning: 'text-[#FF8A24]',
    muted: 'text-[#777777]',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${styles[tone]}`}>
      {tone === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
      {children}
    </span>
  );
}

export function DashboardMetricCard({
  label,
  value,
  subtitle,
}: {
  label: string;
  value: string | number;
  subtitle?: string;
}) {
  return (
    <div className="bg-white border border-[#F0DCDC] rounded-2xl p-4 sm:p-5 text-center shadow-sm">
      <p className="text-xs font-medium text-[#777777]">{label}</p>
      <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-[#171717] font-mono-nums tracking-tight">
        {value}
      </p>
      {subtitle && <p className="mt-1 text-[11px] text-[#777777]">{subtitle}</p>}
    </div>
  );
}

export function ConfirmationDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  busy = false,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-[#F0DCDC] rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
        <div className="space-y-1.5">
          <h3 className="font-display text-lg font-bold text-[#171717]">{title}</h3>
          <p className="text-sm text-[#777777] leading-relaxed">{message}</p>
        </div>
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <SecondaryButton onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </SecondaryButton>
          <PrimaryButton onClick={onConfirm} loading={busy} className="min-h-[44px]">
            {confirmLabel}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}

export function LoadingScreen({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="min-h-[260px] flex flex-col items-center justify-center p-8 text-center">
      <PiceFastLogo size="sm" showTagline={false} />
      <div className="mt-4 w-7 h-7 rounded-full border-3 border-[#F0DCDC] border-t-[#E9232E] animate-spin" />
      <p className="mt-3 text-xs font-medium text-[#777777]">{label}</p>
    </div>
  );
}

export function EmptyStateCard({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-[#F0DCDC] rounded-2xl p-8 sm:p-10 text-center space-y-3">
      <div className="w-12 h-12 rounded-2xl bg-[#FFF8F8] border border-[#F0DCDC] text-[#E9232E] flex items-center justify-center mx-auto">
        {icon}
      </div>
      <h3 className="font-display text-base font-bold text-[#171717]">{title}</h3>
      <p className="text-sm text-[#777777] max-w-md mx-auto leading-relaxed">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function ErrorStateCard({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="bg-[#FFF8F8] border border-[#E9232E]/30 rounded-2xl p-6 text-center space-y-3">
      <AlertTriangle className="w-7 h-7 text-[#E9232E] mx-auto" />
      <h3 className="font-display text-base font-bold text-[#171717]">{title}</h3>
      <p className="text-xs text-[#777777] max-w-md mx-auto">{message}</p>
      {onRetry && (
        <SecondaryButton onClick={onRetry} className="min-h-[40px]">
          Try Again
        </SecondaryButton>
      )}
    </div>
  );
}
