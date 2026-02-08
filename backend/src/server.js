const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const jwt = require('jsonwebtoken');
require('dotenv').config();
const connectDB = require('./config/database');
const authRoutes = require('./routes/auth');
const documentRoutes = require('./routes/documents');
const User = require('./models/User');
const { setupYjsWebSocket } = require('./yjs-server');

const app = express();

// Create HTTP server from Express app
const server = http.createServer(app);

// Initialize Socket.IO server with CORS settings
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST']
  }
});

// WebSocket authentication middleware
// This runs BEFORE the connection event
io.use(async (socket, next) => {
  try {
    // Get token from handshake auth
    const token = socket.handshake.auth.token;

    // Check if token exists
    if (!token) {
      return next(new Error('Authentication error: No token provided'));
    }

    // Verify the JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Find the user in database
    const user = await User.findById(decoded.userId).select('-password');

    // Check if user exists
    if (!user) {
      return next(new Error('Authentication error: User not found'));
    }

    // Attach user info to socket object
    // Now we can access socket.user in all event handlers
    socket.user = {
      userId: user._id.toString(),
      username: user.username,
      email: user.email
    };

    console.log(`User authenticated: ${user.username} (${socket.id})`);

    // Allow the connection
    next();

  } catch (error) {
    console.error('WebSocket auth error:', error.message);

    // Reject the connection
    if (error.name === 'JsonWebTokenError') {
      return next(new Error('Authentication error: Invalid token'));
    } else if (error.name === 'TokenExpiredError') {
      return next(new Error('Authentication error: Token expired'));
    } else {
      return next(new Error('Authentication error'));
    }
  }
});

// Connect to MongoDB
connectDB();

// Set up Yjs WebSocket server for real-time collaboration
setupYjsWebSocket(server);

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/documents', documentRoutes);

// Basic health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Server is running' });
});

// Phase 8.1 - Global error handling middleware
// This catches any errors that weren't handled by route handlers
app.use((err, req, res, next) => {
  // Log the error for debugging
  console.error('Express error handler caught:', err);
  console.error('Error details:', err.message);
  console.error('Stack trace:', err.stack);

  // Return consistent error response
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error',
    error: process.env.NODE_ENV === 'development' ? err.message : 'Server error'
  });
});

