const jwt = require('jsonwebtoken');
const { getRow, getAll } = require('../config/database');
const { JWT_SECRET } = require('../middleware/auth');

const socketHandler = (io) => {
  // Store connected users
  const connectedUsers = new Map();
  const eventRooms = new Map();

  // Authentication middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) {
        return next(new Error('Authentication error'));
      }

      const decoded = jwt.verify(token, JWT_SECRET);
      const user = await getRow('SELECT id, email, name, role FROM users WHERE id = ?', [decoded.userId]);
      
      if (!user) {
        return next(new Error('User not found'));
      }

      socket.user = user;
      next();
    } catch (error) {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.user.name} (${socket.user.id})`);

    // Store connected user
    connectedUsers.set(socket.user.id, {
      socketId: socket.id,
      user: socket.user,
      joinedAt: new Date()
    });

    // Join user to their role-specific room
    socket.join(`role_${socket.user.role}`);
    socket.join(`user_${socket.user.id}`);

    // Send welcome message
    socket.emit('welcome', {
      message: `Welcome ${socket.user.name}!`,
      user: socket.user
    });

    // Handle joining event room (for organizers)
    socket.on('join_event_room', async (eventId) => {
      try {
        if (socket.user.role !== 'organizer') {
          socket.emit('error', { message: 'Access denied' });
          return;
        }

        // Verify event ownership
        const event = await getRow(
          'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
          [eventId, socket.user.id]
        );

        if (!event) {
          socket.emit('error', { message: 'Event not found or access denied' });
          return;
        }

        socket.join(`event_${eventId}`);
        eventRooms.set(socket.id, eventId);

        // Send current event stats
        const stats = await getEventStats(eventId);
        socket.emit('event_stats', stats);

        console.log(`Organizer ${socket.user.name} joined event room ${eventId}`);
      } catch (error) {
        console.error('Join event room error:', error);
        socket.emit('error', { message: 'Failed to join event room' });
      }
    });

    // Handle leaving event room
    socket.on('leave_event_room', () => {
      const eventId = eventRooms.get(socket.id);
      if (eventId) {
        socket.leave(`event_${eventId}`);
        eventRooms.delete(socket.id);
        console.log(`User ${socket.user.name} left event room ${eventId}`);
      }
    });

    // Handle check-in notification (for attendees)
    socket.on('check_in_attempt', async (data) => {
      try {
        const { eventId, qrCode, latitude, longitude } = data;

        // Validate check-in (this would typically be done via API)
        // For now, we'll just notify the event room
        socket.to(`event_${eventId}`).emit('check_in_attempt', {
          userId: socket.user.id,
          userName: socket.user.name,
          timestamp: new Date(),
          location: { latitude, longitude }
        });

      } catch (error) {
        console.error('Check-in attempt error:', error);
        socket.emit('error', { message: 'Check-in failed' });
      }
    });

    // Handle manual check-in (for organizers)
    socket.on('manual_check_in', async (data) => {
      try {
        const { eventId, userId, attendeeName } = data;

        if (socket.user.role !== 'organizer') {
          socket.emit('error', { message: 'Access denied' });
          return;
        }

        // Verify event ownership
        const event = await getRow(
          'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
          [eventId, socket.user.id]
        );

        if (!event) {
          socket.emit('error', { message: 'Event not found or access denied' });
          return;
        }

        // Notify all users in event room
        io.to(`event_${eventId}`).emit('manual_check_in', {
          userId: userId,
          userName: attendeeName,
          organizerName: socket.user.name,
          timestamp: new Date()
        });

        // Update stats
        const stats = await getEventStats(eventId);
        io.to(`event_${eventId}`).emit('event_stats', stats);

      } catch (error) {
        console.error('Manual check-in error:', error);
        socket.emit('error', { message: 'Manual check-in failed' });
      }
    });

    // Handle real-time chat (for event participants)
    socket.on('send_message', async (data) => {
      try {
        const { eventId, message } = data;

        // Verify user is checked in to event
        const attendance = await getRow(
          'SELECT * FROM attendance WHERE event_id = ? AND user_id = ?',
          [eventId, socket.user.id]
        );

        if (!attendance) {
          socket.emit('error', { message: 'You must be checked in to send messages' });
          return;
        }

        const messageData = {
          userId: socket.user.id,
          userName: socket.user.name,
          message: message,
          timestamp: new Date()
        };

        // Broadcast to event room
        io.to(`event_${eventId}`).emit('new_message', messageData);

      } catch (error) {
        console.error('Send message error:', error);
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // Handle attendance status updates
    socket.on('update_attendance_status', async (data) => {
      try {
        const { eventId, userId, status } = data;

        if (socket.user.role !== 'organizer') {
          socket.emit('error', { message: 'Access denied' });
          return;
        }

        // Verify event ownership
        const event = await getRow(
          'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
          [eventId, socket.user.id]
        );

        if (!event) {
          socket.emit('error', { message: 'Event not found or access denied' });
          return;
        }

        // Notify event room
        io.to(`event_${eventId}`).emit('attendance_status_update', {
          userId: userId,
          status: status,
          updatedBy: socket.user.name,
          timestamp: new Date()
        });

        // Update stats
        const stats = await getEventStats(eventId);
        io.to(`event_${eventId}`).emit('event_stats', stats);

      } catch (error) {
        console.error('Update attendance status error:', error);
        socket.emit('error', { message: 'Failed to update attendance status' });
      }
    });

    // Handle waitlist updates
    socket.on('promote_from_waitlist', async (data) => {
      try {
        const { eventId, userId } = data;

        if (socket.user.role !== 'organizer') {
          socket.emit('error', { message: 'Access denied' });
          return;
        }

        // Verify event ownership
        const event = await getRow(
          'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
          [eventId, socket.user.id]
        );

        if (!event) {
          socket.emit('error', { message: 'Event not found or access denied' });
          return;
        }

        // Notify event room
        io.to(`event_${eventId}`).emit('waitlist_promotion', {
          userId: userId,
          promotedBy: socket.user.name,
          timestamp: new Date()
        });

        // Notify specific user
        io.to(`user_${userId}`).emit('promoted_from_waitlist', {
          eventId: eventId,
          eventTitle: event.title,
          timestamp: new Date()
        });

      } catch (error) {
        console.error('Promote from waitlist error:', error);
        socket.emit('error', { message: 'Failed to promote from waitlist' });
      }
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.user.name} (${socket.user.id})`);
      
      // Remove from connected users
      connectedUsers.delete(socket.user.id);
      
      // Leave event room
      const eventId = eventRooms.get(socket.id);
      if (eventId) {
        eventRooms.delete(socket.id);
      }
    });
  });

  // Helper function to get event statistics
  const getEventStats = async (eventId) => {
    try {
      const event = await getRow('SELECT * FROM events WHERE id = ?', [eventId]);
      const attendanceCount = await getRow(
        'SELECT COUNT(*) as count FROM attendance WHERE event_id = ?',
        [eventId]
      );
      const waitlistCount = await getRow(
        'SELECT COUNT(*) as count FROM waitlist WHERE event_id = ? AND status = "waiting"',
        [eventId]
      );

      return {
        eventId: eventId,
        totalAttendees: attendanceCount.count,
        waitlistCount: waitlistCount.count,
        maxAttendees: event.max_attendees,
        capacity: event.max_attendees ? Math.round((attendanceCount.count / event.max_attendees) * 100) : 0,
        timestamp: new Date()
      };
    } catch (error) {
      console.error('Get event stats error:', error);
      return null;
    }
  };

  // Broadcast functions for external use
  const broadcastCheckIn = (eventId, checkInData) => {
    io.to(`event_${eventId}`).emit('new_check_in', {
      ...checkInData,
      timestamp: new Date()
    });
  };

  const broadcastEventUpdate = (eventId, updateData) => {
    io.to(`event_${eventId}`).emit('event_updated', {
      ...updateData,
      timestamp: new Date()
    });
  };

  const broadcastNotification = (userId, notification) => {
    io.to(`user_${userId}`).emit('notification', {
      ...notification,
      timestamp: new Date()
    });
  };

  const broadcastToOrganizers = (eventName, data) => {
    io.to('role_organizer').emit(eventName, {
      ...data,
      timestamp: new Date()
    });
  };

  // Export broadcast functions
  io.broadcastCheckIn = broadcastCheckIn;
  io.broadcastEventUpdate = broadcastEventUpdate;
  io.broadcastNotification = broadcastNotification;
  io.broadcastToOrganizers = broadcastToOrganizers;
  io.getConnectedUsers = () => connectedUsers;
  io.getEventRooms = () => eventRooms;

  return io;
};

module.exports = socketHandler; 