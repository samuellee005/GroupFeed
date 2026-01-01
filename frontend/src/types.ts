export interface Event {
  id: string;
  title: string;
  description?: string;
  event_date: string;
  end_date?: string;
  location?: string;
  cover_image?: string;
  attendee_count?: number;
  user_attending?: boolean;
  user_status?: 'going' | 'maybe' | 'cant_go' | null;
  attendees?: any[];
  going?: any[];
  maybe?: any[];
  cant_go?: any[];
  going_count?: number;
  maybe_count?: number;
  cant_go_count?: number;
  creator_username?: string;
  creator_profile_picture?: string;
  group_id?: string;
  created_by?: string;
  created_at?: string;
  is_owner?: boolean;
  comments?: EventComment[];
  comments_count?: number;
}

export interface EventComment {
  id: string;
  event_id: string;
  user_id: string;
  content: string;
  created_at: string;
  username: string;
  profile_picture?: string;
}

export interface Post {
  id: string;
  group_id: string;
  user_id: string;
  content: string;
  post_type: 'text' | 'photo' | 'poll' | 'event' | 'video';
  event_id?: string;
  created_at: string;
  updated_at?: string;
  original_content?: string;
  username: string;
  profile_picture?: string;
  attachment_count?: number;
  attachments?: any[];
  poll?: any;
  event?: Event;
  reactions?: Array<{ emoji: string; count: number; users: string[] }>;
  userReactions?: string[];
  repliesCount?: number;
}

export interface User {
  id: string;
  username: string;
  email: string;
  profile_picture?: string;
  bio?: string;
}

