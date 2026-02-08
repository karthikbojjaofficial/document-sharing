const express = require('express');
const router = express.Router();
const Document = require('../models/Document');
const User = require('../models/User');
const { authenticateToken } = require('../middleware/auth');

// POST /api/documents
// Create a new document (protected route)
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { title, content } = req.body;

    // Validate input
    if (!title) {
      return res.status(400).json({
        success: false,
        message: 'Document title is required'
      });
    }

    // Check title length
    if (title.length > 200) {
      return res.status(400).json({
        success: false,
        message: 'Title must be 200 characters or less'
      });
    }

    // Create new document
    // req.user.userId comes from the authenticateToken middleware
    const document = new Document({
      title: title.trim(),
      content: content || '',  // Use provided content or empty string
      owner: req.user.userId
    });

    // Save document to MongoDB
    await document.save();

    // Return success response with document info
    res.status(201).json({
      success: true,
      message: 'Document created successfully',
      document: {
        id: document._id,
        title: document.title,
        content: document.content,
        owner: document.owner,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt
      }
    });

  } catch (error) {
    console.error('Create document error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error creating document',
      error: error.message
    });
  }
});

// GET /api/documents
// Get all documents where user is owner or collaborator (protected route)
router.get('/', authenticateToken, async (req, res) => {
  try {
    // Find documents where:
    // 1. User is the owner, OR
    // 2. User is in the collaborators array
    const documents = await Document.find({
      $or: [
        { owner: req.user.userId },                    // User is owner
        { 'collaborators.user': req.user.userId }      // User is collaborator
      ]
    })
    .sort({ updatedAt: -1 })  // Sort by most recently updated (descending)
    .select('title owner createdAt updatedAt')  // Only return needed fields
    .populate('owner', 'username email');  // Include owner details

    // Return list of documents
    res.status(200).json({
      success: true,
      count: documents.length,
      documents: documents.map(doc => ({
        id: doc._id,
        title: doc.title,
        owner: {
          id: doc.owner._id,
          username: doc.owner.username,
          email: doc.owner.email
        },
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt
      }))
    });

  } catch (error) {
    console.error('List documents error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching documents',
      error: error.message
    });
  }
});

// GET /api/documents/:id
// Get a single document by ID (protected route)
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const documentId = req.params.id;

    // Find the document by ID
    const document = await Document.findById(documentId)
      .populate('owner', 'username email')  // Include owner details
      .populate('collaborators.user', 'username email');  // Include collaborator details

    // Check if document exists
    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }

    // Check if user has access to this document
    // User must be either the owner OR a collaborator
    const isOwner = document.owner._id.toString() === req.user.userId;
    const isCollaborator = document.collaborators.some(
      collab => collab.user._id.toString() === req.user.userId
    );

    if (!isOwner && !isCollaborator) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to access this document'
      });
    }

    // Return the full document with content
    res.status(200).json({
      success: true,
      document: {
        id: document._id,
        title: document.title,
        content: document.content,
        owner: {
          id: document.owner._id,
          username: document.owner.username,
          email: document.owner.email
        },
        collaborators: document.collaborators.map(collab => ({
          user: {
            id: collab.user._id,
            username: collab.user.username,
            email: collab.user.email
          },
          role: collab.role,
          addedAt: collab.addedAt
        })),
        createdAt: document.createdAt,
        updatedAt: document.updatedAt
      }
    });

  } catch (error) {
    console.error('Get document error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching document',
      error: error.message
    });
  }
});

// POST /api/documents/:id/share
// Share a document with another user (protected route)
// Phase 7.2 - Share Document Endpoint
router.post('/:id/share', authenticateToken, async (req, res) => {
  try {
    const documentId = req.params.id;
    const { email, username, role } = req.body;

    // Validate input - need either email or username
    if (!email && !username) {
      return res.status(400).json({
        success: false,
        message: 'Email or username is required'
      });
    }

    // Validate role
    if (!role || (role !== 'editor' && role !== 'viewer')) {
      return res.status(400).json({
        success: false,
        message: 'Role must be either "editor" or "viewer"'
      });
    }

    // Find the document
    const document = await Document.findById(documentId);

    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }

    // Check if the requesting user is the owner
    // Only owners can share documents
    if (document.owner.toString() !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message: 'Only the document owner can share it with others'
      });
    }

    // Find the user to share with by email or username
    const userToShare = await User.findOne({
      $or: [
        { email: email },
        { username: username }
      ]
    });

    if (!userToShare) {
      return res.status(404).json({
        success: false,
        message: 'User not found with the provided email or username'
      });
    }

    // Check if user is trying to share with themselves
    if (userToShare._id.toString() === req.user.userId) {
      return res.status(400).json({
        success: false,
        message: 'You cannot share a document with yourself'
      });
    }

    // Check if user is already a collaborator
    const isAlreadyCollaborator = document.collaborators.some(
      collab => collab.user.toString() === userToShare._id.toString()
    );

    if (isAlreadyCollaborator) {
      return res.status(400).json({
        success: false,
        message: 'This user is already a collaborator on this document'
      });
    }

    // Add user to collaborators array
    document.collaborators.push({
      user: userToShare._id,
      role: role,
      addedAt: new Date()
    });

    // Save the document
    await document.save();

    // Return success response
    res.status(200).json({
      success: true,
      message: 'Document shared successfully',
      collaborator: {
        user: {
          id: userToShare._id,
          username: userToShare.username,
          email: userToShare.email
        },
        role: role,
        addedAt: new Date()
      }
    });

  } catch (error) {
    console.error('Share document error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error sharing document',
      error: error.message
    });
  }
});

module.exports = router;
