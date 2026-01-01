import sqlite3 from 'sqlite3';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs';

const dbPath = path.join(__dirname, '../data/social_media.db');
const dbDir = path.dirname(dbPath);

// Ensure directory exists
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err);
  } else {
    console.log('Database connection opened');
  }
});

// Enable foreign keys
db.run('PRAGMA foreign_keys = ON');

// Promisified database functions
export const dbRun = (sql: string, params: any[] = []): Promise<sqlite3.RunResult> => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this);
      }
    });
  });
};

export const dbGet = (sql: string, params: any[] = []): Promise<any> => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
};

export const dbAll = (sql: string, params: any[] = []): Promise<any[]> => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
};

export async function initDatabase() {
  try {
    // Users table
    await dbRun(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        profile_picture TEXT,
        bio TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

  // Groups table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      cover_image TEXT,
      created_by TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id)
    )
  `);

  // Group members table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS group_members (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT DEFAULT 'member',
      joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (group_id) REFERENCES groups(id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(group_id, user_id)
    )
  `);

  // Group invitations table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS group_invitations (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      inviter_id TEXT NOT NULL,
      invitee_id TEXT,
      invitee_email TEXT,
      invite_token TEXT UNIQUE,
      status TEXT DEFAULT 'pending',
      expires_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (group_id) REFERENCES groups(id),
      FOREIGN KEY (inviter_id) REFERENCES users(id),
      FOREIGN KEY (invitee_id) REFERENCES users(id)
    )
  `);

  // Feed posts table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS feed_posts (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      content TEXT,
      post_type TEXT DEFAULT 'text',
      event_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (group_id) REFERENCES groups(id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (event_id) REFERENCES group_events(id)
    )
  `);

  // Post attachments (photos, etc.)
  await dbRun(`
    CREATE TABLE IF NOT EXISTS post_attachments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_type TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (post_id) REFERENCES feed_posts(id)
    )
  `);

  // Polls table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS polls (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      question TEXT NOT NULL,
      expires_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (post_id) REFERENCES feed_posts(id)
    )
  `);

  // Poll options table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS poll_options (
      id TEXT PRIMARY KEY,
      poll_id TEXT NOT NULL,
      option_text TEXT NOT NULL,
      FOREIGN KEY (poll_id) REFERENCES polls(id)
    )
  `);

  // Poll votes table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS poll_votes (
      id TEXT PRIMARY KEY,
      poll_id TEXT NOT NULL,
      option_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (poll_id) REFERENCES polls(id),
      FOREIGN KEY (option_id) REFERENCES poll_options(id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(poll_id, user_id)
    )
  `);

  // Group events (calendar) table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS group_events (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      created_by TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      event_date DATETIME NOT NULL,
      location TEXT,
      cover_image TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (group_id) REFERENCES groups(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    )
  `);

  // Event comments table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS event_comments (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (event_id) REFERENCES group_events(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // Event attendees table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS event_attendees (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      status TEXT DEFAULT 'going',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (event_id) REFERENCES group_events(id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(event_id, user_id)
    )
  `);

  // Post reactions table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS post_reactions (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      emoji TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (post_id) REFERENCES feed_posts(id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(post_id, user_id, emoji)
    )
  `);

  // Post replies table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS post_replies (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (post_id) REFERENCES feed_posts(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // Migration: Add event_id column to feed_posts if it doesn't exist
  try {
    const tableInfo = await dbAll('PRAGMA table_info(feed_posts)');
    const hasEventId = tableInfo.some((col: any) => col.name === 'event_id');
    
    if (!hasEventId) {
      await dbRun('ALTER TABLE feed_posts ADD COLUMN event_id TEXT');
      await dbRun('CREATE INDEX IF NOT EXISTS idx_feed_posts_event_id ON feed_posts(event_id)');
      console.log('Added event_id column to feed_posts table');
    }
  } catch (error) {
    console.error('Error checking/adding event_id column:', error);
  }

  // Migration: Add cover_image column to group_events if it doesn't exist
  try {
    const tableInfo = await dbAll('PRAGMA table_info(group_events)');
    const hasCoverImage = tableInfo.some((col: any) => col.name === 'cover_image');
    
    if (!hasCoverImage) {
      await dbRun('ALTER TABLE group_events ADD COLUMN cover_image TEXT');
      console.log('Added cover_image column to group_events table');
    }
  } catch (error) {
    console.error('Error checking/adding cover_image column:', error);
  }

  // Migration: Add edit history columns to feed_posts if they don't exist
  try {
    const tableInfo = await dbAll('PRAGMA table_info(feed_posts)');
    const hasOriginalContent = tableInfo.some((col: any) => col.name === 'original_content');
    const hasUpdatedAt = tableInfo.some((col: any) => col.name === 'updated_at');

    if (!hasOriginalContent) {
      await dbRun('ALTER TABLE feed_posts ADD COLUMN original_content TEXT');
      console.log('Added original_content column to feed_posts table');
    }

    if (!hasUpdatedAt) {
      await dbRun('ALTER TABLE feed_posts ADD COLUMN updated_at DATETIME');
      console.log('Added updated_at column to feed_posts table');
    }
  } catch (error) {
    console.error('Error checking/adding edit history columns to feed_posts:', error);
  }

  // Migration: Add end_date column to group_events if it doesn't exist
  try {
    const tableInfo = await dbAll('PRAGMA table_info(group_events)');
    const hasEndDate = tableInfo.some((col: any) => col.name === 'end_date');

    if (!hasEndDate) {
      await dbRun('ALTER TABLE group_events ADD COLUMN end_date DATETIME');
      console.log('Added end_date column to group_events table');
    }
  } catch (error) {
    console.error('Error checking/adding end_date column to group_events:', error);
  }

    console.log('Database tables created successfully');
  } catch (error) {
    console.error('Error initializing database:', error);
    throw error;
  }
}

export default db;

