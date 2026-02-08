# Collaborative Document Editor

A real-time collaborative document editor built with React and Node.js, featuring Google Docs-style simultaneous editing capabilities. Multiple users can edit documents together in real-time with conflict-free synchronization using CRDT (Conflict-free Replicated Data Types) technology.

## 🚀 Features

### Core Functionality
- **Real-time Collaborative Editing**: Multiple users can edit the same document simultaneously with automatic conflict resolution
- **User Authentication**: Secure JWT-based authentication system with user registration and login
- **Document Management**: Create, view, and manage your documents from a centralized dashboard
- **Presence Indicators**: See who else is currently viewing or editing the document
- **Cursor Sharing**: View other users' cursor positions in real-time with color-coded indicators
- **Role-Based Access Control**: Share documents with specific users as either editors or viewers
- **Auto-save**: Documents are automatically saved to the database periodically

### Technical Highlights
- **CRDT-based Synchronization**: Uses Yjs library for conflict-free real-time collaboration
- **WebSocket Communication**: Real-time updates via Socket.IO and Yjs WebSocket provider
- **MongoDB Integration**: Persistent storage with MongoDB Atlas
- **Responsive UI**: Clean and intuitive user interface built with React

## 📋 Prerequisites

Before you begin, ensure you have the following installed:
- **Node.js** (v16 or higher)
- **npm** or **yarn**
- **MongoDB Atlas account** (free tier works fine) or local MongoDB instance

## 🛠️ Installation

### 1. Clone the Repository

```bash
git clone <repository-url>
cd project-2
```

### 2. Backend Setup

Navigate to the backend directory and install dependencies:

```bash
cd backend
npm install
```

Create a `.env` file in the `backend` directory with the following variables:

```env
# MongoDB Connection
MONGODB_URI=mongodb+srv://Cluster87687:aG9NS3lrU21R@cluster87687.sidu9rg.mongodb.net/your-database-name

# JWT Secret (use a strong random string)
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production

# Server Configuration
PORT=5001
NODE_ENV=development

# Client URL (for CORS)
CLIENT_URL=http://localhost:5173
```

**Note**: Replace the MongoDB URI with your own connection string. You can find your credentials in `database_details.md` (if provided) or create a new MongoDB Atlas cluster.

### 3. Frontend Setup

Navigate to the frontend directory and install dependencies:

```bash
cd ../frontend
npm install
```

Create a `.env` file in the `frontend` directory:

```env
VITE_API_URL=http://localhost:5001
```

## 🚀 Running the Application

### Development Mode

1. **Start the Backend Server**:
   ```bash
   cd backend
   npm run dev
   ```
   The backend server will run on `http://localhost:5001`

2. **Start the Frontend Development Server**:
   ```bash
   cd frontend
   npm run dev
   ```
   The frontend will run on `http://localhost:5173`

3. **Open your browser** and navigate to `http://localhost:5173`

### Production Build

1. **Build the Frontend**:
   ```bash
   cd frontend
   npm run build
   ```

2. **Start the Backend** (configured for production):
   ```bash
   cd backend
   npm start
   ```

## 📁 Project Structure

```
project-2/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   └── database.js          # MongoDB connection setup
│   │   ├── controllers/             # Request handlers (if any)
│   │   ├── middleware/
│   │   │   └── auth.js              # JWT authentication middleware
│   │   ├── models/
│   │   │   ├── Document.js          # Document schema
│   │   │   └── User.js              # User schema
│   │   ├── routes/
│   │   │   ├── auth.js              # Authentication routes
│   │   │   └── documents.js         # Document CRUD routes
│   │   ├── utils/                   # Utility functions
│   │   ├── server.js                # Express server setup
│   │   └── yjs-server.js            # Yjs WebSocket server setup
│   ├── package.json
│   └── .env                         # Environment variables
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ErrorBoundary.jsx    # React error boundary
│   │   │   ├── ErrorMessage.jsx     # Error display component
│   │   │   └── Loading.jsx          # Loading indicator
│   │   ├── context/                 # React context providers
│   │   ├── pages/
│   │   │   ├── Home.jsx             # Documents dashboard
│   │   │   ├── Login.jsx            # Login page
│   │   │   ├── Register.jsx         # Registration page
│   │   │   └── Editor.jsx           # Document editor with real-time collaboration
│   │   ├── services/
│   │   │   ├── api.js               # REST API service
│   │   │   └── websocket.js         # WebSocket connection service
│   │   ├── utils/
│   │   │   └── api.js               # API utility functions
│   │   ├── App.jsx                  # Main app component with routing
│   │   └── main.jsx                 # React entry point
│   ├── package.json
│   └── .env                         # Environment variables
│
├── database_details.md              # MongoDB connection details (keep secure!)
├── PLAN.md                          # Project implementation plan
└── README.md                        # This file
```

