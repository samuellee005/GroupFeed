import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { authenticate, AuthRequest } from '../middleware/auth';
import { dbRun, dbGet, dbAll } from '../database';

const router = express.Router();

// Configure multer for post attachments
const uploadDir = path.join(__dirname, '../../uploads/posts');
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
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB for videos
  fileFilter: (req, file, cb) => {
    const allowedImageTypes = /jpeg|jpg|png|gif|webp/;
    const allowedVideoTypes = /mp4|webm|mov|avi|mkv/;
    const extname = path.extname(file.originalname).toLowerCase();
    const isImage = allowedImageTypes.test(extname) && file.mimetype.startsWith('image/');
    const isVideo = allowedVideoTypes.test(extname) && file.mimetype.startsWith('video/');
    
    if (isImage || isVideo) {
      return cb(null, true);
    }
    cb(new Error('Only image and video files are allowed'));
  }
});

// Get feed posts for a group
router.get('/group/:groupId', authenticate, async (req: AuthRequest, res) => {
  try {
    const { groupId } = req.params;
    
    // Check if user is a member
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, req.userId]);
    if (!member) {
      return res.status(403).json({ error: 'You must be a member to view the feed' });
    }

    const posts = await dbAll(`
      SELECT 
        fp.*,
        u.username,
        u.profile_picture,
        u.id as user_id,
        (SELECT COUNT(*) FROM post_attachments WHERE post_id = fp.id) as attachment_count
      FROM feed_posts fp
      JOIN users u ON fp.user_id = u.id
      WHERE fp.group_id = ?
      ORDER BY fp.created_at DESC
    `, [groupId]) as any[];
    
    // Add event_id to posts that have it (for backward compatibility)
    for (const post of posts) {
      if (post.post_type === 'event' && !post.event_id) {
        try {
          const eventData = JSON.parse(post.content);
          if (eventData.event_id) {
            post.event_id = eventData.event_id;
          }
        } catch (e) {
          // Ignore parse errors
        }
      }
    }

    // Get attachments, reactions, and replies for each post
    for (const post of posts) {
      const attachments = await dbAll('SELECT * FROM post_attachments WHERE post_id = ?', [post.id]) as any[];
      post.attachments = attachments;

      // Get reactions
      const reactions = await dbAll(`
        SELECT 
          pr.emoji,
          COUNT(*) as count,
          GROUP_CONCAT(u.username) as users
        FROM post_reactions pr
        JOIN users u ON pr.user_id = u.id
        WHERE pr.post_id = ?
        GROUP BY pr.emoji
        ORDER BY count DESC
      `, [post.id]) as any[];
      post.reactions = reactions.map(r => ({
        emoji: r.emoji,
        count: r.count,
        users: r.users ? r.users.split(',') : []
      }));

      // Get user's reactions
      const userReactions = await dbAll(
        'SELECT emoji FROM post_reactions WHERE post_id = ? AND user_id = ?',
        [post.id, req.userId]
      ) as any[];
      post.userReactions = userReactions.map(r => r.emoji);

      // Get replies count
      const repliesCount = await dbGet('SELECT COUNT(*) as count FROM post_replies WHERE post_id = ?', [post.id]) as any;
      post.repliesCount = repliesCount?.count || 0;

      // Get poll data if it's a poll post
      if (post.post_type === 'poll') {
        const poll = await dbGet('SELECT * FROM polls WHERE post_id = ?', [post.id]) as any;
        if (poll) {
          const options = await dbAll('SELECT * FROM poll_options WHERE poll_id = ?', [poll.id]) as any[];
          for (const option of options) {
            const votes = await dbAll('SELECT user_id FROM poll_votes WHERE option_id = ?', [option.id]) as any[];
            option.vote_count = votes.length;
            option.user_voted = votes.some((v: any) => v.user_id === req.userId);
          }
          poll.options = options;
          post.poll = poll;
        }
      }

      // Get event data if it's an event post
      if (post.post_type === 'event') {
        const eventId = post.event_id;
        if (eventId) {
          try {
            const event = await dbGet('SELECT * FROM group_events WHERE id = ?', [eventId]) as any;
            if (event) {
              // Get attendees by status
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
              
              const userRSVP = await dbGet('SELECT status FROM event_attendees WHERE event_id = ? AND user_id = ?', [event.id, req.userId]) as any;
              
              post.event = {
                ...event,
                going: going,
                maybe: maybe,
                cant_go: cantGo,
                going_count: going.length,
                maybe_count: maybe.length,
                cant_go_count: cantGo.length,
                user_status: userRSVP?.status || null,
                is_owner: event.created_by === req.userId
              };
            }
          } catch (e) {
            console.error('Error fetching event data:', e);
          }
        }
      }
    }

    res.json(posts);
  } catch (error) {
    console.error('Get feed error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get posts by a specific user in a group
router.get('/group/:groupId/user/:userId', authenticate, async (req: AuthRequest, res) => {
  try {
    const { groupId, userId } = req.params;
    
    // Check if user is a member
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, req.userId]);
    if (!member) {
      return res.status(403).json({ error: 'You must be a member to view the feed' });
    }

    // Get user info
    const userInfo = await dbGet('SELECT id, username, profile_picture, bio FROM users WHERE id = ?', [userId]) as any;
    if (!userInfo) {
      return res.status(404).json({ error: 'User not found' });
    }

    const posts = await dbAll(`
      SELECT 
        fp.*,
        u.username,
        u.profile_picture,
        u.id as user_id,
        (SELECT COUNT(*) FROM post_attachments WHERE post_id = fp.id) as attachment_count
      FROM feed_posts fp
      JOIN users u ON fp.user_id = u.id
      WHERE fp.group_id = ? AND fp.user_id = ? AND (fp.post_type != 'text' OR (SELECT COUNT(*) FROM post_attachments WHERE post_id = fp.id) > 0)
      ORDER BY fp.created_at DESC
    `, [groupId, userId]) as any[];
    
    // Add event_id to posts that have it (for backward compatibility)
    for (const post of posts) {
      if (post.post_type === 'event' && !post.event_id) {
        try {
          const eventData = JSON.parse(post.content);
          if (eventData.event_id) {
            post.event_id = eventData.event_id;
          }
        } catch (e) {
          // Ignore parse errors
        }
      }
    }

    // Get attachments for each post
    for (const post of posts) {
      const attachments = await dbAll('SELECT * FROM post_attachments WHERE post_id = ?', [post.id]) as any[];
      post.attachments = attachments;

      // Get poll data if it's a poll post
      if (post.post_type === 'poll') {
        const poll = await dbGet('SELECT * FROM polls WHERE post_id = ?', [post.id]) as any;
        if (poll) {
          const options = await dbAll('SELECT * FROM poll_options WHERE poll_id = ?', [poll.id]) as any[];
          for (const option of options) {
            const votes = await dbAll('SELECT user_id FROM poll_votes WHERE option_id = ?', [option.id]) as any[];
            option.vote_count = votes.length;
            option.user_voted = votes.some((v: any) => v.user_id === req.userId);
          }
          poll.options = options;
          post.poll = poll;
        }
      }

      // Get event data if it's an event post
      if (post.post_type === 'event') {
        try {
          const eventData = JSON.parse(post.content);
          if (eventData.event_id) {
            const event = await dbGet('SELECT * FROM group_events WHERE id = ?', [eventData.event_id]) as any;
            if (event) {
              // Get attendees by status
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
              
              const userRSVP = await dbGet('SELECT status FROM event_attendees WHERE event_id = ? AND user_id = ?', [event.id, req.userId]) as any;
              
              post.event = {
                ...event,
                going: going,
                maybe: maybe,
                cant_go: cantGo,
                going_count: going.length,
                maybe_count: maybe.length,
                cant_go_count: cantGo.length,
                user_status: userRSVP?.status || null
              };
            }
          }
        } catch (e) {
          console.error('Error fetching event data:', e);
        }
      }

      // Get reactions for each post
      const reactions = await dbAll(`
        SELECT pr.emoji, COUNT(pr.id) as count, GROUP_CONCAT(u.username) as users,
               SUM(CASE WHEN pr.user_id = ? THEN 1 ELSE 0 END) as user_reacted
        FROM post_reactions pr
        JOIN users u ON pr.user_id = u.id
        WHERE pr.post_id = ?
        GROUP BY pr.emoji
      `, [req.userId, post.id]) as any[];
      post.reactions = reactions.map((r: any) => ({
        emoji: r.emoji,
        count: r.count,
        users: r.users ? r.users.split(',') : [],
        user_reacted: r.user_reacted > 0
      }));
      const userReactions = await dbAll('SELECT emoji FROM post_reactions WHERE post_id = ? AND user_id = ?', [post.id, req.userId]) as any[];
      post.userReactions = userReactions.map(r => r.emoji);

      // Get replies count
      const repliesCount = await dbGet('SELECT COUNT(*) as count FROM post_replies WHERE post_id = ?', [post.id]) as any;
      post.repliesCount = repliesCount?.count || 0;
    }

    // Get events created by this user in this group
    const events = await dbAll(`
      SELECT 
        ge.*,
        u.username as creator_username,
        u.profile_picture as creator_profile_picture,
        (SELECT COUNT(*) FROM event_attendees WHERE event_id = ge.id) as attendee_count
      FROM group_events ge
      JOIN users u ON ge.created_by = u.id
      WHERE ge.group_id = ? AND ge.created_by = ?
      ORDER BY ge.event_date ASC
    `, [groupId, userId]) as any[];

    // Get attendees for each event
    for (const event of events) {
      const attendees = await dbAll(`
        SELECT 
          ea.*,
          u.username,
          u.profile_picture
        FROM event_attendees ea
        JOIN users u ON ea.user_id = u.id
        WHERE ea.event_id = ?
      `, [event.id]) as any[];
      event.attendees = attendees;
      event.user_attending = attendees.some((a: any) => a.user_id === req.userId);
    }

    res.json({
      user: userInfo,
      posts,
      events
    });
  } catch (error) {
    console.error('Get user feed error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create text post
router.post('/group/:groupId/post', authenticate, async (req: AuthRequest, res) => {
  try {
    const { groupId } = req.params;
    const { content } = req.body;
    
    if (!content) {
      return res.status(400).json({ error: 'Content is required' });
    }

    // Check if user is a member
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, req.userId]);
    if (!member) {
      return res.status(403).json({ error: 'You must be a member to post' });
    }

    const postId = uuidv4();
    await dbRun(
      'INSERT INTO feed_posts (id, group_id, user_id, content, post_type) VALUES (?, ?, ?, ?, ?)',
      [postId, groupId, req.userId, content, 'text']
    );

    const post = await dbGet(`
      SELECT fp.*, u.username, u.profile_picture, u.id as user_id
      FROM feed_posts fp
      JOIN users u ON fp.user_id = u.id
      WHERE fp.id = ?
    `, [postId]) as any;

    res.status(201).json(post);
  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create photo post
router.post('/group/:groupId/photo', authenticate, upload.array('photos', 10), async (req: AuthRequest, res) => {
  try {
    const { groupId } = req.params;
    const { content } = req.body;
    
    if (!req.files || (req.files as Express.Multer.File[]).length === 0) {
      return res.status(400).json({ error: 'At least one photo is required' });
    }

    // Check if user is a member
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, req.userId]);
    if (!member) {
      return res.status(403).json({ error: 'You must be a member to post' });
    }

    const postId = uuidv4();
    await dbRun(
      'INSERT INTO feed_posts (id, group_id, user_id, content, post_type) VALUES (?, ?, ?, ?, ?)',
      [postId, groupId, req.userId, content || '', 'photo']
    );

    // Save attachments
    const files = req.files as Express.Multer.File[];
    for (const file of files) {
      const attachmentId = uuidv4();
      const filePath = `/uploads/posts/${file.filename}`;
      await dbRun(
        'INSERT INTO post_attachments (id, post_id, file_path, file_type) VALUES (?, ?, ?, ?)',
        [attachmentId, postId, filePath, file.mimetype]
      );
    }

    const post = await dbGet(`
      SELECT fp.*, u.username, u.profile_picture, u.id as user_id
      FROM feed_posts fp
      JOIN users u ON fp.user_id = u.id
      WHERE fp.id = ?
    `, [postId]) as any;

    const attachments = await dbAll('SELECT * FROM post_attachments WHERE post_id = ?', [postId]) as any[];
    post.attachments = attachments;

    res.status(201).json(post);
  } catch (error) {
    console.error('Create photo post error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create poll
router.post('/group/:groupId/poll', authenticate, async (req: AuthRequest, res) => {
  try {
    const { groupId } = req.params;
    const { content, question, options, expires_at } = req.body;
    
    if (!question || !options || options.length < 2) {
      return res.status(400).json({ error: 'Question and at least 2 options are required' });
    }

    // Check if user is a member
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, req.userId]);
    if (!member) {
      return res.status(403).json({ error: 'You must be a member to post' });
    }

    const postId = uuidv4();
    await dbRun(
      'INSERT INTO feed_posts (id, group_id, user_id, content, post_type) VALUES (?, ?, ?, ?, ?)',
      [postId, groupId, req.userId, content || '', 'poll']
    );

    const pollId = uuidv4();
    await dbRun(
      'INSERT INTO polls (id, post_id, question, expires_at) VALUES (?, ?, ?, ?)',
      [pollId, postId, question, expires_at || null]
    );

    // Create poll options
    for (const optionText of options) {
      const optionId = uuidv4();
      await dbRun(
        'INSERT INTO poll_options (id, poll_id, option_text) VALUES (?, ?, ?)',
        [optionId, pollId, optionText]
      );
    }

    const post = await dbGet(`
      SELECT fp.*, u.username, u.profile_picture, u.id as user_id
      FROM feed_posts fp
      JOIN users u ON fp.user_id = u.id
      WHERE fp.id = ?
    `, [postId]) as any;

    const poll = await dbGet('SELECT * FROM polls WHERE post_id = ?', [postId]) as any;
    const pollOptions = await dbAll('SELECT * FROM poll_options WHERE poll_id = ?', [pollId]) as any[];
    poll.options = pollOptions.map((opt: any) => ({ ...opt, vote_count: 0, user_voted: false }));
    post.poll = poll;

    res.status(201).json(post);
  } catch (error) {
    console.error('Create poll error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Vote on poll
router.post('/poll/:pollId/vote', authenticate, async (req: AuthRequest, res) => {
  try {
    const { pollId } = req.params;
    const { option_id } = req.body;
    
    if (!option_id) {
      return res.status(400).json({ error: 'Option ID is required' });
    }

    // Check if user already voted
    const existingVote = await dbGet('SELECT * FROM poll_votes WHERE poll_id = ? AND user_id = ?', [pollId, req.userId]);
    if (existingVote) {
      // Update existing vote
      await dbRun('UPDATE poll_votes SET option_id = ? WHERE poll_id = ? AND user_id = ?', [option_id, pollId, req.userId]);
    } else {
      // Create new vote
      const voteId = uuidv4();
      await dbRun(
        'INSERT INTO poll_votes (id, poll_id, option_id, user_id) VALUES (?, ?, ?, ?)',
        [voteId, pollId, option_id, req.userId]
      );
    }

    res.json({ message: 'Vote recorded' });
  } catch (error) {
    console.error('Vote error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update post (only text posts for now)
router.put('/post/:postId', authenticate, async (req: AuthRequest, res) => {
  try {
    const { postId } = req.params;
    const { content } = req.body;
    
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Content is required' });
    }

    // Get post to check ownership
    const post = await dbGet('SELECT * FROM feed_posts WHERE id = ?', [postId]) as any;
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // Check if user is the creator
    if (post.user_id !== req.userId) {
      return res.status(403).json({ error: 'Only the post creator can edit this post' });
    }

    // Only allow editing text posts
    if (post.post_type !== 'text') {
      return res.status(400).json({ error: 'Only text posts can be edited' });
    }

    // Store original content if this is the first edit
    const originalContent = post.original_content || post.content;
    const updatedAt = new Date().toISOString();

    await dbRun(
      'UPDATE feed_posts SET content = ?, original_content = ?, updated_at = ? WHERE id = ?',
      [content.trim(), originalContent, updatedAt, postId]
    );

    const updatedPost = await dbGet(`
      SELECT fp.*, u.username, u.profile_picture, u.id as user_id
      FROM feed_posts fp
      JOIN users u ON fp.user_id = u.id
      WHERE fp.id = ?
    `, [postId]) as any;

    res.json(updatedPost);
  } catch (error) {
    console.error('Update post error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
