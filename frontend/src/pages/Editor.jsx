import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { connectWebSocket, disconnectWebSocket, getSocket } from '../services/websocket'
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import TextareaAutosize from 'react-textarea-autosize'

function Editor() {
  const [document, setDocument] = useState(null)
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saveLoading, setSaveLoading] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
  const [isConnected, setIsConnected] = useState(false)
  const [isReconnecting, setIsReconnecting] = useState(false)

  // Test messaging states
  const [testMessage, setTestMessage] = useState('')
  const [receivedMessages, setReceivedMessages] = useState([])

  // Yjs states
  const [ydoc, setYdoc] = useState(null)
  const [provider, setProvider] = useState(null)
  const [yjsConnected, setYjsConnected] = useState(false)
  const [activeUsers, setActiveUsers] = useState([])
  const [socketIoUsers, setSocketIoUsers] = useState([])
  const [isSaving, setIsSaving] = useState(false)
  const [lastSaved, setLastSaved] = useState(null)

  // Remote cursors state (Phase 6.5)
  // Stores cursor positions of other users in the document
  const [remoteCursors, setRemoteCursors] = useState({})

  // Share modal state (Phase 7.5)
  const [showShareModal, setShowShareModal] = useState(false)
  const [shareEmail, setShareEmail] = useState('')
  const [shareRole, setShareRole] = useState('viewer')
  const [shareLoading, setShareLoading] = useState(false)
  const [shareMessage, setShareMessage] = useState('')

  // View-only mode state (Phase 7.6)
  const [isViewOnly, setIsViewOnly] = useState(false)
  const [userRole, setUserRole] = useState(null)

  // Ref to keep track of cursor position
  const textareaRef = useRef(null)
  const cursorPositionRef = useRef(null)

  // Ref to throttle cursor position updates
  const cursorThrottleTimer = useRef(null)

  const navigate = useNavigate()
  const { id } = useParams() // Get document ID from URL

  // Fetch document when page loads
  useEffect(() => {
    fetchDocument()
  }, [id])

  // Connect to WebSocket when component mounts
  useEffect(() => {
    // Connect to WebSocket server
    const socket = connectWebSocket()

    // Phase 8.3 - Listen for connection status changes
    socket.on('connect', () => {
      setIsConnected(true)
      setIsReconnecting(false)

      // If document is already loaded, join the room
      if (id) {
        socket.emit('join-document', id)
      }
    })

    socket.on('disconnect', () => {
      setIsConnected(false)
    })

    socket.on('connect_error', (error) => {
      console.error('WebSocket error:', error)
      setIsConnected(false)
      setIsReconnecting(true)
    })

    // Handle reconnection attempts
    socket.on('reconnect_attempt', () => {
      setIsReconnecting(true)
    })

    // Handle successful reconnection
    socket.on('reconnect', () => {
      console.log('Socket.IO reconnected, rejoining document room')
      setIsConnected(true)
      setIsReconnecting(false)

      // Rejoin document room after reconnection
      if (id) {
        socket.emit('join-document', id)
      }

      // Refresh document data to sync state
      fetchDocument()
    })

    // Listen for room events
    socket.on('joined-document', (data) => {
      console.log('Joined document room:', data)
      // Update active users list when we join
      if (data.activeUsers) {
        setSocketIoUsers(data.activeUsers)
      }
    })

    socket.on('user-joined', (data) => {
      console.log('Another user joined:', data)
      // Update active users list when someone joins
      if (data.activeUsers) {
        setSocketIoUsers(data.activeUsers)
      }
    })

    socket.on('user-left', (data) => {
      console.log('User left:', data)
      // Update active users list when someone leaves
      if (data.activeUsers) {
        setSocketIoUsers(data.activeUsers)
      }

      // Remove cursor of user who left
      if (data.user && data.user.socketId) {
        setRemoteCursors((prev) => {
          const newCursors = { ...prev }
          delete newCursors[data.user.socketId]
          return newCursors
        })
      }
    })

    // Listen for test messages
    socket.on('receive-test-message', (data) => {
      console.log('Received test message:', data)
      // Add message to the list
      setReceivedMessages((prev) => [...prev, data])
    })

    // Listen for cursor position updates from other users (Phase 6.5)
    socket.on('cursor-position', (data) => {
      console.log('Received cursor position:', data)

      // Update remote cursors state
      // Use socketId as key to track each user's cursor
      setRemoteCursors((prev) => ({
        ...prev,
        [data.socketId]: {
          username: data.username,
          cursorPosition: data.cursorPosition,
          color: data.color,
          userId: data.userId
        }
      }))
    })

    // Cleanup: leave room and disconnect when component unmounts
    return () => {
      if (id) {
        socket.emit('leave-document', id)
      }
      disconnectWebSocket()

      // Clear cursor throttle timer if it exists
      if (cursorThrottleTimer.current) {
        clearTimeout(cursorThrottleTimer.current)
      }

      // Clear all remote cursors when unmounting (Phase 6.6 edge case)
      setRemoteCursors({})
    }
  }, [id])

  // Set up Yjs document and WebSocket provider
  useEffect(() => {
    if (!id) return // Only need the document ID

    // Create a new Yjs document
    // Each document gets its own Yjs doc
    const ydocument = new Y.Doc()

    // Get the WebSocket URL for Yjs
    const WS_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'
    const wsUrl = WS_URL.replace('http', 'ws') // Convert http to ws

    // Get token for authentication (Phase 7.4 & 7.6)
    const token = localStorage.getItem('token')

    // Create WebSocket provider
    // This connects to the Yjs WebSocket server
    // Room name is the document ID - all users editing the same document share the same room
    // Pass token as query parameter for authentication
    const yjsProvider = new WebsocketProvider(
      `${wsUrl}/yjs`,
      id, // Room name (document ID)
      ydocument,
      {
        params: { token: token }, // Pass token for authentication
        connect: true // Only connect once
      }
    )

    // Listen for connection status
    yjsProvider.on('status', (event) => {
      console.log(`Yjs connection status for doc ${id}:`, event.status)
      setYjsConnected(event.status === 'connected')
    })

    console.log(`Created Yjs provider for document ${id}`)

    // Listen for when provider is synced
    // This means we have the latest version of the document
    yjsProvider.on('sync', (isSynced) => {
      console.log('Yjs synced:', isSynced)
      if (isSynced) {
        // Get the shared text type from Yjs document
        const ytext = ydocument.getText('content')

        // Update local state with Yjs content
        setContent(ytext.toString())
      }
    })

    // Set up awareness (user presence)
    const awareness = yjsProvider.awareness

    // Get current user info from localStorage
    const userInfo = JSON.parse(localStorage.getItem('user') || '{}')

    // Generate a random color for this user
    const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2']
    const userColor = colors[Math.floor(Math.random() * colors.length)]

    // Set local awareness state (this user's info)
    awareness.setLocalState({
      user: {
        name: userInfo.username || 'Anonymous',
        color: userColor
      }
    })

    // Listen for awareness changes (other users joining/leaving)
    const awarenessChangeHandler = () => {
      const states = awareness.getStates()
      const users = []

      // Get all users from awareness states
      states.forEach((state, clientId) => {
        if (state.user) {
          users.push({
            clientId: clientId,
            name: state.user.name,
            color: state.user.color
          })
        }
      })

      setActiveUsers(users)
      console.log('Active users:', users)
    }

    // Add listener for awareness changes
    awareness.on('change', awarenessChangeHandler)

    // Initial awareness update
    awarenessChangeHandler()

    // Save to state
    setYdoc(ydocument)
    setProvider(yjsProvider)

    // Cleanup: destroy provider and document when component unmounts
    return () => {
      console.log(`Cleaning up Yjs provider for document ${id}`)
      yjsProvider.destroy()
      ydocument.destroy()
    }
  }, [id])

  // Bind Yjs text to the editor
  // This handles real-time synchronization
  useEffect(() => {
    if (!ydoc || !document) return

    // Get the shared text type from Yjs document
    const ytext = ydoc.getText('content')

    // Load initial content from database into Yjs
    // Only do this if Yjs text is empty (first user to open document)
    if (ytext.toString().length === 0 && document.content) {
      ytext.insert(0, document.content)
    }

    // Listen for changes in Yjs text
    // When another user types, this fires and updates our local state
    const ytextObserver = () => {
      // Save cursor position before updating content
      if (textareaRef.current) {
        cursorPositionRef.current = textareaRef.current.selectionStart
      }

      const newContent = ytext.toString()
      setContent(newContent)

      // Restore cursor position after React updates the textarea
      // Use setTimeout to wait for React to update the DOM
      setTimeout(() => {
        if (textareaRef.current && cursorPositionRef.current !== null) {
          textareaRef.current.selectionStart = cursorPositionRef.current
          textareaRef.current.selectionEnd = cursorPositionRef.current
        }
      }, 0)
    }

    // Listen for Yjs document updates (triggers saving state)
    const ydocUpdateHandler = () => {
      setIsSaving(true)

      // After 2.5 seconds (a bit longer than backend debounce), mark as saved
      setTimeout(() => {
        setIsSaving(false)
        setLastSaved(new Date())
      }, 2500)
    }

    // Add observer to Yjs text
    ytext.observe(ytextObserver)

    // Add observer to Yjs document for save status
    ydoc.on('update', ydocUpdateHandler)

    // Cleanup: remove observer when component unmounts
    return () => {
      ytext.unobserve(ytextObserver)
      ydoc.off('update', ydocUpdateHandler)
    }
  }, [ydoc, document])

  // Fetch document from API
  const fetchDocument = async () => {
    setLoading(true)
    setError('')

    try {
      const token = localStorage.getItem('token')
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'

      // Check if user is logged in
      if (!token) {
        navigate('/login')
        return
      }

      const response = await fetch(`${API_URL}/api/documents/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      const data = await response.json()

      if (data.success) {
        setDocument(data.document)
        setContent(data.document.content)

        // Phase 7.6 - Check user's role and set view-only mode
        const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
        const currentUserId = currentUser.userId

        // Check if user is the owner
        // Try both id and _id since the backend might return either
        const isOwner = data.document.owner.id === currentUserId ||
                        data.document.owner._id === currentUserId

        console.log('Owner check:', {
          ownerId: data.document.owner.id || data.document.owner._id,
          currentUserId,
          isOwner
        })

        if (isOwner) {
          // Owner always has edit permission
          setIsViewOnly(false)
          setUserRole('owner')
        } else {
          // Check if user is a collaborator and get their role
          const collaborator = data.document.collaborators.find(
            collab => collab.user.id === currentUserId
          )

          if (collaborator) {
            setUserRole(collaborator.role)
            // Set view-only mode if role is viewer
            setIsViewOnly(collaborator.role === 'viewer')
          } else {
            // User is not owner or collaborator (shouldn't happen due to backend check)
            setIsViewOnly(true)
            setUserRole('viewer')
          }
        }
      } else {
        setError(data.message || 'Failed to fetch document')
      }
    } catch (err) {
      setError('Unable to connect to server')
      console.error('Fetch document error:', err)
    } finally {
      setLoading(false)
    }
  }

  // Format date to readable string
  const formatDate = (dateString) => {
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  // Go back to home page
  const handleBack = () => {
    navigate('/')
  }

  // Send a test message to verify room isolation
  const handleSendTestMessage = () => {
    if (!testMessage.trim()) return

    const socket = getSocket()
    if (socket && isConnected) {
      // Send message to server with document ID
      socket.emit('send-test-message', {
        documentId: id,
        message: testMessage
      })

      // Clear input
      setTestMessage('')
    }
  }

  // Calculate line and column from cursor position
  // This helps us figure out where to show the cursor indicator
  const getCursorLineAndColumn = (text, cursorPosition) => {
    // Handle edge cases (Phase 6.6)
    if (!text) return { line: 0, column: 0 }
    if (cursorPosition < 0) return { line: 0, column: 0 }

    // If cursor position is beyond text length, place it at the end
    const validPosition = Math.min(cursorPosition, text.length)

    // Get text up to cursor position
    const textBeforeCursor = text.substring(0, validPosition)

    // Count newlines to get line number
    const lines = textBeforeCursor.split('\n')
    const line = lines.length - 1

    // Get column (position in current line)
    const column = lines[lines.length - 1].length

    return { line, column }
  }

  // Send cursor position to server (throttled)
  // This is used to show where the user is typing to other collaborators
  const sendCursorPosition = () => {
    if (!textareaRef.current || !id) return

    // Get current cursor position
    const cursorPosition = textareaRef.current.selectionStart

    // Get current user info
    const userInfo = JSON.parse(localStorage.getItem('user') || '{}')

    // Send cursor position to server via Socket.IO
    const socket = getSocket()
    if (socket && isConnected) {
      socket.emit('cursor-update', {
        documentId: id,
        cursorPosition: cursorPosition,
        username: userInfo.username || 'Anonymous'
      })
    }
  }

  // Handle cursor position changes with throttling
  // This sends cursor position to server, but not too often
  const handleCursorChange = () => {
    // Clear existing timer if any
    if (cursorThrottleTimer.current) {
      clearTimeout(cursorThrottleTimer.current)
    }

    // Set new timer - send cursor position after 300ms of no changes
    cursorThrottleTimer.current = setTimeout(() => {
      sendCursorPosition()
    }, 300)
  }

  // Handle sharing document with another user (Phase 7.5)
  const handleShareDocument = async (e) => {
    e.preventDefault()
    setShareLoading(true)
    setShareMessage('')

    try {
      const token = localStorage.getItem('token')
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'

      // Call share API endpoint
      const response = await fetch(`${API_URL}/api/documents/${id}/share`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          email: shareEmail,
          role: shareRole
        })
      })

      const data = await response.json()

      if (data.success) {
        setShareMessage('Document shared successfully!')
        setShareEmail('')
        setShareRole('viewer')

        // Refresh document to get updated collaborators list
        setTimeout(() => {
          fetchDocument()
          setShowShareModal(false)
          setShareMessage('')
        }, 1500)
      } else {
        setShareMessage(data.message || 'Failed to share document')
      }

    } catch (error) {
      console.error('Share document error:', error)
      setShareMessage('Unable to connect to server')
    } finally {
      setShareLoading(false)
    }
  }

  // Handle content changes in the textarea
  // This updates the Yjs document, which automatically syncs to other users
  const handleContentChange = (e) => {
    // Save cursor position before making changes
    const cursorPos = e.target.selectionStart
    cursorPositionRef.current = cursorPos

    if (!ydoc) {
      // If Yjs is not ready, just update local state
      setContent(e.target.value)
      return
    }

    const newContent = e.target.value
    const ytext = ydoc.getText('content')
    const oldContent = ytext.toString()

    // Simple approach: replace entire content
    // Delete all old content and insert new content
    // This is less efficient but easy to understand and always works correctly
    if (newContent !== oldContent) {
      ytext.delete(0, oldContent.length)
      ytext.insert(0, newContent)
    }
  }

  return (
    <div style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto' }}>
      {/* Header with back button and connection status */}
      <div style={{
        marginBottom: '1.5rem',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <button
          onClick={handleBack}
          style={{
            padding: '0.5rem 1rem',
            backgroundColor: '#6c757d',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '0.9rem'
          }}
        >
          ← Back to Documents
        </button>

        {/* Connection status indicators and active users */}
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {/* Socket.IO status - Phase 8.3 enhanced */}
          <div style={{
            padding: '0.5rem 1rem',
            backgroundColor: isConnected ? '#d4edda' : isReconnecting ? '#fff3cd' : '#f8d7da',
            color: isConnected ? '#155724' : isReconnecting ? '#856404' : '#721c24',
            borderRadius: '4px',
            border: `1px solid ${isConnected ? '#c3e6cb' : isReconnecting ? '#ffeaa7' : '#f5c6cb'}`,
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}>
            <span style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: isConnected ? '#28a745' : isReconnecting ? '#ffc107' : '#dc3545',
              animation: isReconnecting ? 'pulse 1.5s ease-in-out infinite' : 'none'
            }}></span>
            {isConnected ? 'Connected' : isReconnecting ? 'Reconnecting...' : 'Disconnected'}
          </div>

          {/* Yjs status */}
          <div style={{
            padding: '0.5rem 1rem',
            backgroundColor: yjsConnected ? '#d4edda' : '#f8d7da',
            color: yjsConnected ? '#155724' : '#721c24',
            borderRadius: '4px',
            border: `1px solid ${yjsConnected ? '#c3e6cb' : '#f5c6cb'}`,
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}>
            <span style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: yjsConnected ? '#28a745' : '#dc3545'
            }}></span>
            Yjs CRDT
          </div>

          {/* Active users */}
          {activeUsers.length > 0 && (
            <div style={{
              padding: '0.5rem 1rem',
              backgroundColor: '#e3f2fd',
              borderRadius: '4px',
              border: '1px solid #90caf9',
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem'
            }}>
              <span style={{ color: '#1976d2', fontWeight: 'bold' }}>
                {activeUsers.length} {activeUsers.length === 1 ? 'user' : 'users'} online
              </span>
              <div style={{ display: 'flex', gap: '0.25rem' }}>
                {activeUsers.slice(0, 5).map((user) => (
                  <div
                    key={user.clientId}
                    title={user.name}
                    style={{
                      width: '20px',
                      height: '20px',
                      borderRadius: '50%',
                      backgroundColor: user.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'white',
                      fontSize: '0.7rem',
                      fontWeight: 'bold',
                      border: '2px solid white',
                      cursor: 'pointer'
                    }}
                  >
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                ))}
                {activeUsers.length > 5 && (
                  <div style={{
                    width: '20px',
                    height: '20px',
                    borderRadius: '50%',
                    backgroundColor: '#666',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'white',
                    fontSize: '0.6rem',
                    border: '2px solid white'
                  }}>
                    +{activeUsers.length - 5}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Loading state */}
      {loading && (
        <div style={{ textAlign: 'center', padding: '3rem', color: '#666' }}>
          Loading document...
        </div>
      )}

      {/* Error state */}
      {error && !loading && (
        <div style={{
          padding: '1rem',
          backgroundColor: '#fee',
          color: '#c33',
          borderRadius: '4px',
          border: '1px solid #fcc',
          marginBottom: '1rem'
        }}>
          {error}
        </div>
      )}

      {/* Document editor */}
      {document && !loading && (
        <>
          {/* Document info section */}
          <div style={{
            padding: '1.5rem',
            backgroundColor: '#f8f9fa',
            borderRadius: '8px',
            border: '1px solid #ddd',
            marginBottom: '1.5rem'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
              <div style={{ flex: 1 }}>
                <h1 style={{ margin: '0 0 0.5rem 0', fontSize: '1.8rem' }}>
                  {document.title}
                </h1>
                <div style={{ fontSize: '0.9rem', color: '#666' }}>
                  <span>Owner: <strong>{document.owner.username}</strong></span>
                  <span style={{ margin: '0 1rem' }}>•</span>
                  <span>Last updated: {formatDate(document.updatedAt)}</span>
                </div>
              </div>

              {/* Share button - Phase 7.5 */}
              {/* Only show if current user is the owner */}
              {document.owner._id === JSON.parse(localStorage.getItem('user') || '{}').userId && (
                <button
                  onClick={() => setShowShareModal(true)}
                  style={{
                    padding: '0.5rem 1rem',
                    backgroundColor: '#007bff',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '0.9rem',
                    marginRight: '1rem'
                  }}
                >
                  Share
                </button>
              )}

              {/* Save status indicator */}
              <div style={{
                padding: '0.5rem 1rem',
                backgroundColor: isSaving ? '#fff3cd' : '#d4edda',
                color: isSaving ? '#856404' : '#155724',
                borderRadius: '4px',
                border: `1px solid ${isSaving ? '#ffeaa7' : '#c3e6cb'}`,
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem'
              }}>
                {isSaving ? (
                  <>
                    <span style={{ fontSize: '0.9rem' }}>⏳</span>
                    Saving...
                  </>
                ) : lastSaved ? (
                  <>
                    <span style={{ fontSize: '0.9rem' }}>✓</span>
                    Saved
                  </>
                ) : (
                  <>
                    <span style={{ fontSize: '0.9rem' }}>✓</span>
                    Auto-save enabled
                  </>
                )}
              </div>
            </div>
          </div>

          {/* View-only mode indicator - Phase 7.6 */}
          {isViewOnly && (
            <div style={{
              padding: '1rem',
              backgroundColor: '#fff3cd',
              color: '#856404',
              borderRadius: '4px',
              border: '1px solid #ffeaa7',
              fontSize: '0.95rem',
              marginBottom: '1rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem'
            }}>
              <span style={{ fontSize: '1.2rem' }}>🔒</span>
              <div>
                <strong>View-Only Mode</strong>
                <div style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>
                  You have read-only access to this document. You can see real-time updates from other users but cannot make edits.
                  {userRole === 'viewer' && ' Contact the owner to request editor access.'}
                </div>
              </div>
            </div>
          )}

          {/* Content editor */}
          <div style={{ marginBottom: '1rem' }}>
            <label style={{
              display: 'block',
              marginBottom: '0.5rem',
              fontSize: '1rem',
              fontWeight: 'bold',
              color: '#333'
            }}>
              Content {isViewOnly && <span style={{ color: '#856404', fontSize: '0.85rem' }}>(Read-Only)</span>}
            </label>
            <div style={{ position: 'relative' }}>
              <TextareaAutosize
                ref={textareaRef}
                value={content}
                onChange={handleContentChange}
                onSelect={handleCursorChange}
                onKeyUp={handleCursorChange}
                onClick={handleCursorChange}
                placeholder={isViewOnly ? "You have view-only access to this document" : "Start typing your document content..."}
                minRows={20}
                readOnly={isViewOnly}
                disabled={isViewOnly}
                style={{
                  width: '100%',
                  padding: '1rem',
                  fontSize: '1rem',
                  fontFamily: 'monospace',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  resize: 'vertical',
                  boxSizing: 'border-box',
                  lineHeight: '1.6',
                  backgroundColor: isViewOnly ? '#f8f9fa' : 'white',
                  cursor: isViewOnly ? 'not-allowed' : 'text'
                }}
              />

              {/* Remote cursor indicators (Phase 6.5 & 6.6) */}
              {/* Show where other users are typing */}
              {Object.entries(remoteCursors).map(([socketId, cursor]) => {
                // Validate cursor data (Phase 6.6 edge cases)
                if (!cursor || cursor.cursorPosition === undefined || !cursor.username || !cursor.color) {
                  return null
                }

                // Skip if cursor position is invalid
                if (cursor.cursorPosition < 0) {
                  return null
                }

                const { line, column } = getCursorLineAndColumn(content, cursor.cursorPosition)

                return (
                  <div
                    key={socketId}
                    style={{
                      position: 'absolute',
                      top: `${line * 1.6 + 1}rem`,
                      left: `${column * 0.6 + 1}rem`,
                      zIndex: 10,
                      pointerEvents: 'none'
                    }}
                  >
                    {/* Cursor line indicator */}
                    <div
                      style={{
                        width: '2px',
                        height: '1.2rem',
                        backgroundColor: cursor.color,
                        position: 'relative'
                      }}
                    >
                      {/* Username label */}
                      <div
                        style={{
                          position: 'absolute',
                          top: '-1.5rem',
                          left: '0',
                          backgroundColor: cursor.color,
                          color: 'white',
                          padding: '0.2rem 0.4rem',
                          borderRadius: '3px',
                          fontSize: '0.7rem',
                          fontWeight: 'bold',
                          whiteSpace: 'nowrap',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                        }}
                      >
                        {cursor.username}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Save message */}
          {saveMessage && (
            <div style={{
              padding: '0.75rem',
              backgroundColor: '#d4edda',
              color: '#155724',
              borderRadius: '4px',
              border: '1px solid #c3e6cb',
              marginBottom: '1rem',
              fontSize: '0.9rem'
            }}>
              {saveMessage}
            </div>
          )}

          {/* Info note */}
          <div style={{
            padding: '1rem',
            backgroundColor: yjsConnected ? '#d4edda' : '#fff3cd',
            color: yjsConnected ? '#155724' : '#856404',
            borderRadius: '4px',
            border: `1px solid ${yjsConnected ? '#c3e6cb' : '#ffeaa7'}`,
            fontSize: '0.9rem',
            marginBottom: '1.5rem'
          }}>
            <strong>{yjsConnected ? 'Real-time Collaboration Active!' : 'Connecting...'}</strong>
            {' '}
            {yjsConnected
              ? 'Changes are automatically synced to all users editing this document.'
              : 'Waiting for real-time connection. Your changes are saved locally.'}
          </div>

          {/* Active Users section from Socket.IO */}
          <div style={{
            padding: '1.5rem',
            backgroundColor: '#f8f9fa',
            borderRadius: '8px',
            border: '1px solid #ddd',
            marginBottom: '1.5rem'
          }}>
            <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem' }}>
              Active Users in Document (Phase 6.2)
            </h3>

            {/* Display Socket.IO users */}
            {socketIoUsers.length === 0 ? (
              <p style={{ margin: 0, color: '#999', fontSize: '0.9rem' }}>
                No users currently viewing this document.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {socketIoUsers.map((user) => {
                  // Generate a random color for each user based on their username
                  const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2']
                  const colorIndex = user.username.charCodeAt(0) % colors.length
                  const userColor = colors[colorIndex]

                  return (
                    <div
                      key={user.socketId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.75rem',
                        backgroundColor: 'white',
                        border: '1px solid #ddd',
                        borderRadius: '6px'
                      }}
                    >
                      {/* Color badge with first letter of username */}
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          backgroundColor: userColor,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'white',
                          fontSize: '0.9rem',
                          fontWeight: 'bold',
                          border: '2px solid white',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                        }}
                      >
                        {user.username.charAt(0).toUpperCase()}
                      </div>

                      {/* User info */}
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 'bold', fontSize: '0.95rem', color: '#333' }}>
                          {user.username}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#666' }}>
                          {user.email}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Test messaging section */}
          <div style={{
            padding: '1.5rem',
            backgroundColor: '#f8f9fa',
            borderRadius: '8px',
            border: '1px solid #ddd'
          }}>
            <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem' }}>
              Test Room Messaging (Phase 4.5)
            </h3>

            {/* Send test message */}
            <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem' }}>
              <input
                type="text"
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSendTestMessage()}
                placeholder="Type a test message..."
                disabled={!isConnected}
                style={{
                  flex: 1,
                  padding: '0.5rem',
                  fontSize: '0.9rem',
                  border: '1px solid #ddd',
                  borderRadius: '4px'
                }}
              />
              <button
                onClick={handleSendTestMessage}
                disabled={!isConnected || !testMessage.trim()}
                style={{
                  padding: '0.5rem 1rem',
                  backgroundColor: isConnected ? '#007bff' : '#ccc',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: isConnected && testMessage.trim() ? 'pointer' : 'not-allowed',
                  fontSize: '0.9rem'
                }}
              >
                Send
              </button>
            </div>

            {/* Received messages */}
            <div>
              <strong style={{ fontSize: '0.9rem', color: '#666' }}>
                Messages in this room:
              </strong>
              <div style={{
                marginTop: '0.5rem',
                maxHeight: '200px',
                overflowY: 'auto',
                backgroundColor: 'white',
                border: '1px solid #ddd',
                borderRadius: '4px',
                padding: '0.5rem'
              }}>
                {receivedMessages.length === 0 ? (
                  <p style={{ margin: 0, color: '#999', fontSize: '0.85rem', padding: '0.5rem' }}>
                    No messages yet. Send a test message to verify room isolation.
                  </p>
                ) : (
                  receivedMessages.map((msg, index) => (
                    <div
                      key={index}
                      style={{
                        padding: '0.5rem',
                        borderBottom: index < receivedMessages.length - 1 ? '1px solid #eee' : 'none',
                        fontSize: '0.85rem'
                      }}
                    >
                      <strong style={{ color: '#007bff' }}>{msg.username}:</strong>{' '}
                      {msg.message}
                      <span style={{ color: '#999', marginLeft: '0.5rem', fontSize: '0.75rem' }}>
                        {new Date(msg.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Collaborators list - Phase 7.5 */}
          {document.collaborators && document.collaborators.length > 0 && (
            <div style={{
              padding: '1.5rem',
              backgroundColor: '#f8f9fa',
              borderRadius: '8px',
              border: '1px solid #ddd',
              marginBottom: '1.5rem'
            }}>
              <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem' }}>
                Collaborators ({document.collaborators.length})
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {document.collaborators.map((collab, index) => (
                  <div
                    key={index}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.75rem',
                      backgroundColor: 'white',
                      border: '1px solid #ddd',
                      borderRadius: '6px'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 'bold', fontSize: '0.95rem', color: '#333' }}>
                        {collab.user.username}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#666' }}>
                        {collab.user.email}
                      </div>
                    </div>
                    <div
                      style={{
                        padding: '0.25rem 0.75rem',
                        backgroundColor: collab.role === 'editor' ? '#d4edda' : '#fff3cd',
                        color: collab.role === 'editor' ? '#155724' : '#856404',
                        borderRadius: '12px',
                        fontSize: '0.8rem',
                        fontWeight: 'bold',
                        border: `1px solid ${collab.role === 'editor' ? '#c3e6cb' : '#ffeaa7'}`
                      }}
                    >
                      {collab.role}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Share modal - Phase 7.5 */}
          {showShareModal && (
            <div style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(0,0,0,0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000
            }}>
              <div style={{
                backgroundColor: 'white',
                padding: '2rem',
                borderRadius: '8px',
                maxWidth: '500px',
                width: '90%',
                boxShadow: '0 4px 6px rgba(0,0,0,0.1)'
              }}>
                <h2 style={{ margin: '0 0 1.5rem 0', fontSize: '1.5rem' }}>
                  Share Document
                </h2>

                <form onSubmit={handleShareDocument}>
                  {/* Email input */}
                  <div style={{ marginBottom: '1rem' }}>
                    <label style={{
                      display: 'block',
                      marginBottom: '0.5rem',
                      fontSize: '0.9rem',
                      fontWeight: 'bold',
                      color: '#333'
                    }}>
                      Email or Username
                    </label>
                    <input
                      type="text"
                      value={shareEmail}
                      onChange={(e) => setShareEmail(e.target.value)}
                      placeholder="Enter email or username"
                      required
                      style={{
                        width: '100%',
                        padding: '0.75rem',
                        fontSize: '1rem',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>

                  {/* Role select */}
                  <div style={{ marginBottom: '1.5rem' }}>
                    <label style={{
                      display: 'block',
                      marginBottom: '0.5rem',
                      fontSize: '0.9rem',
                      fontWeight: 'bold',
                      color: '#333'
                    }}>
                      Role
                    </label>
                    <select
                      value={shareRole}
                      onChange={(e) => setShareRole(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.75rem',
                        fontSize: '1rem',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        boxSizing: 'border-box'
                      }}
                    >
                      <option value="viewer">Viewer (can only view)</option>
                      <option value="editor">Editor (can edit)</option>
                    </select>
                  </div>

                  {/* Share message */}
                  {shareMessage && (
                    <div style={{
                      padding: '0.75rem',
                      backgroundColor: shareMessage.includes('success') ? '#d4edda' : '#f8d7da',
                      color: shareMessage.includes('success') ? '#155724' : '#721c24',
                      borderRadius: '4px',
                      border: `1px solid ${shareMessage.includes('success') ? '#c3e6cb' : '#f5c6cb'}`,
                      marginBottom: '1rem',
                      fontSize: '0.9rem'
                    }}>
                      {shareMessage}
                    </div>
                  )}

                  {/* Buttons */}
                  <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setShowShareModal(false)
                        setShareEmail('')
                        setShareRole('viewer')
                        setShareMessage('')
                      }}
                      disabled={shareLoading}
                      style={{
                        padding: '0.75rem 1.5rem',
                        backgroundColor: '#6c757d',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: shareLoading ? 'not-allowed' : 'pointer',
                        fontSize: '0.9rem'
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={shareLoading}
                      style={{
                        padding: '0.75rem 1.5rem',
                        backgroundColor: shareLoading ? '#ccc' : '#007bff',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: shareLoading ? 'not-allowed' : 'pointer',
                        fontSize: '0.9rem'
                      }}
                    >
                      {shareLoading ? 'Sharing...' : 'Share'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      {/* Phase 8.3 - CSS for reconnecting pulse animation */}
      <style>{`
        @keyframes pulse {
          0%, 100% {
            opacity: 1;
            transform: scale(1);
          }
          50% {
            opacity: 0.5;
            transform: scale(1.2);
          }
        }
      `}</style>
    </div>
  )
}

export default Editor
