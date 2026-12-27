import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { parseISO } from 'date-fns';

export const APP_TIMEZONE = 'Asia/Kolkata';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

function toValidDate(dateInput) {
  if (!dateInput) return null;
  const d = typeof dateInput === 'string' ? parseISO(dateInput) : new Date(dateInput);
  return Number.isNaN(d.getTime()) ? new Date(dateInput) : d;
}

export function formatDate(dateString, formatStr = 'MMM dd, yyyy') {
  if (!dateString) return '-';
  try {
    const d = toValidDate(dateString);
    if (!d || Number.isNaN(d.getTime())) return String(dateString);

    if (formatStr === 'yyyy-MM-dd') {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: APP_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(d);
    }

    if (formatStr === 'HH:mm') {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: APP_TIMEZONE,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(d);
    }

    if (formatStr === 'hh:mm a') {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: APP_TIMEZONE,
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(d);
    }

    if (formatStr === 'MMM dd, hh:mm a') {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: APP_TIMEZONE,
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(d);
    }

    if (formatStr === 'MMM dd, yyyy hh:mm a') {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: APP_TIMEZONE,
        month: 'short',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(d);
    }

    return new Intl.DateTimeFormat('en-US', {
      timeZone: APP_TIMEZONE,
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    }).format(d);
  } catch (err) {
    return String(dateString);
  }
}

export function formatTime(dateString) {
  return formatDate(dateString, 'hh:mm a');
}

export function formatSlotTimeRange(slot) {
  if (slot?.start && slot?.end) {
    return `${formatDate(slot.start, 'HH:mm')} - ${formatDate(slot.end, 'HH:mm')}`;
  }
  return slot?.label || '';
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
