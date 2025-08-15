import React, { createContext, useContext, useEffect, useState } from 'react';
import io from 'socket.io-client';
import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';

const SocketContext = createContext();

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

export const SocketProvider = ({ children }) => {
  const { user, token } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [currentEventRoom, setCurrentEventRoom] = useState(null);

  useEffect(() => {
    if (user && token) {
      // Create socket connection
      const newSocket = io(process.env.REACT_APP_API_URL || 'http://localhost:5500', {
        auth: {
          token: token
        }
      });

      // Connection events
      newSocket.on('connect', () => {
        console.log('Socket connected');
        setConnected(true);
      });

      newSocket.on('disconnect', () => {
        console.log('Socket disconnected');
        setConnected(false);
      });

      newSocket.on('connect_error', (error) => {
        console.error('Socket connection error:', error);
        setConnected(false);
      });

      // Welcome message
      newSocket.on('welcome', (data) => {
        console.log('Welcome message:', data.message);
      });

      // Event-specific notifications
      newSocket.on('new_check_in', (data) => {
        toast.success(`${data.userName} checked in!`, {
          icon: '✅'
        });
      });

      newSocket.on('manual_check_in', (data) => {
        toast.success(`${data.userName} manually checked in by ${data.organizerName}`, {
          icon: '👤'
        });
      });

      newSocket.on('check_in_attempt', (data) => {
        toast.info(`${data.userName} is attempting to check in`, {
          icon: '📱'
        });
      });

      newSocket.on('attendance_status_update', (data) => {
        toast.info(`Attendance status updated for ${data.userName}`, {
          icon: '📊'
        });
      });

      newSocket.on('waitlist_promotion', (data) => {
        toast.success(`${data.userName} promoted from waitlist by ${data.promotedBy}`, {
          icon: '🎉'
        });
      });

      newSocket.on('promoted_from_waitlist', (data) => {
        toast.success(`You've been promoted from waitlist for ${data.eventTitle}!`, {
          icon: '🎉'
        });
      });

      newSocket.on('new_message', (data) => {
        toast.info(`New message from ${data.userName}: ${data.message}`, {
          icon: '💬'
        });
      });

      newSocket.on('event_stats', (data) => {
        // Handle real-time event statistics updates
        console.log('Event stats updated:', data);
      });

      newSocket.on('event_updated', (data) => {
        toast.info('Event has been updated', {
          icon: '📝'
        });
      });

      newSocket.on('notification', (data) => {
        toast(data.message, {
          icon: data.type === 'success' ? '✅' : data.type === 'error' ? '❌' : 'ℹ️'
        });
      });

      // Error handling
      newSocket.on('error', (data) => {
        toast.error(data.message);
      });

      setSocket(newSocket);

      // Cleanup on unmount
      return () => {
        newSocket.close();
      };
    }
  }, [user, token]);

  const joinEventRoom = (eventId) => {
    if (socket && connected) {
      socket.emit('join_event_room', eventId);
      setCurrentEventRoom(eventId);
    }
  };

  const leaveEventRoom = () => {
    if (socket && connected && currentEventRoom) {
      socket.emit('leave_event_room');
      setCurrentEventRoom(null);
    }
  };

  const sendCheckInAttempt = (eventId, qrCode, latitude, longitude) => {
    if (socket && connected) {
      socket.emit('check_in_attempt', {
        eventId,
        qrCode,
        latitude,
        longitude
      });
    }
  };

  const sendManualCheckIn = (eventId, userId, attendeeName) => {
    if (socket && connected) {
      socket.emit('manual_check_in', {
        eventId,
        userId,
        attendeeName
      });
    }
  };

  const sendMessage = (eventId, message) => {
    if (socket && connected) {
      socket.emit('send_message', {
        eventId,
        message
      });
    }
  };

  const updateAttendanceStatus = (eventId, userId, status) => {
    if (socket && connected) {
      socket.emit('update_attendance_status', {
        eventId,
        userId,
        status
      });
    }
  };

  const promoteFromWaitlist = (eventId, userId) => {
    if (socket && connected) {
      socket.emit('promote_from_waitlist', {
        eventId,
        userId
      });
    }
  };

  const value = {
    socket,
    connected,
    currentEventRoom,
    joinEventRoom,
    leaveEventRoom,
    sendCheckInAttempt,
    sendManualCheckIn,
    sendMessage,
    updateAttendanceStatus,
    promoteFromWaitlist
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
}; 