const express = require('express');
const moment = require('moment');
const { runQuery, getRow, getAll } = require('../config/database');
const { authenticateToken, requireOrganizer } = require('../middleware/auth');

const router = express.Router();

// Get overall analytics dashboard
router.get('/dashboard', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { period = '30' } = req.query; // days
    const startDate = moment().subtract(parseInt(period), 'days').format('YYYY-MM-DD HH:mm:ss');

    // Get total events created by organizer
    const totalEvents = await getRow(
      'SELECT COUNT(*) as count FROM events WHERE organizer_id = ?',
      [req.user.id]
    );

    // Get events in the specified period
    const recentEvents = await getRow(
      'SELECT COUNT(*) as count FROM events WHERE organizer_id = ? AND created_at >= ?',
      [req.user.id, startDate]
    );

    // Get total attendees across all events
    const totalAttendees = await getRow(
      `SELECT COUNT(*) as count FROM attendance a
       JOIN events e ON a.event_id = e.id
       WHERE e.organizer_id = ?`,
      [req.user.id]
    );

    // Get recent attendees
    const recentAttendees = await getRow(
      `SELECT COUNT(*) as count FROM attendance a
       JOIN events e ON a.event_id = e.id
       WHERE e.organizer_id = ? AND a.check_in_time >= ?`,
      [req.user.id, startDate]
    );

    // Get average attendance per event
    const avgAttendance = await getRow(
      `SELECT AVG(attendee_count) as average FROM (
        SELECT e.id, COUNT(a.id) as attendee_count
        FROM events e
        LEFT JOIN attendance a ON e.id = a.event_id
        WHERE e.organizer_id = ?
        GROUP BY e.id
      )`,
      [req.user.id]
    );

    // Get upcoming events
    const upcomingEvents = await getRow(
      'SELECT COUNT(*) as count FROM events WHERE organizer_id = ? AND start_date > ?',
      [req.user.id, moment().format('YYYY-MM-DD HH:mm:ss')]
    );

    // Get active events
    const activeEvents = await getRow(
      'SELECT COUNT(*) as count FROM events WHERE organizer_id = ? AND status = "active"',
      [req.user.id]
    );

    res.json({
      success: true,
      data: {
        overview: {
          totalEvents: totalEvents.count,
          recentEvents: recentEvents.count,
          totalAttendees: totalAttendees.count,
          recentAttendees: recentAttendees.count,
          avgAttendancePerEvent: Math.round(avgAttendance.average || 0),
          upcomingEvents: upcomingEvents.count,
          activeEvents: activeEvents.count
        },
        period: parseInt(period)
      }
    });

  } catch (error) {
    console.error('Dashboard analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard analytics'
    });
  }
});

// Get event-specific analytics
router.get('/event/:eventId', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { eventId } = req.params;

    // Check if event belongs to organizer
    const event = await getRow(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [eventId, req.user.id]
    );

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or access denied'
      });
    }

    // Get attendance statistics
    const attendanceStats = await getRow(
      `SELECT 
        COUNT(*) as total_attendees,
        COUNT(CASE WHEN status = 'checked_in' THEN 1 END) as currently_checked_in,
        COUNT(CASE WHEN status = 'checked_out' THEN 1 END) as checked_out,
        COUNT(CASE WHEN face_verified = 1 THEN 1 END) as face_verified_count
       FROM attendance 
       WHERE event_id = ?`,
      [eventId]
    );

    // Get hourly check-in distribution
    const hourlyDistribution = await getAll(
      `SELECT 
        strftime('%H', check_in_time) as hour,
        COUNT(*) as count
       FROM attendance 
       WHERE event_id = ? 
       GROUP BY strftime('%H', check_in_time)
       ORDER BY hour`,
      [eventId]
    );

    // Get daily check-in trend
    const dailyTrend = await getAll(
      `SELECT 
        DATE(check_in_time) as date,
        COUNT(*) as count
       FROM attendance 
       WHERE event_id = ? 
       GROUP BY DATE(check_in_time)
       ORDER BY date`,
      [eventId]
    );

    // Get waitlist statistics
    const waitlistStats = await getRow(
      `SELECT 
        COUNT(*) as total_waitlist,
        COUNT(CASE WHEN status = 'promoted' THEN 1 END) as promoted_count,
        COUNT(CASE WHEN status = 'waiting' THEN 1 END) as waiting_count
       FROM waitlist 
       WHERE event_id = ?`,
      [eventId]
    );

    // Get registration vs attendance ratio
    const registrationStats = await getRow(
      `SELECT 
        (SELECT COUNT(*) FROM event_registrations WHERE event_id = ?) as total_registrations,
        (SELECT COUNT(*) FROM attendance WHERE event_id = ?) as total_attendance
       FROM events WHERE id = ?`,
      [eventId, eventId, eventId]
    );

    // Calculate conversion rate
    const conversionRate = registrationStats.total_registrations > 0 
      ? Math.round((registrationStats.total_attendance / registrationStats.total_registrations) * 100)
      : 0;

    // Get recent activity
    const recentActivity = await getAll(
      `SELECT 
        'check_in' as type,
        a.check_in_time as timestamp,
        u.name as user_name,
        u.email as user_email
       FROM attendance a
       LEFT JOIN users u ON a.user_id = u.id
       WHERE a.event_id = ?
       UNION ALL
       SELECT 
        'registration' as type,
        er.registration_date as timestamp,
        u.name as user_name,
        u.email as user_email
       FROM event_registrations er
       LEFT JOIN users u ON er.user_id = u.id
       WHERE er.event_id = ?
       ORDER BY timestamp DESC
       LIMIT 20`,
      [eventId, eventId]
    );

    res.json({
      success: true,
      data: {
        event: {
          id: event.id,
          title: event.title,
          venue: event.venue,
          startDate: event.start_date,
          endDate: event.end_date,
          maxAttendees: event.max_attendees,
          currentAttendees: event.current_attendees
        },
        attendance: attendanceStats,
        hourlyDistribution: hourlyDistribution,
        dailyTrend: dailyTrend,
        waitlist: waitlistStats,
        registration: {
          ...registrationStats,
          conversionRate: conversionRate
        },
        recentActivity: recentActivity
      }
    });

  } catch (error) {
    console.error('Event analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch event analytics'
    });
  }
});

