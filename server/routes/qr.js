const express = require('express');
const QRCode = require('qrcode');
const { v4: uuidv4 } = require('uuid');
const moment = require('moment');
const { runQuery, getRow, getAll } = require('../config/database');
const { authenticateToken, requireOrganizer } = require('../middleware/auth');

const router = express.Router();

// Generate QR code for an event
router.post('/generate/:eventId', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { eventId } = req.params;
    const { expiresIn = 24 } = req.body; // Default 24 hours

    // Check if event exists and belongs to organizer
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

    // Generate unique QR code data
    const qrData = {
      eventId: eventId,
      code: uuidv4(),
      timestamp: Date.now(),
      organizerId: req.user.id
    };

    // Create QR code image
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

    // Calculate expiration time
    const expiresAt = moment().add(expiresIn, 'hours').format('YYYY-MM-DD HH:mm:ss');

    // Store QR code in database
    await runQuery(
      'INSERT INTO qr_logs (event_id, qr_code, generated_at, expires_at, max_uses) VALUES (?, ?, ?, ?, ?)',
      [eventId, qrData.code, moment().format('YYYY-MM-DD HH:mm:ss'), expiresAt, 1000]
    );

    // Update event with current QR code
    await runQuery(
      'UPDATE events SET qr_code = ?, qr_expires_at = ? WHERE id = ?',
      [qrData.code, expiresAt, eventId]
    );

    res.json({
      success: true,
      message: 'QR code generated successfully',
      data: {
        qrCode: qrCodeImage,
        qrData: qrData.code,
        expiresAt: expiresAt,
        event: {
          id: event.id,
          title: event.title,
          venue: event.venue
        }
      }
    });

  } catch (error) {
    console.error('QR generation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate QR code'
    });
  }
});

// Validate QR code for check-in
router.post('/validate', authenticateToken, async (req, res) => {
  try {
    const { qrCode, eventId, latitude, longitude, photo } = req.body;

    if (!qrCode || !eventId) {
      return res.status(400).json({
        success: false,
        message: 'QR code and event ID are required'
      });
    }

    // Get event and QR code info
    const event = await getRow(
      'SELECT e.*, ql.expires_at, ql.used_count, ql.max_uses FROM events e LEFT JOIN qr_logs ql ON e.qr_code = ql.qr_code WHERE e.id = ?',
      [eventId]
    );

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    // Check if QR code matches
    if (event.qr_code !== qrCode) {
      return res.status(400).json({
        success: false,
        message: 'Invalid QR code for this event'
      });
    }

    // Check if QR code is expired
    if (moment().isAfter(event.expires_at)) {
      return res.status(400).json({
        success: false,
        message: 'QR code has expired'
      });
    }

    // Check if QR code usage limit exceeded
    if (event.used_count >= event.max_uses) {
      return res.status(400).json({
        success: false,
        message: 'QR code usage limit exceeded'
      });
    }

    // Check if user is already checked in
    const existingAttendance = await getRow(
      'SELECT * FROM attendance WHERE event_id = ? AND user_id = ?',
      [eventId, req.user.id]
    );

    if (existingAttendance) {
      return res.status(400).json({
        success: false,
        message: 'Already checked in to this event'
      });
    }

    // Check event capacity
    if (event.max_attendees && event.current_attendees >= event.max_attendees) {
      // Check if user is on waitlist
      const waitlistEntry = await getRow(
        'SELECT * FROM waitlist WHERE event_id = ? AND user_id = ? AND status = "waiting"',
        [eventId, req.user.id]
      );

      if (!waitlistEntry) {
        return res.status(400).json({
          success: false,
          message: 'Event is at full capacity'
        });
      }
    }

    // Validate geolocation if provided
    let locationValid = true;
    if (latitude && longitude && event.latitude && event.longitude) {
      const distance = calculateDistance(
        latitude, longitude,
        event.latitude, event.longitude
      );
      locationValid = distance <= 0.5; // Within 500 meters
    }

    // Process check-in
    const checkInData = {
      eventId: eventId,
      userId: req.user.id,
      checkInTime: moment().format('YYYY-MM-DD HH:mm:ss'),
      location: event.venue,
      latitude: latitude || null,
      longitude: longitude || null,
      photo: photo || null,
      faceVerified: false, // Will be updated by facial recognition
      status: 'checked_in'
    };

    // Insert attendance record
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

    // Update QR code usage count
    await runQuery(
      'UPDATE qr_logs SET used_count = used_count + 1 WHERE qr_code = ?',
      [qrCode]
    );

    // Remove from waitlist if was waiting
    await runQuery(
      'UPDATE waitlist SET status = "promoted" WHERE event_id = ? AND user_id = ? AND status = "waiting"',
      [eventId, req.user.id]
    );

    res.json({
      success: true,
      message: 'Check-in successful',
      data: {
        checkIn: checkInData,
        event: {
          id: event.id,
          title: event.title,
          venue: event.venue
        },
        locationValid: locationValid
      }
    });

  } catch (error) {
    console.error('QR validation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to validate QR code'
    });
  }
});

