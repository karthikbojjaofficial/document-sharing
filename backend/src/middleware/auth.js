const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Middleware to verify JWT token and protect routes
const authenticateToken = async (req, res, next) => {
  try {
    // Get token from Authorization header
    // Expected format: "Bearer <token>"
    const authHeader = req.headers['authorization'];

    // Check if authorization header exists
    if (!authHeader) {
      return res.status(401).json({
        success: false,
        message: 'No token provided. Please login to access this resource.'
      });
    }

    // Extract token from "Bearer <token>"
    const token = authHeader.split(' ')[1];

    // Check if token exists after splitting
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token format. Use: Bearer <token>'
      });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Token is valid - extract user info from decoded payload
    // The decoded object contains: userId, email, username (from login endpoint)
    req.user = {
      userId: decoded.userId,
      email: decoded.email,
      username: decoded.username
    };

    // Optionally, fetch full user details from database
    // This ensures user still exists and hasn't been deleted
    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User not found. Token may be invalid.'
      });
    }

    // User is authenticated - proceed to next middleware/route
    next();

  } catch (error) {
    // Handle different JWT errors
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token. Please login again.'
      });
    }

    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token has expired. Please login again.'
      });
    }

    // Handle other errors
    console.error('Auth middleware error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error during authentication',
      error: error.message
    });
  }
};

// Phase 7.3 - Check Permissions Middleware
// Middleware to check if user can access a document (view permission)
// User must be either owner or collaborator
const checkDocumentAccess = async (req, res, next) => {
  try {
    const Document = require('../models/Document');
    const documentId = req.params.id;

    // Find the document
    const document = await Document.findById(documentId);

    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }

    // Check if user is owner
    const isOwner = document.owner.toString() === req.user.userId;

    // Check if user is collaborator
    const isCollaborator = document.collaborators.some(
      collab => collab.user.toString() === req.user.userId
    );

    // User must be either owner or collaborator
    if (!isOwner && !isCollaborator) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to access this document'
      });
    }

    // Attach document to request for use in route handler
    req.document = document;

    // User has access - proceed to next middleware/route
    next();

  } catch (error) {
    console.error('Check document access error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error checking document permissions',
      error: error.message
    });
  }
};

// Phase 7.3 - Check Edit Permissions Middleware
// Middleware to check if user can edit a document
// User must be owner OR collaborator with 'editor' role (not 'viewer')
const checkDocumentEdit = async (req, res, next) => {
  try {
    const Document = require('../models/Document');
    const documentId = req.params.id;

    // Find the document
    const document = await Document.findById(documentId);

    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }

    // Check if user is owner (owners can always edit)
    const isOwner = document.owner.toString() === req.user.userId;

    if (isOwner) {
      // Owner has full edit permission
      req.document = document;
      return next();
    }

    // Check if user is collaborator with editor role
    const collaborator = document.collaborators.find(
      collab => collab.user.toString() === req.user.userId
    );

    if (!collaborator) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to access this document'
      });
    }

    // Check if collaborator has editor role
    if (collaborator.role !== 'editor') {
      return res.status(403).json({
        success: false,
        message: 'You only have view permission for this document. Editor role required to make changes.'
      });
    }

    // Attach document to request for use in route handler
    req.document = document;

    // User has edit permission - proceed to next middleware/route
    next();

  } catch (error) {
    console.error('Check document edit error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error checking document edit permissions',
      error: error.message
    });
  }
};

module.exports = {
  authenticateToken,
  checkDocumentAccess,
  checkDocumentEdit
};
