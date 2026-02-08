# Collaborative Editor Implementation Plan

## Project Overview
Building a Google Docs-style collaborative text editor with:
- **Frontend**: React (vanilla)
- **Backend**: Node.js + WebSockets
- **Database**: MongoDB Atlas (free tier)
- **Key Features**: Real-time editing, CRDT-based conflict resolution, presence indicators, cursor sharing, JWT auth, role-based access

**Important**: Keep code SIMPLE and EASY TO UNDERSTAND (internship project)

---

## Phase 1: Project Foundation & Setup

### 1.1 Initialize Projects
- Create React app using Vite or Create React App
- Create Node.js backend project with Express
- Set up basic folder structure for both
- Initialize Git repository
- Create `.env` files for environment variables

### 1.2 Database Setup
- Create MongoDB Atlas account (free tier)
- Set up cluster and database
- Get connection string
- Install MongoDB driver (`mongodb` or `mongoose`)
- Test database connection from backend

### 1.3 Basic Server Setup
- Set up Express server with basic routes
- Configure CORS for frontend-backend communication
- Add middleware (body-parser, cors)
- Create a simple health check endpoint (`/api/health`)
- Test server is running

### 1.4 Basic Frontend Setup
- Clean up default React files
- Set up basic routing (if needed with react-router-dom)
- Create folder structure: components/, pages/, utils/, services/
- Test frontend is running and can call backend health endpoint

**Milestone**: Frontend and backend running, connected to MongoDB

---

## Phase 2: Authentication System

### 2.1 User Registration (Backend)
- Create User model/schema (username, email, password, createdAt)
- Install bcrypt for password hashing
- Create `/api/auth/register` endpoint
- Hash passwords before saving
- Validate input (check if user exists)
- Return success/error response

### 2.2 User Login (Backend)
- Create `/api/auth/login` endpoint
- Compare password with hashed password
- Install jsonwebtoken (JWT)
- Generate JWT token on successful login
- Return token and user info

### 2.3 JWT Middleware (Backend)
- Create middleware to verify JWT tokens
- Protect routes that need authentication
- Extract user info from token
- Handle token expiration/invalid tokens

### 2.4 Registration UI (Frontend)
- Create registration form component
- Handle form input (username, email, password)
- Call backend registration API
- Show success/error messages
- Redirect to login after successful registration

### 2.5 Login UI (Frontend)
- Create login form component
- Handle form input (email, password)
- Call backend login API
- Store JWT token (localStorage or sessionStorage)
- Redirect to dashboard after login

### 2.6 Auth Context/State Management
- Create simple auth context to store user state
- Add login/logout functions
- Persist authentication across page refreshes
- Create protected route wrapper component

**Milestone**: Users can register, login, and stay authenticated

---

## Phase 3: Basic Document Management

### 3.1 Document Model (Backend)
- Create Document schema (title, content, owner, collaborators, createdAt, updatedAt)
- Keep content as simple string initially
- Add owner reference to User

### 3.2 Create Document (Backend)
- Create `/api/documents` POST endpoint (protected)
- Save new document with current user as owner
- Return document ID and basic info

### 3.3 List Documents (Backend)
- Create `/api/documents` GET endpoint (protected)
- Return all documents where user is owner or collaborator
- Sort by most recently updated

### 3.4 Get Single Document (Backend)
- Create `/api/documents/:id` GET endpoint (protected)
- Check if user has access to document
- Return document content and metadata

### 3.5 Documents Dashboard (Frontend)
- Create dashboard page to list all user's documents
- Show document title and last modified date
- Add "New Document" button
- Call backend API to fetch documents

### 3.6 Create Document (Frontend)
- Add form/modal to create new document
- Call backend API to create document
- Redirect to document editor page

### 3.7 Document Editor Page (Frontend)
- Create editor page component
- Add simple textarea for now (will upgrade later)
- Fetch document content on page load
- Display document title and basic info

