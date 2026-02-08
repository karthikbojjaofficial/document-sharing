import { io } from 'socket.io-client'

// Store the socket instance
let socket = null

// Get the WebSocket URL from environment or use default
const WS_URL = import.meta.env.VITE_WS_URL || 'http://localhost:5001'

// Phase 8.3 - Reconnection state tracking
let reconnectAttempts = 0
let reconnectTimeout = null

// Calculate exponential backoff delay
const getReconnectDelay = (attempt) => {
  // Start with 1 second, double each time, max 30 seconds
  const delay = Math.min(1000 * Math.pow(2, attempt), 30000)
  return delay
}

// Initialize and connect to WebSocket server
export const connectWebSocket = () => {
  // If already connected, return existing socket
  if (socket && socket.connected) {
    return socket
  }

  // Get JWT token from localStorage
  const token = localStorage.getItem('token')

  // Create new socket connection with authentication
  // Phase 8.3 - Enhanced reconnection settings
  socket = io(WS_URL, {
    // Send JWT token in handshake for authentication
    auth: {
      token: token
    },
    // Automatically try to reconnect if connection is lost
    reconnection: true,
    reconnectionDelay: 1000,          // Initial delay
    reconnectionDelayMax: 30000,      // Max delay (30 seconds)
    reconnectionAttempts: Infinity,   // Keep trying forever
    timeout: 20000                    // Connection timeout (20 seconds)
  })

  // Phase 8.3 - Enhanced connection event handlers

  // Handle successful connection
  socket.on('connect', () => {
    console.log('WebSocket connected:', socket.id)
    // Reset reconnect attempts counter on successful connection
    reconnectAttempts = 0
  })

  // Handle disconnection
  socket.on('disconnect', (reason) => {
    console.log('WebSocket disconnected:', reason)

    // Different reasons for disconnection
    if (reason === 'io server disconnect') {
      // Server disconnected the client - try to reconnect manually
      console.log('Server disconnected client, attempting reconnect...')
      socket.connect()
    } else if (reason === 'io client disconnect') {
      // Client disconnected intentionally - don't reconnect
      console.log('Client disconnected intentionally')
    } else {
      // Network error or other reasons - Socket.IO will auto-reconnect
      console.log('Connection lost, will auto-reconnect...')
    }
  })

  // Handle connection errors
  socket.on('connect_error', (error) => {
    console.error('WebSocket connection error:', error.message)
    reconnectAttempts++

    // Log current retry attempt
    console.log(`Reconnect attempt ${reconnectAttempts}, next retry in ${getReconnectDelay(reconnectAttempts)}ms`)
  })

  // Handle reconnection attempts
  socket.on('reconnect_attempt', (attemptNumber) => {
    console.log('Reconnection attempt:', attemptNumber)
    reconnectAttempts = attemptNumber
  })

  // Handle successful reconnection
  socket.on('reconnect', (attemptNumber) => {
    console.log('WebSocket reconnected after', attemptNumber, 'attempts')
    reconnectAttempts = 0

    // Emit custom event that components can listen to
    // This allows components to refresh data after reconnection
    socket.emit('reconnected', { attemptNumber })
  })

  // Handle failed reconnection
  socket.on('reconnect_failed', () => {
    console.error('WebSocket reconnection failed after maximum attempts')
  })

  // Handle reconnection errors
  socket.on('reconnect_error', (error) => {
    console.error('Reconnection error:', error.message)
  })

  return socket
}

// Get the current socket instance
export const getSocket = () => {
  return socket
}

// Disconnect from WebSocket server
export const disconnectWebSocket = () => {
  if (socket) {
    socket.disconnect()
    socket = null
  }
}
