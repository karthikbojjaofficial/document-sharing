import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

function Home() {
  const [user, setUser] = useState(null)
  const [documents, setDocuments] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // States for create document modal
  const [showModal, setShowModal] = useState(false)
  const [newDocTitle, setNewDocTitle] = useState('')
  const [createLoading, setCreateLoading] = useState(false)
  const [createError, setCreateError] = useState('')

  const navigate = useNavigate()

  // Check if user is logged in
  useEffect(() => {
    const storedUser = localStorage.getItem('user')
    if (storedUser) {
      setUser(JSON.parse(storedUser))
    }
  }, [])

  // Fetch documents when user is logged in
  useEffect(() => {
    if (user) {
      fetchDocuments()
    }
  }, [user])

  // Fetch documents from API
  const fetchDocuments = async () => {
    setLoading(true)
    setError('')

    try {
      const token = localStorage.getItem('token')
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'

      const response = await fetch(`${API_URL}/api/documents`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      const data = await response.json()

      if (data.success) {
        setDocuments(data.documents)
      } else {
        setError(data.message || 'Failed to fetch documents')
      }
    } catch (err) {
      setError('Unable to connect to server')
      console.error('Fetch documents error:', err)
    } finally {
      setLoading(false)
    }
  }

  // Handle logout
  const handleLogout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    setUser(null)
    setDocuments([])
    navigate('/login')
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

  // Open the create document modal
  const handleOpenModal = () => {
    setShowModal(true)
    setNewDocTitle('')
    setCreateError('')
  }

  // Close the create document modal
  const handleCloseModal = () => {
    setShowModal(false)
    setNewDocTitle('')
    setCreateError('')
  }

  // Create a new document
  const handleCreateDocument = async (e) => {
    e.preventDefault()

    // Validate title
    if (!newDocTitle.trim()) {
      setCreateError('Please enter a document title')
      return
    }

    setCreateLoading(true)
    setCreateError('')

    try {
      const token = localStorage.getItem('token')
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'

      const response = await fetch(`${API_URL}/api/documents`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          title: newDocTitle.trim()
        })
      })

      const data = await response.json()

      if (data.success) {
        // Close modal
        handleCloseModal()

        // Refresh the documents list
        fetchDocuments()
      } else {
        setCreateError(data.message || 'Failed to create document')
      }
    } catch (err) {
      setCreateError('Unable to connect to server')
      console.error('Create document error:', err)
    } finally {
      setCreateLoading(false)
    }
  }

  return (
    <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
      <h1 style={{ textAlign: 'center' }}>Collaborative Editor</h1>

      {user ? (
        <>
          {/* User info section */}
          <div style={{
            padding: '1rem',
            backgroundColor: '#e8f4fd',
            borderRadius: '8px',
            border: '1px solid #b3d9f2',
            marginBottom: '2rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <div>
              <strong>{user.username}</strong> ({user.email})
            </div>
            <button
              onClick={handleLogout}
              style={{
                padding: '0.5rem 1rem',
                backgroundColor: '#dc3545',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Logout
            </button>
          </div>

          {/* Documents section */}
          <div>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '1rem'
            }}>
              <h2>My Documents</h2>
              <button
                onClick={handleOpenModal}
                style={{
                  padding: '0.5rem 1rem',
                  backgroundColor: '#28a745',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                + New Document
              </button>
            </div>

            {/* Loading state */}
            {loading && (
              <p style={{ textAlign: 'center', color: '#666' }}>Loading documents...</p>
            )}

            {/* Error state */}
            {error && (
              <div style={{
                padding: '1rem',
                backgroundColor: '#fee',
                color: '#c33',
                borderRadius: '4px',
                border: '1px solid #fcc'
              }}>
                {error}
              </div>
            )}

            {/* Documents list */}
            {!loading && !error && documents.length === 0 && (
              <p style={{ textAlign: 'center', color: '#666', padding: '2rem' }}>
                No documents yet. Click "New Document" to create one!
              </p>
            )}

            {!loading && !error && documents.length > 0 && (
              <div style={{
                border: '1px solid #ddd',
                borderRadius: '8px',
                overflow: 'hidden'
              }}>
                {documents.map((doc) => {
                  // Phase 7.7 - Check if current user is the owner
                  const isOwner = doc.owner.id === user.userId
                  const userRole = isOwner ? 'Owner' : 'Collaborator'

                  return (
                    <div
                      key={doc.id}
                      style={{
                        padding: '1rem',
                        borderBottom: '1px solid #ddd',
                        backgroundColor: 'white',
                        transition: 'background-color 0.2s'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8f9fa'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'white'}
                    >
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '1rem'
                      }}>
                        {/* Document info - clickable to open */}
                        <div
                          style={{ flex: 1, cursor: 'pointer' }}
                          onClick={() => navigate(`/editor/${doc.id}`)}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
                            <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{doc.title}</h3>
                            {/* Role badge - Phase 7.7 */}
                            <span style={{
                              padding: '0.25rem 0.5rem',
                              backgroundColor: isOwner ? '#d4edda' : '#d1ecf1',
                              color: isOwner ? '#155724' : '#0c5460',
                              borderRadius: '12px',
                              fontSize: '0.75rem',
                              fontWeight: 'bold',
                              border: `1px solid ${isOwner ? '#c3e6cb' : '#bee5eb'}`
                            }}>
                              {userRole}
                            </span>
                          </div>
                          <p style={{ margin: 0, fontSize: '0.9rem', color: '#666' }}>
                            by {doc.owner.username}
                          </p>
                        </div>

                        {/* Date and actions */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                          <div style={{ textAlign: 'right', fontSize: '0.85rem', color: '#999' }}>
                            <div>Updated:</div>
                            <div>{formatDate(doc.updatedAt)}</div>
                          </div>

                          {/* Delete button - Phase 7.7 - Only show for owners */}
                          {isOwner && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                // TODO: Implement delete functionality
                                alert('Delete functionality coming soon!')
                              }}
                              style={{
                                padding: '0.5rem 0.75rem',
                                backgroundColor: '#dc3545',
                                color: 'white',
                                border: 'none',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                fontSize: '0.85rem'
                              }}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </>
      ) : (
        <div style={{ textAlign: 'center', marginTop: '3rem' }}>
          <p>Please login to access your documents</p>
          <div style={{ marginTop: '1.5rem' }}>
            <button
              onClick={() => navigate('/login')}
              style={{
                marginRight: '1rem',
                padding: '0.75rem 1.5rem',
                fontSize: '1rem'
              }}
            >
              Login
            </button>
            <button
              onClick={() => navigate('/register')}
              style={{
                padding: '0.75rem 1.5rem',
                fontSize: '1rem',
                backgroundColor: '#28a745'
              }}
            >
              Register
            </button>
          </div>
        </div>
      )}

      {/* Create Document Modal */}
      {showModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1000
        }}>
          <div style={{
            backgroundColor: 'white',
            padding: '2rem',
            borderRadius: '8px',
            width: '90%',
            maxWidth: '500px',
            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)'
          }}>
            <h2 style={{ marginTop: 0 }}>Create New Document</h2>

            <form onSubmit={handleCreateDocument}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>
                  Document Title
                </label>
                <input
                  type="text"
                  value={newDocTitle}
                  onChange={(e) => setNewDocTitle(e.target.value)}
                  placeholder="Enter document title"
                  maxLength={200}
                  style={{
                    width: '100%',
                    padding: '0.5rem',
                    fontSize: '1rem',
                    border: '1px solid #ddd',
                    borderRadius: '4px',
                    boxSizing: 'border-box'
                  }}
                  disabled={createLoading}
                  autoFocus
                />
              </div>

              {/* Error message */}
              {createError && (
                <div style={{
                  padding: '0.75rem',
                  backgroundColor: '#fee',
                  color: '#c33',
                  borderRadius: '4px',
                  border: '1px solid #fcc',
                  marginBottom: '1rem',
                  fontSize: '0.9rem'
                }}>
                  {createError}
                </div>
              )}

              {/* Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={createLoading}
                  style={{
                    padding: '0.5rem 1rem',
                    backgroundColor: '#6c757d',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: createLoading ? 'not-allowed' : 'pointer',
                    opacity: createLoading ? 0.6 : 1
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createLoading}
                  style={{
                    padding: '0.5rem 1rem',
                    backgroundColor: '#28a745',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: createLoading ? 'not-allowed' : 'pointer',
                    opacity: createLoading ? 0.6 : 1
                  }}
                >
                  {createLoading ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default Home
