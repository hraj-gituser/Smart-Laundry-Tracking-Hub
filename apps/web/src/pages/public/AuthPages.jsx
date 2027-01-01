import React, { useState, useEffect } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth, getHomePathForRole } from '../../hooks/useAuth';
import { societyService } from '../../services/maintenanceService';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { WashingMachine, Mail, Lock, Building, KeyRound } from 'lucide-react';
import toast from 'react-hot-toast';

const DEV_ACCOUNTS = [
  {
    role: 'Super Admin',
    hostel: 'All Hostels',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    email: 'super@smartlaundry.com',
    password: 'SuperAdmin123!',
  },
  {
    role: 'Resident A',
    hostel: 'Satish Dhawan Hostel',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    email: 'resident1@smartlaundry.com',
    password: 'ResidentPass123!',
  },
  {
    role: 'Admin A',
    hostel: 'Satish Dhawan Hostel',
    badgeClass: 'bg-primary-50 text-primary-700 border-primary-200/80',
    email: 'admin.a@smartlaundry.com',
    password: 'AdminPass123!',
  },
  {
    role: 'Resident B',
    hostel: 'Ramanujan Hostel',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    email: 'resident6@smartlaundry.com',
    password: 'ResidentPass123!',
  },
  {
    role: 'Admin B',
    hostel: 'Ramanujan Hostel',
    badgeClass: 'bg-primary-50 text-primary-700 border-primary-200/80',
    email: 'admin.b@smartlaundry.com',
    password: 'AdminPass123!',
  },
];

