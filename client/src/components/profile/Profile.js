import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { FiUser, FiMail, FiPhone, FiMapPin, FiEdit, FiSave, FiX } from 'react-icons/fi';
import toast from 'react-hot-toast';
import Loading from '../common/Loading';
import './Profile.css';

const Profile = () => {
  const { user, updateProfile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    location: '',
    bio: ''
  });

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '',
        location: user.location || '',
        bio: user.bio || ''
      });
    }
  }, [user]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const result = await updateProfile(formData);
      if (result.success) {
        toast.success('Profile updated successfully!');
        setEditing(false);
      } else {
        toast.error(result.error || 'Failed to update profile');
      }
    } catch (error) {
      toast.error('Error updating profile');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setFormData({
      name: user.name || '',
      email: user.email || '',
      phone: user.phone || '',
      location: user.location || '',
      bio: user.bio || ''
    });
    setEditing(false);
  };

  if (!user) return <Loading />;

  return (
    <div className="profile">
      <div className="profile-header">
        <h1>Profile</h1>
        <p>Manage your account information and preferences</p>
      </div>

      <div className="profile-content">
        <div className="profile-main">
          <div className="profile-card">
            <div className="profile-avatar">
              <div className="avatar-placeholder">
                {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
              </div>
            </div>

            <div className="profile-info">
              <h2>{user.name}</h2>
              <p className="user-role">{user.role}</p>
              <p className="user-email">{user.email}</p>
            </div>

            <div className="profile-actions">
              {!editing ? (
                <button onClick={() => setEditing(true)} className="btn btn-primary">
                  <FiEdit /> Edit Profile
                </button>
              ) : (
                <div className="edit-actions">
                  <button onClick={handleSubmit} className="btn btn-primary" disabled={loading}>
                    <FiSave /> {loading ? 'Saving...' : 'Save Changes'}
                  </button>
                  <button onClick={handleCancel} className="btn btn-outline">
                    <FiX /> Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="profile-form">
            <form onSubmit={handleSubmit}>
              <div className="form-grid">
                <div className="form-group">
                  <label htmlFor="name">
                    <FiUser /> Full Name
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    disabled={!editing}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="email">
                    <FiMail /> Email Address
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    disabled={!editing}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="phone">
                    <FiPhone /> Phone Number
                  </label>
                  <input
                    type="tel"
                    id="phone"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    disabled={!editing}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="location">
                    <FiMapPin /> Location
                  </label>
                  <input
                    type="text"
                    id="location"
                    name="location"
                    value={formData.location}
                    onChange={handleChange}
                    disabled={!editing}
                    placeholder="City, Country"
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="bio">Bio</label>
                <textarea
                  id="bio"
                  name="bio"
                  value={formData.bio}
                  onChange={handleChange}
                  disabled={!editing}
                  rows="4"
                  placeholder="Tell us about yourself..."
                />
              </div>
            </form>
          </div>
        </div>

        <div className="profile-sidebar">
          <div className="sidebar-card">
            <h3>Account Information</h3>
            <div className="info-item">
              <label>Member Since</label>
              <span>{new Date(user.createdAt).toLocaleDateString()}</span>
            </div>
            <div className="info-item">
              <label>Last Login</label>
              <span>{new Date(user.lastLogin).toLocaleDateString()}</span>
            </div>
            <div className="info-item">
              <label>Account Status</label>
              <span className={`status-badge ${user.status}`}>
                {user.status}
              </span>
            </div>
          </div>

          <div className="sidebar-card">
            <h3>Activity Summary</h3>
            <div className="activity-stats">
              <div className="stat-item">
                <span className="stat-number">{user.eventCount || 0}</span>
                <span className="stat-label">Events Attended</span>
              </div>
              <div className="stat-item">
                <span className="stat-number">{user.checkInCount || 0}</span>
                <span className="stat-label">Check-ins</span>
              </div>
              {user.role === 'organizer' && (
                <div className="stat-item">
                  <span className="stat-number">{user.organizedEvents || 0}</span>
                  <span className="stat-label">Events Organized</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile; 