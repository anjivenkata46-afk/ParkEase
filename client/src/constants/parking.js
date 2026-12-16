export const CATEGORY_META = {
  'two-wheeler': {
    label: 'Two-Wheeler',
    shortLabel: '2W',
    badgeVariant: 'info',
    colorClass: 'text-sky-400 bg-sky-500/10 border-sky-500/25',
  },
  'four-wheeler': {
    label: 'Four-Wheeler',
    shortLabel: '4W',
    badgeVariant: 'primary',
    colorClass: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/25',
  },
  ev: {
    label: 'EV Charging',
    shortLabel: 'EV',
    badgeVariant: 'success',
    colorClass: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
  },
  valet: {
    label: 'Valet Parking',
    shortLabel: 'Valet',
    badgeVariant: 'warning',
    colorClass: 'text-amber-400 bg-amber-500/10 border-amber-500/25',
  },
};

export const SLOT_STATUS_META = {
  available: {
    label: 'Available',
    cardClass: 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/20',
    dotClass: 'bg-emerald-400',
    badgeVariant: 'success',
  },
  reserved: {
    label: 'Reserved',
    cardClass: 'bg-amber-500/10 border-amber-500/40 text-amber-300',
    dotClass: 'bg-amber-400',
    badgeVariant: 'warning',
  },
  occupied: {
    label: 'Occupied',
    cardClass: 'bg-rose-500/10 border-rose-500/40 text-rose-300',
    dotClass: 'bg-rose-400',
    badgeVariant: 'danger',
  },
  maintenance: {
    label: 'Maintenance',
    cardClass: 'bg-slate-800/70 border-slate-700 text-slate-400',
    dotClass: 'bg-slate-500',
    badgeVariant: 'secondary',
  },
};

export const BOOKING_STATUS_META = {
  confirmed: { label: 'Confirmed', badgeVariant: 'primary' },
  checked_in: { label: 'Checked In', badgeVariant: 'success' },
  completed: { label: 'Completed', badgeVariant: 'info' },
  cancelled: { label: 'Cancelled', badgeVariant: 'danger' },
};

export const formatCurrency = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;

export const formatDateTime = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};
