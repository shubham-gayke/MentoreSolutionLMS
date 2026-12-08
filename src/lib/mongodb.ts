import dns from "dns";
import { Binary, Db, MongoClient, ObjectId } from "mongodb";
import { AWS_DRIVE_PLAYLIST } from "./constants";
import type { LectureNoteDTO, NoteFormat, VideoPlaylistDTO } from "./types";

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super(
      "MONGODB_URI is not configured. Paste your MongoDB Atlas connection string into .env (or Vercel Environment Variables)."
    );
    this.name = "DatabaseNotConfiguredError";
  }
}

export interface LectureNoteDoc {
  _id?: ObjectId;
  title: string;
  subject: string;
  description: string;
  fileName: string;
  mimeType: string;
  format: NoteFormat;
  sizeBytes: number;
  totalChunks: number;
  uploadStatus: "uploading" | "ready";
  published: boolean;
  uploadedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface LectureChunkDoc {
  _id?: ObjectId;
  noteId: ObjectId;
  chunkIndex: number;
  data: Binary;
  sizeBytes: number;
  createdAt: Date;
}

export interface VideoPlaylistDoc {
  _id?: ObjectId;
  title: string;
  topic: string;
  description: string;
  driveUrl: string;
  isPrimary: boolean;
  createdAt: Date;
}

interface GlobalMongoCache {
  clientPromise?: Promise<MongoClient>;
  indexesReady?: boolean;
  seededPlaylists?: boolean;
}

const globalForMongo = globalThis as typeof globalThis & {
  __personalLmsMongo?: GlobalMongoCache;
};

function getMongoCache(): GlobalMongoCache {
  if (!globalForMongo.__personalLmsMongo) {
    globalForMongo.__personalLmsMongo = {};
  }
  return globalForMongo.__personalLmsMongo;
}

export function isDatabaseConfigured(): boolean {
  const uri = process.env.MONGODB_URI?.trim();
  return Boolean(uri && (uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://")));
}

async function connectMongoClient(uri: string): Promise<MongoClient> {
  const options = {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 8000,
  };

  try {
    return await new MongoClient(uri, options).connect();
  } catch (err) {
    const code = (err as { code?: string })?.code;
    const message = err instanceof Error ? err.message : "";
    if (
      uri.startsWith("mongodb+srv://") &&
      (code === "ECONNREFUSED" ||
        code === "ETIMEOUT" ||
        message.includes("querySrv"))
    ) {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
      return await new MongoClient(uri, options).connect();
    }
    throw err;
  }
}

export async function getDatabase(): Promise<Db> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri || (!uri.startsWith("mongodb://") && !uri.startsWith("mongodb+srv://"))) {
    throw new DatabaseNotConfiguredError();
  }

  const cache = getMongoCache();
  if (!cache.clientPromise) {
    cache.clientPromise = connectMongoClient(uri).catch((err) => {
      cache.clientPromise = undefined;
      throw err;
    });
  }

  const client = await cache.clientPromise;
  const dbName = process.env.MONGODB_DB?.trim() || "personal_lms";
  const db = client.db(dbName);

  if (!cache.indexesReady) {
    await Promise.all([
      db
        .collection<LectureChunkDoc>("lecture_chunks")
        .createIndex({ noteId: 1, chunkIndex: 1 }, { unique: true }),
      db
        .collection<LectureNoteDoc>("lecture_notes")
        .createIndex({ uploadStatus: 1, published: 1, createdAt: -1 }),
      db
        .collection<VideoPlaylistDoc>("video_playlists")
        .createIndex({ driveUrl: 1 }, { unique: true }),
    ]);
    cache.indexesReady = true;
  }

  if (!cache.seededPlaylists) {
    await db.collection<VideoPlaylistDoc>("video_playlists").updateOne(
      { driveUrl: AWS_DRIVE_PLAYLIST.driveUrl },
      {
        $setOnInsert: {
          title: AWS_DRIVE_PLAYLIST.title,
          topic: AWS_DRIVE_PLAYLIST.topic,
          description: AWS_DRIVE_PLAYLIST.description,
          driveUrl: AWS_DRIVE_PLAYLIST.driveUrl,
          isPrimary: true,
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );
    cache.seededPlaylists = true;
  }

  return db;
}

export function toLectureNoteDTO(doc: LectureNoteDoc): LectureNoteDTO {
  return {
    id: doc._id ? doc._id.toHexString() : "",
    title: doc.title,
    subject: doc.subject,
    description: doc.description,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    format: doc.format,
    sizeBytes: doc.sizeBytes,
    totalChunks: doc.totalChunks,
    published: doc.published,
    uploadedBy: doc.uploadedBy,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function toVideoPlaylistDTO(doc: VideoPlaylistDoc): VideoPlaylistDTO {
  return {
    id: doc._id ? doc._id.toHexString() : "",
    title: doc.title,
    topic: doc.topic,
    description: doc.description,
    driveUrl: doc.driveUrl,
    isPrimary: doc.isPrimary,
    createdAt: doc.createdAt.toISOString(),
  };
}
