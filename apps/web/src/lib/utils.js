import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, parseISO } from 'date-fns';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function formatDate(dateString, formatStr = 'MMM dd, yyyy') {
  if (!dateString) return '-';
  try {
    const d = typeof dateString === 'string' ? parseISO(dateString) : new Date(dateString);
    return format(d, formatStr);
  } catch (err) {
    return dateString;
  }
}

export function formatTime(dateString) {
  return formatDate(dateString, 'hh:mm a');
}

export function getStatusBadgeVariant(status) {
  switch (status) {
    case 'AVAILABLE':
    case 'COMPLETED':
      return 'success';
    case 'IN_USE':
    case 'IN_PROGRESS':
    case 'CONFIRMED':
      return 'primary';
    case 'HOLD':
    case 'SCHEDULED':
      return 'warning';
    case 'MAINTENANCE':
    case 'OUT_OF_SERVICE':
    case 'CANCELLED':
    case 'EXPIRED':
      return 'danger';
    default:
      return 'neutral';
  }
}
