import { useState, useEffect } from 'react';
import { useServerTime } from './useServerTime';

export function useCountdown(targetDate) {
  const { getNow } = useServerTime();

  const calcRemaining = () => {
    if (!targetDate) return 0;
    const targetEpoch = new Date(targetDate).getTime();
    if (Number.isNaN(targetEpoch)) return 0;
    return Math.max(0, Math.floor((targetEpoch - getNow().getTime()) / 1000));
  };

  const [timeLeft, setTimeLeft] = useState(calcRemaining);

  useEffect(() => {
    if (!targetDate) {
      setTimeLeft(0);
      return;
    }

    const updateTimer = () => {
      setTimeLeft(calcRemaining());
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [targetDate]);

  // Always derive current remaining seconds so initial render after targetDate is set never uses stale 0
  const effectiveTimeLeft = targetDate ? calcRemaining() : 0;
  const minutes = Math.floor(effectiveTimeLeft / 60);
  const seconds = effectiveTimeLeft % 60;
  const formatted = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  const isExpired = Boolean(targetDate) && effectiveTimeLeft <= 0;

  return { timeLeft: effectiveTimeLeft, formatted, minutes, seconds, isExpired };
}