// Get QR code status for an event
router.get('/status/:eventId', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { eventId } = req.params;

    const event = await getRow(
      'SELECT e.*, ql.expires_at, ql.used_count, ql.max_uses FROM events e LEFT JOIN qr_logs ql ON e.qr_code = ql.qr_code WHERE e.id = ? AND e.organizer_id = ?',
      [eventId, req.user.id]
    );

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or access denied'
      });
    }

    const qrStatus = {
      hasQrCode: !!event.qr_code,
      isExpired: event.expires_at ? moment().isAfter(event.expires_at) : false,
      expiresAt: event.expires_at,
      usedCount: event.used_count || 0,
      maxUses: event.max_uses || 1000,
      remainingUses: (event.max_uses || 1000) - (event.used_count || 0)
    };

    res.json({
      success: true,
      data: qrStatus
    });

  } catch (error) {
    console.error('QR status error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get QR status'
    });
  }
});

// Rotate QR code (generate new one)
router.post('/rotate/:eventId', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { eventId } = req.params;
    const { expiresIn = 24 } = req.body;

    // Check if event exists and belongs to organizer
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

    // Invalidate current QR code
    if (event.qr_code) {
      await runQuery(
        'UPDATE qr_logs SET expires_at = ? WHERE qr_code = ?',
        [moment().format('YYYY-MM-DD HH:mm:ss'), event.qr_code]
      );
    }

    // Generate new QR code
    const qrData = {
      eventId: eventId,
      code: uuidv4(),
      timestamp: Date.now(),
      organizerId: req.user.id
    };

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

    const expiresAt = moment().add(expiresIn, 'hours').format('YYYY-MM-DD HH:mm:ss');

    // Store new QR code
    await runQuery(
      'INSERT INTO qr_logs (event_id, qr_code, generated_at, expires_at, max_uses) VALUES (?, ?, ?, ?, ?)',
      [eventId, qrData.code, moment().format('YYYY-MM-DD HH:mm:ss'), expiresAt, 1000]
    );

    // Update event
    await runQuery(
      'UPDATE events SET qr_code = ?, qr_expires_at = ? WHERE id = ?',
      [qrData.code, expiresAt, eventId]
    );

    res.json({
      success: true,
      message: 'QR code rotated successfully',
      data: {
        qrCode: qrCodeImage,
        qrData: qrData.code,
        expiresAt: expiresAt
      }
    });

  } catch (error) {
    console.error('QR rotation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to rotate QR code'
    });
  }
});

// Get QR code history for an event
router.get('/history/:eventId', authenticateToken, requireOrganizer, async (req, res) => {
  try {
    const { eventId } = req.params;

    const qrHistory = await getAll(
      'SELECT * FROM qr_logs WHERE event_id = ? ORDER BY generated_at DESC',
      [eventId]
    );

    res.json({
      success: true,
      data: qrHistory
    });

  } catch (error) {
    console.error('QR history error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get QR history'
    });
  }
});

// Get QR code image for an event
router.get('/image/:eventId', authenticateToken, async (req, res) => {
  try {
    const { eventId } = req.params;
    // Get event by ID
    const event = await getRow('SELECT qr_code, qr_expires_at FROM events WHERE id = ?', [eventId]);
    if (!event || !event.qr_code) {
      return res.status(404).json({ success: false, message: 'No QR code found for this event' });
    }
    // Check if QR code is expired
    if (event.qr_expires_at && moment().isAfter(event.qr_expires_at)) {
      return res.status(400).json({ success: false, message: 'QR code expired' });
    }
    // Generate QR image from code
    const qrData = JSON.stringify({ eventId, code: event.qr_code });
    const qrCodeImage = await QRCode.toDataURL(qrData, {
      errorCorrectionLevel: 'H',
      type: 'image/png',
      quality: 0.92,
      margin: 1,
      color: { dark: '#000000', light: '#FFFFFF' }
    });
    res.json({ success: true, data: { qrCode: qrCodeImage } });
  } catch (error) {
    console.error('QR image fetch error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch QR code image' });
  }
});

// Helper function to calculate distance between two points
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