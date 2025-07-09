import React from 'react';
import { NavLink } from 'react-router-dom';
import { FaTachometerAlt, FaCalendarAlt, FaQrcode, FaUsers, FaChartBar, FaUser, FaSignOutAlt } from 'react-icons/fa';
import { useAuth } from '../../contexts/AuthContext';
import './Header.css';

const Header = () => {
  const { user, logout } = useAuth();
  // Define menu items as in Sidebar
  const menuItems = [
    { path: '/dashboard', icon: FaTachometerAlt, roles: ['organizer', 'attendee'], label: 'Dashboard' },
    { path: '/events', icon: FaCalendarAlt, roles: ['organizer', 'attendee'], label: 'Events' },
    { path: '/scan', icon: FaQrcode, roles: ['attendee'], label: 'Scan QR' },
    { path: '/attendance', icon: FaUsers, roles: ['organizer'], label: 'Attendance' },
    { path: '/analytics', icon: FaChartBar, roles: ['organizer'], label: 'Analytics' },
    { path: '/profile', icon: FaUser, roles: ['organizer', 'attendee'], label: 'Profile' },
  ];
  const filteredMenuItems = menuItems.filter(item => item.roles.includes(user?.role));
  return (
    <nav className="top-navbar">
      <div className="navbar-icons">
        {filteredMenuItems.map(item => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                'navbar-icon' + (isActive ? ' navbar-icon-active' : '')
              }
              title={item.label}
            >
              <Icon />
            </NavLink>
          );
        })}
        <button className="navbar-icon logout-btn" onClick={logout} title="Logout">
          <FaSignOutAlt />
        </button>
      </div>
    </nav>
  );
};

export default Header; 