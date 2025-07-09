const express = require('express');
const moment = require('moment');
const { runQuery, getRow, getAll } = require('../config/database');
const { authenticateToken, requireOrganizer } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');

const router = express.Router();

// Configure multer for attendance photos
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/attendance/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'attendance-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

// Get attendance for an event (organizer only)
router.get('/event/:eventId', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { eventId } = req.params;
    const { status, search, limit = 50, offset = 0 } = req.query;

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

    let whereConditions = ['a.event_id = ?'];
    let queryParams = [eventId];

    if (status) {
      whereConditions.push('a.status = ?');
      queryParams.push(status);
    }

    if (search) {
      whereConditions.push('(u.name LIKE ? OR u.email LIKE ?)');
      queryParams.push(`%${search}%`, `%${search}%`);
    }

    const whereClause = 'WHERE ' + whereConditions.join(' AND ');

    const attendance = await getAll(
      `SELECT a.*, u.name, u.email, u.phone, u.profile_image
       FROM attendance a
       LEFT JOIN users u ON a.user_id = u.id
       ${whereClause}
       ORDER BY a.check_in_time DESC
       LIMIT ? OFFSET ?`,
      [...queryParams, parseInt(limit), parseInt(offset)]
    );

    // Get total count
    const countResult = await getRow(
      `SELECT COUNT(*) as total FROM attendance a
       LEFT JOIN users u ON a.user_id = u.id
       ${whereClause}`,
      queryParams
    );

    res.json({
      success: true,
      data: attendance,
      pagination: {
        total: countResult.total,
        limit: parseInt(limit),
        offset: parseInt(offset),
        hasMore: countResult.total > parseInt(offset) + attendance.length
      }
    });

  } catch (error) {
    console.error('Attendance fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch attendance'
    });
  }
});

// Get user's attendance history
router.get('/my-attendance', authenticateToken, async (req, res) => {
  try {
    const { status, limit = 20, offset = 0 } = req.query;

    let whereConditions = ['a.user_id = ?'];
    let queryParams = [req.user.id];

    if (status) {
      whereConditions.push('a.status = ?');
      queryParams.push(status);
    }

    const whereClause = 'WHERE ' + whereConditions.join(' AND ');

    const attendance = await getAll(
      `SELECT a.*, e.title, e.venue, e.start_date, e.end_date, u.name as organizer_name
       FROM attendance a
       LEFT JOIN events e ON a.event_id = e.id
       LEFT JOIN users u ON e.organizer_id = u.id
       ${whereClause}
       ORDER BY a.check_in_time DESC
       LIMIT ? OFFSET ?`,
      [...queryParams, parseInt(limit), parseInt(offset)]
    );

    // Get total count
    const countResult = await getRow(
      `SELECT COUNT(*) as total FROM attendance a ${whereClause}`,
      queryParams
    );

    res.json({
      success: true,
      data: attendance,
      pagination: {
        total: countResult.total,
        limit: parseInt(limit),
        offset: parseInt(offset),
        hasMore: countResult.total > parseInt(offset) + attendance.length
      }
    });

  } catch (error) {
    console.error('My attendance fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch attendance history'
    });
  }
});

