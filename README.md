# Social Media Groups Application

A full-stack social media application centered around group pages. Users can create profiles, join groups, post content, create polls, upload photos, and manage group calendars with events.

## Features

- **User Management**
  - User registration and authentication
  - Profile creation with profile pictures
  - Bio and username customization

- **Group Management**
  - Create groups with cover images
  - Join existing groups
  - Invite other users to groups
  - View group members

- **Group Feed**
  - Text posts
  - Photo uploads (multiple images per post)
  - Polls with voting functionality
  - Facebook-style feed interface

- **Group Calendar**
  - Create events with date, time, and location
  - RSVP to events
  - View event attendees
  - See who's going to events

## Tech Stack

- **Frontend**: React with TypeScript
- **Backend**: Node.js with Express and TypeScript
- **Database**: SQLite
- **Authentication**: JWT tokens
- **File Uploads**: Multer

## Setup Instructions

1. **Install dependencies**:
   ```bash
   npm run install:all
   ```

2. **Set up environment variables**:
   - Copy `backend/.env.example` to `backend/.env`
   - Update the `JWT_SECRET` in `backend/.env`

3. **Start the development servers**:
   ```bash
   npm run dev
   ```

   This will start both the backend (port 5000) and frontend (port 3000) servers.

   Or start them separately:
   ```bash
   # Backend only
   npm run dev:backend

   # Frontend only
   npm run dev:frontend
   ```

## Project Structure

```
.
├── backend/
│   ├── src/
│   │   ├── routes/        # API routes
│   │   ├── middleware/    # Auth middleware
│   │   ├── database.ts    # Database setup
│   │   └── index.ts       # Server entry point
│   ├── data/              # SQLite database
│   └── uploads/           # Uploaded files
├── frontend/
│   ├── src/
│   │   ├── pages/         # Page components
│   │   ├── context/       # React context (Auth)
│   │   └── App.tsx        # Main app component
│   └── public/
└── package.json           # Root package.json
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user

### Users
- `GET /api/users/me` - Get current user profile
- `PUT /api/users/me` - Update profile
- `POST /api/users/me/picture` - Upload profile picture

### Groups
- `GET /api/groups` - Get user's groups
- `GET /api/groups/:id` - Get group details
- `POST /api/groups` - Create new group
- `POST /api/groups/:id/join` - Join group
- `POST /api/groups/:id/invite` - Invite user to group

### Feed
- `GET /api/feed/group/:groupId` - Get group feed
- `POST /api/feed/group/:groupId/post` - Create text post
- `POST /api/feed/group/:groupId/photo` - Create photo post
- `POST /api/feed/group/:groupId/poll` - Create poll
- `POST /api/feed/poll/:pollId/vote` - Vote on poll

### Calendar
- `GET /api/calendar/group/:groupId` - Get group events
- `POST /api/calendar/group/:groupId/event` - Create event
- `POST /api/calendar/event/:eventId/rsvp` - RSVP to event

## Usage

1. Register a new account or login
2. Create or update your profile with a picture
3. Create a new group or join an existing one
4. Post content in the group feed (text, photos, or polls)
5. Create events in the group calendar
6. RSVP to events and see who's attending

## Notes

- The database is automatically created on first run
- Uploaded files are stored in `backend/uploads/`
- JWT tokens expire after 7 days
- All routes except auth require authentication




