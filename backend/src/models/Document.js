const mongoose = require('mongoose');

// Document Schema
const documentSchema = new mongoose.Schema({
  // Document title
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },

  // Document content (stored as plain text for now)
  content: {
    type: String,
    default: ''
  },

  // Owner of the document (reference to User)
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  // Collaborators with their roles
  // Each collaborator has: userId, role (editor/viewer), addedAt
  collaborators: [
    {
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      role: {
        type: String,
        enum: ['editor', 'viewer'],
        default: 'viewer'
      },
      addedAt: {
        type: Date,
        default: Date.now
      }
    }
  ],

  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Update the updatedAt field before saving
documentSchema.pre('save', function() {
  this.updatedAt = Date.now();
});

const Document = mongoose.model('Document', documentSchema);

module.exports = Document;
