const mongoose = require('mongoose');

// Connect to MongoDB
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);

    // Phase 8.1 - Handle MongoDB connection errors after initial connection
    mongoose.connection.on('error', (error) => {
      console.error('MongoDB connection error:', error);
      console.error('Error details:', error.message);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('MongoDB disconnected. Attempting to reconnect...');
    });

    mongoose.connection.on('reconnected', () => {
      console.log('MongoDB reconnected successfully');
    });

  } catch (error) {
    console.error('Error connecting to MongoDB:', error);
    console.error('Error details:', error.message);
    console.error('Stack trace:', error.stack);
    console.error('MongoDB URI (without credentials):', process.env.MONGODB_URI ? 'Set' : 'Not set');

    // Exit process if cannot connect to database
    process.exit(1);
  }
};

module.exports = connectDB;
