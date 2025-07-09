import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { FiPlus, FiSearch, FiCalendar, FiMapPin, FiUsers } from 'react-icons/fi';
import toast from 'react-hot-toast';
import Loading from '../common/Loading';
import './EventList.css';

const EventList = () => {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState('all');
  const [sortBy, setSortBy] = useState('date');
  const [qrModal, setQrModal] = useState({ open: false, qrImage: '', eventTitle: '' });

  useEffect(() => {
    fetchEvents();
  }, []);

  const fetchEvents = async () => {
    try {
      const response = await fetch('/api/events', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log('Events API response:', data);
        if (data.data && data.data.length > 0) {
          console.log('First event fields:', Object.keys(data.data[0]));
          console.log('First event data:', data.data[0]);
        }
        setEvents(data.data || []);
      } else {
        toast.error('Failed to fetch events');
      }
    } catch (error) {
      toast.error('Error fetching events');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this event? This action cannot be undone.')) return;
    try {
      const response = await fetch(`/api/events/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      if (response.ok) {
        toast.success('Event deleted successfully');
        setEvents(events => events.filter(e => e.id !== id));
      } else {
        const error = await response.json();
        toast.error(error.message || 'Failed to delete event');
      }
    } catch (error) {
      toast.error('Error deleting event');
    }
  };

  const handleGenerateQR = async (eventId, eventTitle) => {
    try {
      const response = await fetch(`/api/qr/generate/${eventId}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        setQrModal({ open: true, qrImage: data.data.qrCode, eventTitle });
      } else {
        const error = await response.json();
        toast.error(error.message || 'Failed to generate QR code');
      }
    } catch (error) {
      toast.error('Error generating QR code');
    }
  };

  const filteredEvents = events
    .filter(event => {
      const matchesSearch = event.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           event.description.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesFilter = filter === 'all' || 
                           (filter === 'upcoming' && new Date(event.start_date) > new Date()) ||
                           (filter === 'past' && new Date(event.end_date) < new Date()) ||
                           (filter === 'my-events' && event.organizer_id === user.id);
      return matchesSearch && matchesFilter;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'date':
          return new Date(a.start_date) - new Date(b.start_date);
        case 'title':
          return a.title.localeCompare(b.title);
        case 'attendees':
          return (b.attendeeCount || 0) - (a.attendeeCount || 0);
        default:
          return 0;
      }
    });

  if (loading) return <Loading />;

  return (
    <div className="event-list">
      <div className="event-list-header">
        <div className="event-list-title">
          <h1>Events</h1>
          {user.role === 'organizer' && (
            <Link to="/events/create" className="btn btn-primary">
              <FiPlus /> Create Event
            </Link>
          )}
        </div>
        <div className="event-list-controls">
          <div className="search-box">
            <FiSearch />
            <input
              type="text"
              placeholder="Search events..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="filter-controls">
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All Events</option>
              <option value="upcoming">Upcoming</option>
              <option value="past">Past</option>
              {user.role === 'organizer' && <option value="my-events">My Events</option>}
            </select>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="date">Sort by Date</option>
              <option value="title">Sort by Title</option>
              <option value="attendees">Sort by Attendees</option>
            </select>
          </div>
        </div>
      </div>
      <div className="events-table-wrapper">
        {filteredEvents.length === 0 ? (
          <div className="no-events">
            <FiCalendar size={48} />
            <h3>No events found</h3>
            <p>Try adjusting your search or filters</p>
          </div>
        ) : (
          <table className="events-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Title</th>
                <th>Date</th>
                <th>Location</th>
                <th>Capacity</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredEvents.map(event => (
                <tr key={event.id}>
                  <td>{event.id}</td>
                  <td>{event.title}</td>
                  <td>{event.start_date ? new Date(event.start_date).toLocaleDateString() : '-'}</td>
                  <td>{event.venue || event.location || '-'}</td>
                  <td>{event.capacity || event.max_attendees || 'Unlimited'}</td>
                  <td><span className={`event-status ${event.status}`}>{event.status}</span></td>
                  <td>
                    <Link to={`/events/${event.id}`} className="btn btn-secondary btn-xs">View</Link>
                    {user.role === 'organizer' && event.organizer_id === user.id && (
                      <>
                        <Link to={`/events/${event.id}/edit`} className="btn btn-outline btn-xs" style={{marginLeft: 8}}>Edit</Link>
                        <button onClick={() => handleGenerateQR(event.id, event.title)} className="btn btn-xs btn-primary" style={{marginLeft: 8}}>
                          Generate QR
                        </button>
                        <button onClick={() => handleDelete(event.id)} className="btn btn-danger btn-xs" style={{marginLeft: 8}}>Delete</button>
                      </>
                    )}
                    {user.role === 'admin' && (
                      <button onClick={() => handleDelete(event.id)} className="btn btn-danger btn-xs" style={{marginLeft: 8}}>Delete</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {/* QR Modal */}
        {qrModal.open && (
          <div className="modal-overlay" onClick={() => setQrModal({ open: false, qrImage: '', eventTitle: '' })}>
            <div className="modal-content" onClick={e => e.stopPropagation()} style={{textAlign: 'center', padding: 24}}>
              <h3>QR Code for {qrModal.eventTitle}</h3>
              <img src={qrModal.qrImage} alt="Event QR Code" style={{width: 240, height: 240, margin: '16px auto'}} />
              <button className="btn btn-outline" onClick={() => setQrModal({ open: false, qrImage: '', eventTitle: '' })}>Close</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default EventList; 