import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { authenticate, AuthRequest } from '../middleware/auth';
import { dbRun, dbGet, dbAll } from '../database';

const router = express.Router();

// Configure multer for group cover images
const uploadDir = path.join(__dirname, '../../uploads/groups');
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
  limits: { fileSize: 5 * 1024 * 1024 },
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

// Create group
router.post('/', authenticate, upload.single('cover_image'), async (req: AuthRequest, res) => {
  try {
    const { name, description } = req.body;
    
    if (!name) {
      return res.status(400).json({ error: 'Group name is required' });
    }

    const groupId = uuidv4();
    const coverImage = req.file ? `/uploads/groups/${req.file.filename}` : null;

    await dbRun(
      'INSERT INTO groups (id, name, description, cover_image, created_by) VALUES (?, ?, ?, ?, ?)',
      [groupId, name, description, coverImage, req.userId]
    );

    // Add creator as admin member
    const memberId = uuidv4();
    await dbRun(
      'INSERT INTO group_members (id, group_id, user_id, role) VALUES (?, ?, ?, ?)',
      [memberId, groupId, req.userId, 'admin']
    );

    const group = await dbGet('SELECT * FROM groups WHERE id = ?', [groupId]) as any;
    res.status(201).json(group);
  } catch (error) {
    console.error('Create group error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get all groups (user can see groups they're in and public groups)
router.get('/', authenticate, async (req: AuthRequest, res) => {
  try {
    const groups = await dbAll(`
      SELECT g.*, 
             (SELECT COUNT(*) FROM group_members WHERE group_id = g.id) as member_count
      FROM groups g
      WHERE g.id IN (
        SELECT group_id FROM group_members WHERE user_id = ?
      )
      ORDER BY g.created_at DESC
    `, [req.userId]) as any[];
    
    res.json(groups);
  } catch (error) {
    console.error('Get groups error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get group by ID
router.get('/:id', authenticate, async (req: AuthRequest, res) => {
  try {
    const group = await dbGet('SELECT * FROM groups WHERE id = ?', [req.params.id]) as any;
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    // Check if user is a member and get their role
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [req.params.id, req.userId]) as any;
    const isAdmin = member && member.role === 'admin';
    
    res.json({ ...group, isMember: !!member, isAdmin });
  } catch (error) {
    console.error('Get group error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Join group
router.post('/:id/join', authenticate, async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    
    // Check if group exists
    const group = await dbGet('SELECT * FROM groups WHERE id = ?', [id]);
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    // Check if already a member
    const existing = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [id, req.userId]);
    if (existing) {
      return res.status(400).json({ error: 'Already a member of this group' });
    }

    const memberId = uuidv4();
    await dbRun(
      'INSERT INTO group_members (id, group_id, user_id) VALUES (?, ?, ?)',
      [memberId, id, req.userId]
    );

    res.json({ message: 'Successfully joined group' });
  } catch (error) {
    console.error('Join group error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Leave group
router.post('/:id/leave', authenticate, async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    
    // Check if user is a member
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [id, req.userId]);
    if (!member) {
      return res.status(400).json({ error: 'Not a member of this group' });
    }

    // Don't allow admin to leave (or handle this differently)
    const memberData = member as any;
    if (memberData.role === 'admin') {
      // Check if there are other admins
      const otherAdmins = await dbAll('SELECT * FROM group_members WHERE group_id = ? AND role = ? AND user_id != ?', [id, 'admin', req.userId]);
      if (otherAdmins.length === 0) {
        return res.status(400).json({ error: 'Cannot leave group as the only admin' });
      }
    }

    await dbRun('DELETE FROM group_members WHERE group_id = ? AND user_id = ?', [id, req.userId]);
    res.json({ message: 'Successfully left group' });
  } catch (error) {
    console.error('Leave group error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get group members
router.get('/:id/members', authenticate, async (req: AuthRequest, res) => {
  try {
    const members = await dbAll(`
      SELECT u.id, u.username, u.profile_picture, gm.role, gm.joined_at
      FROM group_members gm
      JOIN users u ON gm.user_id = u.id
      WHERE gm.group_id = ?
      ORDER BY gm.joined_at ASC
    `, [req.params.id]) as any[];
    
    res.json(members);
  } catch (error) {
    console.error('Get members error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Invite user to group
router.post('/:id/invite', authenticate, async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { invitee_id, invitee_email } = req.body;
    
    if (!invitee_id && !invitee_email) {
      return res.status(400).json({ error: 'Either invitee_id or invitee_email is required' });
    }

    // Check if user is a member of the group
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [id, req.userId]);
    if (!member) {
      return res.status(403).json({ error: 'You must be a member to invite others' });
    }

    let targetUserId = invitee_id;
    if (invitee_email && !invitee_id) {
      const user = await dbGet('SELECT id FROM users WHERE email = ?', [invitee_email]) as any;
      if (!user) {
        return res.status(404).json({ error: 'User not found with that email' });
      }
      targetUserId = user.id;
    }

    // Check if already a member
    const existing = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [id, targetUserId]);
    if (existing) {
      return res.status(400).json({ error: 'User is already a member' });
    }

    const invitationId = uuidv4();
    await dbRun(
      'INSERT INTO group_invitations (id, group_id, inviter_id, invitee_id, invitee_email, status) VALUES (?, ?, ?, ?, ?, ?)',
      [invitationId, id, req.userId, targetUserId, invitee_email, 'pending']
    );

    res.status(201).json({ message: 'Invitation sent' });
  } catch (error) {
    console.error('Invite user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Generate invite link
router.post('/:id/invite-link', authenticate, async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    
    // Check if user is a member
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [id, req.userId]);
    if (!member) {
      return res.status(403).json({ error: 'You must be a member to generate invite links' });
    }

    // Generate unique token
    const inviteToken = uuidv4();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // Expires in 7 days

    const invitationId = uuidv4();
    await dbRun(
      'INSERT INTO group_invitations (id, group_id, inviter_id, invite_token, expires_at, status) VALUES (?, ?, ?, ?, ?, ?)',
      [invitationId, id, req.userId, inviteToken, expiresAt.toISOString(), 'pending']
    );

    const inviteLink = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/invite/${inviteToken}`;
    res.json({ inviteLink, inviteToken, expiresAt: expiresAt.toISOString() });
  } catch (error) {
    console.error('Generate invite link error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Accept invite via token
router.post('/invite/:token/accept', authenticate, async (req: AuthRequest, res) => {
  try {
    const { token } = req.params;
    
    // Find invitation by token
    const invitation = await dbGet(
      'SELECT * FROM group_invitations WHERE invite_token = ? AND status = ?',
      [token, 'pending']
    ) as any;

    if (!invitation) {
      return res.status(404).json({ error: 'Invalid or expired invite link' });
    }

    // Check if expired
    if (invitation.expires_at && new Date(invitation.expires_at) < new Date()) {
      return res.status(400).json({ error: 'Invite link has expired' });
    }

    // Check if user is already a member
    const existingMember = await dbGet(
      'SELECT * FROM group_members WHERE group_id = ? AND user_id = ?',
      [invitation.group_id, req.userId]
    );

    if (existingMember) {
      await dbRun('UPDATE group_invitations SET status = ? WHERE id = ?', ['accepted', invitation.id]);
      return res.json({ message: 'You are already a member of this group', groupId: invitation.group_id });
    }

    // Add user to group
    const memberId = uuidv4();
    await dbRun(
      'INSERT INTO group_members (id, group_id, user_id, role) VALUES (?, ?, ?, ?)',
      [memberId, invitation.group_id, req.userId, 'member']
    );

    // Update invitation status
    await dbRun('UPDATE group_invitations SET status = ?, invitee_id = ? WHERE id = ?', ['accepted', req.userId, invitation.id]);

    res.json({ message: 'Successfully joined the group', groupId: invitation.group_id });
  } catch (error) {
    console.error('Accept invite error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get invite info by token (for preview before accepting)
router.get('/invite/:token', authenticate, async (req: AuthRequest, res) => {
  try {
    const { token } = req.params;
    
    const invitation = await dbGet(
      `SELECT gi.*, g.name as group_name, g.description as group_description, g.cover_image as group_cover_image,
       u.username as inviter_username
       FROM group_invitations gi
       JOIN groups g ON gi.group_id = g.id
       JOIN users u ON gi.inviter_id = u.id
       WHERE gi.invite_token = ? AND gi.status = ?`,
      [token, 'pending']
    ) as any;

    if (!invitation) {
      return res.status(404).json({ error: 'Invalid or expired invite link' });
    }

    // Check if expired
    if (invitation.expires_at && new Date(invitation.expires_at) < new Date()) {
      return res.status(400).json({ error: 'Invite link has expired' });
    }

    // Check if user is already a member
    const existingMember = await dbGet(
      'SELECT * FROM group_members WHERE group_id = ? AND user_id = ?',
      [invitation.group_id, req.userId]
    );

    res.json({
      ...invitation,
      isMember: !!existingMember
    });
  } catch (error) {
    console.error('Get invite info error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update group (admin only)
router.put('/:id', authenticate, upload.single('cover_image'), async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;
    
    // Check if group exists
    const group = await dbGet('SELECT * FROM groups WHERE id = ?', [id]) as any;
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    // Check if user is admin
    const member = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [id, req.userId]) as any;
    if (!member || member.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can edit the group' });
    }

    // Build update query
    const updates: string[] = [];
    const values: any[] = [];

    if (name !== undefined) {
      if (!name || name.trim() === '') {
        return res.status(400).json({ error: 'Group name cannot be empty' });
      }
      updates.push('name = ?');
      values.push(name.trim());
    }

    if (description !== undefined) {
      updates.push('description = ?');
      values.push(description.trim() || null);
    }

    if (req.file) {
      // Delete old cover image if it exists
      if (group.cover_image) {
        const oldImagePath = path.join(__dirname, '../../', group.cover_image);
        try {
          if (fs.existsSync(oldImagePath)) {
            fs.unlinkSync(oldImagePath);
          }
        } catch (err) {
          console.error('Error deleting old cover image:', err);
        }
      }
      updates.push('cover_image = ?');
      values.push(`/uploads/groups/${req.file.filename}`);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(id);
    await dbRun(
      `UPDATE groups SET ${updates.join(', ')} WHERE id = ?`,
      values
    );

    const updatedGroup = await dbGet('SELECT * FROM groups WHERE id = ?', [id]) as any;
    res.json(updatedGroup);
  } catch (error) {
    console.error('Update group error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Transfer group ownership (admin only)
router.post('/:id/transfer-ownership', authenticate, async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { newAdminId } = req.body;
    
    if (!newAdminId) {
      return res.status(400).json({ error: 'newAdminId is required' });
    }

    // Check if group exists
    const group = await dbGet('SELECT * FROM groups WHERE id = ?', [id]) as any;
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    // Check if current user is admin
    const currentMember = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [id, req.userId]) as any;
    if (!currentMember || currentMember.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can transfer ownership' });
    }

    // Check if new admin is a member of the group
    const newAdminMember = await dbGet('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?', [id, newAdminId]) as any;
    if (!newAdminMember) {
      return res.status(400).json({ error: 'User must be a member of the group to become admin' });
    }

    // Check if user is trying to transfer to themselves
    if (req.userId === newAdminId) {
      return res.status(400).json({ error: 'You are already the admin' });
    }

    // Update roles: make current admin a member, make new admin an admin
    await dbRun(
      'UPDATE group_members SET role = ? WHERE group_id = ? AND user_id = ?',
      ['member', id, req.userId]
    );
    await dbRun(
      'UPDATE group_members SET role = ? WHERE group_id = ? AND user_id = ?',
      ['admin', id, newAdminId]
    );

    // Update created_by in groups table (optional, for consistency)
    await dbRun(
      'UPDATE groups SET created_by = ? WHERE id = ?',
      [newAdminId, id]
    );

    res.json({ message: 'Ownership transferred successfully' });
  } catch (error) {
    console.error('Transfer ownership error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;