## 🔐 Authentication

The application uses JWT (JSON Web Tokens) for authentication:

1. **Register**: Create a new account with username, email, and password
2. **Login**: Authenticate with email and password to receive a JWT token
3. **Protected Routes**: All document operations require a valid JWT token
4. **Token Storage**: Tokens are stored in `localStorage` on the frontend

## 📝 Usage Guide

### Creating a Document

1. Log in to your account
2. Click the **"+ New Document"** button on the dashboard
3. Enter a title for your document
4. Click **"Create"** to open the document in the editor

### Editing Documents

1. Click on any document from your dashboard to open it
2. Start typing - changes are automatically synchronized with other users
3. See who else is editing in the **Active Users** section
4. View other users' cursor positions in real-time

### Sharing Documents

1. Open a document you own
2. Click the **"Share"** button
3. Enter the email address of the user you want to share with
4. Select their role:
   - **Editor**: Can edit the document
   - **Viewer**: Can only view (read-only)
5. Click **"Share Document"**

### Viewing Shared Documents

- Documents shared with you will appear on your dashboard
- Your role (Owner/Editor/Viewer) is displayed on each document
- Viewers will see the document in read-only mode

## 🛡️ Security Features

- **Password Hashing**: Passwords are hashed using bcrypt before storage
- **JWT Authentication**: Secure token-based authentication
- **CORS Configuration**: Cross-origin requests are properly configured
- **Input Validation**: User inputs are validated on both frontend and backend
- **Role-Based Permissions**: Access control based on user roles

## 🔧 Technology Stack

### Backend
- **Node.js** - Runtime environment
- **Express** - Web framework
- **MongoDB** with **Mongoose** - Database and ODM
- **Socket.IO** - WebSocket communication
- **Yjs** - CRDT library for conflict-free collaboration
- **JWT** - Authentication tokens
- **bcrypt** - Password hashing

### Frontend
- **React** - UI framework
- **React Router** - Client-side routing
- **Vite** - Build tool and dev server
- **Yjs** - CRDT synchronization
- **Socket.IO Client** - WebSocket client
- **react-textarea-autosize** - Auto-resizing text editor

## 🌐 API Endpoints

### Authentication
- `POST /api/auth/register` - Register a new user
- `POST /api/auth/login` - Login and receive JWT token

### Documents
- `GET /api/documents` - Get all documents (user's own and shared)
- `POST /api/documents` - Create a new document
- `GET /api/documents/:id` - Get a specific document
- `POST /api/documents/:id/share` - Share a document with another user

### Health Check
- `GET /api/health` - Server health status

## 🐛 Troubleshooting

### Connection Issues

**Problem**: Frontend can't connect to backend
- **Solution**: Ensure backend is running on port 5001 and frontend `.env` has correct `VITE_API_URL`

**Problem**: WebSocket connection fails
- **Solution**: Check that Socket.IO server is running and CORS is properly configured

### Database Issues

**Problem**: MongoDB connection error
- **Solution**: 
  - Verify your MongoDB URI in `backend/.env`
  - Ensure your MongoDB Atlas IP whitelist includes your current IP (or `0.0.0.0/0` for development)
  - Check that your database credentials are correct

### Authentication Issues

**Problem**: "Authentication error" when trying to access documents
- **Solution**: 
  - Log out and log back in to refresh your JWT token
  - Check that `JWT_SECRET` is set in `backend/.env`

## 📚 Additional Resources

- [Yjs Documentation](https://docs.yjs.dev/)
- [Socket.IO Documentation](https://socket.io/docs/)
- [Mongoose Documentation](https://mongoosejs.com/docs/)
- [React Documentation](https://react.dev/)

## 🤝 Contributing

This is an internship/learning project. Feel free to:
- Report bugs
- Suggest new features
- Submit pull requests
- Improve documentation

## 📄 License

This project is open source and available for educational purposes.

## 👤 Author

Built as a collaborative document editor project demonstrating real-time synchronization, WebSocket communication, and CRDT technology.

---

**Note**: Remember to keep your `.env` files secure and never commit them to version control. The `database_details.md` file contains sensitive credentials and should be kept private.

