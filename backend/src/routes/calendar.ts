import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { authenticate, AuthRequest } from '../middleware/auth';
import { dbRun, dbGet, dbAll } from '../database';

const router = express.Router();

// Configure multer for event cover images
const uploadDir = path.join(__dirname, '../../uploads/events');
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
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = file.mimetype.startsWith('image/');
    
    if (mimetype && extname) {
      return cb(null, true);
    }
    cb(new Error('Only image files are allowed'));
  }
});

// Get events for a group
router.get('/group/:groupId', authenticate, async (req: AuthRequest, res) => {
  try {
    const { groupId } = req.params;
    
    // Check if user is a member
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, req.userId]);
    if (!member) {
      return res.status(403).json({ error: 'You must be a member to view events' });
    }

    const events = await dbAll(`
      SELECT 
        ge.*,
        u.username as creator_username,
        u.profile_picture as creator_profile_picture,
        (SELECT COUNT(*) FROM event_attendees WHERE event_id = ge.id) as attendee_count
      FROM group_events ge
      JOIN users u ON ge.created_by = u.id
      WHERE ge.group_id = ?
      ORDER BY ge.event_date ASC
    `, [groupId]) as any[];

    // Get attendees for each event, grouped by status
    for (const event of events) {
      const going = await dbAll(`
        SELECT ea.*, u.username, u.profile_picture
        FROM event_attendees ea
        JOIN users u ON ea.user_id = u.id
        WHERE ea.event_id = ? AND ea.status = 'going'
      `, [event.id]) as any[];
      const maybe = await dbAll(`
        SELECT ea.*, u.username, u.profile_picture
        FROM event_attendees ea
        JOIN users u ON ea.user_id = u.id
        WHERE ea.event_id = ? AND ea.status = 'maybe'
      `, [event.id]) as any[];
      const cantGo = await dbAll(`
        SELECT ea.*, u.username, u.profile_picture
        FROM event_attendees ea
        JOIN users u ON ea.user_id = u.id
        WHERE ea.event_id = ? AND ea.status = 'cant_go'
      `, [event.id]) as any[];
      
      event.attendees = [...going, ...maybe, ...cantGo];
      event.going = going;
      event.maybe = maybe;
      event.cant_go = cantGo;
      event.going_count = going.length;
      event.maybe_count = maybe.length;
      event.cant_go_count = cantGo.length;
      
      const userRSVP = await dbGet('SELECT status FROM event_attendees WHERE event_id = ? AND user_id = ?', [event.id, req.userId]) as any;
      event.user_status = userRSVP?.status || null;
      event.user_attending = userRSVP?.status === 'going';
      event.is_owner = event.created_by === req.userId;
    }

    res.json(events);
  } catch (error) {
    console.error('Get events error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create event
router.post('/group/:groupId/event', authenticate, upload.single('cover_image'), async (req: AuthRequest, res) => {
  try {
    const { groupId } = req.params;
    const { title, description, event_date, end_date, location } = req.body;
    
    if (!title || !event_date) {
      return res.status(400).json({ error: 'Title and event date are required' });
    }

    // Validate end_date is after start date if provided
    if (end_date && new Date(end_date) < new Date(event_date)) {
      return res.status(400).json({ error: 'End date must be after start date' });
    }

    // Check if user is a member
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, req.userId]);
    if (!member) {
      return res.status(403).json({ error: 'You must be a member to create events' });
    }

    const coverImage = req.file ? `/uploads/events/${req.file.filename}` : null;
    const eventId = uuidv4();
    await dbRun(
      'INSERT INTO group_events (id, group_id, created_by, title, description, event_date, end_date, location, cover_image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [eventId, groupId, req.userId, title, description, event_date, end_date || null, location, coverImage]
    );

    // Automatically add creator as attending
    const attendeeId = uuidv4();
    await dbRun(
      'INSERT INTO event_attendees (id, event_id, user_id, status) VALUES (?, ?, ?, ?)',
      [attendeeId, eventId, req.userId, 'going']
    );

    // Create a feed post for the event
    const postId = uuidv4();
    await dbRun(
      'INSERT INTO feed_posts (id, group_id, user_id, content, post_type, event_id) VALUES (?, ?, ?, ?, ?, ?)',
      [postId, groupId, req.userId, title, 'event', eventId]
    );

    const event = await dbGet(`
      SELECT 
        ge.*,
        u.username as creator_username,
        u.profile_picture as creator_profile_picture
      FROM group_events ge
      JOIN users u ON ge.created_by = u.id
      WHERE ge.id = ?
    `, [eventId]) as any;

    const attendees = await dbAll(`
      SELECT 
        ea.*,
        u.username,
        u.profile_picture
      FROM event_attendees ea
      JOIN users u ON ea.user_id = u.id
      WHERE ea.event_id = ?
    `, [eventId]) as any[];
    event.attendees = attendees;
    
    // Set user_status for the creator (they're automatically going)
    event.user_status = 'going';
    event.user_attending = true;

    res.status(201).json(event);
  } catch (error) {
    console.error('Create event error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// RSVP to event
router.post('/event/:eventId/rsvp', authenticate, async (req: AuthRequest, res) => {
  try {
    const { eventId } = req.params;
    const { status } = req.body; // 'going', 'not_going', 'maybe'
    
    if (!status || !['going', 'maybe', 'cant_go'].includes(status)) {
      return res.status(400).json({ error: 'Valid status is required (going, maybe, cant_go)' });
    }

    // Check if event exists and user is a member of the group
    const event = await dbGet('SELECT * FROM group_events WHERE id = ?', [eventId]) as any;
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [event.group_id, req.userId]);
    if (!member) {
      return res.status(403).json({ error: 'You must be a member of the group to RSVP' });
    }

    // Check if RSVP already exists
    const existing = await dbGet('SELECT * FROM event_attendees WHERE event_id = ? AND user_id = ?', [eventId, req.userId]);
    
    if (existing) {
      // Update RSVP status
      await dbRun('UPDATE event_attendees SET status = ? WHERE event_id = ? AND user_id = ?', [status, eventId, req.userId]);
    } else {
      // Create new RSVP
      const attendeeId = uuidv4();
      await dbRun(
        'INSERT INTO event_attendees (id, event_id, user_id, status) VALUES (?, ?, ?, ?)',
        [attendeeId, eventId, req.userId, status]
      );
    }

    res.json({ message: 'RSVP updated' });
  } catch (error) {
    console.error('RSVP error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get event details
router.get('/event/:eventId', authenticate, async (req: AuthRequest, res) => {
  try {
    const { eventId } = req.params;
    
    const event = await dbGet(`
      SELECT 
        ge.*,
        u.username as creator_username,
        u.profile_picture as creator_profile_picture
      FROM group_events ge
      JOIN users u ON ge.created_by = u.id
      WHERE ge.id = ?
    `, [eventId]) as any;

    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    // Check if user is a member
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [event.group_id, req.userId]);
    if (!member) {
      return res.status(403).json({ error: 'You must be a member to view this event' });
    }

    const attendees = await dbAll(`
      SELECT 
        ea.*,
        u.username,
        u.profile_picture
      FROM event_attendees ea
      JOIN users u ON ea.user_id = u.id
      WHERE ea.event_id = ?
    `, [eventId]) as any[];
    event.attendees = attendees;
    const userRSVP = await dbGet('SELECT status FROM event_attendees WHERE event_id = ? AND user_id = ?', [eventId, req.userId]) as any;
    event.user_status = userRSVP?.status || null;
    event.user_attending = userRSVP?.status === 'going';

    res.json(event);
  } catch (error) {
    console.error('Get event error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update event
router.put('/event/:eventId', authenticate, upload.single('cover_image'), async (req: AuthRequest, res) => {
  try {
    const { eventId } = req.params;
    const { title, description, event_date, end_date, location, remove_cover_image } = req.body;
    
    // Get event to check ownership
    const event = await dbGet('SELECT * FROM group_events WHERE id = ?', [eventId]) as any;
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    // Check if user is the creator
    if (event.created_by !== req.userId) {
      return res.status(403).json({ error: 'Only the event creator can edit this event' });
    }

    if (!title || !event_date) {
      return res.status(400).json({ error: 'Title and event date are required' });
    }

    // Validate end_date is after start date if provided
    if (end_date && new Date(end_date) < new Date(event_date)) {
      return res.status(400).json({ error: 'End date must be after start date' });
    }

    // Handle cover image
    let coverImage = event.cover_image;
    if (req.file) {
      // New cover image uploaded
      coverImage = `/uploads/events/${req.file.filename}`;
      // Delete old cover image if it exists
      if (event.cover_image) {
        const oldImagePath = path.join(__dirname, '../..', event.cover_image);
        if (fs.existsSync(oldImagePath)) {
          fs.unlinkSync(oldImagePath);
        }
      }
    } else if (remove_cover_image === 'true') {
      // Remove cover image
      if (event.cover_image) {
        const oldImagePath = path.join(__dirname, '../..', event.cover_image);
        if (fs.existsSync(oldImagePath)) {
          fs.unlinkSync(oldImagePath);
        }
      }
      coverImage = null;
    }

    await dbRun(
      'UPDATE group_events SET title = ?, description = ?, event_date = ?, end_date = ?, location = ?, cover_image = ? WHERE id = ?',
      [title, description, event_date, end_date || null, location, coverImage, eventId]
    );

    // Update the feed post content if it exists
    await dbRun(
      'UPDATE feed_posts SET content = ? WHERE event_id = ?',
      [title, eventId]
    );

    const updatedEvent = await dbGet(`
      SELECT 
        ge.*,
        u.username as creator_username,
        u.profile_picture as creator_profile_picture
      FROM group_events ge
      JOIN users u ON ge.created_by = u.id
      WHERE ge.id = ?
    `, [eventId]) as any;

    res.json(updatedEvent);
  } catch (error) {
    console.error('Update event error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete event
router.delete('/event/:eventId', authenticate, async (req: AuthRequest, res) => {
  try {
    const { eventId } = req.params;
    
    // Get event to check ownership
    const event = await dbGet('SELECT * FROM group_events WHERE id = ?', [eventId]) as any;
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    // Check if user is the creator
    if (event.created_by !== req.userId) {
      return res.status(403).json({ error: 'Only the event creator can delete this event' });
    }

    // Delete event attendees
    await dbRun('DELETE FROM event_attendees WHERE event_id = ?', [eventId]);
    
    // Delete feed post associated with event
    await dbRun('DELETE FROM feed_posts WHERE event_id = ?', [eventId]);
    
    // Delete the event
    await dbRun('DELETE FROM group_events WHERE id = ?', [eventId]);

    res.json({ message: 'Event deleted successfully' });
  } catch (error) {
    console.error('Delete event error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Transfer event ownership
router.post('/event/:eventId/transfer', authenticate, async (req: AuthRequest, res) => {
  try {
    const { eventId } = req.params;
    const { newOwnerId } = req.body;
    
    if (!newOwnerId) {
      return res.status(400).json({ error: 'New owner ID is required' });
    }

    // Get event to check ownership
    const event = await dbGet('SELECT * FROM group_events WHERE id = ?', [eventId]) as any;
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    // Check if user is the creator
    if (event.created_by !== req.userId) {
      return res.status(403).json({ error: 'Only the event creator can transfer ownership' });
    }

    // Check if new owner is a member of the group
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [event.group_id, newOwnerId]);
    if (!member) {
      return res.status(403).json({ error: 'New owner must be a member of the group' });
    }

    // Check if new owner is different from current owner
    if (event.created_by === newOwnerId) {
      return res.status(400).json({ error: 'New owner is already the event creator' });
    }

    // Transfer ownership
    await dbRun('UPDATE group_events SET created_by = ? WHERE id = ?', [newOwnerId, eventId]);

    // Update the feed post user_id to reflect new owner
    await dbRun('UPDATE feed_posts SET user_id = ? WHERE event_id = ?', [newOwnerId, eventId]);

    const updatedEvent = await dbGet(`
      SELECT 
        ge.*,
        u.username as creator_username,
        u.profile_picture as creator_profile_picture
      FROM group_events ge
      JOIN users u ON ge.created_by = u.id
      WHERE ge.id = ?
    `, [eventId]) as any;

    res.json(updatedEvent);
  } catch (error) {
    console.error('Transfer ownership error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get event comments
router.get('/event/:eventId/comments', authenticate, async (req: AuthRequest, res) => {
  try {
    const { eventId } = req.params;
    
    // Check if event exists and user is a member
    const event = await dbGet('SELECT * FROM group_events WHERE id = ?', [eventId]) as any;
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [event.group_id, req.userId]);
    if (!member) {
      return res.status(403).json({ error: 'You must be a member to view comments' });
    }

    const comments = await dbAll(`
      SELECT 
        ec.*,
        u.username,
        u.profile_picture
      FROM event_comments ec
      JOIN users u ON ec.user_id = u.id
      WHERE ec.event_id = ?
      ORDER BY ec.created_at ASC
    `, [eventId]) as any[];

    res.json(comments);
  } catch (error) {
    console.error('Get event comments error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create event comment
router.post('/event/:eventId/comment', authenticate, async (req: AuthRequest, res) => {
  try {
    const { eventId } = req.params;
    const { content } = req.body;
    
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Comment content is required' });
    }

    // Check if event exists and user is a member
    const event = await dbGet('SELECT * FROM group_events WHERE id = ?', [eventId]) as any;
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [event.group_id, req.userId]);
    if (!member) {
      return res.status(403).json({ error: 'You must be a member to comment' });
    }

    const commentId = uuidv4();
    await dbRun(
      'INSERT INTO event_comments (id, event_id, user_id, content) VALUES (?, ?, ?, ?)',
      [commentId, eventId, req.userId, content.trim()]
    );

    const comment = await dbGet(`
      SELECT 
        ec.*,
        u.username,
        u.profile_picture
      FROM event_comments ec
      JOIN users u ON ec.user_id = u.id
      WHERE ec.id = ?
    `, [commentId]) as any;

    res.status(201).json(comment);
  } catch (error) {
    console.error('Create event comment error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete event comment
router.delete('/event/:eventId/comment/:commentId', authenticate, async (req: AuthRequest, res) => {
  try {
    const { eventId, commentId } = req.params;
    
    // Get comment to check ownership
    const comment = await dbGet('SELECT * FROM event_comments WHERE id = ? AND event_id = ?', [commentId, eventId]) as any;
    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    // Check if user is the comment author or event creator
    const event = await dbGet('SELECT * FROM group_events WHERE id = ?', [eventId]) as any;
    if (comment.user_id !== req.userId && event.created_by !== req.userId) {
      return res.status(403).json({ error: 'You can only delete your own comments or be the event creator' });
    }

    await dbRun('DELETE FROM event_comments WHERE id = ?', [commentId]);

    res.json({ message: 'Comment deleted successfully' });
  } catch (error) {
    console.error('Delete event comment error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;

