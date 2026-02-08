const Y = require('yjs');
const { WebSocketServer } = require('ws');
const syncProtocol = require('y-protocols/sync');
const awarenessProtocol = require('y-protocols/awareness');
const encoding = require('lib0/encoding');
const decoding = require('lib0/decoding');
const jwt = require('jsonwebtoken');
const Document = require('./models/Document');
const User = require('./models/User');

// Store Yjs documents in memory
// In production, you'd want to persist these to a database
const docs = new Map();

// Store awareness instances for each document
// Awareness tracks which users are currently editing
const awarenessStates = new Map();

// Store WebSocket connections for each room
// This allows us to broadcast updates to all users in a room
const rooms = new Map();

// Store debounce timers for saving documents
// This prevents saving on every single keystroke
const saveTimers = new Map();

// Get or create a Yjs document for a room
const getYDoc = (roomName) => {
  if (!docs.has(roomName)) {
    const ydoc = new Y.Doc();
    docs.set(roomName, ydoc);
    console.log(`Created new Yjs document for room: ${roomName}`);

    // Add observer to save changes to database
    // This fires whenever the document is updated
    ydoc.on('update', () => {
      saveDocumentToDatabase(roomName, ydoc);
    });
  }
  return docs.get(roomName);
};

// Get or create awareness for a room
const getAwareness = (roomName) => {
  if (!awarenessStates.has(roomName)) {
    const ydoc = getYDoc(roomName);
    const awareness = new awarenessProtocol.Awareness(ydoc);
    awarenessStates.set(roomName, awareness);
    console.log(`Created awareness for room: ${roomName}`);
  }
  return awarenessStates.get(roomName);
};

// Add WebSocket to room
const addToRoom = (roomName, ws) => {
  if (!rooms.has(roomName)) {
    rooms.set(roomName, new Set());
  }
  rooms.get(roomName).add(ws);
  console.log(`User added to room ${roomName}. Total users: ${rooms.get(roomName).size}`);
};

// Remove WebSocket from room
const removeFromRoom = (roomName, ws) => {
  if (rooms.has(roomName)) {
    rooms.get(roomName).delete(ws);
    console.log(`User removed from room ${roomName}. Total users: ${rooms.get(roomName).size}`);

    // Clean up empty rooms
    if (rooms.get(roomName).size === 0) {
      rooms.delete(roomName);
    }
  }
};

// Broadcast message to all clients in a room except sender
const broadcastToRoom = (roomName, message, sender) => {
  if (rooms.has(roomName)) {
    rooms.get(roomName).forEach((client) => {
      if (client !== sender && client.readyState === 1) { // 1 = OPEN
        client.send(message);
      }
    });
  }
};

// Save document to MongoDB (with debouncing)
// This saves the Yjs document content to the database
const saveDocumentToDatabase = (documentId, ydoc) => {
  // Clear existing timer if any
  if (saveTimers.has(documentId)) {
    clearTimeout(saveTimers.get(documentId));
  }

  // Set new timer - save after 2 seconds of no changes
  const timer = setTimeout(async () => {
    try {
      // Get the text content from Yjs document
      const ytext = ydoc.getText('content');
      const content = ytext.toString();

      // Update the document in MongoDB
      await Document.findByIdAndUpdate(documentId, {
        content: content,
        updatedAt: new Date()
      });

      console.log(`Saved document ${documentId} to database`);
    } catch (error) {
      console.error(`Error saving document ${documentId}:`, error);
    }

    // Remove timer from map
    saveTimers.delete(documentId);
  }, 2000); // 2 second debounce

  saveTimers.set(documentId, timer);
};

// Phase 7.4 - Check if user has edit permission on a document
// Returns true if user can edit (owner or editor), false if viewer or no access
const canUserEdit = async (userId, documentId) => {
  try {
    // Find the document
    const document = await Document.findById(documentId);

    if (!document) {
      return false;
    }

    // Check if user is owner (owners can always edit)
    if (document.owner.toString() === userId) {
      return true;
    }

    // Check if user is collaborator with editor role
    const collaborator = document.collaborators.find(
      collab => collab.user.toString() === userId
    );

    if (!collaborator) {
      return false; // User is not a collaborator
    }

    // Return true only if user has editor role
    return collaborator.role === 'editor';

  } catch (error) {
    console.error('Error checking edit permission:', error);
    return false;
  }
};

