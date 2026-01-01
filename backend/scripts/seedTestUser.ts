import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { dbRun, dbGet, dbAll, initDatabase } from '../src/database';

async function seedTestUser() {
  // Initialize database connection
  await initDatabase();
  console.log('Database initialized');
  try {
    console.log('Creating test user...');
    
    // Create test user
    const testUsername = 'testuser2';
    const testEmail = 'testuser2@example.com';
    const testPassword = 'password123';
    
    // Check if user already exists
    const existingUser = await dbGet('SELECT * FROM users WHERE email = ? OR username = ?', [testEmail, testUsername]);
    let userId: string;
    
    if (existingUser) {
      console.log('Test user already exists, using existing user...');
      userId = (existingUser as any).id;
    } else {
      // Hash password
      const hashedPassword = await bcrypt.hash(testPassword, 10);
      userId = uuidv4();
      
      // Create user
      await dbRun(
        'INSERT INTO users (id, username, email, password) VALUES (?, ?, ?, ?)',
        [userId, testUsername, testEmail, hashedPassword]
      );
      console.log(`Test user created with ID: ${userId}`);
    }

    // Find test group (assuming it's named "test group" or similar)
    // You can modify this to find by a specific group name or ID
    const groups = await dbAll('SELECT * FROM groups WHERE name LIKE ?', ['%test%']) as any[];
    
    if (groups.length === 0) {
      console.log('No test groups found. Please create a test group first.');
      return;
    }

    const testGroup = groups[0];
    console.log(`Using group: ${testGroup.name} (ID: ${testGroup.id})`);

    // Add user to group if not already a member
    const existingMember = await dbGet(
      'SELECT * FROM group_members WHERE group_id = ? AND user_id = ?',
      [testGroup.id, userId]
    );

    if (!existingMember) {
      const memberId = uuidv4();
      await dbRun(
        'INSERT INTO group_members (id, group_id, user_id, role) VALUES (?, ?, ?, ?)',
        [memberId, testGroup.id, userId, 'member']
      );
      console.log('Test user added to group');
    } else {
      console.log('Test user already a member of the group');
    }

    // Get all events in the group
    const events = await dbAll(
      'SELECT * FROM group_events WHERE group_id = ?',
      [testGroup.id]
    ) as any[];

    console.log(`Found ${events.length} events in the group`);

    // RSVP "going" to all events
    for (const event of events) {
      // Check if already RSVP'd
      const existingRSVP = await dbGet(
        'SELECT * FROM event_attendees WHERE event_id = ? AND user_id = ?',
        [event.id, userId]
      );

      if (existingRSVP) {
        // Update to "going" if not already
        await dbRun(
          'UPDATE event_attendees SET status = ? WHERE event_id = ? AND user_id = ?',
          ['going', event.id, userId]
        );
        console.log(`Updated RSVP to "going" for event: ${event.title}`);
      } else {
        // Create new RSVP
        const attendeeId = uuidv4();
        await dbRun(
          'INSERT INTO event_attendees (id, event_id, user_id, status) VALUES (?, ?, ?, ?)',
          [attendeeId, event.id, userId, 'going']
        );
        console.log(`RSVP'd "going" to event: ${event.title}`);
      }
    }

    console.log('\n✅ Test user setup complete!');
    console.log(`Username: ${testUsername}`);
    console.log(`Email: ${testEmail}`);
    console.log(`Password: ${testPassword}`);
    console.log(`RSVP'd to ${events.length} events`);

  } catch (error) {
    console.error('Error seeding test user:', error);
    throw error;
  }
}

// Run the script
seedTestUser()
  .then(() => {
    console.log('Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Script failed:', error);
    process.exit(1);
  });

