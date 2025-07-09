const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

// Create database file
const dbPath = path.join(__dirname, '../data/qr_attendee.db');
const db = new sqlite3.Database(dbPath);

// Initialize database tables
const initDatabase = () => {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // Users table
      db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT CHECK(role IN ('organizer', 'attendee')) DEFAULT 'attendee',
        profile_image TEXT,
        phone TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // Events table
      db.run(`CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT,
        organizer_id INTEGER NOT NULL,
        venue TEXT,
        latitude REAL,
        longitude REAL,
        start_date DATETIME NOT NULL,
        end_date DATETIME NOT NULL,
        max_attendees INTEGER,
        current_attendees INTEGER DEFAULT 0,
        qr_code TEXT,
        qr_expires_at DATETIME,
        requirements TEXT,
        duration TEXT,
        status TEXT CHECK(status IN ('draft', 'active', 'completed', 'cancelled')) DEFAULT 'draft',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (organizer_id) REFERENCES users (id)
      )`);

      // Attendance table
      db.run(`CREATE TABLE IF NOT EXISTS attendance (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        check_in_time DATETIME DEFAULT CURRENT_TIMESTAMP,
        check_out_time DATETIME,
        check_in_location TEXT,
        check_in_latitude REAL,
        check_in_longitude REAL,
        check_in_photo TEXT,
        face_verified BOOLEAN DEFAULT 0,
        status TEXT CHECK(status IN ('checked_in', 'checked_out', 'no_show')) DEFAULT 'checked_in',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (event_id) REFERENCES events (id),
        FOREIGN KEY (user_id) REFERENCES users (id),
        UNIQUE(event_id, user_id)
      )`);

      // Waitlist table
      db.run(`CREATE TABLE IF NOT EXISTS waitlist (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        position INTEGER NOT NULL,
        joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        status TEXT CHECK(status IN ('waiting', 'promoted', 'cancelled')) DEFAULT 'waiting',
        FOREIGN KEY (event_id) REFERENCES events (id),
        FOREIGN KEY (user_id) REFERENCES users (id),
        UNIQUE(event_id, user_id)
      )`);

      // Event registrations table
      db.run(`CREATE TABLE IF NOT EXISTS event_registrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        registration_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        status TEXT CHECK(status IN ('registered', 'confirmed', 'cancelled')) DEFAULT 'registered',
        FOREIGN KEY (event_id) REFERENCES events (id),
        FOREIGN KEY (user_id) REFERENCES users (id),
        UNIQUE(event_id, user_id)
      )`);

      // QR code logs table
      db.run(`CREATE TABLE IF NOT EXISTS qr_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER NOT NULL,
        qr_code TEXT NOT NULL,
        generated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL,
        used_count INTEGER DEFAULT 0,
        max_uses INTEGER DEFAULT 1,
        FOREIGN KEY (event_id) REFERENCES events (id)
      )`);

      // Analytics table
      db.run(`CREATE TABLE IF NOT EXISTS analytics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER NOT NULL,
        metric_name TEXT NOT NULL,
        metric_value TEXT NOT NULL,
        recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (event_id) REFERENCES events (id)
      )`);

      // Create indexes for better performance
      db.run(`CREATE INDEX IF NOT EXISTS idx_events_organizer ON events(organizer_id)`);
      db.run(`CREATE INDEX IF NOT EXISTS idx_events_status ON events(status)`);
      db.run(`CREATE INDEX IF NOT EXISTS idx_attendance_event ON attendance(event_id)`);
      db.run(`CREATE INDEX IF NOT EXISTS idx_attendance_user ON attendance(user_id)`);
      db.run(`CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`);
      db.run(`CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)`);

      // Create default admin user
      const defaultPassword = bcrypt.hashSync('admin123', 10);
      db.run(`INSERT OR IGNORE INTO users (email, password, name, role) VALUES (?, ?, ?, ?)`, 
        ['admin@qrattendee.com', defaultPassword, 'System Administrator', 'organizer']);

      // Add missing columns if they don't exist (migration)
      db.get("PRAGMA table_info(events)", (err, rows) => {
        if (err) {
          console.error('Error checking table schema:', err);
          return;
        }
        
        db.all("PRAGMA table_info(events)", (err, columns) => {
          if (err) {
            console.error('Error getting table info:', err);
            return;
          }
          
          const columnNames = columns.map(col => col.name);
          
          // Add requirements column if it doesn't exist
          if (!columnNames.includes('requirements')) {
            db.run(`ALTER TABLE events ADD COLUMN requirements TEXT`, (err) => {
              if (err) console.error('Error adding requirements column:', err);
              else console.log('✅ Added requirements column to events table');
            });
          }
          
          // Add duration column if it doesn't exist
          if (!columnNames.includes('duration')) {
            db.run(`ALTER TABLE events ADD COLUMN duration TEXT`, (err) => {
              if (err) console.error('Error adding duration column:', err);
              else console.log('✅ Added duration column to events table');
            });
          }
        });
      });
      
      // Remove all code related to google_calendar_tokens column in users table

      console.log('✅ Database initialized successfully');
      resolve();
    });
  });
};

// Helper function to run queries with promises
const runQuery = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) {
        reject(err);
      } else {
        resolve({ id: this.lastID, changes: this.changes });
      }
    });
  });
};

// Helper function to get single row
const getRow = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
};

// Helper function to get multiple rows
const getAll = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
};

// Initialize database
initDatabase().catch(console.error);

module.exports = {
  db,
  runQuery,
  getRow,
  getAll,
  initDatabase
}; 