import React from 'react';
import { Card, CardBody } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { getStatusBadgeVariant } from '../../lib/utils';
import { WashingMachine, Clock, AlertTriangle, ArrowRight } from 'lucide-react';
import { useCountdown } from '../../hooks/useCountdown';

export function MachineCard({ machine, onBook, onReportFault }) {
  const { formatted, isExpired } = useCountdown(machine.expectedCompletionTime);

  const isAvailable = machine.status === 'AVAILABLE';
  const isInUse = machine.status === 'IN_USE';
  const isMaintenance = machine.status === 'MAINTENANCE' || machine.status === 'OUT_OF_SERVICE';

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardBody className="p-5">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`p-3 rounded-xl ${
                isAvailable
                  ? 'bg-emerald-50 text-emerald-600'
                  : isInUse
                  ? 'bg-primary-50 text-primary-600'
                  : 'bg-rose-50 text-rose-600'
              }`}
            >
              <WashingMachine className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-semibold text-slate-800">{machine.machineName}</h4>
              <p className="text-xs text-slate-500">{machine.facilityName} • {machine.capacity}kg</p>
            </div>
          </div>
          <Badge variant={getStatusBadgeVariant(machine.status)}>
            {machine.status.replace('_', ' ')}
          </Badge>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>ID: {machine.machineId}</span>
          {isInUse && !isExpired && (
            <span className="flex items-center gap-1 font-medium text-primary-600">
              <Clock className="w-3.5 h-3.5" />
              {formatted} left
            </span>
          )}
        </div>

        <div className="mt-4 flex items-center gap-2">
          {isAvailable && onBook && (
            <Button size="sm" className="w-full" onClick={() => onBook(machine)}>
              Reserve Slot
            </Button>
          )}

          {isInUse && (
            <div className="w-full text-center py-1.5 px-3 rounded-md bg-primary-50 text-primary-700 text-xs font-medium">
              Cycle in progress
            </div>
          )}

          {isMaintenance && (
            <div className="w-full text-center py-1.5 px-3 rounded-md bg-rose-50 text-rose-700 text-xs font-medium">
              Under maintenance — unavailable
            </div>
          )}

          {onReportFault && (
            <Button
              variant="ghost"
              size="sm"
              className="px-2 text-slate-400 hover:text-rose-600"
              onClick={() => onReportFault(machine)}
              title="Report Issue"
            >
              <AlertTriangle className="w-4 h-4" />
            </Button>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