// Manual check-in (organizer only)
router.post('/manual-checkin', authenticateToken, requireOrganizer, upload.single('photo'), async (req, res) => {
  try {
    const { eventId, userId, attendeeName, latitude, longitude } = req.body;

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

    // Check if already checked in
    const existingAttendance = await getRow(
      'SELECT * FROM attendance WHERE event_id = ? AND user_id = ?',
      [eventId, userId]
    );

    if (existingAttendance) {
      return res.status(400).json({
        success: false,
        message: 'User is already checked in to this event'
      });
    }

    // Check event capacity
    if (event.max_attendees && event.current_attendees >= event.max_attendees) {
      return res.status(400).json({
        success: false,
        message: 'Event is at full capacity'
      });
    }

    // Create attendance record
    const checkInData = {
      eventId: eventId,
      userId: userId,
      checkInTime: moment().format('YYYY-MM-DD HH:mm:ss'),
      location: event.venue,
      latitude: latitude || null,
      longitude: longitude || null,
      photo: req.file ? req.file.filename : null,
      faceVerified: false,
      status: 'checked_in'
    };

    await runQuery(
      `INSERT INTO attendance (event_id, user_id, check_in_time, check_in_location, 
       check_in_latitude, check_in_longitude, check_in_photo, face_verified, status) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [checkInData.eventId, checkInData.userId, checkInData.checkInTime, 
       checkInData.location, checkInData.latitude, checkInData.longitude, 
       checkInData.photo, checkInData.faceVerified, checkInData.status]
    );

    // Update event attendee count
    await runQuery(
      'UPDATE events SET current_attendees = current_attendees + 1 WHERE id = ?',
      [eventId]
    );

    // Remove from waitlist if was waiting
    await runQuery(
      'UPDATE waitlist SET status = "promoted" WHERE event_id = ? AND user_id = ? AND status = "waiting"',
      [eventId, userId]
    );

    res.json({
      success: true,
      message: 'Manual check-in successful',
      data: checkInData
    });

  } catch (error) {
    console.error('Manual check-in error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to perform manual check-in'
    });
  }
});

// Attendee self check-in via QR code
router.post('/check-in', authenticateToken, async (req, res) => {
  try {
    const { eventId, qrToken, location } = req.body;
    if (!eventId || !qrToken) {
      return res.status(400).json({ success: false, message: 'Event ID and QR token are required' });
    }
    // Get event and validate QR code
    const event = await getRow('SELECT * FROM events WHERE id = ?', [eventId]);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }
    if (event.qr_code !== qrToken) {
      return res.status(400).json({ success: false, message: 'Invalid QR code for this event' });
    }
    // Check if already checked in
    const existingAttendance = await getRow(
      'SELECT * FROM attendance WHERE event_id = ? AND user_id = ? AND status = "checked_in"',
      [eventId, req.user.id]
    );
    if (existingAttendance) {
      return res.status(400).json({ success: false, message: 'Already checked in to this event' });
    }
    // Check event capacity
    if (event.max_attendees && event.current_attendees >= event.max_attendees) {
      return res.status(400).json({ success: false, message: 'Event is at full capacity' });
    }
    // Insert attendance record
    await runQuery(
      `INSERT INTO attendance (event_id, user_id, check_in_time, check_in_location, check_in_latitude, check_in_longitude, face_verified, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        eventId,
        req.user.id,
        moment().format('YYYY-MM-DD HH:mm:ss'),
        event.venue || null,
        location?.latitude || null,
        location?.longitude || null,
        false,
        'checked_in'
      ]
    );
    // Increment event attendee count
    await runQuery('UPDATE events SET current_attendees = current_attendees + 1 WHERE id = ?', [eventId]);
    res.json({ success: true, message: 'Check-in successful', eventName: event.title });
  } catch (error) {
    console.error('Self check-in error:', error);
    res.status(500).json({ success: false, message: 'Failed to check in' });
  }
});

// Check-out attendee
router.post('/checkout/:attendanceId', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { attendanceId } = req.params;

    // Get attendance record
    const attendance = await getRow(
      `SELECT a.*, e.organizer_id, e.id as event_id
       FROM attendance a
       LEFT JOIN events e ON a.event_id = e.id
       WHERE a.id = ?`,
      [attendanceId]
    );

    if (!attendance) {
      return res.status(404).json({
        success: false,
        message: 'Attendance record not found'
      });
    }

    // Check if organizer owns the event
    if (attendance.organizer_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Update check-out time
    await runQuery(
      'UPDATE attendance SET check_out_time = ?, status = "checked_out" WHERE id = ?',
      [moment().format('YYYY-MM-DD HH:mm:ss'), attendanceId]
    );

    // Update event attendee count
    await runQuery(
      'UPDATE events SET current_attendees = current_attendees - 1 WHERE id = ?',
      [attendance.event_id]
    );

    res.json({
      success: true,
      message: 'Check-out successful'
    });

  } catch (error) {
    console.error('Check-out error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to check-out attendee'
    });
  }
});

