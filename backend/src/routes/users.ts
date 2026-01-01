import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { authenticate, AuthRequest } from '../middleware/auth';
import { dbRun, dbGet } from '../database';

const router = express.Router();

// Configure multer for file uploads
const uploadDir = path.join(__dirname, '../../uploads/profiles');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (mimetype && extname) {
      return cb(null, true);
    }
    cb(new Error('Only image files are allowed'));
  }
});

// Get current user profile
router.get('/me', authenticate, async (req: AuthRequest, res) => {
  try {
    const user = await dbGet('SELECT id, username, email, profile_picture, bio, created_at FROM users WHERE id = ?', [req.userId]) as any;
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(user);
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update profile
router.put('/me', authenticate, async (req: AuthRequest, res) => {
  try {
    const { username, bio } = req.body;
    
    if (username) {
      // Check if username is taken
      const existing = await dbGet('SELECT id FROM users WHERE username = ? AND id != ?', [username, req.userId]);
      if (existing) {
        return res.status(400).json({ error: 'Username already taken' });
      }
      await dbRun('UPDATE users SET username = ? WHERE id = ?', [username, req.userId]);
    }
    
    if (bio !== undefined) {
      await dbRun('UPDATE users SET bio = ? WHERE id = ?', [bio, req.userId]);
    }
    
    const user = await dbGet('SELECT id, username, email, profile_picture, bio, created_at FROM users WHERE id = ?', [req.userId]) as any;
    res.json(user);
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Upload profile picture
router.post('/me/picture', authenticate, upload.single('picture'), async (req: AuthRequest, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const filePath = `/uploads/profiles/${req.file.filename}`;
    
    // Delete old profile picture if exists
    const user = await dbGet('SELECT profile_picture FROM users WHERE id = ?', [req.userId]) as any;
    if (user?.profile_picture) {
      const oldPath = path.join(__dirname, '../../', user.profile_picture);
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    }
    
    await dbRun('UPDATE users SET profile_picture = ? WHERE id = ?', [filePath, req.userId]);
    
    res.json({ profile_picture: filePath });
  } catch (error) {
    console.error('Upload picture error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user by ID
router.get('/:id', authenticate, async (req: AuthRequest, res) => {
  try {
    const user = await dbGet('SELECT id, username, email, profile_picture, bio, created_at FROM users WHERE id = ?', [req.params.id]) as any;
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(user);
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Search users
router.get('/search/:query', authenticate, async (req: AuthRequest, res) => {
  try {
    const { query } = req.params;
    if (!query || query.length < 2) {
      return res.json([]);
    }

    const searchTerm = `%${query}%`;
    const users = await dbAll(
      'SELECT id, username, email, profile_picture, bio FROM users WHERE username LIKE ? OR email LIKE ? LIMIT 20',
      [searchTerm, searchTerm]
    ) as any[];

    res.json(users);
  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;


