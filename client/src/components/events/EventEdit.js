import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FiSave, FiX } from 'react-icons/fi';
import toast from 'react-hot-toast';
import Loading from '../common/Loading';
import './EventCreate.css';
import moment from 'moment';

const EventEdit = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    date: '',
    time: '',
    location: '',
    capacity: '',
    duration: '',
    requirements: '',
    status: 'active'
  });

  useEffect(() => {
    fetchEvent();
  }, [id]);

  const fetchEvent = async () => {
    try {
      const response = await fetch(`/api/events/${id}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        const event = data.data;
        // Ensure date is in YYYY-MM-DD format for input
        let dateStr = '';
        if (event.start_date) {
          const d = new Date(event.start_date);
          dateStr = d.toISOString().slice(0, 10); // YYYY-MM-DD
        }
        let timeStr = '';
        if (event.start_date) {
          const d = new Date(event.start_date);
          timeStr = d.toTimeString().slice(0,5); // HH:mm
        }
        setFormData({
          title: event.title || '',
          description: event.description || '',
          date: dateStr,
          time: timeStr,
          location: event.venue || event.location || '',
          capacity: event.max_attendees || event.capacity || '',
          duration: event.duration || '',
          requirements: event.requirements || '',
          status: event.status || 'active'
        });
      } else {
        toast.error('Failed to fetch event');
        navigate('/events');
      }
    } catch (error) {
      toast.error('Error fetching event');
      navigate('/events');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    console.log('Field changed:', e.target.name, e.target.value);
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      // Combine date and time into ISO string for start_date
      const startDate = formData.date && formData.time
        ? `${formData.date}T${formData.time}:00.000Z`
        : undefined;

      const eventData = {
        title: formData.title,
        description: formData.description,
        venue: formData.location,
        start_date: startDate,
        max_attendees: formData.capacity,
        duration: formData.duration,
        requirements: formData.requirements,
        status: formData.status
      };

      console.log('Sending event update data:', eventData);

      const response = await fetch(`/api/events/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify(eventData)
      });

      console.log('Response status:', response.status);
      const responseData = await response.json();
      console.log('Response data:', responseData);

      if (response.ok && responseData.success) {
        toast.success('Event updated successfully!');
        navigate(`/events/${id}`);
      } else {
        console.error('Update failed:', responseData);
        toast.error(responseData.message || 'Failed to update event');
      }
    } catch (error) {
      console.error('Update error:', error);
      toast.error('Error updating event');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading />;

  return (
    <div className="event-create">
      <div className="event-create-header">
        <h1>Edit Event</h1>
        <button onClick={() => navigate(`/events/${id}`)} className="btn btn-outline">
          <FiX /> Cancel
        </button>
      </div>

      <form onSubmit={handleSubmit} className="event-create-form">
        <div className="form-grid">
          <div className="form-group">
            <label htmlFor="title">Event Title *</label>
            <input
              type="text"
              id="title"
              name="title"
              value={formData.title}
              onChange={handleChange}
              required
              placeholder="Enter event title"
            />
          </div>

          <div className="form-group">
            <label htmlFor="location">Location *</label>
            <input
              type="text"
              id="location"
              name="location"
              value={formData.location}
              onChange={handleChange}
              required
              placeholder="Enter event location"
            />
          </div>

          <div className="form-group">
            <label htmlFor="date">Date *</label>
            <input
              type="date"
              id="date"
              name="date"
              value={formData.date}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="time">Time *</label>
            <input
              type="time"
              id="time"
              name="time"
              value={formData.time}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="capacity">Capacity</label>
            <input
              type="number"
              id="capacity"
              name="capacity"
              value={formData.capacity}
              onChange={handleChange}
              placeholder="Leave empty for unlimited"
              min="1"
            />
          </div>

          <div className="form-group">
            <label htmlFor="duration">Duration</label>
            <input
              type="text"
              id="duration"
              name="duration"
              value={formData.duration}
              onChange={handleChange}
              placeholder="e.g., 2 hours"
            />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="description">Description *</label>
          <textarea
            id="description"
            name="description"
            value={formData.description}
            onChange={handleChange}
            required
            rows="4"
            placeholder="Describe your event..."
          />
        </div>

        <div className="form-group">
          <label htmlFor="requirements">Requirements</label>
          <textarea
            id="requirements"
            name="requirements"
            value={formData.requirements}
            onChange={handleChange}
            rows="3"
            placeholder="Any special requirements for attendees..."
          />
        </div>

        <div className="form-group">
          <label htmlFor="status">Status</label>
          <select
            id="status"
            name="status"
            value={formData.status}
            onChange={handleChange}
          >
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        <div className="form-actions">
          <button type="button" onClick={() => navigate(`/events/${id}`)} className="btn btn-outline">
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <FiSave /> {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default EventEdit; 