// Get attendance heatmap data
router.get('/heatmap/:eventId', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { eventId } = req.params;

    // Check if event belongs to organizer
    const event = await getRow(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [eventId, req.user.id]
    );

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or access denied'
      });
    }

    // Get check-in locations with coordinates
    const heatmapData = await getAll(
      `SELECT 
        check_in_latitude as lat,
        check_in_longitude as lng,
        COUNT(*) as intensity
       FROM attendance 
       WHERE event_id = ? 
       AND check_in_latitude IS NOT NULL 
       AND check_in_longitude IS NOT NULL
       GROUP BY check_in_latitude, check_in_longitude`,
      [eventId]
    );

    // Get venue location
    const venueLocation = event.latitude && event.longitude ? {
      lat: event.latitude,
      lng: event.longitude,
      title: event.venue
    } : null;

    res.json({
      success: true,
      data: {
        heatmap: heatmapData,
        venue: venueLocation,
        totalCheckIns: heatmapData.reduce((sum, point) => sum + point.intensity, 0)
      }
    });

  } catch (error) {
    console.error('Heatmap error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch heatmap data'
    });
  }
});

// Get trend analytics (over time)
router.get('/trends', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { period = '90' } = req.query; // days
    const startDate = moment().subtract(parseInt(period), 'days').format('YYYY-MM-DD HH:mm:ss');

    // Get monthly event creation trend
    const monthlyEvents = await getAll(
      `SELECT 
        strftime('%Y-%m', created_at) as month,
        COUNT(*) as count
       FROM events 
       WHERE organizer_id = ? AND created_at >= ?
       GROUP BY strftime('%Y-%m', created_at)
       ORDER BY month`,
      [req.user.id, startDate]
    );

    // Get monthly attendance trend
    const monthlyAttendance = await getAll(
      `SELECT 
        strftime('%Y-%m', a.check_in_time) as month,
        COUNT(*) as count
       FROM attendance a
       JOIN events e ON a.event_id = e.id
       WHERE e.organizer_id = ? AND a.check_in_time >= ?
       GROUP BY strftime('%Y-%m', a.check_in_time)
       ORDER BY month`,
      [req.user.id, startDate]
    );

    // Get event type distribution (by status)
    const eventTypeDistribution = await getAll(
      `SELECT 
        status,
        COUNT(*) as count
       FROM events 
       WHERE organizer_id = ? AND created_at >= ?
       GROUP BY status`,
      [req.user.id, startDate]
    );

    // Get average attendance trend
    const avgAttendanceTrend = await getAll(
      `SELECT 
        strftime('%Y-%m', e.created_at) as month,
        AVG(attendee_count) as average_attendees
       FROM (
         SELECT e.id, e.created_at, COUNT(a.id) as attendee_count
         FROM events e
         LEFT JOIN attendance a ON e.id = a.event_id
         WHERE e.organizer_id = ? AND e.created_at >= ?
         GROUP BY e.id, e.created_at
       )
       GROUP BY strftime('%Y-%m', created_at)
       ORDER BY month`,
      [req.user.id, startDate]
    );

    res.json({
      success: true,
      data: {
        monthlyEvents: monthlyEvents,
        monthlyAttendance: monthlyAttendance,
        eventTypeDistribution: eventTypeDistribution,
        avgAttendanceTrend: avgAttendanceTrend,
        period: parseInt(period)
      }
    });

  } catch (error) {
    console.error('Trend analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch trend analytics'
    });
  }
});

module.exports = router; 