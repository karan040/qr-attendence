import React, { useState, useEffect } from 'react';
import './Dashboard.css';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';
import axios from "../../axios";
import { 
  FaCalendarAlt, 
  FaUsers, 
  FaQrcode, 
  FaChartLine, 
  FaClock, 
  FaMapMarkerAlt,
  FaPlus,
  FaEye,
  FaEdit
} from 'react-icons/fa';
import toast from 'react-hot-toast';

const Dashboard = () => {
  const { user, isOrganizer, isAttendee } = useAuth();
  const { connected } = useSocket();
  const [stats, setStats] = useState({});
  const [recentEvents, setRecentEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showRecentModal, setShowRecentModal] = useState(false);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  useEffect(() => {
    if (recentEvents && recentEvents.length > 0) {
      setShowRecentModal(true);
    }
  }, [recentEvents]);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      
      // Fetch dashboard statistics
      const statsResponse = await axios.get('/api/analytics/dashboard');
      setStats(statsResponse.data.data);

      // Fetch recent events
      const eventsResponse = await axios.get('/api/events?limit=5&sort=date');
      setRecentEvents(eventsResponse.data.data.events);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const formatTime = (dateString) => {
    return new Date(dateString).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getEventStatus = (event) => {
    const now = new Date();
    const eventDate = new Date(event.date);
    const eventEnd = new Date(event.end_time);

    if (now < eventDate) return 'upcoming';
    if (now >= eventDate && now <= eventEnd) return 'ongoing';
    return 'completed';
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'upcoming': return 'text-blue-600 bg-blue-100';
      case 'ongoing': return 'text-green-600 bg-green-100';
      case 'completed': return 'text-gray-600 bg-gray-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="spinner"></div>
      </div>
    );
  }

  return (
    <div className="dashboard-root">
      {/* Recent Events Modal */}
      {showRecentModal && recentEvents && recentEvents.length > 0 && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.35)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#fff', borderRadius: 12, padding: 32, minWidth: 320, maxWidth: 400, boxShadow: '0 8px 32px rgba(0,0,0,0.18)', position: 'relative' }}>
            <button onClick={() => setShowRecentModal(false)} style={{ position: 'absolute', top: 12, right: 16, background: 'none', border: 'none', fontSize: 22, cursor: 'pointer' }}>&times;</button>
            <h2 style={{ marginBottom: 18, fontWeight: 700, fontSize: 22 }}>Recent Events</h2>
            {recentEvents.slice(0, 2).map(event => (
              <div key={event.id} style={{ marginBottom: 18, paddingBottom: 12, borderBottom: '1px solid #eee' }}>
                <div style={{ fontWeight: 600, fontSize: 18 }}>{event.title}</div>
                <div style={{ color: '#666', fontSize: 14 }}>{formatDate(event.start_date || event.date)} at {formatTime(event.start_date || event.date)}</div>
                <Link to={`/events/${event.id}`} style={{ color: '#2563eb', fontWeight: 500, fontSize: 15, textDecoration: 'underline', marginTop: 6, display: 'inline-block' }}>View Event</Link>
              </div>
            ))}
            {recentEvents.length === 0 && <div>No recent events.</div>}
          </div>
        </div>
      )}
      {/* Statistics Cards */}
      <div className="dashboard-stats">
        <div className="dashboard-stats-row">
          {/* Total Events */}
          <div className="card">
            <div className="flex items-center">
              <div className="p-3 rounded-full bg-blue-100 text-blue-600">
                <FaCalendarAlt className="h-6 w-6" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Total Events</p>
                <p className="text-2xl font-semibold text-gray-900">
                  {stats.totalEvents || 0}
                </p>
              </div>
            </div>
          </div>

          {/* Total Attendees */}
          <div className="card">
            <div className="flex items-center">
              <div className="p-3 rounded-full bg-green-100 text-green-600">
                <FaUsers className="h-6 w-6" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Total Attendees</p>
                <p className="text-2xl font-semibold text-gray-900">
                  {stats.totalAttendees || 0}
                </p>
              </div>
            </div>
          </div>

          {/* QR Codes Generated */}
          <div className="card">
            <div className="flex items-center">
              <div className="p-3 rounded-full bg-purple-100 text-purple-600">
                <FaQrcode className="h-6 w-6" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">QR Codes</p>
                <p className="text-2xl font-semibold text-gray-900">
                  {stats.totalQRCodes || 0}
                </p>
              </div>
            </div>
          </div>

          {/* Attendance Rate */}
          <div className="card">
            <div className="flex items-center">
              <div className="p-3 rounded-full bg-orange-100 text-orange-600">
                <FaChartLine className="h-6 w-6" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Avg. Attendance</p>
                <p className="text-2xl font-semibold text-gray-900">
                  {stats.averageAttendance || 0}%
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="dashboard-actions">
        <div className="dashboard-actions-row-large">
          {isOrganizer && (
            <>
              <Link to="/events/create" className="card big-action-card hover:shadow-lg transition-shadow cursor-pointer">
                <div className="big-action-content">
                  <div className="big-action-icon bg-primary-color text-white">
                    <FaPlus className="h-10 w-10" />
                  </div>
                  <div className="big-action-text">
                    <h3 className="text-2xl font-bold text-gray-900 mb-1">Create Event</h3>
                    <p className="text-base text-gray-600">Start organizing a new event</p>
                  </div>
                </div>
              </Link>
              <Link to="/attendance" className="card big-action-card hover:shadow-lg transition-shadow cursor-pointer">
                <div className="big-action-content">
                  <div className="big-action-icon bg-secondary-color text-white">
                    <FaUsers className="h-10 w-10" />
                  </div>
                  <div className="big-action-text">
                    <h3 className="text-2xl font-bold text-gray-900 mb-1">Manage Attendance</h3>
                    <p className="text-base text-gray-600">Track and manage event attendance</p>
                  </div>
                </div>
              </Link>
              <Link to="/analytics" className="card big-action-card hover:shadow-lg transition-shadow cursor-pointer">
                <div className="big-action-content">
                  <div className="big-action-icon bg-accent-color text-white">
                    <FaChartLine className="h-10 w-10" />
                  </div>
                  <div className="big-action-text">
                    <h3 className="text-2xl font-bold text-gray-900 mb-1">View Analytics</h3>
                    <p className="text-base text-gray-600">Analyze event performance</p>
                  </div>
                </div>
              </Link>
            </>
          )}

          {isAttendee && (
            <>
              <Link to="/scan" className="card big-action-card hover:shadow-lg transition-shadow cursor-pointer">
                <div className="big-action-content">
                  <div className="big-action-icon bg-primary-color text-white">
                    <FaQrcode className="h-10 w-10" />
                  </div>
                  <div className="big-action-text">
                    <h3 className="text-2xl font-bold text-gray-900 mb-1">Scan QR Code</h3>
                    <p className="text-base text-gray-600">Check in to an event</p>
                  </div>
                </div>
              </Link>
              <Link to="/events" className="card big-action-card hover:shadow-lg transition-shadow cursor-pointer">
                <div className="big-action-content">
                  <div className="big-action-icon bg-secondary-color text-white">
                    <FaCalendarAlt className="h-10 w-10" />
                  </div>
                  <div className="big-action-text">
                    <h3 className="text-2xl font-bold text-gray-900 mb-1">Browse Events</h3>
                    <p className="text-base text-gray-600">Find events to attend</p>
                  </div>
                </div>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Recent Events */}
      <div className="dashboard-recent card">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold text-gray-900">Recent Events</h2>
          <Link to="/events" className="text-primary-color hover:text-primary-dark text-sm font-medium">
            View all events
          </Link>
        </div>

        {(Array.isArray(recentEvents) ? recentEvents.length : 0) === 0 ? (
          <div className="text-center py-8">
            <FaCalendarAlt className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">No events</h3>
            <p className="mt-1 text-sm text-gray-500">
              {isOrganizer ? 'Get started by creating your first event.' : 'No events available at the moment.'}
            </p>
            {isOrganizer && (
              <div className="mt-6">
                <Link to="/events/create" className="btn btn-primary">
                  <FaPlus className="h-4 w-4" />
                  Create Event
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {(Array.isArray(recentEvents) ? recentEvents : []).map((event) => (
              <div key={event.id} className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
                <div className="flex-1">
                  <div className="flex items-center space-x-3">
                    <h3 className="text-lg font-medium text-gray-900">{event.title}</h3>
                    <span className={`event-status-badge ${getStatusColor(getEventStatus(event))}`}>
                      {getEventStatus(event)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center space-x-4 text-sm text-gray-500">
                    <div className="flex items-center">
                      <FaClock className="h-4 w-4 mr-1" />
                      {formatDate(event.date)} at {formatTime(event.start_time)}
                    </div>
                    {event.location && (
                      <div className="flex items-center">
                        <FaMapMarkerAlt className="h-4 w-4 mr-1" />
                        {event.location}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <Link to={`/events/${event.id}`} className="btn btn-outline btn-sm">
                    <FaEye className="h-4 w-4" />
                    View
                  </Link>
                  {isOrganizer && event.organizer_id === user?.id && (
                    <Link to={`/events/${event.id}/edit`} className="btn btn-outline btn-sm">
                      <FaEdit className="h-4 w-4" />
                      Edit
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard; 