function DevAccountsBox() {
  return (
    <Card className="mt-5 border-slate-200/90 shadow-sm overflow-hidden">
      <div className="px-5 py-3 bg-slate-50/90 border-b border-slate-200/70 flex items-center gap-2">
        <div className="p-1.5 rounded-lg bg-primary-50 text-primary-600">
          <KeyRound className="w-3.5 h-3.5" />
        </div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
          Development Accounts
        </h3>
      </div>
      <div className="divide-y divide-slate-100 bg-white">
        {DEV_ACCOUNTS.map((acc) => (
          <div key={acc.email} className="px-5 py-3 space-y-1.5 hover:bg-slate-50/60 transition-colors">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${acc.badgeClass}`}
              >
                {acc.role}
              </span>
              <span className="text-xs font-medium text-slate-500">{acc.hostel}</span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/70 text-[11px] font-mono text-slate-700">
              <span className="truncate">{acc.email}</span>
              <span className="text-slate-900 font-semibold shrink-0">{acc.password}</span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function LoginPage() {
  const { login, user, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  if (!authLoading && isAuthenticated) {
    return <Navigate to={getHomePathForRole(user?.role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error('Please enter your email and password');
      return;
    }

    setLoading(true);
    try {
      const data = await login({ email, password });
      toast.success('Welcome back!');
      
      const role = data.user.role;
      if (role === 'admin' || role === 'super_admin') {
        navigate('/admin');
      } else if (role === 'operator') {
        navigate('/operator');
      } else if (role === 'maintenance') {
        navigate('/maintenance/tasks');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      toast.error(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="px-4">
      <div className="text-center mb-8">
        <div className="inline-flex p-3 bg-primary-600 text-white rounded-2xl shadow-md mb-3">
          <WashingMachine className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Sign in to your account</h2>
        <p className="text-sm text-slate-500 mt-1">Smart Society Laundry Hub</p>
      </div>

      <Card>
        <CardBody className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email Address"
              type="email"
              icon={Mail}
              placeholder="resident@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <Input
              label="Password"
              type="password"
              icon={Lock}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <Button type="submit" loading={loading} className="w-full mt-2">
              Sign In
            </Button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
            <span>Don't have an account? </span>
            <Link to="/register" className="font-semibold text-primary-600 hover:text-primary-700">
              Register now
            </Link>
          </div>
        </CardBody>
      </Card>
      <DevAccountsBox />
    </div>
  );
}

export function RegisterPage() {
  const { register, user, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [societyId, setSocietyId] = useState('');
  const [loading, setLoading] = useState(false);

  const { data: hostels = [], isLoading: hostelsLoading } = useQuery({
    queryKey: ['public-societies'],
    queryFn: () => societyService.getPublicSocieties(),
  });

  useEffect(() => {
    if (!societyId && hostels.length > 0) {
      setSocietyId(hostels[0]._id);
    }
  }, [hostels, societyId]);

  if (!authLoading && isAuthenticated) {
    return <Navigate to={getHomePathForRole(user?.role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!societyId) {
      toast.error('Please select your hostel');
      return;
    }
    setLoading(true);
    try {
      await register({ firstName, lastName, email, password, societyId });
      toast.success('Registration successful!');
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="px-4">
      <div className="text-center mb-8">
        <div className="inline-flex p-3 bg-primary-600 text-white rounded-2xl shadow-md mb-3">
          <WashingMachine className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Create your account</h2>
        <p className="text-sm text-slate-500 mt-1">Join your society's laundry network</p>
      </div>

      <Card>
        <CardBody className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="First Name"
                placeholder="Rohan"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
              <Input
                label="Last Name"
                placeholder="Sharma"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
              />
            </div>

            <Input
              label="Email Address"
              type="email"
              icon={Mail}
              placeholder="rohan@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Hostel</label>
              <div className="relative">
                <Building className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={societyId}
                  onChange={(e) => setSocietyId(e.target.value)}
                  required
                  disabled={hostelsLoading || hostels.length === 0}
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-slate-800"
                >
                  {hostelsLoading ? (
                    <option value="">Loading hostels...</option>
                  ) : hostels.length === 0 ? (
                    <option value="">No hostels available</option>
                  ) : (
                    hostels.map((h) => (
                      <option key={h._id} value={h._id}>
                        {h.name}{h.city ? ` (${h.city})` : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <Input
              label="Password (min 8 chars)"
              type="password"
              icon={Lock}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <Button type="submit" loading={loading} className="w-full mt-2">
              Create Account
            </Button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
            <span>Already have an account? </span>
            <Link to="/login" className="font-semibold text-primary-600 hover:text-primary-700">
              Sign In
            </Link>
          </div>
        </CardBody>
      </Card>
      <DevAccountsBox />
    </div>
  );
}

export function NotFoundPage() {
  const { user, isAuthenticated } = useAuth();
  let homePath = '/';
  if (isAuthenticated) {
    if (user?.role === 'admin' || user?.role === 'super_admin') homePath = '/admin';
    else if (user?.role === 'operator') homePath = '/operator';
    else if (user?.role === 'maintenance') homePath = '/maintenance/tasks';
    else homePath = '/dashboard';
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center text-center p-6 bg-slate-50">
      <h1 className="text-7xl font-extrabold text-slate-300">404</h1>
      <h2 className="text-xl font-bold text-slate-800 mt-2">Page Not Found</h2>
      <p className="text-sm text-slate-500 mt-1 max-w-sm">The page you are looking for does not exist or has been moved.</p>
      <Link to={homePath} className="mt-6">
        <Button>{isAuthenticated ? 'Back to Dashboard' : 'Back to Home'}</Button>
      </Link>
    </div>
  );
}

export function UnauthorizedPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center text-center p-6 bg-slate-50">
      <h1 className="text-6xl font-extrabold text-rose-500">403</h1>
      <h2 className="text-xl font-bold text-slate-800 mt-2">Access Denied</h2>
      <p className="text-sm text-slate-500 mt-1 max-w-sm">You do not have administrative permission to view this section.</p>
      <Link to="/dashboard" className="mt-6">
        <Button variant="secondary">Go to Dashboard</Button>
      </Link>
    </div>
  );
}
