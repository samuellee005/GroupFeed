import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { authenticate, AuthRequest } from '../middleware/auth';
import { dbRun, dbGet, dbAll } from '../database';

const router = express.Router();

// Add or remove reaction to a post
router.post('/post/:postId/react', authenticate, async (req: AuthRequest, res) => {
  try {
    const { postId } = req.params;
    const { emoji } = req.body;
    
    if (!emoji) {
      return res.status(400).json({ error: 'Emoji is required' });
    }

    // Check if reaction already exists
    const existing = await dbGet(
      'SELECT * FROM post_reactions WHERE post_id = ? AND user_id = ? AND emoji = ?',
      [postId, req.userId, emoji]
    );

    if (existing) {
      // Remove reaction
      await dbRun('DELETE FROM post_reactions WHERE post_id = ? AND user_id = ? AND emoji = ?', [postId, req.userId, emoji]);
      res.json({ message: 'Reaction removed' });
    } else {
      // Add reaction
      const reactionId = uuidv4();
      await dbRun(
        'INSERT INTO post_reactions (id, post_id, user_id, emoji) VALUES (?, ?, ?, ?)',
        [reactionId, postId, req.userId, emoji]
      );
      res.json({ message: 'Reaction added' });
    }
  } catch (error) {
    console.error('React error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get reactions for a post
router.get('/post/:postId/reactions', authenticate, async (req: AuthRequest, res) => {
  try {
    const { postId } = req.params;
    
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
    `, [postId]) as any[];

    // Get user's reactions
    const userReactions = await dbAll(
      'SELECT emoji FROM post_reactions WHERE post_id = ? AND user_id = ?',
      [postId, req.userId]
    ) as any[];

    res.json({
      reactions: reactions.map(r => ({
        emoji: r.emoji,
        count: r.count,
        users: r.users ? r.users.split(',') : []
      })),
      userReactions: userReactions.map(r => r.emoji)
    });
  } catch (error) {
    console.error('Get reactions error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;




