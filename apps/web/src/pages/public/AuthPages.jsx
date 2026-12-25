import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { WashingMachine, Mail, Lock } from 'lucide-react';
import toast from 'react-hot-toast';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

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

      <div className="mt-6 bg-slate-200/50 rounded-xl p-3 text-xs text-slate-600 border border-slate-200">
        <p className="font-bold text-slate-700 mb-1">Development Accounts:</p>
        <p>super_admin: <code className="text-primary-700 font-semibold">18gaminginsaan@gmail.com</code> (Pass: <code className="text-slate-800">87654321</code>)</p>
        <p>Admin: <code className="text-primary-700 font-semibold">admin.a@smartlaundry.com</code> (Pass: <code className="text-slate-800">AdminPass123!</code>)</p>
        <p>resident: <code className="text-primary-700 font-semibold">hraj.harsh11@gmail.com</code> (Pass: <code className="text-slate-800">87654321</code>)</p>

      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await register({ firstName, lastName, email, password });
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
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center text-center p-6 bg-slate-50">
      <h1 className="text-7xl font-extrabold text-slate-300">404</h1>
      <h2 className="text-xl font-bold text-slate-800 mt-2">Page Not Found</h2>
      <p className="text-sm text-slate-500 mt-1 max-w-sm">The page you are looking for does not exist or has been moved.</p>
      <Link to="/" className="mt-6">
        <Button>Back to Home</Button>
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
