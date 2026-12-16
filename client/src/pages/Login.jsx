import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Input from '../components/Input';
import Button from '../components/Button';
import Card from '../components/Card';
import { LogIn, ParkingSquare, ShieldCheck, Car } from 'lucide-react';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const performLogin = async (targetEmail, targetPassword) => {
    setError('');
    setSubmitting(true);
    const result = await login(targetEmail, targetPassword);
    setSubmitting(false);

    if (result.success) {
      navigate(result.user.role === 'admin' ? '/admin' : '/explore');
    } else {
      setError(result.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await performLogin(email, password);
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex h-12 w-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-emerald-500 items-center justify-center shadow-lg shadow-indigo-500/25">
            <ParkingSquare size={26} className="text-white" />
          </div>
          <h1 className="text-3xl font-extrabold bg-gradient-to-r from-indigo-400 via-sky-300 to-emerald-400 bg-clip-text text-transparent">
            ParkEase
          </h1>
          <p className="text-slate-400 text-sm">
            Intelligent Parking Discovery, Real-Time Slots & QR Entry
          </p>
        </div>

        <Card className="border border-slate-800/80 shadow-2xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                {error}
              </div>
            )}

            <Input
              label="Email Address"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <Input
              label="Password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <Button type="submit" className="w-full py-2.5 flex items-center justify-center space-x-2" disabled={submitting}>
              <LogIn size={18} />
              <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
            </Button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-800 space-y-3">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider text-center">
              Quick Demo Access
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => performLogin('driver@parkease.com', 'Driver@123')}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 text-xs font-semibold text-indigo-300 transition-colors"
              >
                <Car size={14} />
                <span>Demo Driver</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => performLogin('admin@parkease.com', 'Admin@123')}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-xs font-semibold text-amber-300 transition-colors"
              >
                <ShieldCheck size={14} />
                <span>Demo Admin</span>
              </button>
            </div>
          </div>

          <div className="mt-5 text-center text-sm text-slate-400">
            Don't have an account?{' '}
            <Link to="/register" className="font-semibold text-indigo-400 hover:text-indigo-300">
              Create Driver Account
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default Login;
