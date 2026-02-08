import { Routes, Route } from 'react-router-dom'
import Home from './pages/Home'
import Login from './pages/Login'
import Register from './pages/Register'
import Editor from './pages/Editor'
import ErrorBoundary from './components/ErrorBoundary'
import './App.css'

function App() {
  return (
    // Phase 8.2 - Wrap app with ErrorBoundary to catch JavaScript errors
    <ErrorBoundary>
      <div className="app">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/editor/:id" element={<Editor />} />
        </Routes>
      </div>
    </ErrorBoundary>
  )
}

export default App
