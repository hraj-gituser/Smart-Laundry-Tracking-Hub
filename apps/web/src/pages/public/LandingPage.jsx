import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth, getHomePathForRole } from '../../hooks/useAuth';
import { WashingMachine, Clock, ShieldCheck, Wifi, ArrowRight } from 'lucide-react';
import { Button } from '../../components/ui/Button';

export function LandingPage() {
  const { user, isAuthenticated, loading } = useAuth();

  if (!loading && isAuthenticated) {
    return <Navigate to={getHomePathForRole(user?.role)} replace />;
  }

  return (
    <div className="flex-1 flex flex-col">
      <header className="px-6 py-4 flex items-center justify-between border-b border-slate-100 max-w-7xl mx-auto w-full">
        <div className="flex items-center gap-2.5 font-bold text-primary-600 text-xl">
          <WashingMachine className="w-7 h-7" />
          <span>SmartLaundry Hub</span>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/login">
            <Button variant="ghost">Sign In</Button>
          </Link>
          <Link to="/register">
            <Button>Get Started</Button>
          </Link>
        </div>
      </header>

      <section className="flex-1 flex flex-col items-center justify-center text-center px-6 py-20 max-w-4xl mx-auto">
        <span className="px-3 py-1 bg-primary-50 text-primary-700 text-xs font-semibold rounded-full uppercase tracking-wider mb-4 border border-primary-100">
          Intelligent Machine Scheduling & Real-Time Tracking
        </span>
        <h1 className="text-4xl sm:text-6xl font-extrabold text-slate-900 tracking-tight">
          Smart Society Laundry & Machine Tracking Hub
        </h1>
        <p className="mt-6 text-lg text-slate-600 max-w-2xl">
          Zero queueing. Reserve 40-minute wash + dry cycles in advance, hold slots securely,
          track machine cycle progress in real time, and work offline effortlessly.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row gap-4">
          <Link to="/register">
            <Button size="lg" className="w-full sm:w-auto">
              Register Resident Account <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          </Link>
          <Link to="/login">
            <Button size="lg" variant="secondary" className="w-full sm:w-auto">
              Access Hub Dashboard
            </Button>
          </Link>
        </div>

        <div className="mt-16 grid grid-cols-1 sm:grid-cols-3 gap-6 text-left w-full">
          <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200/60">
            <Clock className="w-8 h-8 text-primary-600 mb-3" />
            <h3 className="font-semibold text-slate-800 text-base">40-Min Precision Cycles</h3>
            <p className="text-sm text-slate-500 mt-1">
              Synchronized wash & dry cycles generated in authoritative 40-minute intervals.
            </p>
          </div>

          <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200/60">
            <ShieldCheck className="w-8 h-8 text-primary-600 mb-3" />
            <h3 className="font-semibold text-slate-800 text-base">Zero Double-Booking</h3>
            <p className="text-sm text-slate-500 mt-1">
              Redis-backed temporary holds with durable database constraints preventing race conditions.
            </p>
          </div>

          <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200/60">
            <Wifi className="w-8 h-8 text-primary-600 mb-3" />
            <h3 className="font-semibold text-slate-800 text-base">Offline PWA Capable</h3>
            <p className="text-sm text-slate-500 mt-1">
              Browse cached machines and queue actions offline with auto-sync when network returns.
            </p>
          </div>
        </div>
      </section>

      
    </div>
  );
}
