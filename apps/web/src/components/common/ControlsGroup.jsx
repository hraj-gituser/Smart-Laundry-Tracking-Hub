import React from 'react';
import { cn, formatSlotTimeRange } from '../../lib/utils';
import { Clock } from 'lucide-react';

export function TimeSlotPicker({
  slots = [],
  selectedSlot,
  onSelectSlot,
  currentUserId = null,
  onResumeHold = null,
}) {
  if (!slots.length) {
    return (
      <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
        No slots available for this date.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
      {slots.map((slot) => {
        const isSelected = selectedSlot?.index === slot.index;
        const isAvailable = slot.status === 'available';
        const isOwnHold =
          Boolean(slot.isOwnHold) ||
          (slot.status === 'held' &&
            Boolean(currentUserId) &&
            slot.booking?.userId?.toString() === currentUserId.toString());
        const isHeld = slot.status === 'held' && !isOwnHold;
        const isBooked = slot.status === 'booked';
        const isMaintenance = slot.status === 'maintenance';
        const isPast = slot.status === 'past';

        let badgeColor = 'bg-white border-slate-200 text-slate-700 hover:border-primary-500 hover:bg-primary-50/50';
        let statusLabel = 'Available';

        if (isOwnHold) {
          badgeColor =
            'bg-indigo-50 border-indigo-400 text-indigo-800 ring-2 ring-indigo-300 hover:bg-indigo-100';
          statusLabel = slot.isOfflinePending ? 'Your Offline Hold' : 'Your Hold • Confirm';
        } else if (isSelected) {
          badgeColor = 'bg-primary-600 border-primary-600 text-white shadow-sm ring-2 ring-primary-300';
        } else if (isHeld) {
          badgeColor = 'bg-amber-50 border-amber-200 text-amber-700 opacity-60 cursor-not-allowed';
          statusLabel = 'Holding';
        } else if (isBooked) {
          badgeColor = 'bg-slate-100 border-slate-200 text-slate-400 opacity-60 cursor-not-allowed';
          statusLabel = 'Booked';
        } else if (isMaintenance) {
          badgeColor = 'bg-rose-50 border-rose-200 text-rose-600 opacity-60 cursor-not-allowed';
          statusLabel = 'Maintenance';
        } else if (isPast) {
          badgeColor = 'bg-slate-50 border-slate-200 text-slate-400 opacity-50 cursor-not-allowed';
          statusLabel = 'Past';
        }

        const handleSlotClick = () => {
          if (isOwnHold && onResumeHold) {
            onResumeHold(slot);
            return;
          }
          if (isAvailable) {
            onSelectSlot(slot);
          }
        };

        return (
          <button
            key={slot.index}
            type="button"
            disabled={!isAvailable && !(isOwnHold && onResumeHold)}
            onClick={handleSlotClick}
            className={cn(
              'flex flex-col items-center justify-center p-3 rounded-lg border text-center transition-all',
              badgeColor
            )}
          >
            <div className="flex items-center gap-1 font-semibold text-xs tracking-tight">
              <Clock className="w-3.5 h-3.5 opacity-70" />
              <span>{formatSlotTimeRange(slot)}</span>
            </div>
            <span
              className={cn(
                'text-[10px] mt-1 uppercase font-medium tracking-wider',
                isSelected ? 'text-primary-100' : isOwnHold ? 'text-indigo-700 font-bold' : 'text-slate-400'
              )}
            >
              {statusLabel}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function StatsCard({ title, value, icon: Icon, description, trend }) {
  return (
    <div className="p-5 bg-white rounded-xl border border-slate-200/80 shadow-sm flex items-start justify-between">
      <div>
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{title}</p>
        <h3 className="text-2xl font-bold text-slate-800 mt-1">{value}</h3>
        {description && <p className="text-xs text-slate-400 mt-1">{description}</p>}
      </div>
      {Icon && (
        <div className="p-3 bg-primary-50 text-primary-600 rounded-xl">
          <Icon className="w-5 h-5" />
        </div>
      )}
    </div>
  );
}
