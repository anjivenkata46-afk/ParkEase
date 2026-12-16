import React, { useState } from 'react';
import DashboardLayout from '../layouts/DashboardLayout';
import { useAuth } from '../context/AuthContext';
import Card from '../components/Card';
import Input from '../components/Input';
import Button from '../components/Button';
import Badge from '../components/Badge';
import api from '../services/api';
import { User as UserIcon, Save, Shield } from 'lucide-react';

const Profile = () => {
  const { user, refreshProfile } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', message: '' });
    try {
      const payload = { name, phone };
      if (password.trim()) payload.password = password.trim();
      await api.put('/auth/me', payload);
      await refreshProfile();
      setPassword('');
      setFeedback({ type: 'success', message: 'Profile updated successfully.' });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.response?.data?.message || 'Failed to update profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Account Profile</h1>
          <p className="text-slate-400 text-sm mt-1">
            Manage your contact information and security credentials
          </p>
        </div>

        <Card>
          <div className="flex items-center space-x-4 pb-6 mb-6 border-b border-slate-800">
            <div className="h-14 w-14 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <UserIcon size={28} />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-lg font-bold text-slate-100">{user?.name}</h2>
                <Badge variant={user?.role === 'admin' ? 'warning' : 'primary'}>
                  {user?.role === 'admin' ? 'Administrator' : 'Driver'}
                </Badge>
              </div>
              <p className="text-sm text-slate-400">{user?.email}</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {feedback.message && (
              <div
                className={`p-3 rounded-lg text-sm border ${
                  feedback.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/30 text-red-400'
                }`}
              >
                {feedback.message}
              </div>
            )}

            <Input
              label="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />

            <Input
              label="Phone Number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
            />

            <Input
              label="New Password (leave blank to keep current)"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
            />

            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center text-xs text-slate-500 gap-1.5">
                <Shield size={14} className="text-indigo-400" />
                <span>Protected by JWT Access & Refresh Token Rotation</span>
              </div>
              <Button type="submit" disabled={saving} className="flex items-center gap-2">
                <Save size={16} />
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default Profile;
