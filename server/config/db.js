import mongoose from 'mongoose';

let memoryServer = null;

const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/Parkease';

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 3000,
    });
    console.log(`MongoDB Connected: ${conn.connection.host} (${conn.connection.name})`);
    return { inMemory: false };
  } catch (error) {
    console.warn(`MongoDB unavailable at ${mongoUri} (${error.message}). Trying in-memory MongoDB fallback...`);
    try {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create();
      const memUri = memoryServer.getUri();
      const conn = await mongoose.connect(memUri);
      console.log(`In-Memory MongoDB Connected: ${conn.connection.host}`);
      return { inMemory: true };
    } catch (memError) {
      console.error(
        `In-Memory MongoDB fallback failed (${memError.message}).\n` +
          `Please ensure MongoDB is running locally at mongodb://localhost:27017/parkease ` +
          `or set a MongoDB Atlas MONGO_URI in server/.env.`
      );
      process.exit(1);
    }
  }
};

export const disconnectDB = async () => {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
};

export default connectDB;
