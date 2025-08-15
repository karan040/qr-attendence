import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { FiCalendar, FiMapPin, FiUsers, FiClock, FiEdit, FiTrash2, FiBarChart } from 'react-icons/fi';
import { AiOutlineQrcode } from 'react-icons/ai';
import toast from 'react-hot-toast';
import Loading from '../common/Loading';
import './EventDetail.css';
import axios from '../../axios';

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
    // QR status/image will be triggered after event loads and we confirm organizer
  }, [id]);

  const fetchEventDetails = async () => {
    try {
      const response = await axios.get(`/api/events/${id}`);
      const data = response.data;
      setEvent(data.data);
      setIsRegistered(data.data?.userStatus?.isRegistered || false);

      const isOrganizer = user?.role === 'organizer' && data.data?.organizer_id === user?.id;
      if (isOrganizer) {
        fetchQrStatusAndImage();
      } else {
        // Non-organizers can still view QR image if available (no status fetch)
        fetchQrImageOnly();
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to fetch event details');
      navigate('/events');
    } finally {
      setLoading(false);
    }
  };

  const fetchQrStatusAndImage = async () => {
    setQrInfo(qr => ({ ...qr, loading: true }));
    try {
      // Organizer-only status
      const statusRes = await axios.get(`/api/qr/status/${id}`);
      const statusData = statusRes.data?.data || {};
      const expiresAt = statusData.expiresAt || '';
      const isExpired = !!statusData.isExpired;

      // Image (available to authenticated users)
      const imageRes = await axios.get(`/api/qr/image/${id}`);
      const qrImage = imageRes.data?.data?.qrCode || '';
      setQrInfo({ loading: false, hasQr: !!qrImage, qrImage, expiresAt, isExpired });
    } catch (e) {
      // If status 403 (not organizer), gracefully fallback to image only
      fetchQrImageOnly();
    }
  };

  const fetchQrImageOnly = async () => {
    setQrInfo(qr => ({ ...qr, loading: true }));
    try {
      const imageRes = await axios.get(`/api/qr/image/${id}`);
      const qrImage = imageRes.data?.data?.qrCode || '';
      setQrInfo({ loading: false, hasQr: !!qrImage, qrImage, expiresAt: '', isExpired: false });
    } catch (e) {
      setQrInfo({ loading: false, hasQr: false, qrImage: '', expiresAt: '', isExpired: false });
    }
  };

  const handleRegister = async () => {
    try {
      await axios.post(`/api/events/${id}/register`);
      toast.success('Successfully registered for event!');
      setIsRegistered(true);
      fetchEventDetails();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to register for event');
    }
  };

  const handleUnregister = async () => {
    try {
      await axios.delete(`/api/events/${id}/unregister`);
      toast.success('Successfully unregistered from event');
      setIsRegistered(false);
      fetchEventDetails();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to unregister from event');
    }
  };

  const handleGenerateQR = async () => {
    setQrInfo(qr => ({ ...qr, loading: true }));
    try {
      await axios.post(`/api/qr/generate/${id}`);
      await fetchQrStatusAndImage();
    } catch (e) {
      toast.error('Failed to generate QR code');
      setQrInfo(qr => ({ ...qr, loading: false, hasQr: false, qrImage: '' }));
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Are you sure you want to delete this event? This action cannot be undone.')) {
      return;
    }

    try {
      await axios.delete(`/api/events/${id}`);
      toast.success('Event deleted successfully');
      navigate('/events');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete event');
    }
  };

  if (loading) return <Loading />;
  if (!event) return <div>Event not found</div>;

  const isOrganizer = user.role === 'organizer' && event.organizer_id === user.id;
  const isUpcoming = event.start_date ? new Date(event.start_date) > new Date() : false;
  const isPast = event.end_date ? new Date(event.end_date) < new Date() : false;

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
            {qrInfo.expiresAt && <p>Expires at: {qrInfo.expiresAt}</p>}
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