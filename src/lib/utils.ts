import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatINR(value: number, opts?: { compact?: boolean }) {
  if (opts?.compact && Math.abs(value) >= 100000) {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      notation: 'compact',
      maximumFractionDigits: 2,
    }).format(value)
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value)
}

export function formatQty(value: number) {
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 4,
  }).format(value)
}

export function uid(prefix = 'id') {
  return `${prefix}_${crypto.randomUUID()}`
}