// Handle 404 - route not found
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`
  });
});

// WebSocket connection handler
io.on('connection', (socket) => {
  console.log('New client connected:', socket.id);

  // Handle user joining a document room
  // When user opens a document, they join that document's room
  socket.on('join-document', (documentId) => {
    // Join the room for this document
    // Room name is just the document ID
    socket.join(documentId);

    console.log(`User ${socket.user.username} joined document room: ${documentId}`);

    // Get list of all users in this room with their info
    const roomSockets = io.sockets.adapter.rooms.get(documentId);
    const activeUsers = [];

    if (roomSockets) {
      // Loop through all socket IDs in this room
      roomSockets.forEach((socketId) => {
        const userSocket = io.sockets.sockets.get(socketId);
        if (userSocket && userSocket.user) {
          activeUsers.push({
            socketId: socketId,
            userId: userSocket.user.userId,
            username: userSocket.user.username,
            email: userSocket.user.email
          });
        }
      });
    }

    console.log(`Active users in document ${documentId}:`, activeUsers.length);

    // Send the full list of active users to the newly joined user
    socket.emit('joined-document', {
      documentId: documentId,
      userCount: activeUsers.length,
      activeUsers: activeUsers
    });

    // Notify other users in the room that someone joined
    // Also send them the updated user list
    socket.to(documentId).emit('user-joined', {
      user: {
        socketId: socket.id,
        userId: socket.user.userId,
        username: socket.user.username,
        email: socket.user.email
      },
      userCount: activeUsers.length,
      activeUsers: activeUsers
    });
  });

  // Handle user leaving a document room
  // When user closes a document or navigates away
  socket.on('leave-document', (documentId) => {
    // Leave the room
    socket.leave(documentId);

    console.log(`User ${socket.user.username} left document room: ${documentId}`);

    // Get updated list of users still in the room
    const roomSockets = io.sockets.adapter.rooms.get(documentId);
    const activeUsers = [];

    if (roomSockets) {
      roomSockets.forEach((socketId) => {
        const userSocket = io.sockets.sockets.get(socketId);
        if (userSocket && userSocket.user) {
          activeUsers.push({
            socketId: socketId,
            userId: userSocket.user.userId,
            username: userSocket.user.username,
            email: userSocket.user.email
          });
        }
      });
    }

    // Notify other users in the room that someone left
    socket.to(documentId).emit('user-left', {
      user: {
        socketId: socket.id,
        userId: socket.user.userId,
        username: socket.user.username
      },
      userCount: activeUsers.length,
      activeUsers: activeUsers
    });
  });

  // Handle test messages for a specific document room
  // This verifies that room isolation works correctly
  socket.on('send-test-message', (data) => {
    const { documentId, message } = data;

    console.log(`Test message from ${socket.user.username} in room ${documentId}: ${message}`);

    // Broadcast message to ALL users in the same document room (including sender)
    io.to(documentId).emit('receive-test-message', {
      username: socket.user.username,
      message: message,
      timestamp: new Date().toISOString()
    });
  });

  // Handle cursor position updates (Phase 6.4)
  // When a user moves their cursor, broadcast it to other users
  socket.on('cursor-update', (data) => {
    const { documentId, cursorPosition, username } = data;

    // Generate a color for this user based on their username
    // Same color logic as frontend to keep it consistent
    const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2'];
    const colorIndex = username.charCodeAt(0) % colors.length;
    const userColor = colors[colorIndex];

    // Broadcast cursor position to all OTHER users in the room (not the sender)
    socket.to(documentId).emit('cursor-position', {
      socketId: socket.id,
      userId: socket.user.userId,
      username: socket.user.username,
      cursorPosition: cursorPosition,
      color: userColor
    });
  });

  // Handle client disconnect
  // When user closes browser or loses connection
  socket.on('disconnect', () => {
    console.log(`User ${socket.user.username} disconnected: ${socket.id}`);

    // Get all rooms this socket was in before disconnect
    // We need to notify each room that this user left
    const rooms = Array.from(socket.rooms).filter(room => room !== socket.id);

    rooms.forEach((documentId) => {
      // Get updated list of users in this room
      const roomSockets = io.sockets.adapter.rooms.get(documentId);
      const activeUsers = [];

      if (roomSockets) {
        roomSockets.forEach((socketId) => {
          const userSocket = io.sockets.sockets.get(socketId);
          if (userSocket && userSocket.user) {
            activeUsers.push({
              socketId: socketId,
              userId: userSocket.user.userId,
              username: userSocket.user.username,
              email: userSocket.user.email
            });
          }
        });
      }

      // Notify users in this room that someone disconnected
      io.to(documentId).emit('user-left', {
        user: {
          socketId: socket.id,
          userId: socket.user.userId,
          username: socket.user.username
        },
        userCount: activeUsers.length,
        activeUsers: activeUsers
      });
    });

    // Socket.IO automatically removes user from all rooms on disconnect
  });
});

const PORT = process.env.PORT || 5000;

// Start the server (use 'server' instead of 'app')
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`WebSocket server ready`);
});

// Phase 8.1 - Global Error Handling
// Handle unhandled promise rejections
process.on('unhandledRejection', (error) => {
  console.error('Unhandled Promise Rejection:', error);
  console.error('Error details:', error.message);
  console.error('Stack trace:', error.stack);

  // Close server and exit process in production
  // In development, just log the error
  if (process.env.NODE_ENV === 'production') {
    server.close(() => {
      process.exit(1);
    });
  }
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  console.error('Error details:', error.message);
  console.error('Stack trace:', error.stack);

  // Exit process - uncaught exceptions are serious
  process.exit(1);
});
