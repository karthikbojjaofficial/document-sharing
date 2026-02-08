// API base URL from environment variable
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'

// Test health endpoint
export const checkHealth = async () => {
  try {
    const response = await fetch(`${API_URL}/api/health`)
    const data = await response.json()
    return data
  } catch (error) {
    console.error('Health check failed:', error)
    throw error
  }
}