**Milestone**: Users can create, list, and view documents (without real-time features yet)

---

## Phase 4: WebSocket Infrastructure

### 4.1 WebSocket Server Setup (Backend)
- Install `ws` or `socket.io` library
- Set up WebSocket server alongside Express
- Create connection handler
- Test basic connection from a client

### 4.2 WebSocket Client Setup (Frontend)
- Install WebSocket client library (socket.io-client if using socket.io)
- Create WebSocket service/utility
- Connect to WebSocket server when user opens a document
- Handle connection, disconnection, and errors

### 4.3 Room Management (Backend)
- Create concept of "rooms" - one per document
- When user opens document, join that document's room
- Track which users are in which rooms
- Handle user disconnection (leave room)

### 4.4 Authentication for WebSocket (Backend)
- Verify JWT token when user connects via WebSocket
- Reject connections without valid token
- Attach user info to WebSocket connection

### 4.5 Basic Message Passing Test
- Send a test message from client to server
- Broadcast message to all users in same room
- Display received messages on frontend
- Verify room isolation (messages only go to same document)

**Milestone**: WebSocket infrastructure working with authenticated connections and room-based messaging

---

## Phase 5: Real-Time Collaborative Editing

### 5.1 Choose CRDT Library
- Research options: Yjs (recommended), Automerge, or simple Operational Transform
- Install Yjs (`yjs`, `y-websocket`) for both frontend and backend
- Yjs is simple to use and handles conflict resolution automatically

### 5.2 Integrate Yjs on Backend
- Set up Yjs document for each document room
- Sync Yjs state over WebSocket
- Store Yjs document state in memory initially

### 5.3 Integrate Yjs on Frontend
- Create Yjs document on frontend
- Bind Yjs to textarea or rich text editor
- Connect Yjs to WebSocket provider
- Test basic sync between two clients

### 5.4 Replace Textarea with Better Editor
- Install simple editor like `react-textarea-autosize` or `contenteditable` div
- Or use `react-quill` for basic formatting (optional)
- Bind editor to Yjs text type
- Keep it simple - plain text is fine for MVP

### 5.5 Autosave to MongoDB
- Set up periodic save (every 30 seconds or on changes)
- Convert Yjs document state to string
- Update document in MongoDB with latest content
- Handle save errors gracefully

### 5.6 Load Document from Database
- When document opens, load content from MongoDB
- Initialize Yjs document with saved content
- Handle case where document is empty

**Milestone**: Real-time collaborative editing working - multiple users can edit same document simultaneously

---

## Phase 6: Presence & Cursor Sharing

### 6.1 User Presence Tracking (Backend)
- When user joins document room, broadcast "user joined" event
- When user leaves/disconnects, broadcast "user left" event
- Maintain list of active users in each room
- Send active users list to newly joined user

### 6.2 Display Active Users (Frontend)
- Create UI component to show active users (simple list or avatars)
- Update list when users join/leave
- Show username and maybe a color badge

