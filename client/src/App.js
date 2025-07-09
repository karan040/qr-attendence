import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SocketProvider } from './contexts/SocketContext';

// Components
import Login from './components/auth/Login';
import Register from './components/auth/Register';
import Dashboard from './components/dashboard/Dashboard';
import EventList from './components/events/EventList';
import EventDetail from './components/events/EventDetail';
import EventCreate from './components/events/EventCreate';
import EventEdit from './components/events/EventEdit';
import QRScanner from './components/qr/QRScanner';
import QRGenerator from './components/qr/QRGenerator';
import Attendance from './components/attendance/Attendance';
import Analytics from './components/analytics/Analytics';
import Profile from './components/profile/Profile';
import Layout from './components/layout/Layout';
import Loading from './components/common/Loading';

// Protected Route Component
const ProtectedRoute = ({ children, allowedRoles = [] }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return <Loading />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

// Public Route Component (redirect if already logged in)
const PublicRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return <Loading />;
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

function AppRoutes() {
  return (
    <Router>
      <Routes>
        {/* Public Routes */}
        <Route path="/login" element={
          <PublicRoute>
            <Login />
          </PublicRoute>
        } />
        <Route path="/register" element={
          <PublicRoute>
            <Register />
          </PublicRoute>
        } />

        {/* Protected Routes */}
        <Route path="/" element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          
          {/* Events */}
          <Route path="events" element={<EventList />} />
          <Route path="events/create" element={
            <ProtectedRoute allowedRoles={['organizer']}>
              <EventCreate />
            </ProtectedRoute>
          } />
          <Route path="events/:id" element={<EventDetail />} />
          <Route path="events/:id/edit" element={
            <ProtectedRoute allowedRoles={['organizer']}>
              <EventEdit />
            </ProtectedRoute>
          } />
          
          {/* QR Code Management */}
          <Route path="events/:id/qr" element={
            <ProtectedRoute allowedRoles={['organizer']}>
              <QRGenerator />
            </ProtectedRoute>
          } />
          <Route path="scan" element={<QRScanner />} />
          
          {/* Attendance Management */}
          <Route path="events/:id/attendance" element={
            <ProtectedRoute allowedRoles={['organizer']}>
              <Attendance />
            </ProtectedRoute>
          } />
          <Route path="attendance" element={<Attendance />} />
          
          {/* Analytics */}
          <Route path="analytics" element={
            <ProtectedRoute allowedRoles={['organizer']}>
              <Analytics />
            </ProtectedRoute>
          } />
          <Route path="events/:id/analytics" element={
            <ProtectedRoute allowedRoles={['organizer']}>
              <Analytics />
            </ProtectedRoute>
          } />
          
          {/* Profile */}
          <Route path="profile" element={<Profile />} />
        </Route>

        {/* 404 Route */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Router>
  );
}

function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <div className="App">
          <AppRoutes />
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 4000,
              style: {
                background: '#363636',
                color: '#fff',
              },
              success: {
                duration: 3000,
                iconTheme: {
                  primary: '#10b981',
                  secondary: '#fff',
                },
              },
              error: {
                duration: 5000,
                iconTheme: {
                  primary: '#ef4444',
                  secondary: '#fff',
                },
              },
            }}
          />
        </div>
      </SocketProvider>
    </AuthProvider>
  );
}

export default App; 