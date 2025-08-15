const express = require('express');
const moment = require('moment');
const { runQuery, getRow, getAll } = require('../config/database');
const { authenticateToken, requireOrganizer } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');

const router = express.Router();

// Configure multer for event images
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/events/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'event-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

// Create new event
router.post('/', authenticateToken, requireOrganizer, upload.single('image'), async (req, res) => {
  try {
    // Map frontend fields to backend model
    const {
      title,
      description,
      date, // ISO string
      time, // HH:mm
      location,
      capacity,
      duration,
      requirements,
      status
    } = req.body;

    // Validation
    const errors = {};
    if (!title) errors.title = 'Title is required';
    if (!date) errors.date = 'Date is required';
    if (!time) errors.time = 'Time is required';
    if (!location) errors.location = 'Location is required';
    if (!capacity) errors.capacity = 'Capacity is required';
    if (!duration) errors.duration = 'Duration is required';
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ success: false, errors });
    }

    // Compose start and end datetime
    const startDate = moment(date).set({
      hour: parseInt(time.split(':')[0], 10),
      minute: parseInt(time.split(':')[1], 10),
      second: 0,
      millisecond: 0
    }).format('YYYY-MM-DD HH:mm:ss');
    const endDate = moment(startDate).add(Number(duration), 'hours').format('YYYY-MM-DD HH:mm:ss');

    // Insert event
    const result = await runQuery(
      `INSERT INTO events (title, description, organizer_id, venue, start_date, end_date, max_attendees, requirements, duration, status) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [title, description, req.user.id, location, startDate, endDate, capacity, requirements, duration, status || 'draft']
    );

    // Get created event
    const newEvent = await getRow(
      'SELECT * FROM events WHERE id = ?',
      [result.id]
    );

    // --- Generate a non-expiring QR code for the event ---
    const { v4: uuidv4 } = require('uuid');
    const QRCode = require('qrcode');
    // Generate unique QR code data
    const qrData = {
      eventId: newEvent.id,
      code: uuidv4(),
      timestamp: Date.now(),
      organizerId: req.user.id
    };
    // Create QR code image (base64)
    const qrCodeImage = await QRCode.toDataURL(JSON.stringify(qrData), {
      errorCorrectionLevel: 'H',
      type: 'image/png',
      quality: 0.92,
      margin: 1,
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      }
    });
    // No expiry: set expires_at to NULL
    await runQuery(
      'INSERT INTO qr_logs (event_id, qr_code, generated_at, expires_at, max_uses) VALUES (?, ?, ?, ?, ?)',
      [newEvent.id, qrData.code, moment().format('YYYY-MM-DD HH:mm:ss'), null, 1000]
    );
    // Update event with current QR code, qr_expires_at = NULL
    await runQuery(
      'UPDATE events SET qr_code = ?, qr_expires_at = NULL WHERE id = ?',
      [qrData.code, newEvent.id]
    );
    // --- End QR code generation ---

    res.status(201).json({
      success: true,
      message: 'Event created successfully',
      data: { ...newEvent, qrCode: qrCodeImage }
    });

  } catch (error) {
    console.error('Event creation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create event'
    });
  }
});

// Get all events (with filters)
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { 
      status, 
      organizerId, 
      upcoming, 
      past, 
      search,
      limit = 20,
      offset = 0
    } = req.query;

    let whereConditions = [];
    let queryParams = [];

    // Filter by status
    if (status) {
      whereConditions.push('e.status = ?');
      queryParams.push(status);
    }

    // Filter by organizer
    if (organizerId) {
      whereConditions.push('e.organizer_id = ?');
      queryParams.push(organizerId);
    }

    // Filter upcoming events
    if (upcoming === 'true') {
      whereConditions.push('e.start_date > ?');
      queryParams.push(moment().format('YYYY-MM-DD HH:mm:ss'));
    }

    // Filter past events
    if (past === 'true') {
      whereConditions.push('e.end_date < ?');
      queryParams.push(moment().format('YYYY-MM-DD HH:mm:ss'));
    }

    // Search by title or description
    if (search) {
      whereConditions.push('(e.title LIKE ? OR e.description LIKE ?)');
      queryParams.push(`%${search}%`, `%${search}%`);
    }

    // Role-based filtering
    if (req.user.role === 'attendee') {
      // Attendees can only see active events
      whereConditions.push('e.status = "active"');
    }

    const whereClause = whereConditions.length > 0 ? 'WHERE ' + whereConditions.join(' AND ') : '';

    const events = await getAll(
      `SELECT e.*, u.name as organizer_name, 
       (SELECT COUNT(*) FROM attendance a WHERE a.event_id = e.id) as checked_in_count
       FROM events e 
       LEFT JOIN users u ON e.organizer_id = u.id 
       ${whereClause}
       ORDER BY e.start_date DESC 
       LIMIT ? OFFSET ?`,
      [...queryParams, parseInt(limit), parseInt(offset)]
    );

    // Get total count for pagination
    const countResult = await getRow(
      `SELECT COUNT(*) as total FROM events e ${whereClause}`,
      queryParams
    );

    res.json({
      success: true,
      data: events,
      pagination: {
        total: countResult.total,
        limit: parseInt(limit),
        offset: parseInt(offset),
        hasMore: countResult.total > parseInt(offset) + events.length
      }
    });

  } catch (error) {
    console.error('Events fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch events'
    });
  }
});

// Get single event
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const event = await getRow(
      `SELECT e.*, u.name as organizer_name, u.email as organizer_email,
       (SELECT COUNT(*) FROM attendance a WHERE a.event_id = e.id) as checked_in_count
       FROM events e 
       LEFT JOIN users u ON e.organizer_id = u.id 
       WHERE e.id = ?`,
      [id]
    );

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    // Check if user is registered for this event
    const registration = await getRow(
      'SELECT * FROM event_registrations WHERE event_id = ? AND user_id = ?',
      [id, req.user.id]
    );

    // Check if user is on waitlist
    const waitlistEntry = await getRow(
      'SELECT * FROM waitlist WHERE event_id = ? AND user_id = ? AND status = "waiting"',
      [id, req.user.id]
    );

    // Check if user is checked in
    const attendance = await getRow(
      'SELECT * FROM attendance WHERE event_id = ? AND user_id = ?',
      [id, req.user.id]
    );

    // Aggregate counts
    const registrationsCountRow = await getRow(
      'SELECT COUNT(*) as count FROM event_registrations WHERE event_id = ?',
      [id]
    );
    const waitlistCountRow = await getRow(
      'SELECT COUNT(*) as count FROM waitlist WHERE event_id = ? AND status = "waiting"',
      [id]
    );
    const checkInsCountRow = await getRow(
      'SELECT COUNT(*) as count FROM attendance WHERE event_id = ?',
      [id]
    );

    const eventData = {
      ...event,
      // Flattened count fields for client compatibility
      attendeeCount: registrationsCountRow.count || 0,
      checkInCount: checkInsCountRow.count || 0,
      waitlistCount: waitlistCountRow.count || 0,
      // Also provide snake_case variants if needed elsewhere
      registration_count: registrationsCountRow.count || 0,
      checked_in_count: checkInsCountRow.count || 0,
      waitlist_count: waitlistCountRow.count || 0,
      userStatus: {
        isRegistered: !!registration,
        isOnWaitlist: !!waitlistEntry,
        isCheckedIn: !!attendance,
        waitlistPosition: waitlistEntry ? waitlistEntry.position : null
      }
    };

    res.json({
      success: true,
      data: eventData
    });

  } catch (error) {
    console.error('Event fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch event'
    });
  }
});

// Update event
router.put('/:id', authenticateToken, requireOrganizer, upload.single('image'), async (req, res) => {
  try {
    const { id } = req.params;
    console.log('Update event request body:', req.body);
    const {
      title,
      description,
      venue,
      latitude,
      longitude,
      startDate,
      endDate,
      maxAttendees,
      duration,
      status
    } = req.body;

    // Check if event exists and belongs to organizer
    const existingEvent = await getRow(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [id, req.user.id]
    );

    if (!existingEvent) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or access denied'
      });
    }

    // Build update query
    const updateFields = [];
    const updateValues = [];

    if (title) {
      updateFields.push('title = ?');
      updateValues.push(title);
    }

    if (description !== undefined) {
      updateFields.push('description = ?');
      updateValues.push(description);
    }

    if (venue !== undefined) {
      updateFields.push('venue = ?');
      updateValues.push(venue);
    }

    if (latitude !== undefined) {
      updateFields.push('latitude = ?');
      updateValues.push(latitude);
    }

    if (longitude !== undefined) {
      updateFields.push('longitude = ?');
      updateValues.push(longitude);
    }

    if (startDate) {
      updateFields.push('start_date = ?');
      updateValues.push(startDate);
    }

    if (endDate) {
      updateFields.push('end_date = ?');
      updateValues.push(endDate);
    }

    if (maxAttendees !== undefined) {
      updateFields.push('max_attendees = ?');
      updateValues.push(maxAttendees);
    }

    if (duration !== undefined) {
      updateFields.push('duration = ?');
      updateValues.push(duration);
    }

    if (status) {
      updateFields.push('status = ?');
      updateValues.push(status);
    }

    updateFields.push('updated_at = CURRENT_TIMESTAMP');
    updateValues.push(id);

    console.log('Update query:', `UPDATE events SET ${updateFields.join(', ')} WHERE id = ?`);
    console.log('Update values:', updateValues);

    await runQuery(
      `UPDATE events SET ${updateFields.join(', ')} WHERE id = ?`,
      updateValues
    );

    // Get updated event
    const updatedEvent = await getRow(
      'SELECT * FROM events WHERE id = ?',
      [id]
    );

    res.json({
      success: true,
      message: 'Event updated successfully',
      data: updatedEvent
    });

  } catch (error) {
    console.error('Event update error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update event'
    });
  }
});

// Delete event
router.delete('/:id', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if event exists and belongs to organizer
    const event = await getRow(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [id, req.user.id]
    );

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or access denied'
      });
    }

    // Check if event has attendees
    const attendanceCount = await getRow(
      'SELECT COUNT(*) as count FROM attendance WHERE event_id = ?',
      [id]
    );

    if (attendanceCount.count > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete event with existing attendees'
      });
    }

    // Delete related records
    await runQuery('DELETE FROM event_registrations WHERE event_id = ?', [id]);
    await runQuery('DELETE FROM waitlist WHERE event_id = ?', [id]);
    await runQuery('DELETE FROM qr_logs WHERE event_id = ?', [id]);
    await runQuery('DELETE FROM analytics WHERE event_id = ?', [id]);

    // Delete event
    await runQuery('DELETE FROM events WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Event deleted successfully'
    });

  } catch (error) {
    console.error('Event deletion error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete event'
    });
  }
});

// Register for event
router.post('/:id/register', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if event exists and is active
    const event = await getRow(
      'SELECT * FROM events WHERE id = ? AND status = "active"',
      [id]
    );

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or not active'
      });
    }

    // Check if already registered
    const existingRegistration = await getRow(
      'SELECT * FROM event_registrations WHERE event_id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (existingRegistration) {
      return res.status(400).json({
        success: false,
        message: 'Already registered for this event'
      });
    }

    // Check capacity
    if (event.max_attendees && event.current_attendees >= event.max_attendees) {
      // Add to waitlist
      const waitlistCount = await getRow(
        'SELECT COUNT(*) as count FROM waitlist WHERE event_id = ? AND status = "waiting"',
        [id]
      );

      const position = waitlistCount.count + 1;

      await runQuery(
        'INSERT INTO waitlist (event_id, user_id, position) VALUES (?, ?, ?)',
        [id, req.user.id, position]
      );

      res.json({
        success: true,
        message: 'Added to waitlist',
        data: {
          position: position,
          status: 'waitlist'
        }
      });
    } else {
      // Register normally
      await runQuery(
        'INSERT INTO event_registrations (event_id, user_id) VALUES (?, ?)',
        [id, req.user.id]
      );

      res.json({
        success: true,
        message: 'Successfully registered for event',
        data: {
          status: 'registered'
        }
      });
    }

  } catch (error) {
    console.error('Event registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to register for event'
    });
  }
});

// Cancel registration
router.delete('/:id/register', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Remove from registrations
    await runQuery(
      'DELETE FROM event_registrations WHERE event_id = ? AND user_id = ?',
      [id, req.user.id]
    );

    // Remove from waitlist
    await runQuery(
      'DELETE FROM waitlist WHERE event_id = ? AND user_id = ?',
      [id, req.user.id]
    );

    res.json({
      success: true,
      message: 'Registration cancelled successfully'
    });

  } catch (error) {
    console.error('Registration cancellation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to cancel registration'
    });
  }
});

// Get event attendees (organizer only)
router.get('/:id/attendees', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if event belongs to organizer
    const event = await getRow(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [id, req.user.id]
    );

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or access denied'
      });
    }

    const attendees = await getAll(
      `SELECT a.*, u.name, u.email, u.phone, u.profile_image
       FROM attendance a
       LEFT JOIN users u ON a.user_id = u.id
       WHERE a.event_id = ?
       ORDER BY a.check_in_time DESC`,
      [id]
    );

    const waitlist = await getAll(
      `SELECT w.*, u.name, u.email, u.phone
       FROM waitlist w
       LEFT JOIN users u ON w.user_id = u.id
       WHERE w.event_id = ? AND w.status = "waiting"
       ORDER BY w.position ASC`,
      [id]
    );

    res.json({
      success: true,
      data: {
        attendees: attendees,
        waitlist: waitlist,
        totalAttendees: attendees.length,
        totalWaitlist: waitlist.length
      }
    });

  } catch (error) {
    console.error('Attendees fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch attendees'
    });
  }
});

module.exports = router; 