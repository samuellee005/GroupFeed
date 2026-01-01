import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { authenticate, AuthRequest } from '../middleware/auth';
import { dbRun, dbGet, dbAll } from '../database';

const router = express.Router();

// Create reply to a post
router.post('/post/:postId/reply', authenticate, async (req: AuthRequest, res) => {
  try {
    const { postId } = req.params;
    const { content } = req.body;
    
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Content is required' });
    }

    // Check if post exists
    const post = await dbGet('SELECT * FROM feed_posts WHERE id = ?', [postId]);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const replyId = uuidv4();
    await dbRun(
      'INSERT INTO post_replies (id, post_id, user_id, content) VALUES (?, ?, ?, ?)',
      [replyId, postId, req.userId, content.trim()]
    );

    const reply = await dbGet(`
      SELECT 
        pr.*,
        u.username,
        u.profile_picture,
        u.id as user_id
      FROM post_replies pr
      JOIN users u ON pr.user_id = u.id
      WHERE pr.id = ?
    `, [replyId]) as any;

    res.status(201).json(reply);
  } catch (error) {
    console.error('Create reply error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get replies for a post
router.get('/post/:postId/replies', authenticate, async (req: AuthRequest, res) => {
  try {
    const { postId } = req.params;
    
    const replies = await dbAll(`
      SELECT 
        pr.*,
        u.username,
        u.profile_picture,
        u.id as user_id
      FROM post_replies pr
      JOIN users u ON pr.user_id = u.id
      WHERE pr.post_id = ?
      ORDER BY pr.created_at ASC
    `, [postId]) as any[];

    res.json(replies);
  } catch (error) {
    console.error('Get replies error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete reply
router.delete('/reply/:replyId', authenticate, async (req: AuthRequest, res) => {
  try {
    const { replyId } = req.params;
    
    // Check if user owns the reply
    const reply = await dbGet('SELECT * FROM post_replies WHERE id = ?', [replyId]) as any;
    if (!reply) {
      return res.status(404).json({ error: 'Reply not found' });
    }

    if (reply.user_id !== req.userId) {
      return res.status(403).json({ error: 'You can only delete your own replies' });
    }

    await dbRun('DELETE FROM post_replies WHERE id = ?', [replyId]);
    res.json({ message: 'Reply deleted' });
  } catch (error) {
    console.error('Delete reply error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;




