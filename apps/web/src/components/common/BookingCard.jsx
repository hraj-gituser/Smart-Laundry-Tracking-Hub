import React from 'react';
import { Card, CardBody } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { getStatusBadgeVariant, formatDate, formatTime } from '../../lib/utils';
import { Clock, Calendar, WashingMachine, CheckCircle2, Lock } from 'lucide-react';
import { useCountdown } from '../../hooks/useCountdown';

export function BookingCard({ booking, onCancel, onConfirm, onComplete }) {
  const isHold = booking.status === 'HOLD';
  const isConfirmed = booking.status === 'CONFIRMED';
  const isInProgress = booking.status === 'IN_PROGRESS';
  const isCompleted = booking.status === 'COMPLETED';
  const isReadOnly = ['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(booking.status);

  const { formatted: holdTimer, isExpired: holdExpired } = useCountdown(
    isHold ? booking.holdExpiresAt : null
  );
  const { formatted: cycleTimer, isExpired: cycleExpired } = useCountdown(
    isInProgress ? booking.slotEnd : null
  );

  return (
    <Card className={`transition-colors ${isReadOnly ? 'bg-slate-50/70 border-slate-200/80' : 'hover:border-slate-300'}`}>
      <CardBody className="p-5">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-slate-100 rounded-lg text-slate-700">
              <WashingMachine className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-semibold text-slate-800 text-sm">
                {booking.machineId?.machineName || 'Machine'}
              </h4>
              <p className="text-xs text-slate-500">
                {booking.machineId?.facilityName || 'Laundry Room'}
              </p>
            </div>
          </div>
          <Badge variant={getStatusBadgeVariant(booking.status)}>
            {booking.status.replace('_', ' ')}
          </Badge>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-1.5 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span>{formatDate(booking.slotDate)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>{formatTime(booking.slotStart)} - {formatTime(booking.slotEnd)}</span>
          </div>
        </div>

        {isHold && (
          <div className="mt-3 p-2 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-800 flex items-center justify-between">
            <span>Hold expires in:</span>
            <span className="font-bold text-amber-900 font-mono">
              {holdExpired ? 'EXPIRED' : holdTimer}
            </span>
          </div>
        )}

        {isInProgress && (
          <div className="mt-3 p-2 bg-primary-50 rounded-lg border border-primary-200 text-xs text-primary-800 flex items-center justify-between">
            <span className="font-medium">Cycle in progress:</span>
            <span className="font-bold text-primary-900 font-mono">
              {cycleExpired ? 'Finishing...' : `${cycleTimer} left`}
            </span>
          </div>
        )}

        {isReadOnly ? (
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1 font-medium text-slate-500">
              {isCompleted ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Lock className="w-3.5 h-3.5" />}
              {isCompleted ? 'Completed' : booking.status}
            </span>
            <span>Read-only record</span>
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-2 justify-end">
            {isHold && !holdExpired && onConfirm && (
              <Button size="sm" onClick={() => onConfirm(booking)}>
                Confirm Booking
              </Button>
            )}

            {(isHold || isConfirmed) && onCancel && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onCancel(booking)}
                className="text-rose-600 hover:bg-rose-50 hover:border-rose-200"
              >
                Cancel
              </Button>
            )}

            {isInProgress && onComplete && (
              <Button size="sm" variant="outline" onClick={() => onComplete(booking)}>
                Mark Complete
              </Button>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
