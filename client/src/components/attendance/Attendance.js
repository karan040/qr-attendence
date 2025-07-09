import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { FiUsers, FiCheckCircle, FiXCircle, FiClock, FiSearch, FiDownload } from 'react-icons/fi';
import toast from 'react-hot-toast';
import Loading from '../common/Loading';
import './Attendance.css';

const Attendance = () => {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [attendees, setAttendees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    if (id) {
      fetchEventAttendance();
    } else {
      fetchAllAttendance();
    }
  }, [id]);

  const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

  const fetchEventAttendance = async () => {
    try {
      const [eventResponse, attendanceResponse] = await Promise.all([
        fetch(`${BACKEND_URL}/api/events/${id}`, {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        }),
        fetch(`${BACKEND_URL}/api/attendance/event/${id}`, {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        })
      ]);

      if (eventResponse.ok) {
        const eventData = await eventResponse.json();
        setEvent(eventData.event);
      }

      if (attendanceResponse.ok) {
        const attendanceData = await attendanceResponse.json();
        setAttendees(Array.isArray(attendanceData.attendees) ? attendanceData.attendees : []);
      }
    } catch (error) {
      toast.error('Error fetching attendance data');
    } finally {
      setLoading(false);
    }
  };

  const fetchAllAttendance = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/attendance/all-attendance`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        setAttendees(Array.isArray(data.attendance) ? data.attendance : []);
      }
    } catch (error) {
      toast.error('Error fetching attendance data');
    } finally {
      setLoading(false);
    }
  };

  const handleManualCheckIn = async (attendeeId) => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/attendance/manual-checkin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          attendeeId,
          eventId: id
        })
      });

      if (response.ok) {
        toast.success('Manual check-in successful');
        fetchEventAttendance();
      } else {
        const error = await response.json();
        toast.error(error.message || 'Manual check-in failed');
      }
    } catch (error) {
      toast.error('Error performing manual check-in');
    }
  };

  const handleCheckOut = async (attendeeId) => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/attendance/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          attendeeId,
          eventId: id
        })
      });

      if (response.ok) {
        toast.success('Check-out successful');
        fetchEventAttendance();
      } else {
        const error = await response.json();
        toast.error(error.message || 'Check-out failed');
      }
    } catch (error) {
      toast.error('Error performing check-out');
    }
  };

  const exportAttendance = () => {
    const csvContent = generateCSV();
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendance-${event?.title || 'report'}-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const generateCSV = () => {
    const headers = ['Name', 'Email', 'Status', 'Check-in Time', 'Check-out Time', 'Location'];
    const rows = filteredAttendees.map(attendee => [
      attendee.name || 'N/A',
      attendee.email || 'N/A',
      attendee.status,
      attendee.checkInTime ? new Date(attendee.checkInTime).toLocaleString() : 'N/A',
      attendee.checkOutTime ? new Date(attendee.checkOutTime).toLocaleString() : 'N/A',
      attendee.location ? `${attendee.location.latitude}, ${attendee.location.longitude}` : 'N/A'
    ]);
    
    return [headers, ...rows].map(row => row.join(',')).join('\n');
  };

  const filteredAttendees = Array.isArray(attendees)
    ? attendees.filter(attendee => {
        const matchesSearch = (attendee.name?.toLowerCase() || attendee.user_name?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
                             (attendee.email?.toLowerCase() || attendee.user_email?.toLowerCase() || '').includes(searchTerm.toLowerCase());
        const matchesFilter = filter === 'all' || attendee.status === filter;
        return matchesSearch && matchesFilter;
      })
    : [];

  if (loading) return <Loading />;

  return (
    <div className="attendance">
      <div className="attendance-header">
        <div>
          <h1>{event ? `${event.title} - Attendance` : 'Attendance Management'}</h1>
          <p>{event ? `Manage attendance for ${event.title}` : 'View and manage all attendance records'}</p>
        </div>
        <button onClick={exportAttendance} className="btn btn-secondary">
          <FiDownload /> Export CSV
        </button>
      </div>

      <div className="attendance-stats">
        <div className="stat-card">
          <FiUsers />
          <div>
            <h3>Total Attendees</h3>
            <span>{attendees.length}</span>
          </div>
        </div>
        <div className="stat-card">
          <FiCheckCircle />
          <div>
            <h3>Checked In</h3>
            <span>{attendees.filter(a => a.status === 'checked-in').length}</span>
          </div>
        </div>
        <div className="stat-card">
          <FiClock />
          <div>
            <h3>Registered</h3>
            <span>{attendees.filter(a => a.status === 'registered').length}</span>
          </div>
        </div>
        <div className="stat-card">
          <FiXCircle />
          <div>
            <h3>Checked Out</h3>
            <span>{attendees.filter(a => a.status === 'checked-out').length}</span>
          </div>
        </div>
      </div>

      <div className="attendance-controls">
        <div className="search-box">
          <FiSearch />
          <input
            type="text"
            placeholder="Search attendees..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All Status</option>
          <option value="registered">Registered</option>
          <option value="checked-in">Checked In</option>
          <option value="checked-out">Checked Out</option>
        </select>
      </div>

      <div className="attendance-table">
        <table>
          <thead>
            <tr>
              {!id && <th>Event ID</th>}
              {!id && <th>Event Title</th>}
              <th>Name</th>
              <th>Email</th>
              <th>Status</th>
              <th>Check-in Time</th>
              <th>Check-out Time</th>
              <th>Location</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredAttendees.length === 0 ? (
              <tr>
                <td colSpan={id ? 7 : 9} className="no-data">
                  No attendees found
                </td>
              </tr>
            ) : (
              filteredAttendees.map(attendee => (
                <tr key={attendee.id}>
                  {!id && <td>{attendee.event_id}</td>}
                  {!id && <td>{attendee.event_title}</td>}
                  <td>{attendee.name || attendee.user_name || 'N/A'}</td>
                  <td>{attendee.email || attendee.user_email || 'N/A'}</td>
                  <td>
                    <span className={`status-badge ${attendee.status}`}>
                      {attendee.status}
                    </span>
                  </td>
                  <td>
                    {attendee.checkInTime ? new Date(attendee.checkInTime).toLocaleString() : (attendee.check_in_time ? new Date(attendee.check_in_time).toLocaleString() : 'N/A')}
                  </td>
                  <td>
                    {attendee.checkOutTime ? new Date(attendee.checkOutTime).toLocaleString() : (attendee.check_out_time ? new Date(attendee.check_out_time).toLocaleString() : 'N/A')}
                  </td>
                  <td>
                    {attendee.location ? (
                      <span title={`${attendee.location.latitude}, ${attendee.location.longitude}`}>
                        📍 Available
                      </span>
                    ) : 'N/A'}
                  </td>
                  <td>
                    <div className="action-buttons">
                      {attendee.status === 'registered' && id && (
                        <button
                          onClick={() => handleManualCheckIn(attendee.id)}
                          className="btn btn-sm btn-success"
                          title="Manual Check-in"
                        >
                          <FiCheckCircle />
                        </button>
                      )}
                      {attendee.status === 'checked-in' && id && (
                        <button
                          onClick={() => handleCheckOut(attendee.id)}
                          className="btn btn-sm btn-warning"
                          title="Check-out"
                        >
                          <FiXCircle />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Attendance; 