// Auto check-out (for attendees leaving venue)
router.post('/auto-checkout', authenticateToken, async (req, res) => {
  try {
    const { eventId, latitude, longitude } = req.body;

    // Get user's attendance for this event
    const attendance = await getRow(
      'SELECT * FROM attendance WHERE event_id = ? AND user_id = ? AND status = "checked_in"',
      [eventId, req.user.id]
    );

    if (!attendance) {
      return res.status(404).json({
        success: false,
        message: 'No active attendance found for this event'
      });
    }

    // Get event location
    const event = await getRow(
      'SELECT latitude, longitude FROM events WHERE id = ?',
      [eventId]
    );

    // Check if user is far from venue (more than 1km)
    if (event.latitude && event.longitude && latitude && longitude) {
      const distance = calculateDistance(
        latitude, longitude,
        event.latitude, event.longitude
      );

      if (distance > 1) { // More than 1km away
        // Auto check-out
        await runQuery(
          'UPDATE attendance SET check_out_time = ?, status = "checked_out" WHERE id = ?',
          [moment().format('YYYY-MM-DD HH:mm:ss'), attendance.id]
        );

        // Update event attendee count
        await runQuery(
          'UPDATE events SET current_attendees = current_attendees - 1 WHERE id = ?',
          [eventId]
        );

        res.json({
          success: true,
          message: 'Auto check-out successful - you have left the venue',
          data: {
            distance: distance,
            checkedOut: true
          }
        });
      } else {
        res.json({
          success: true,
          message: 'You are still at the venue',
          data: {
            distance: distance,
            checkedOut: false
          }
        });
      }
    } else {
      res.json({
        success: true,
        message: 'Location data not available for auto check-out',
        data: {
          checkedOut: false
        }
      });
    }

  } catch (error) {
    console.error('Auto check-out error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process auto check-out'
    });
  }
});

// Export attendance report
router.get('/export/:eventId', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { eventId } = req.params;
    const { format = 'json' } = req.query;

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

    // Get all attendance data
    const attendance = await getAll(
      `SELECT 
        a.check_in_time,
        a.check_out_time,
        a.check_in_location,
        a.face_verified,
        a.status,
        u.name,
        u.email,
        u.phone
       FROM attendance a
       LEFT JOIN users u ON a.user_id = u.id
       WHERE a.event_id = ?
       ORDER BY a.check_in_time DESC`,
      [eventId]
    );

    if (format === 'csv') {
      // Generate CSV
      const csvHeader = 'Name,Email,Phone,Check-in Time,Check-out Time,Location,Face Verified,Status\n';
      const csvData = attendance.map(record => 
        `"${record.name || ''}","${record.email || ''}","${record.phone || ''}","${record.check_in_time || ''}","${record.check_out_time || ''}","${record.check_in_location || ''}","${record.face_verified ? 'Yes' : 'No'}","${record.status || ''}"`
      ).join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="attendance-${eventId}-${moment().format('YYYY-MM-DD')}.csv"`);
      res.send(csvHeader + csvData);
    } else {
      // Return JSON
      res.json({
        success: true,
        data: {
          event: {
            id: event.id,
            title: event.title,
            venue: event.venue,
            startDate: event.start_date,
            endDate: event.end_date
          },
          attendance: attendance,
          exportDate: moment().format('YYYY-MM-DD HH:mm:ss'),
          totalRecords: attendance.length
        }
      });
    }

  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export attendance data'
    });
  }
});

// Get all attendance records (admin/organizer overview)
router.get('/all-attendance', authenticateToken, async (req, res) => {
  try {
    // Only allow organizers or admins
    if (!['organizer', 'admin'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    const rows = await getAll(
      `SELECT a.*, u.name as user_name, u.email as user_email, e.title as event_title, e.id as event_id
       FROM attendance a
       JOIN users u ON a.user_id = u.id
       JOIN events e ON a.event_id = e.id
       ORDER BY a.check_in_time DESC`
    );
    res.json({ success: true, attendance: rows });
  } catch (err) {
    console.error('All attendance fetch error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch all attendance' });
  }
});

// Helper function to calculate distance
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Radius of the Earth in kilometers
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  const distance = R * c; // Distance in kilometers
  return distance;
}

module.exports = router; 