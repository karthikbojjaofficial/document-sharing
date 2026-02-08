// Phase 8.2 - Reusable Error Message Component
// Shows user-friendly error messages with consistent styling

function ErrorMessage({ message, onRetry }) {
  if (!message) return null

  return (
    <div style={{
      padding: '1rem',
      backgroundColor: '#fee',
      color: '#c33',
      borderRadius: '4px',
      border: '1px solid #fcc',
      marginBottom: '1rem'
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem'
      }}>
        <div style={{ flex: 1 }}>
          <strong style={{ display: 'block', marginBottom: '0.25rem' }}>
            Error
          </strong>
          <span style={{ fontSize: '0.9rem' }}>
            {message}
          </span>
        </div>

        {/* Show retry button if onRetry function is provided */}
        {onRetry && (
          <button
            onClick={onRetry}
            style={{
              padding: '0.5rem 1rem',
              backgroundColor: '#dc3545',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '0.85rem',
              whiteSpace: 'nowrap'
            }}
          >
            Retry
          </button>
        )}
      </div>
    </div>
  )
}

export default ErrorMessage
