import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { FiCalendar, FiMapPin, FiUsers, FiClock, FiEdit, FiTrash2, FiBarChart } from 'react-icons/fi';
import { AiOutlineQrcode } from 'react-icons/ai';
import toast from 'react-hot-toast';
import Loading from '../common/Loading';
import './EventDetail.css';

const EventDetail = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRegistered, setIsRegistered] = useState(false);
  const [qrInfo, setQrInfo] = useState({ loading: true, hasQr: false, qrImage: '', expiresAt: '', isExpired: false });

  useEffect(() => {
    fetchEventDetails();
    fetchQrStatusAndImage();
  }, [id]);

  const fetchEventDetails = async () => {
    try {
      const response = await fetch(`/api/events/${id}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        setEvent(data.data);
        setIsRegistered(data.data?.userStatus?.isRegistered || false);
      } else {
        toast.error('Failed to fetch event details');
        navigate('/events');
      }
    } catch (error) {
      toast.error('Error fetching event details');
      navigate('/events');
    } finally {
      setLoading(false);
    }
  };

  const fetchQrStatusAndImage = async () => {
    setQrInfo(qr => ({ ...qr, loading: true }));
    try {
      // Fetch QR status
      const statusRes = await fetch(`/api/qr/status/${id}`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      let expiresAt = '', isExpired = false;
      if (statusRes.ok) {
        const statusData = await statusRes.json();
        expiresAt = statusData.data.expiresAt;
        isExpired = statusData.data.isExpired;
      }
      // Fetch QR image
      const imageRes = await fetch(`/api/qr/image/${id}`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      if (imageRes.ok) {
        const imageData = await imageRes.json();
        setQrInfo({ loading: false, hasQr: true, qrImage: imageData.data.qrCode, expiresAt, isExpired });
      } else {
        setQrInfo({ loading: false, hasQr: false, qrImage: '', expiresAt, isExpired });
      }
    } catch (e) {
      setQrInfo({ loading: false, hasQr: false, qrImage: '', expiresAt: '', isExpired: false });
    }
  };

  const handleRegister = async () => {
    try {
      const response = await fetch(`/api/events/${id}/register`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        toast.success('Successfully registered for event!');
        setIsRegistered(true);
        fetchEventDetails(); // Refresh data
      } else {
        const data = await response.json();
        toast.error(data.message || 'Failed to register for event');
      }
    } catch (error) {
      toast.error('Error registering for event');
    }
  };

  const handleUnregister = async () => {
    try {
      const response = await fetch(`/api/events/${id}/unregister`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      
      if (response.ok) {
        toast.success('Successfully unregistered from event');
        setIsRegistered(false);
        fetchEventDetails(); // Refresh data
      } else {
        toast.error('Failed to unregister from event');
      }
    } catch (error) {
      toast.error('Error unregistering from event');
    }
  };

  const handleGenerateQR = async () => {
    setQrInfo(qr => ({ ...qr, loading: true }));
    try {
      const response = await fetch(`/api/qr/generate/${id}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      if (response.ok) {
        await fetchQrStatusAndImage();
      } else {
        toast.error('Failed to generate QR code');
        setQrInfo(qr => ({ ...qr, loading: false, hasQr: false, qrImage: '' }));
      }
    } catch (e) {
      toast.error('Error generating QR code');
      setQrInfo(qr => ({ ...qr, loading: false, hasQr: false, qrImage: '' }));
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Are you sure you want to delete this event? This action cannot be undone.')) {
      return;
    }

    try {
      const response = await fetch(`/api/events/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      
      if (response.ok) {
        toast.success('Event deleted successfully');
        navigate('/events');
      } else {
        toast.error('Failed to delete event');
      }
    } catch (error) {
      toast.error('Error deleting event');
    }
  };

  if (loading) return <Loading />;
  if (!event) return <div>Event not found</div>;

  const isOrganizer = user.role === 'organizer' && event.organizerId === user.id;
  const isUpcoming = new Date(event.date) > new Date();
  const isPast = new Date(event.date) < new Date();

  return (
    <div className="event-detail">
      <div className="event-detail-header">
        <div className="event-detail-title">
          <h1>{event.title}</h1>
          <span className={`event-status ${event.status}`}>
            {event.status}
          </span>
        </div>

        <div className="event-detail-actions">
          {isOrganizer && (
            <>
              <Link to={`/events/${id}/edit`} className="btn btn-secondary">
                <FiEdit /> Edit Event
              </Link>
              <Link to={`/events/${id}/qr`} className="btn btn-primary">
                <AiOutlineQrcode className="qr-icon" /> Manage QR
              </Link>
              <Link to={`/events/${id}/attendance`} className="btn btn-outline">
                <FiBarChart /> Attendance
              </Link>
              <button onClick={handleDelete} className="btn btn-danger">
                <FiTrash2 /> Delete
              </button>
            </>
          )}
          
          {!isOrganizer && isUpcoming && (
            <button 
              onClick={isRegistered ? handleUnregister : handleRegister}
              className={`btn ${isRegistered ? 'btn-outline' : 'btn-primary'}`}
            >
              {isRegistered ? 'Unregister' : 'Register for Event'}
            </button>
          )}
        </div>
      </div>

      <div className="event-detail-content">
        <div className="event-detail-main">
          <div className="event-description">
            <h3>Description</h3>
            <p>{event.description}</p>
          </div>

          <div className="event-info-grid">
            <div className="event-info-item">
              <FiCalendar />
              <div>
                <label>Date & Time</label>
                <span>{event.start_date ? `${new Date(event.start_date).toLocaleDateString()} at ${new Date(event.start_date).toLocaleTimeString()}` : 'Not specified'}</span>
              </div>
            </div>

            <div className="event-info-item">
              <FiMapPin />
              <div>
                <label>Location</label>
                <span>{event.venue || 'Not specified'}</span>
              </div>
            </div>

            <div className="event-info-item">
              <FiUsers />
              <div>
                <label>Capacity</label>
                <span>{event.attendeeCount || 0} / {event.max_attendees || 'Unlimited'} registered</span>
              </div>
            </div>

            <div className="event-info-item">
              <FiClock />
              <div>
                <label>Duration</label>
                <span>{event.duration || 'Not specified'}</span>
              </div>
            </div>
          </div>

          {event.requirements && (
            <div className="event-requirements">
              <h3>Requirements</h3>
              <p>{event.requirements}</p>
            </div>
          )}

          {event.organizer && (
            <div className="event-organizer">
              <h3>Organizer</h3>
              <div className="organizer-info">
                <div className="organizer-avatar">
                  {event.organizer.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h4>{event.organizer.name}</h4>
                  <p>{event.organizer.email}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="event-detail-sidebar">
          {(user.role === 'organizer' || user.role === 'admin') && (
            <div className="event-stats">
              <h3>Event Statistics</h3>
              <div className="stat-item">
                <span className="stat-label">Total Registrations</span>
                <span className="stat-value">{event.attendeeCount || 0}</span>
              </div>
              <div className="stat-item">
                <span className="stat-label">Check-ins</span>
                <span className="stat-value">{event.checkInCount || 0}</span>
              </div>
              <div className="stat-item">
                <span className="stat-label">Waitlist</span>
                <span className="stat-value">{event.waitlistCount || 0}</span>
              </div>
            </div>
          )}

          {isUpcoming && (
            <div className="event-reminder">
              <h3>Event Reminder</h3>
              <p>This event is coming up soon! Make sure to arrive on time.</p>
              {isRegistered && (
                <Link to="/scan" className="btn btn-primary btn-block">
                  Check In
                </Link>
              )}
            </div>
          )}

          {isPast && (
            <div className="event-completed">
              <h3>Event Completed</h3>
              <p>This event has already taken place.</p>
            </div>
          )}
        </div>
      </div>
      <div style={{ margin: '2rem 0', textAlign: 'center' }}>
        <h3>Event QR Code</h3>
        {qrInfo.loading ? (
          <p>Loading QR code...</p>
        ) : qrInfo.hasQr && !qrInfo.isExpired ? (
          <>
            <img src={qrInfo.qrImage} alt="Event QR Code" style={{ width: 220, height: 220, margin: '1rem auto' }} />
            <p>Expires at: {qrInfo.expiresAt}</p>
            {isOrganizer && (
              <button className="btn btn-outline" onClick={handleGenerateQR} style={{ marginTop: 8 }}>Regenerate QR</button>
            )}
          </>
        ) : (
          isOrganizer ? (
            <button className="btn btn-primary" onClick={handleGenerateQR}>Generate QR Code</button>
          ) : (
            <p>QR code not available.</p>
          )
        )}
      </div>
    </div>
  );
};

export default EventDetail; 