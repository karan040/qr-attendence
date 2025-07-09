import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Header from './Header';

const Layout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top Navbar will go here */}
      <Header />
      {/* Main Content */}
      <main style={{ minHeight: '100vh', padding: '1.5rem 1.5rem 0 1.5rem' }}>
        <Outlet />
      </main>
    </div>
  );
};

export default Layout; 