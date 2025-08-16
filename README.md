# QR Attendee - Advanced Event Check-in System

A comprehensive QR code-based event check-in system built with Node.js backend and React frontend, featuring real-time attendance tracking, analytics, and role-based access control.

## 🚀 Features

### Core Features
- **QR Code Generation & Scanning**: Dynamic QR codes with expiration and rotation
- **Real-time Check-in**: Live attendance tracking with Socket.io
- **Role-based Access**: Organizer and Attendee roles with different permissions
- **Event Management**: Create, edit, delete, and manage events
- **Attendance Reports**: Detailed reports with export options (PDF, CSV, Excel)
- **Live Analytics**: Real-time graphs and attendance statistics
- **Heat Maps**: Visual attendance patterns and venue utilization

### Smart Features
- **Facial Recognition**: AI-powered attendee identification
- **Geolocation Validation**: Location-based check-in verification
- **Auto Checkout**: Automatic attendance tracking with time limits
- **Duplicate Prevention**: Smart duplicate check-in detection
- **Waitlist Management**: Automated waitlist promotion system

### Advanced Features
- **Google Calendar Integration**: Sync events with Google Calendar
- **JWT Authentication**: Secure token-based authentication
- **QR Code Expiration**: Time-based QR code security
- **Real-time Notifications**: Live updates and alerts
- **Mobile Responsive**: Optimized for all device sizes

## 🛠️ Tech Stack

### Backend
- **Node.js** - Runtime environment
- **Express.js** - Web framework
- **SQLite** - Database
- **Socket.io** - Real-time communication
- **JWT** - Authentication
- **Multer** - File uploads
- **QRCode** - QR code generation
- **Chart.js** - Data visualization

### Frontend
- **React.js** - UI framework
- **React Router** - Navigation
- **Axios** - HTTP client
- **Socket.io-client** - Real-time features
- **React Hot Toast** - Notifications
- **React Icons** - Icon library
- **Chart.js** - Charts and graphs

## 📋 Prerequisites

- Node.js (v14 or higher)
- npm or yarn
- Git

## 🚀 Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd qr-attendee
   ```

2. **Install dependencies**
   ```bash
   # Install root dependencies
   npm install
   
   # Install server dependencies
   cd server
   npm install
   
   # Install client dependencies
   cd ../client
   npm install
   ```

3. **Environment Setup**
   ```bash
   # Copy environment example
   cd ../server
   cp env.example .env
   
   # Edit .env file with your configuration
   nano .env
   ```

4. **Database Setup**
   ```bash
   # The database will be created automatically on first run
   # No additional setup required for SQLite
   ```

5. **Start the application**
   ```bash
   # Start both server and client (from root directory)
   npm run dev
   
   # Or start separately:
   # Terminal 1 - Start server
   cd server
   npm start
   
   # Terminal 2 - Start client
   cd client
   npm start
   ```

## ⚙️ Configuration

### Environment Variables

Create a `.env` file in the `server` directory:

```env
# Server Configuration
PORT=5000
NODE_ENV=development

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRES_IN=7d

# Database Configuration
DB_PATH=./database/qr_attendee.db

# Google Calendar API
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_REDIRECT_URI=http://localhost:5000/api/calendar/callback

# File Upload Configuration
UPLOAD_PATH=./uploads
MAX_FILE_SIZE=5242880

# Rate Limiting
RATE_LIMIT_WINDOW=15
RATE_LIMIT_MAX=100

# QR Code Configuration
QR_EXPIRY_MINUTES=30
QR_ROTATION_INTERVAL=5

# Geolocation Configuration
GEO_VALIDATION_RADIUS=100
```

### Google Calendar Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Enable Google Calendar API
4. Create OAuth 2.0 credentials
5. Add authorized redirect URIs
6. Update your `.env` file with the credentials

## 📱 Usage

### For Organizers

1. **Create Events**
   - Navigate to Events → Create Event
   - Fill in event details (title, date, time, location, capacity)
   - Set up QR code settings and geolocation requirements

2. **Manage QR Codes**
   - Generate QR codes for events
   - Set expiration times and rotation intervals
   - Monitor QR code usage and security

3. **Track Attendance**
   - View real-time attendance data
   - Manage manual check-ins
   - Handle waitlist promotions

4. **Analytics & Reports**
   - View attendance statistics and trends
   - Export reports in multiple formats
   - Analyze venue utilization with heat maps

### For Attendees

1. **Browse Events**
   - View available events
   - Register for events
   - Join waitlists if events are full

2. **Check-in**
   - Scan QR codes at event venues
   - Use facial recognition for quick check-in
   - Receive confirmation notifications

3. **View History**
   - Track attendance history
   - View upcoming events
   - Access event details and updates

## 🔧 API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/auth/verify` - Verify JWT token
- `PUT /api/auth/profile` - Update profile
- `PUT /api/auth/change-password` - Change password

### Events
- `GET /api/events` - List events
- `POST /api/events` - Create event
- `GET /api/events/:id` - Get event details
- `PUT /api/events/:id` - Update event
- `DELETE /api/events/:id` - Delete event

### QR Codes
- `POST /api/qr/generate` - Generate QR code
- `POST /api/qr/validate` - Validate QR code
- `POST /api/qr/rotate` - Rotate QR code
- `GET /api/qr/history` - QR code history

### Attendance
- `POST /api/attendance/check-in` - Check in attendee
- `POST /api/attendance/check-out` - Check out attendee
- `GET /api/attendance/reports` - Attendance reports
- `GET /api/attendance/stats` - Attendance statistics

### Analytics
- `GET /api/analytics/dashboard` - Dashboard analytics
- `GET /api/analytics/events/:id` - Event-specific analytics
- `GET /api/analytics/heatmap` - Attendance heatmap
- `GET /api/analytics/trends` - Attendance trends

## 🗄️ Database Schema

The system uses SQLite with the following main tables:

- **users** - User accounts and profiles
- **events** - Event information
- **attendance** - Attendance records
- **qr_logs** - QR code usage logs
- **waitlist** - Waitlist management
- **event_registrations** - Event registrations
- **analytics** - Analytics data

## 🔒 Security Features

- JWT token authentication
- Role-based access control
- QR code expiration and rotation
- Rate limiting
- Input validation and sanitization
- Geolocation validation
- Duplicate check-in prevention

## 📊 Real-time Features

- Live attendance updates
- Real-time notifications
- Live chat during events
- Instant QR code validation
- Real-time analytics updates

## 🎨 UI/UX Features

- Modern, responsive design
- Dark/light theme support
- Mobile-first approach
- Intuitive navigation
- Real-time feedback
- Loading states and animations

## 🚀 Deployment

### Production Build

```bash
# Build the client
cd client
npm run build

# Start production server
cd ../server
NODE_ENV=production npm start
```

### Docker Deployment

```bash
# Build and run with Docker
docker-compose up --build
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

For support and questions:
- Create an issue in the repository
- Contact the development team
- Check the documentation

## 🔮 Future Enhancements

- Multi-language support
- Advanced analytics with machine learning
- Integration with more calendar platforms
- Mobile app development
- Advanced facial recognition features
- Blockchain-based attendance verification

---

**Built with ❤️ for efficient event management** # qr-attendence
