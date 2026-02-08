// Phase 8.2 - API utility functions with better error handling

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'

// Helper function to make API calls with consistent error handling
export const apiCall = async (endpoint, options = {}) => {
  try {
    // Get token from localStorage if not provided
    const token = options.token || localStorage.getItem('token')

    // Set up default headers
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    }

    // Add authorization header if token exists
    if (token) {
      headers['Authorization'] = `Bearer ${token}`
    }

    // Make the API call
    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers
    })

    // Parse JSON response
    const data = await response.json()

    // If response is not ok, throw error with message from server
    if (!response.ok) {
      throw new Error(data.message || `HTTP error ${response.status}`)
    }

    return data

  } catch (error) {
    // Handle different types of errors

    // Network error (no internet, server down, etc.)
    if (error.message === 'Failed to fetch' || error.name === 'TypeError') {
      throw new Error('Unable to connect to server. Please check your internet connection.')
    }

    // Timeout error
    if (error.name === 'AbortError') {
      throw new Error('Request timed out. Please try again.')
    }

    // Other errors (validation, auth, etc.)
    throw error
  }
}

// Helper function to handle API errors in components
export const handleApiError = (error, setError) => {
  console.error('API error:', error)

  // Set user-friendly error message
  if (error.message) {
    setError(error.message)
  } else {
    setError('An unexpected error occurred. Please try again.')
  }
}

// Export API_URL for direct use if needed
export { API_URL }