// Create a WebSocket server for Yjs
// This handles real-time document synchronization using CRDT
const setupYjsWebSocket = (server) => {
  // Create WebSocket server for Yjs
  const wss = new WebSocketServer({
    noServer: true // We'll handle upgrade manually
  });

  // Handle WebSocket upgrade requests
  server.on('upgrade', (request, socket, head) => {
    // Only handle /yjs path for Yjs WebSocket connections
    if (request.url.startsWith('/yjs')) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
    // Other paths (like socket.io) will be handled elsewhere
  });

  // Handle new WebSocket connections for Yjs
  wss.on('connection', async (ws, request) => {
    console.log('New Yjs WebSocket connection');

    // Get room name from URL (e.g., /yjs/documentId)
    const url = new URL(request.url, 'http://localhost');
    const roomName = url.pathname.replace('/yjs/', '') || 'default';

    // Phase 7.4 - Authenticate user from token in query params
    // Get token from URL query params
    const token = url.searchParams.get('token');

    if (!token) {
      console.error('Yjs WebSocket: No token provided');
      ws.close(1008, 'Authentication required');
      return;
    }

    try {
      // Verify JWT token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Find user in database
      const user = await User.findById(decoded.userId).select('-password');

      if (!user) {
        console.error('Yjs WebSocket: User not found');
        ws.close(1008, 'User not found');
        return;
      }

      // Attach user info to WebSocket object
      ws.user = {
        userId: user._id.toString(),
        username: user.username,
        email: user.email
      };

      console.log(`Yjs user authenticated: ${user.username} for room ${roomName}`);

    } catch (error) {
      console.error('Yjs WebSocket auth error:', error.message);
      ws.close(1008, 'Invalid token');
      return;
    }

    // Get or create Yjs document for this room
    const ydoc = getYDoc(roomName);

    // Get or create awareness for this room
    const awareness = getAwareness(roomName);

    // Add this WebSocket to the room
    addToRoom(roomName, ws);

    // Handle incoming messages
    ws.on('message', async (message) => {
      try {
        const encoder = encoding.createEncoder();
        const decoder = decoding.createDecoder(new Uint8Array(message));
        const messageType = decoding.readVarUint(decoder);

        // Handle sync messages
        if (messageType === syncProtocol.messageYjsSyncStep1 ||
            messageType === syncProtocol.messageYjsSyncStep2 ||
            messageType === syncProtocol.messageYjsUpdate) {

          // Phase 7.4 - Check edit permission for update messages
          // Viewers can receive sync messages but cannot send updates
          if (messageType === syncProtocol.messageYjsUpdate) {
            // Check if user has edit permission
            const hasEditPermission = await canUserEdit(ws.user.userId, roomName);

            if (!hasEditPermission) {
              console.log(`User ${ws.user.username} tried to edit but only has view permission`);
              // Don't process the update - just ignore it
              // Viewer can still receive updates from others
              return;
            }
          }

          // Read and apply sync message to the Yjs document
          syncProtocol.readSyncMessage(decoder, encoder, ydoc, ws);

          // Send response back to sender
          if (encoding.length(encoder) > 1) {
            ws.send(encoding.toUint8Array(encoder));
          }

          // Broadcast update to all other users in the room
          if (messageType === syncProtocol.messageYjsUpdate) {
            broadcastToRoom(roomName, message, ws);
          }
        }

        // Handle awareness messages (user presence, cursor position, etc.)
        else if (messageType === awarenessProtocol.messageAwareness) {
          // Apply awareness update
          awarenessProtocol.applyAwarenessUpdate(awareness, decoding.readVarUint8Array(decoder), ws);

          // Broadcast awareness to all users in room
          broadcastToRoom(roomName, message, ws);
        }
      } catch (error) {
        // Phase 8.1 - Handle Yjs message errors gracefully
        console.error('Error processing Yjs message:', error.message);
        // Don't crash - just log and continue
      }
    });

    // Send initial sync message to client
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, syncProtocol.messageYjsSyncStep1);
    syncProtocol.writeSyncStep1(encoder, ydoc);
    ws.send(encoding.toUint8Array(encoder));

    // Send current awareness state to new client
    const awarenessEncoder = encoding.createEncoder();
    encoding.writeVarUint(awarenessEncoder, awarenessProtocol.messageAwareness);
    encoding.writeVarUint8Array(
      awarenessEncoder,
      awarenessProtocol.encodeAwarenessUpdate(awareness, Array.from(awareness.getStates().keys()))
    );
    ws.send(encoding.toUint8Array(awarenessEncoder));

    ws.on('close', () => {
      console.log('Yjs WebSocket connection closed');
      // Remove from room when connection closes
      removeFromRoom(roomName, ws);
    });
  });

  console.log('Yjs WebSocket server ready at /yjs');
};

module.exports = { setupYjsWebSocket };
