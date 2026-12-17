import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import ExploreParking from './pages/ExploreParking';
import LotDetail from './pages/LotDetail';
import MyBookings from './pages/MyBookings';
import MyVehicles from './pages/MyVehicles';
import Profile from './pages/Profile';
import AdminAnalytics from './pages/admin/AdminAnalytics';
import AdminLots from './pages/admin/AdminLots';
import AdminScanner from './pages/admin/AdminScanner';
import AdminReservations from './pages/admin/AdminReservations';
import NotFound from './pages/NotFound';

const HomeRedirect = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'admin' ? '/admin' : '/explore'} replace />;
};

function App() {
  return (
    <Router basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <SocketProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            {/* Driver Routes */}
            <Route
              path="/explore"
              element={
                <ProtectedRoute allowedRoles={['user', 'admin']}>
                  <ExploreParking />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lots/:id"
              element={
                <ProtectedRoute allowedRoles={['user', 'admin']}>
                  <LotDetail />
                </ProtectedRoute>
              }
            />
            <Route
              path="/bookings"
              element={
                <ProtectedRoute allowedRoles={['user', 'admin']}>
                  <MyBookings />
                </ProtectedRoute>
              }
            />
            <Route
              path="/vehicles"
              element={
                <ProtectedRoute allowedRoles={['user', 'admin']}>
                  <MyVehicles />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute allowedRoles={['user', 'admin']}>
                  <Profile />
                </ProtectedRoute>
              }
            />

            {/* Administrator Routes */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminAnalytics />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/lots"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminLots />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/scanner"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminScanner />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/reservations"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminReservations />
                </ProtectedRoute>
              }
            />

            <Route path="/" element={<HomeRedirect />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </SocketProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