### 6.3 Cursor Position Tracking (Frontend)
- Track local cursor position in editor
- Send cursor position to server when it changes
- Throttle updates (don't send every keystroke)

### 6.4 Broadcast Cursor Positions (Backend)
- Receive cursor position from client
- Broadcast to all other users in room
- Include user info (name, color)

### 6.5 Display Remote Cursors (Frontend)
- Receive other users' cursor positions
- Render cursor indicators in editor (small colored flag/line)
- Assign each user a unique color
- Update cursor positions in real-time

### 6.6 Handle Edge Cases
- Remove cursor when user disconnects
- Handle cursor position when document content changes
- Keep it simple - cursor at line/character position

**Milestone**: Users can see who else is in the document and where their cursors are

---

## Phase 7: Role-Based Access & Sharing

### 7.1 Update Document Model (Backend)
- Add `collaborators` array to Document schema
- Each collaborator has: userId, role (editor/viewer), addedAt
- Owner always has editor role

### 7.2 Share Document Endpoint (Backend)
- Create `/api/documents/:id/share` POST endpoint
- Accept email/username and role (editor/viewer)
- Find user by email/username
- Add user to collaborators array
- Return success/error

### 7.3 Check Permissions Middleware (Backend)
- Create middleware to check if user can access document
- Verify user is owner or collaborator
- For edit operations, verify user has editor role
- Return 403 if no permission

### 7.4 Enforce View-Only Mode (Backend)
- In WebSocket message handlers, check user role
- Reject edit operations from viewers
- Only allow viewers to receive updates, not send edits

### 7.5 Share Document UI (Frontend)
- Add "Share" button on document editor page
- Create modal/form to enter email and select role
- Call backend API to share document
- Show list of current collaborators

### 7.6 View-Only Mode (Frontend)
- Check user's role when opening document
- If viewer, disable editing (make editor read-only)
- Show visual indicator that document is read-only
- Can still see real-time updates from others

### 7.7 Permissions on Document List
- Show role indicator on dashboard (owner/editor/viewer)
- Filter actions based on role (can't delete if not owner)

**Milestone**: Documents can be shared with role-based access control

---

## Phase 8: Polish & Error Handling

### 8.1 Error Handling (Backend)
- Add try-catch blocks to all API endpoints
- Return consistent error format
- Log errors for debugging
- Handle MongoDB connection errors

### 8.2 Error Handling (Frontend)
- Add error boundaries in React
- Show user-friendly error messages
- Handle network errors gracefully
- Add loading states for API calls

### 8.3 WebSocket Reconnection
- Handle WebSocket disconnection
- Auto-reconnect with exponential backoff
- Show connection status to user (online/offline indicator)
- Sync document state after reconnection

### 8.4 Input Validation
- Validate all user inputs (frontend and backend)
- Check document title length
- Validate email format for sharing
- Sanitize inputs to prevent injection

### 8.5 UI Improvements
- Add loading spinners
- Improve form styling
- Add success notifications (toast messages)
- Make UI responsive for mobile

### 8.6 Basic Testing
- Test authentication flow
- Test document creation and editing
- Test collaboration with multiple browser windows
- Test permission enforcement
- Fix any bugs found

### 8.7 Documentation
- Add README with setup instructions
- Document environment variables needed
- Add comments to complex code sections
- Create simple user guide

**Milestone**: Production-ready MVP with good error handling and polish

---

## Implementation Strategy

1. **Work sequentially through phases** - complete one phase before moving to next
2. **Test each sub-phase** - verify it works before moving on
3. **Keep code simple** - avoid fancy patterns, use clear variable names
4. **Add console.logs liberally** - easier debugging
5. **Commit after each sub-phase** - easy to rollback if needed
6. **Start with minimal styling** - focus on functionality first

## Key Simplifications for Internship Project

- Use simple state management (Context API, not Redux)
- Plain text editor (or basic rich text, no complex formatting)
- Simple authentication (no OAuth, password reset, etc.)
- Basic UI (no complex animations or styling frameworks)
- In-memory WebSocket state (no Redis) - fine for free tier
- Simple CRDT with Yjs (handles complexity for us)
- Basic error handling (good enough for MVP)

## Estimated Complexity by Phase

- **Phase 1**: Easy - mostly setup
- **Phase 2**: Medium - auth requires security awareness
- **Phase 3**: Easy - basic CRUD operations
- **Phase 4**: Medium - WebSockets are new but manageable
- **Phase 5**: Medium-Hard - CRDT integration requires care
- **Phase 6**: Medium - presence and cursors are straightforward with WebSocket foundation
- **Phase 7**: Medium - permissions logic needs careful testing
- **Phase 8**: Easy-Medium - cleanup and testing

Total estimated time: 3-4 weeks working part-time, 1-2 weeks full-time
