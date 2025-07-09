const express = require('express');
const { runQuery, getRow, getAll } = require('../config/database');
const { authenticateToken, requireOrganizer } = require('../middleware/auth');

const router = express.Router();

// Get all users (organizer only)
router.get('/', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { role, search, limit = 50, offset = 0 } = req.query;

    let whereConditions = [];
    let queryParams = [];

    if (role) {
      whereConditions.push('role = ?');
      queryParams.push(role);
    }

    if (search) {
      whereConditions.push('(name LIKE ? OR email LIKE ?)');
      queryParams.push(`%${search}%`, `%${search}%`);
    }

    const whereClause = whereConditions.length > 0 ? 'WHERE ' + whereConditions.join(' AND ') : '';

    const users = await getAll(
      `SELECT id, email, name, role, profile_image, phone, created_at
       FROM users 
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [...queryParams, parseInt(limit), parseInt(offset)]
    );

    // Get total count
    const countResult = await getRow(
      `SELECT COUNT(*) as total FROM users ${whereClause}`,
      queryParams
    );

    res.json({
      success: true,
      data: users,
      pagination: {
        total: countResult.total,
        limit: parseInt(limit),
        offset: parseInt(offset),
        hasMore: countResult.total > parseInt(offset) + users.length
      }
    });

  } catch (error) {
    console.error('Users fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch users'
    });
  }
});

// Get user details
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if user is requesting their own profile or is an organizer
    if (parseInt(id) !== req.user.id && req.user.role !== 'organizer') {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    const user = await getRow(
      'SELECT id, email, name, role, profile_image, phone, created_at FROM users WHERE id = ?',
      [id]
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Get user's event history
    const eventHistory = await getAll(
      `SELECT 
        e.title,
        e.venue,
        e.start_date,
        e.end_date,
        a.check_in_time,
        a.check_out_time,
        a.status,
        u.name as organizer_name
       FROM attendance a
       JOIN events e ON a.event_id = e.id
       JOIN users u ON e.organizer_id = u.id
       WHERE a.user_id = ?
       ORDER BY a.check_in_time DESC
       LIMIT 10`,
      [id]
    );

    // Get user's upcoming events
    const upcomingEvents = await getAll(
      `SELECT 
        e.title,
        e.venue,
        e.start_date,
        e.end_date,
        er.registration_date,
        u.name as organizer_name
       FROM event_registrations er
       JOIN events e ON er.event_id = e.id
       JOIN users u ON e.organizer_id = u.id
       WHERE er.user_id = ? AND e.start_date > datetime('now')
       ORDER BY e.start_date ASC
       LIMIT 10`,
      [id]
    );

    res.json({
      success: true,
      data: {
        user: user,
        eventHistory: eventHistory,
        upcomingEvents: upcomingEvents
      }
    });

  } catch (error) {
    console.error('User details error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user details'
    });
  }
});

// Update user role (organizer only)
router.put('/:id/role', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!role || !['organizer', 'attendee'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Valid role is required'
      });
    }

    // Check if user exists
    const user = await getRow('SELECT * FROM users WHERE id = ?', [id]);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Update role
    await runQuery(
      'UPDATE users SET role = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [role, id]
    );

    res.json({
      success: true,
      message: 'User role updated successfully'
    });

  } catch (error) {
    console.error('Role update error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update user role'
    });
  }
});

// Get users by event (organizer only)
router.get('/event/:eventId', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { eventId } = req.params;
    const { type = 'all' } = req.query; // all, registered, attended, waitlist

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

    let users = [];

    switch (type) {
      case 'registered':
        users = await getAll(
          `SELECT u.id, u.name, u.email, u.phone, u.profile_image, er.registration_date
           FROM event_registrations er
           JOIN users u ON er.user_id = u.id
           WHERE er.event_id = ?
           ORDER BY er.registration_date DESC`,
          [eventId]
        );
        break;

      case 'attended':
        users = await getAll(
          `SELECT u.id, u.name, u.email, u.phone, u.profile_image, a.check_in_time, a.status
           FROM attendance a
           JOIN users u ON a.user_id = u.id
           WHERE a.event_id = ?
           ORDER BY a.check_in_time DESC`,
          [eventId]
        );
        break;

      case 'waitlist':
        users = await getAll(
          `SELECT u.id, u.name, u.email, u.phone, w.position, w.joined_at
           FROM waitlist w
           JOIN users u ON w.user_id = u.id
           WHERE w.event_id = ? AND w.status = 'waiting'
           ORDER BY w.position ASC`,
          [eventId]
        );
        break;

      default: // all
        users = await getAll(
          `SELECT DISTINCT u.id, u.name, u.email, u.phone, u.profile_image,
           CASE 
             WHEN a.id IS NOT NULL THEN 'attended'
             WHEN er.id IS NOT NULL THEN 'registered'
             WHEN w.id IS NOT NULL THEN 'waitlist'
             ELSE 'none'
           END as status
           FROM users u
           LEFT JOIN attendance a ON u.id = a.user_id AND a.event_id = ?
           LEFT JOIN event_registrations er ON u.id = er.user_id AND er.event_id = ?
           LEFT JOIN waitlist w ON u.id = w.user_id AND w.event_id = ? AND w.status = 'waiting'
           WHERE a.id IS NOT NULL OR er.id IS NOT NULL OR w.id IS NOT NULL
           ORDER BY u.name`,
          [eventId, eventId, eventId]
        );
    }

    res.json({
      success: true,
      data: {
        users: users,
        event: {
          id: event.id,
          title: event.title,
          totalUsers: users.length
        }
      }
    });

  } catch (error) {
    console.error('Event users error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch event users'
    });
  }
});

// Search users (organizer only)
router.get('/search/:query', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { query } = req.params;
    const { limit = 10 } = req.query;

    const users = await getAll(
      `SELECT id, name, email, role, profile_image
       FROM users 
       WHERE name LIKE ? OR email LIKE ?
       ORDER BY name
       LIMIT ?`,
      [`%${query}%`, `%${query}%`, parseInt(limit)]
    );

    res.json({
      success: true,
      data: users
    });

  } catch (error) {
    console.error('User search error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search users'
    });
  }
});

// Get user statistics (organizer only)
router.get('/stats/:userId', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { userId } = req.params;

    // Get user info
    const user = await getRow(
      'SELECT id, name, email, role, created_at FROM users WHERE id = ?',
      [userId]
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Get attendance statistics
    const attendanceStats = await getRow(
      `SELECT 
        COUNT(*) as total_events_attended,
        COUNT(CASE WHEN status = 'checked_in' THEN 1 END) as currently_checked_in,
        COUNT(CASE WHEN face_verified = 1 THEN 1 END) as face_verified_count
       FROM attendance 
       WHERE user_id = ?`,
      [userId]
    );

    // Get registration statistics
    const registrationStats = await getRow(
      `SELECT 
        COUNT(*) as total_registrations,
        COUNT(CASE WHEN e.start_date > datetime('now') THEN 1 END) as upcoming_events
       FROM event_registrations er
       JOIN events e ON er.event_id = e.id
       WHERE er.user_id = ?`,
      [userId]
    );

    // Get waitlist statistics
    const waitlistStats = await getRow(
      `SELECT 
        COUNT(*) as total_waitlist,
        COUNT(CASE WHEN status = 'promoted' THEN 1 END) as promoted_count
       FROM waitlist 
       WHERE user_id = ?`,
      [userId]
    );

    // Get recent activity
    const recentActivity = await getAll(
      `SELECT 
        'check_in' as type,
        a.check_in_time as timestamp,
        e.title as event_title
       FROM attendance a
       JOIN events e ON a.event_id = e.id
       WHERE a.user_id = ?
       UNION ALL
       SELECT 
        'registration' as type,
        er.registration_date as timestamp,
        e.title as event_title
       FROM event_registrations er
       JOIN events e ON er.event_id = e.id
       WHERE er.user_id = ?
       ORDER BY timestamp DESC
       LIMIT 10`,
      [userId, userId]
    );

    res.json({
      success: true,
      data: {
        user: user,
        attendance: attendanceStats,
        registration: registrationStats,
        waitlist: waitlistStats,
        recentActivity: recentActivity
      }
    });

  } catch (error) {
    console.error('User stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user statistics'
    });
  }
});

module.exports = router; 