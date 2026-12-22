'use client';

import { useEffect } from 'react';

import { useCurrency } from './CurrencyProvider';

const avatarColors = [
  'bg-emerald-100 text-emerald-700',
  'bg-sky-100 text-sky-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
  'bg-violet-100 text-violet-700',
  'bg-teal-100 text-teal-700',
  'bg-orange-100 text-orange-700',
  'bg-indigo-100 text-indigo-700',
];

const colorFor = (name: string) => {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return avatarColors[Math.abs(hash) % avatarColors.length];
};

// Round badge with a person's (or group's) first letter, coloured by name.
export function Avatar({
  name,
  size = 'md',
}: {
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const sizes = {
    xs: 'h-6 w-6 text-xs',
    sm: 'h-8 w-8 text-sm',
    md: 'h-10 w-10 text-base',
    lg: 'h-12 w-12 text-lg',
  };

  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${sizes[size]} ${colorFor(name || '?')}`}
    >
      {(name || '?').trim().charAt(0).toUpperCase()}
    </span>
  );
}

export const formatMoney = (value: number) =>
  value.toLocaleString(undefined, { maximumFractionDigits: 2 });

// An amount with its currency symbol. Without `currency`, the signed-in
// person's own currency is used.
export function Money({
  value,
  currency,
  className = '',
}: {
  value: number;
  currency?: string;
  className?: string;
}) {
  const { format } = useCurrency();

  return (
    <span className={`whitespace-nowrap tabular-nums ${className}`}>
      {format(value, currency)}
    </span>
  );
}

// Close actions of the dialogs that are open, newest last.
const backHandlers: (() => void)[] = [];

// Runs the newest dialog's close action. Returns false if no dialog is open.
export const closeTopSheet = () => {
  const handler = backHandlers[backHandlers.length - 1];
  if (!handler) return false;
  handler();
  return true;
};

// Dialog that slides up from the bottom on phones and sits centred on desktop.
export function Sheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // The Android back button closes the open dialog before leaving the page.
    backHandlers.push(onClose);
    return () => {
      document.body.style.overflow = previous;
      const index = backHandlers.lastIndexOf(onClose);
      if (index !== -1) backHandlers.splice(index, 1);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        aria-label="Close"
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="animate-sheet safe-bottom relative max-h-[90vh] w-full overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:max-w-md sm:rounded-3xl">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
        {children}
      </div>
    </div>
  );
}
