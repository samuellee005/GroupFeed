import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import Calendar from '../components/Calendar';
import SidebarMenu from '../components/SidebarMenu';
import { Event, Post } from '../types';
import '../App.css';

const GroupDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [group, setGroup] = useState<any>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [activeTab, setActiveTab] = useState<'feed' | 'calendar' | 'members'>('feed');
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());
  const [replyContent, setReplyContent] = useState<{ [postId: string]: string }>({});
  const [replies, setReplies] = useState<{ [postId: string]: any[] }>({});
  const [members, setMembers] = useState<any[]>([]);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [showMoreEmojis, setShowMoreEmojis] = useState(false);
  const [postContent, setPostContent] = useState('');
  const [postPhotos, setPostPhotos] = useState<File[]>([]);
  const [postType, setPostType] = useState<'text' | 'poll' | 'event' | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [eventForm, setEventForm] = useState({
    title: '',
    description: '',
    event_date: '',
    end_date: '',
    location: ''
  });
  const [eventError, setEventError] = useState('');
  const [rsvpLoading, setRsvpLoading] = useState<{ [eventId: string]: boolean }>({});
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [showTransferModal, setShowTransferModal] = useState<string | null>(null);
  const [transferUserId, setTransferUserId] = useState('');
  const [eventCoverImage, setEventCoverImage] = useState<File | null>(null);
  const [eventComments, setEventComments] = useState<{ [eventId: string]: any[] }>({});
  const [commentContent, setCommentContent] = useState<{ [eventId: string]: string }>({});
  const [expandedComments, setExpandedComments] = useState<Set<string>>(new Set());
  const [showEventForm, setShowEventForm] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteLink, setInviteLink] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [filteredPosts, setFilteredPosts] = useState<Post[]>([]);
  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostContent, setEditPostContent] = useState<{ [postId: string]: string }>({});
  const postRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchGroup();
    fetchFeed();
    fetchEvents();
    fetchMembers();
  }, [id]);

  // Search functionality
  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredPosts(posts);
      setSearchResults([]);
      return;
    }

    const query = searchQuery.toLowerCase().trim();
    const results = posts.filter((post) => {
      // Search in post content
      if (post.content && post.content.toLowerCase().includes(query)) {
        return true;
      }
      // Search in poll question
      if (post.poll && post.poll.question && post.poll.question.toLowerCase().includes(query)) {
        return true;
      }
      // Search in event title and description
      if (post.event) {
        if (post.event.title && post.event.title.toLowerCase().includes(query)) {
          return true;
        }
        if (post.event.description && post.event.description.toLowerCase().includes(query)) {
          return true;
        }
        if (post.event.location && post.event.location.toLowerCase().includes(query)) {
          return true;
        }
      }
      // Search in username
      if (post.username && post.username.toLowerCase().includes(query)) {
        return true;
      }
      return false;
    });

    setFilteredPosts(results);
    setSearchResults(results);
  }, [searchQuery, posts]);

  const fetchGroup = async () => {
    try {
      const response = await axios.get(`/api/groups/${id}`);
      setGroup(response.data);
      if (!response.data.isMember) {
        // Auto-join if not a member
        await axios.post(`/api/groups/${id}/join`);
        fetchGroup();
      }
    } catch (error) {
      console.error('Error fetching group:', error);
    }
  };

  const fetchFeed = async () => {
    try {
      const response = await axios.get(`/api/feed/group/${id}`);
      setPosts(response.data);
    } catch (error) {
      console.error('Error fetching feed:', error);
    }
  };

  const fetchEvents = async () => {
    try {
      const response = await axios.get(`/api/calendar/group/${id}`);
      console.log('Fetched events:', response.data);
      setEvents(response.data);
    } catch (error) {
      console.error('Error fetching events:', error);
    }
  };

  const fetchMembers = async () => {
    try {
      const response = await axios.get(`/api/groups/${id}/members`);
      setMembers(response.data);
    } catch (error) {
      console.error('Error fetching members:', error);
    }
  };

  const handleTextPost = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await axios.post(`/api/feed/group/${id}/post`, { content: postContent });
      setPostContent('');
      setPostPhotos([]);
      setPostType(null);
      fetchFeed();
    } catch (error) {
      console.error('Error creating post:', error);
    }
  };

  const handlePhotoPost = async (e: React.FormEvent) => {
    e.preventDefault();
    // Allow sending if photos are attached, even without text
    if (postPhotos.length === 0) return;

    const formData = new FormData();
    postPhotos.forEach(photo => formData.append('photos', photo));
    formData.append('content', postContent || '');

    try {
      await axios.post(`/api/feed/group/${id}/photo`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setPostContent('');
      setPostPhotos([]);
      setPostType(null);
      fetchFeed();
    } catch (error) {
      console.error('Error creating photo post:', error);
    }
  };

  const handlePollPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pollQuestion || pollOptions.filter(opt => opt.trim()).length < 2) return;

    try {
      await axios.post(`/api/feed/group/${id}/poll`, {
        question: pollQuestion,
        options: pollOptions.filter(opt => opt.trim()),
        content: postContent
      });
      setPostContent('');
      setPollQuestion('');
      setPollOptions(['', '']);
      setPostType(null);
      fetchFeed();
    } catch (error) {
      console.error('Error creating poll:', error);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setPostPhotos(files);
    if (files.length > 0) {
      setPostType('text');
      setShowDropdown(false);
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (showDropdown && !target.closest('.post-input-bar') && !target.closest('.dropdown-menu')) {
        setShowDropdown(false);
      }
      if (selectedPostId && !target.closest('.post-content-wrapper') && !target.closest('.post-action-menu')) {
        setSelectedPostId(null);
        setShowMoreEmojis(false);
      }
    };

    if (showDropdown || selectedPostId) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showDropdown, selectedPostId]);

  const resetForm = () => {
    setPostContent('');
    setPostPhotos([]);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPostType(null);
    setShowDropdown(false);
  };

  const handleReaction = async (postId: string, emoji: string) => {
    try {
      await axios.post(`/api/reactions/post/${postId}/react`, { emoji });
      fetchFeed();
      setSelectedPostId(null);
      setShowMoreEmojis(false);
    } catch (error) {
      console.error('Error reacting:', error);
    }
  };

  const fetchReplies = async (postId: string) => {
    try {
      const response = await axios.get(`/api/replies/post/${postId}/replies`);
      setReplies({ ...replies, [postId]: response.data });
    } catch (error) {
      console.error('Error fetching replies:', error);
    }
  };

  const scrollToPost = (postId: string) => {
    const postElement = postRefs.current[postId];
    if (postElement) {
      setHighlightedPostId(postId);
      postElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      // Remove highlight after 3 seconds
      setTimeout(() => {
        setHighlightedPostId(null);
      }, 3000);
    }
  };

  const handleEditPost = (postId: string, currentContent: string) => {
    setEditingPostId(postId);
    setEditPostContent({ ...editPostContent, [postId]: currentContent });
    setSelectedPostId(null);
  };

  const handleSaveEdit = async (postId: string) => {
    const content = editPostContent[postId];
    if (!content || !content.trim()) {
      setEditingPostId(null);
      return;
    }

    try {
      await axios.put(`/api/feed/post/${postId}`, { content });
      setEditingPostId(null);
      fetchFeed();
    } catch (error: any) {
      console.error('Error updating post:', error);
      alert(error.response?.data?.error || 'Failed to update post');
    }
  };

  const handleCancelEdit = (postId: string) => {
    setEditingPostId(null);
    setEditPostContent({ ...editPostContent, [postId]: '' });
  };

  const handleCopyPost = async (post: Post) => {
    let textToCopy = '';
    
    if (post.content) {
      textToCopy = post.content;
    } else if (post.poll) {
      textToCopy = `Poll: ${post.poll.question}\nOptions:\n${post.poll.options.map((opt: any) => `- ${opt.option_text}`).join('\n')}`;
    } else if (post.event) {
      const dateRange = post.event.end_date 
        ? `${new Date(post.event.event_date).toLocaleString()} - ${new Date(post.event.end_date).toLocaleString()}`
        : new Date(post.event.event_date).toLocaleString();
      textToCopy = `Event: ${post.event.title}\n${post.event.description || ''}\nDate: ${dateRange}\n${post.event.location ? `Location: ${post.event.location}` : ''}`;
    }

    if (textToCopy) {
      try {
        await navigator.clipboard.writeText(textToCopy);
        // Show a brief success message
        const copyButton = document.querySelector(`[data-post-id="${post.id}"][data-action="copy"]`);
        if (copyButton) {
          const originalText = copyButton.textContent;
          copyButton.textContent = 'Copied!';
          setTimeout(() => {
            if (copyButton) {
              copyButton.textContent = originalText;
            }
          }, 2000);
        }
      } catch (error) {
        console.error('Failed to copy:', error);
        // Fallback for older browsers
        const textArea = document.createElement('textarea');
        textArea.value = textToCopy;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
    }
  };

  const handleReply = async (postId: string) => {
    const content = replyContent[postId];
    if (!content || !content.trim()) return;

    try {
      await axios.post(`/api/replies/post/${postId}/reply`, { content });
      setReplyContent({ ...replyContent, [postId]: '' });
      fetchReplies(postId);
      fetchFeed();
    } catch (error) {
      console.error('Error replying:', error);
    }
  };

  const toggleReplies = (postId: string) => {
    const newExpanded = new Set(expandedReplies);
    if (newExpanded.has(postId)) {
      newExpanded.delete(postId);
    } else {
      newExpanded.add(postId);
      if (!replies[postId] || replies[postId].length === 0) {
        fetchReplies(postId);
      }
    }
    setExpandedReplies(newExpanded);
  };

  const handleVote = async (pollId: string, optionId: string) => {
    try {
      await axios.post(`/api/feed/poll/${pollId}/vote`, { option_id: optionId });
      fetchFeed();
    } catch (error) {
      console.error('Error voting:', error);
    }
  };

  const handleCreateEventFromFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    setEventError('');
    
    if (!eventForm.title.trim() || !eventForm.event_date) {
      setEventError('Title and date are required');
      return;
    }
    
    try {
      // Convert datetime-local format to ISO string for backend
      const eventDate = new Date(eventForm.event_date).toISOString();
      const endDate = eventForm.end_date ? new Date(eventForm.end_date).toISOString() : '';
      
      const formData = new FormData();
      formData.append('title', eventForm.title.trim());
      formData.append('description', eventForm.description.trim() || '');
      formData.append('event_date', eventDate);
      if (endDate) {
        formData.append('end_date', endDate);
      }
      formData.append('location', eventForm.location.trim() || '');
      if (eventCoverImage) {
        formData.append('cover_image', eventCoverImage);
      }
      
      await axios.post(`/api/calendar/group/${id}/event`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setEventForm({ title: '', description: '', event_date: '', end_date: '', location: '' });
      setEventCoverImage(null);
      setPostType(null);
      setShowEventForm(false);
      setEventError('');
      fetchEvents();
      fetchFeed();
    } catch (error: any) {
      console.error('Error creating event:', error);
      const errorMessage = error.response?.data?.error || error.message || 'Failed to create event';
      setEventError(errorMessage);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const formData = new FormData(form);
    
    const title = formData.get('title') as string;
    const eventDate = formData.get('event_date') as string;
    const endDate = formData.get('end_date') as string;
    
    if (!title?.trim() || !eventDate) {
      setEventError('Title and date are required');
      return;
    }
    
    try {
      // Convert datetime-local format to ISO string for backend
      const eventDateISO = new Date(eventDate).toISOString();
      const endDateISO = endDate ? new Date(endDate).toISOString() : '';
      
      const submitData = new FormData();
      submitData.append('title', title.trim());
      submitData.append('description', (formData.get('description') as string)?.trim() || '');
      submitData.append('event_date', eventDateISO);
      if (endDateISO) {
        submitData.append('end_date', endDateISO);
      }
      submitData.append('location', (formData.get('location') as string)?.trim() || '');
      if (eventCoverImage) {
        submitData.append('cover_image', eventCoverImage);
      }
      
      await axios.post(`/api/calendar/group/${id}/event`, submitData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      form.reset();
      setEventCoverImage(null);
      setShowEventForm(false);
      setEventError('');
      fetchEvents();
      fetchFeed();
    } catch (error: any) {
      console.error('Error creating event:', error);
      const errorMessage = error.response?.data?.error || error.message || 'Failed to create event';
      setEventError(errorMessage);
    }
  };

  const handleRSVP = async (eventId: string, status: string) => {
    // Prevent multiple clicks
    if (rsvpLoading[eventId]) return;
    
    setRsvpLoading(prev => ({ ...prev, [eventId]: true }));
    try {
      const response = await axios.post(`/api/calendar/event/${eventId}/rsvp`, { status });
      console.log('RSVP response:', response.data);
      // Refresh both events and feed to show updated RSVP status
      await Promise.all([fetchEvents(), fetchFeed()]);
      console.log('Events and feed refreshed after RSVP');
    } catch (error: any) {
      console.error('Error RSVPing:', error);
      const errorMessage = error.response?.data?.error || error.message || 'Failed to update RSVP';
      alert(errorMessage);
    } finally {
      setRsvpLoading(prev => ({ ...prev, [eventId]: false }));
    }
  };

  const handleEditEvent = (event: Event) => {
    // Convert event_date to datetime-local format
    const eventDate = new Date(event.event_date);
    const localDate = new Date(eventDate.getTime() - eventDate.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    
    // Convert end_date to datetime-local format if it exists
    let localEndDate = '';
    if (event.end_date) {
      const endDate = new Date(event.end_date);
      localEndDate = new Date(endDate.getTime() - endDate.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
    }
    
    setEditingEvent({
      ...event,
      event_date: localDate,
      end_date: localEndDate
    });
  };

  const handleUpdateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent) return;

    setEventError('');
    try {
      // Convert datetime-local format to ISO string for backend
      const eventDate = new Date(editingEvent.event_date).toISOString();
      const endDate = editingEvent.end_date ? new Date(editingEvent.end_date).toISOString() : '';
      
      const formData = new FormData();
      formData.append('title', editingEvent.title.trim());
      formData.append('description', editingEvent.description?.trim() || '');
      formData.append('event_date', eventDate);
      if (endDate) {
        formData.append('end_date', endDate);
      }
      formData.append('location', editingEvent.location?.trim() || '');
      if (eventCoverImage) {
        formData.append('cover_image', eventCoverImage);
      }
      
      await axios.put(`/api/calendar/event/${editingEvent.id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      
      setEditingEvent(null);
      setEventCoverImage(null);
      setEventError('');
      await Promise.all([fetchEvents(), fetchFeed()]);
    } catch (error: any) {
      console.error('Error updating event:', error);
      const errorMessage = error.response?.data?.error || error.message || 'Failed to update event';
      setEventError(errorMessage);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    if (!window.confirm('Are you sure you want to delete this event? This action cannot be undone.')) {
      return;
    }

    try {
      await axios.delete(`/api/calendar/event/${eventId}`);
      await Promise.all([fetchEvents(), fetchFeed()]);
    } catch (error: any) {
      console.error('Error deleting event:', error);
      const errorMessage = error.response?.data?.error || error.message || 'Failed to delete event';
      alert(errorMessage);
    }
  };

  const handleTransferOwnership = async (eventId: string) => {
    if (!transferUserId.trim()) {
      alert('Please select a user to transfer ownership to');
      return;
    }

    try {
      await axios.post(`/api/calendar/event/${eventId}/transfer`, { newOwnerId: transferUserId });
      setShowTransferModal(null);
      setTransferUserId('');
      await Promise.all([fetchEvents(), fetchFeed()]);
    } catch (error: any) {
      console.error('Error transferring ownership:', error);
      const errorMessage = error.response?.data?.error || error.message || 'Failed to transfer ownership';
      alert(errorMessage);
    }
  };

  const fetchEventComments = async (eventId: string): Promise<any[]> => {
    try {
      const response = await axios.get(`/api/calendar/event/${eventId}/comments`);
      setEventComments(prev => ({ ...prev, [eventId]: response.data }));
      return response.data;
    } catch (error) {
      console.error('Error fetching comments:', error);
      setEventComments(prev => ({ ...prev, [eventId]: [] }));
      return [];
    }
  };

  const handleAddComment = async (eventId: string, content?: string) => {
    const commentText = content || commentContent[eventId]?.trim();
    if (!commentText) return;

    try {
      await axios.post(`/api/calendar/event/${eventId}/comment`, { content: commentText });
      setCommentContent(prev => ({ ...prev, [eventId]: '' }));
      await fetchEventComments(eventId);
    } catch (error: any) {
      console.error('Error adding comment:', error);
      alert(error.response?.data?.error || 'Failed to add comment');
    }
  };

  const handleDeleteComment = async (eventId: string, commentId: string) => {
    if (!window.confirm('Are you sure you want to delete this comment?')) {
      return;
    }

    try {
      await axios.delete(`/api/calendar/event/${eventId}/comment/${commentId}`);
      await fetchEventComments(eventId);
    } catch (error: any) {
      console.error('Error deleting comment:', error);
      alert(error.response?.data?.error || 'Failed to delete comment');
    }
  };

  const toggleComments = (eventId: string) => {
    setExpandedComments(prev => {
      const newSet = new Set(prev);
      if (newSet.has(eventId)) {
        newSet.delete(eventId);
      } else {
        newSet.add(eventId);
        if (!eventComments[eventId]) {
          fetchEventComments(eventId);
        }
      }
      return newSet;
    });
  };

  const generateInviteLink = async () => {
    try {
      const response = await axios.post(`/api/groups/${id}/invite-link`);
      setInviteLink(response.data.inviteLink);
    } catch (error: any) {
      console.error('Error generating invite link:', error);
      alert(error.response?.data?.error || 'Failed to generate invite link');
    }
  };

  const searchUsers = async (query: string) => {
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }

    setSearchLoading(true);
    try {
      const response = await axios.get(`/api/users/search/${encodeURIComponent(query)}`);
      setSearchResults(response.data);
    } catch (error) {
      console.error('Error searching users:', error);
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  };

  const inviteUser = async (userId: string) => {
    try {
      await axios.post(`/api/groups/${id}/invite`, { targetUserId: userId });
      alert('Invitation sent successfully!');
      setSearchQuery('');
      setSearchResults([]);
      fetchMembers();
    } catch (error: any) {
      console.error('Error inviting user:', error);
      alert(error.response?.data?.error || 'Failed to send invitation');
    }
  };

  const copyInviteLink = () => {
    if (inviteLink) {
      navigator.clipboard.writeText(inviteLink);
      alert('Invite link copied to clipboard!');
    }
  };

  if (!group) {
    return <div>Loading...</div>;
  }

  return (
    <div className="App">
      <SidebarMenu />
      <div className="container">
        <div style={{ padding: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '20px', marginBottom: '20px', position: 'relative' }}>
            {group.cover_image && (
              <img
                src={`http://localhost:5000${group.cover_image}`}
                alt={group.name}
                style={{ width: '120px', height: '120px', objectFit: 'cover', borderRadius: '12px', flexShrink: 0 }}
              />
            )}
            <div style={{ flex: 1, textAlign: 'center' }}>
              <h1 
                onClick={() => setActiveTab('feed')}
                style={{ 
                  marginBottom: '12px', 
                  fontSize: '32px', 
                  fontWeight: '700',
                  cursor: 'pointer',
                  padding: '0',
                  border: 'none',
                  display: 'inline-block',
                  transition: 'all 0.2s',
                  fontFamily: "'Georgia', 'Times New Roman', serif"
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.opacity = '0.7';
                  e.currentTarget.style.transform = 'scale(1.02)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.opacity = '1';
                  e.currentTarget.style.transform = 'scale(1)';
                }}
              >
                {group.name}
              </h1>
              {group.description && <p style={{ marginBottom: '0', color: '#8e8e93', fontSize: '16px', marginTop: '8px' }}>{group.description}</p>}
            </div>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', position: 'absolute', top: 0, right: 0 }}>
              {group.isAdmin && (
                <button
                  className="icon-button"
                  onClick={() => navigate(`/groups/${id}/edit`)}
                  title="Edit Group"
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                  </svg>
                </button>
              )}
              <button
                className={`icon-button ${activeTab === 'calendar' ? 'active' : ''}`}
                onClick={() => setActiveTab(activeTab === 'calendar' ? 'feed' : 'calendar')}
                title="Calendar"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                  <line x1="16" y1="2" x2="16" y2="6"></line>
                  <line x1="8" y1="2" x2="8" y2="6"></line>
                  <line x1="3" y1="10" x2="21" y2="10"></line>
                </svg>
              </button>
              <button
                className={`icon-button ${activeTab === 'members' ? 'active' : ''}`}
                onClick={() => setActiveTab(activeTab === 'members' ? 'feed' : 'members')}
                title="Members"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                  <circle cx="9" cy="7" r="4"></circle>
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                  <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                </svg>
              </button>
            </div>
          </div>

        {activeTab === 'feed' && (
          <div>
            {/* Search Bar */}
            <div style={{ marginBottom: '20px', padding: '0 12px' }}>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  placeholder="Search posts by keywords..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px 16px 12px 44px',
                    borderRadius: '20px',
                    border: 'none',
                    backgroundColor: '#f2f2f7',
                    fontSize: '16px',
                    outline: 'none',
                    transition: 'background-color 0.2s'
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.backgroundColor = '#e5e5ea';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.backgroundColor = '#f2f2f7';
                  }}
                />
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  style={{
                    position: 'absolute',
                    left: '14px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#8e8e93',
                    pointerEvents: 'none'
                  }}
                >
                  <circle cx="11" cy="11" r="8"></circle>
                  <path d="m21 21-4.35-4.35"></path>
                </svg>
                {searchQuery && (
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setHighlightedPostId(null);
                    }}
                    style={{
                      position: 'absolute',
                      right: '14px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="18" y1="6" x2="6" y2="18"></line>
                      <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                  </button>
                )}
              </div>
              {searchQuery && searchResults.length > 0 && (
                <div style={{ marginTop: '12px', padding: '0 4px' }}>
                  <div style={{ fontSize: '14px', color: '#8e8e93', marginBottom: '8px' }}>
                    Found {searchResults.length} {searchResults.length === 1 ? 'post' : 'posts'}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {searchResults.slice(0, 10).map((post) => (
                      <button
                        key={post.id}
                        onClick={() => scrollToPost(post.id)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '16px',
                          border: 'none',
                          backgroundColor: '#007AFF',
                          color: 'white',
                          fontSize: '13px',
                          cursor: 'pointer',
                          transition: 'all 0.2s',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#0051D5';
                          e.currentTarget.style.transform = 'scale(1.05)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = '#007AFF';
                          e.currentTarget.style.transform = 'scale(1)';
                        }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M18 11.034C18 14.897 14.866 18 11 18s-7-3.103-7-6.966C4 7.103 7.134 4 11 4s7 3.103 7 7.034z"></path>
                          <path d="M16 21l-5-3-5 3V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16z"></path>
                        </svg>
                        {post.content ? (
                          <span style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {post.content.substring(0, 30)}{post.content.length > 30 ? '...' : ''}
                          </span>
                        ) : post.poll ? (
                          <span style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            Poll: {post.poll.question.substring(0, 25)}{post.poll.question.length > 25 ? '...' : ''}
                          </span>
                        ) : post.event ? (
                          <span style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            Event: {post.event.title.substring(0, 25)}{post.event.title.length > 25 ? '...' : ''}
                          </span>
                        ) : (
                          <span>Post by {post.username}</span>
                        )}
                      </button>
                    ))}
                    {searchResults.length > 10 && (
                      <span style={{ fontSize: '13px', color: '#8e8e93', padding: '6px 0', alignSelf: 'center' }}>
                        +{searchResults.length - 10} more
                      </span>
                    )}
                  </div>
                </div>
              )}
              {searchQuery && searchResults.length === 0 && (
                <div style={{ marginTop: '12px', fontSize: '14px', color: '#8e8e93', padding: '0 4px' }}>
                  No posts found matching "{searchQuery}"
                </div>
              )}
            </div>
            <div className="feed">
              {(searchQuery ? filteredPosts : posts).map((post) => {
                const isOwnPost = post.user_id === user?.id;
                const isHighlighted = highlightedPostId === post.id;
                return (
                  <div
                    key={post.id}
                    className="post"
                    ref={(el) => {
                      postRefs.current[post.id] = el;
                    }}
                    style={{
                      backgroundColor: isHighlighted ? '#fff3cd' : 'transparent',
                      borderRadius: isHighlighted ? '12px' : '0',
                      padding: isHighlighted ? '12px' : '0',
                      marginBottom: isHighlighted ? '8px' : '0',
                      transition: 'all 0.3s ease',
                      animation: isHighlighted ? 'pulse 0.5s ease' : 'none'
                    }}
                  >
                    <div 
                      className="post-header"
                      onClick={() => navigate(`/groups/${id}/user/${post.user_id}`)}
                      style={{ cursor: 'pointer' }}
                    >
                      {post.profile_picture ? (
                        <img src={`http://localhost:5000${post.profile_picture}`} alt={post.username} className="post-avatar" />
                      ) : (
                        <div className="post-avatar" />
                      )}
                      <span style={{ fontSize: '13px', color: '#8e8e93', fontWeight: '500' }}>{post.username}</span>
                    </div>
                    <div className={`post-content-wrapper ${isOwnPost ? 'own-post' : ''}`} style={{ position: 'relative' }}>
                      <div 
                        className={`post-bubble ${isOwnPost ? 'own' : 'other'}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (selectedPostId === post.id) {
                            setSelectedPostId(null);
                            setShowMoreEmojis(false);
                          } else {
                            setSelectedPostId(post.id);
                            setShowMoreEmojis(false);
                          }
                        }}
                        style={{ cursor: 'pointer', position: 'relative' }}
                      >
                        {editingPostId === post.id ? (
                          <div style={{ marginTop: '8px' }}>
                            <textarea
                              value={editPostContent[post.id] || ''}
                              onChange={(e) => setEditPostContent({ ...editPostContent, [post.id]: e.target.value })}
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                width: '100%',
                                padding: '12px',
                                borderRadius: '12px',
                                border: '2px solid #007AFF',
                                fontSize: '16px',
                                fontFamily: 'inherit',
                                resize: 'vertical',
                                minHeight: '80px',
                                outline: 'none',
                                backgroundColor: 'white',
                                color: '#000'
                              }}
                              autoFocus
                            />
                            <div style={{ display: 'flex', gap: '8px', marginTop: '8px', justifyContent: 'flex-end' }}>
                              <button
                                className="btn btn-secondary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCancelEdit(post.id);
                                }}
                                style={{ padding: '6px 12px', fontSize: '14px' }}
                              >
                                Cancel
                              </button>
                              <button
                                className="btn btn-primary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSaveEdit(post.id);
                                }}
                                style={{ padding: '6px 12px', fontSize: '14px' }}
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          post.content && <div className="post-content">{post.content}</div>
                        )}
                        
                        {post.attachments && post.attachments.length > 0 && (
                          <div className="post-images" onClick={(e) => e.stopPropagation()}>
                            {post.attachments.map((att: any) => {
                              const isVideo = att.file_path.match(/\.(mp4|webm|mov|avi|mkv)$/i);
                              if (isVideo) {
                                return (
                                  <video
                                    key={att.id}
                                    src={`http://localhost:5000${att.file_path}`}
                                    className="post-video"
                                    controls
                                    style={{ maxWidth: '100%', borderRadius: '12px' }}
                                  />
                                );
                              }
                              return (
                                <img
                                  key={att.id}
                                  src={`http://localhost:5000${att.file_path}`}
                                  alt="Post"
                                  className="post-image"
                                />
                              );
                            })}
                          </div>
                        )}

                        {post.poll && (
                          <div className="poll" onClick={(e) => e.stopPropagation()}>
                            <div className="poll-question">{post.poll.question}</div>
                            {post.poll.options.map((option: any) => (
                              <div
                                key={option.id}
                                className={`poll-option ${option.user_voted ? 'voted' : ''}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!option.user_voted) {
                                    handleVote(post.poll.id, option.id);
                                  }
                                }}
                              >
                                {option.option_text}
                                {option.vote_count > 0 && (
                                  <div className="poll-results">Votes: {option.vote_count}</div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {post.event && (() => {
                          const event = post.event;
                          return (
                            <div className="event-card" onClick={(e) => e.stopPropagation()} style={{ marginTop: '8px' }}>
                              {event.cover_image && (
                                <img
                                  src={`http://localhost:5000${event.cover_image}`}
                                  alt={event.title}
                                  style={{ width: '100%', height: '200px', objectFit: 'cover', borderRadius: '12px 12px 0 0', marginBottom: '12px' }}
                                />
                              )}
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                                <div style={{ flex: 1 }}>
                                  <div className="event-date">
                                    {event.end_date 
                                      ? `${new Date(event.event_date).toLocaleString()} - ${new Date(event.end_date).toLocaleString()}`
                                      : new Date(event.event_date).toLocaleString()}
                                  </div>
                                  <div className="event-title">{event.title}</div>
                                </div>
                                {event.is_owner && (
                                  <div style={{ display: 'flex', gap: '6px' }}>
                                    <button
                                      className="btn btn-secondary"
                                      onClick={() => handleEditEvent(event)}
                                      style={{ fontSize: '12px', padding: '4px 8px' }}
                                      title="Edit Event"
                                    >
                                      ✏️
                                    </button>
                                    <button
                                      className="btn btn-secondary"
                                      onClick={() => setShowTransferModal(event.id)}
                                      style={{ fontSize: '12px', padding: '4px 8px' }}
                                      title="Transfer Ownership"
                                    >
                                      🔄
                                    </button>
                                    <button
                                      className="btn btn-danger"
                                      onClick={() => handleDeleteEvent(event.id)}
                                      style={{ fontSize: '12px', padding: '4px 8px' }}
                                      title="Delete Event"
                                    >
                                      🗑️
                                    </button>
                                  </div>
                                )}
                              </div>
                              {event.description && (
                                <div style={{ marginBottom: '10px', color: '#666' }}>{event.description}</div>
                              )}
                              {event.location && (
                                <div style={{ marginBottom: '10px', color: '#666' }}>📍 {event.location}</div>
                              )}
                              <div style={{ marginTop: '15px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                <button
                                  className={`btn ${event.user_status === 'going' ? 'btn-primary' : 'btn-secondary'}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRSVP(event.id, 'going');
                                  }}
                                  disabled={rsvpLoading[event.id]}
                                  style={{ fontSize: '14px', padding: '6px 12px', cursor: rsvpLoading[event.id] ? 'wait' : 'pointer', opacity: rsvpLoading[event.id] ? 0.6 : 1 }}
                                >
                                  ✅ Going ({event.going_count || 0})
                                </button>
                                <button
                                  className={`btn ${event.user_status === 'maybe' ? 'btn-primary' : 'btn-secondary'}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRSVP(event.id, 'maybe');
                                  }}
                                  disabled={rsvpLoading[event.id]}
                                  style={{ fontSize: '14px', padding: '6px 12px', cursor: rsvpLoading[event.id] ? 'wait' : 'pointer', opacity: rsvpLoading[event.id] ? 0.6 : 1 }}
                                >
                                  ? Maybe ({event.maybe_count || 0})
                                </button>
                                <button
                                  className={`btn ${event.user_status === 'cant_go' ? 'btn-primary' : 'btn-secondary'}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRSVP(event.id, 'cant_go');
                                  }}
                                  disabled={rsvpLoading[event.id]}
                                  style={{ fontSize: '14px', padding: '6px 12px', cursor: rsvpLoading[event.id] ? 'wait' : 'pointer', opacity: rsvpLoading[event.id] ? 0.6 : 1 }}
                                >
                                  ❌ Can't Go ({event.cant_go_count || 0})
                                </button>
                              </div>
                              {((event.going && event.going.length > 0) || (event.maybe && event.maybe.length > 0) || (event.cant_go && event.cant_go.length > 0)) && (
                                <div className="event-attendees" style={{ marginTop: '15px', fontSize: '13px', color: '#8e8e93' }}>
                                  {event.going && event.going.length > 0 && (
                                    <div style={{ marginBottom: '10px' }}>
                                      <div style={{ marginBottom: '5px', fontWeight: '500' }}>✅ Going:</div>
                                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                                        {event.going.map((a: any) => (
                                          <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            {a.profile_picture ? (
                                              <img
                                                src={`http://localhost:5000${a.profile_picture}`}
                                                alt={a.username}
                                                style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover' }}
                                              />
                                            ) : (
                                              <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#ddd', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px' }}>
                                                {a.username.charAt(0).toUpperCase()}
                                              </div>
                                            )}
                                            <span>{a.username}</span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                  {event.maybe && event.maybe.length > 0 && (
                                    <div style={{ marginBottom: '10px' }}>
                                      <div style={{ marginBottom: '5px', fontWeight: '500' }}>? Maybe:</div>
                                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                                        {event.maybe.map((a: any) => (
                                          <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            {a.profile_picture ? (
                                              <img
                                                src={`http://localhost:5000${a.profile_picture}`}
                                                alt={a.username}
                                                style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover' }}
                                              />
                                            ) : (
                                              <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#ddd', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px' }}>
                                                {a.username.charAt(0).toUpperCase()}
                                              </div>
                                            )}
                                            <span>{a.username}</span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                  {event.cant_go && event.cant_go.length > 0 && (
                                    <div style={{ marginBottom: '10px' }}>
                                      <div style={{ marginBottom: '5px', fontWeight: '500' }}>❌ Can't Go:</div>
                                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                                        {event.cant_go.map((a: any) => (
                                          <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            {a.profile_picture ? (
                                              <img
                                                src={`http://localhost:5000${a.profile_picture}`}
                                                alt={a.username}
                                                style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover' }}
                                              />
                                            ) : (
                                              <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#ddd', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px' }}>
                                                {a.username.charAt(0).toUpperCase()}
                                              </div>
                                            )}
                                            <span>{a.username}</span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Comments Section */}
                              <div style={{ marginTop: '20px', borderTop: '1px solid #e0e0e0', paddingTop: '15px' }}>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleComments(event.id);
                                  }}
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    color: '#007AFF',
                                    cursor: 'pointer',
                                    fontSize: '14px',
                                    fontWeight: '500',
                                    marginBottom: '10px'
                                  }}
                                >
                                  💬 Comments {eventComments[event.id] ? `(${eventComments[event.id].length})` : ''}
                                </button>
                                
                                {expandedComments.has(event.id) && (
                                  <div>
                                    {/* Comment Input */}
                                    <div style={{ display: 'flex', gap: '8px', marginBottom: '15px' }}>
                                      <input
                                        type="text"
                                        placeholder="Add a comment..."
                                        value={commentContent[event.id] || ''}
                                        onChange={(e) => setCommentContent(prev => ({ ...prev, [event.id]: e.target.value }))}
                                        onKeyPress={(e) => {
                                          if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault();
                                            handleAddComment(event.id);
                                          }
                                        }}
                                        style={{
                                          flex: 1,
                                          padding: '8px 12px',
                                          border: '1px solid #ddd',
                                          borderRadius: '20px',
                                          fontSize: '14px'
                                        }}
                                      />
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleAddComment(event.id);
                                        }}
                                        className="btn btn-primary"
                                        style={{ padding: '8px 16px' }}
                                      >
                                        Post
                                      </button>
                                    </div>

                                    {/* Comments List */}
                                    {eventComments[event.id] && eventComments[event.id].length > 0 && (
                                      <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                                        {eventComments[event.id].map((comment: any) => (
                                          <div key={comment.id} style={{ marginBottom: '12px', padding: '8px', backgroundColor: '#f5f5f5', borderRadius: '8px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                                              {comment.profile_picture ? (
                                                <img
                                                  src={`http://localhost:5000${comment.profile_picture}`}
                                                  alt={comment.username}
                                                  style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }}
                                                  onClick={() => navigate(`/groups/${id}/user/${comment.user_id}`)}
                                                />
                                              ) : (
                                                <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#ddd' }} />
                                              )}
                                              <span style={{ fontWeight: '500', fontSize: '13px' }}>{comment.username}</span>
                                              {(comment.user_id === user?.id || event.is_owner) && (
                                                <button
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleDeleteComment(event.id, comment.id);
                                                  }}
                                                  style={{
                                                    marginLeft: 'auto',
                                                    background: 'none',
                                                    border: 'none',
                                                    color: '#ff3b30',
                                                    cursor: 'pointer',
                                                    fontSize: '12px'
                                                  }}
                                                >
                                                  Delete
                                                </button>
                                              )}
                                            </div>
                                            <div style={{ fontSize: '14px', color: '#333', marginLeft: '32px' }}>{comment.content}</div>
                                            <div style={{ fontSize: '11px', color: '#999', marginLeft: '32px', marginTop: '4px' }}>
                                              {new Date(comment.created_at).toLocaleString()}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                      
                      {/* Post Action Menu - Shows when post is clicked */}
                      {selectedPostId === post.id && (
                        <div className="post-action-menu" onClick={(e) => e.stopPropagation()}>
                          <div className="action-menu-header">React or Reply</div>
                          
                          {/* Quick Reactions */}
                          <div className="reaction-picker-main">
                            {['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '👏', '🎉', '😍', '🤔', '😴'].map(emoji => (
                              <button
                                key={emoji}
                                className="reaction-option"
                                onClick={() => handleReaction(post.id, emoji)}
                              >
                                {emoji}
                              </button>
                            ))}
                            <button
                              className="reaction-option more-emojis"
                              onClick={() => setShowMoreEmojis(!showMoreEmojis)}
                            >
                              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <line x1="12" y1="5" x2="12" y2="19"></line>
                                <line x1="5" y1="12" x2="19" y2="12"></line>
                              </svg>
                            </button>
                          </div>
                          
                          {/* More Emojis */}
                          {showMoreEmojis && (
                            <div className="more-emojis-picker">
                              {['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '☹️', '😣', '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥', '😓', '🤗', '🤔', '🤭', '🤫', '🤥', '😶', '😐', '😑', '😬', '🙄', '😯', '😦', '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐', '🥴', '🤢', '🤮', '🤧', '😷', '🤒', '🤕', '🤑', '🤠', '😈', '👿', '👹', '👺', '🤡', '💩', '👻', '💀', '☠️', '👽', '👾', '🤖', '🎃', '😺', '😸', '😹', '😻', '😼', '😽', '🙀', '😿', '😾'].map(emoji => (
                                <button
                                  key={emoji}
                                  className="reaction-option"
                                  onClick={() => {
                                    handleReaction(post.id, emoji);
                                    setShowMoreEmojis(false);
                                  }}
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          )}
                          
                          {/* Reply Option */}
                          <div className="action-menu-reply" onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPostId(null);
                            toggleReplies(post.id);
                          }}>
                            <span style={{ fontSize: '18px', marginRight: '8px' }}>💬</span>
                            <span>Reply</span>
                          </div>

                          {/* Copy Option - For all posts */}
                          <div className="action-menu-reply" onClick={(e) => {
                            e.stopPropagation();
                            handleCopyPost(post);
                            setSelectedPostId(null);
                          }}>
                            <span style={{ fontSize: '18px', marginRight: '8px' }}>📋</span>
                            <span data-post-id={post.id} data-action="copy">Copy</span>
                          </div>

                          {/* Edit Option - Only for own posts */}
                          {isOwnPost && post.post_type === 'text' && (
                            <div className="action-menu-reply" onClick={(e) => {
                              e.stopPropagation();
                              handleEditPost(post.id, post.content || '');
                            }}>
                              <span style={{ fontSize: '18px', marginRight: '8px' }}>✏️</span>
                              <span>Edit</span>
                            </div>
                          )}
                        </div>
                      )}
                      
                      {/* Show existing reactions */}
                      {post.reactions && post.reactions.length > 0 && (
                        <div className="reactions-display-inline" onClick={(e) => e.stopPropagation()}>
                          {post.reactions.map((reaction, idx) => (
                            <span
                              key={idx}
                              className={`reaction-badge ${post.userReactions?.includes(reaction.emoji) ? 'active' : ''}`}
                              title={reaction.users && reaction.users.length > 0 ? reaction.users.join(', ') : ''}
                            >
                              <span className="reaction-emoji">{reaction.emoji}</span>
                              <span className="reaction-count">{reaction.count || 0}</span>
                            </span>
                          ))}
                        </div>
                      )}
                      
                      <div className="post-meta" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div>
                          {new Date(post.created_at).toLocaleString('en-US', { 
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                            hour: 'numeric', 
                            minute: '2-digit' 
                          })}
                          {post.updated_at && (
                            <span style={{ marginLeft: '8px', color: '#8e8e93', fontSize: '12px' }}>
                              (edited {new Date(post.updated_at).toLocaleString('en-US', { 
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                                hour: 'numeric', 
                                minute: '2-digit' 
                              })})
                            </span>
                          )}
                        </div>
                        {post.original_content && post.original_content !== post.content && (
                          <div style={{ marginTop: '4px' }}>
                            <details style={{ cursor: 'pointer' }}>
                              <summary style={{ 
                                fontSize: '12px', 
                                color: '#8e8e93',
                                listStyle: 'none',
                                userSelect: 'none'
                              }}>
                                <span style={{ textDecoration: 'underline' }}>Show original message</span>
                              </summary>
                              <div style={{ 
                                marginTop: '8px', 
                                padding: '8px 12px', 
                                backgroundColor: '#f2f2f7', 
                                borderRadius: '8px',
                                fontSize: '13px',
                                color: '#666',
                                fontStyle: 'italic',
                                borderLeft: '3px solid #8e8e93'
                              }}>
                                <div style={{ marginBottom: '4px', fontWeight: '500', color: '#8e8e93' }}>
                                  Original:
                                </div>
                                {post.original_content}
                              </div>
                            </details>
                          </div>
                        )}
                      </div>
                      
                      {/* Reply Button */}
                      <div className="post-actions" onClick={(e) => e.stopPropagation()}>
                        <button
                          className="reply-button"
                          onClick={() => toggleReplies(post.id)}
                        >
                          💬 Reply {post.repliesCount && post.repliesCount > 0 && `(${post.repliesCount})`}
                        </button>
                      </div>

                      {/* Replies Section */}
                      {expandedReplies.has(post.id) && (
                        <div className="replies-section">
                          {replies[post.id] && replies[post.id].length > 0 && (
                            <div className="replies-list">
                              {replies[post.id].map((reply: any) => (
                                <div key={reply.id} className="reply-item">
                                  <div className="reply-header">
                                    {reply.profile_picture ? (
                                      <img
                                        src={`http://localhost:5000${reply.profile_picture}`}
                                        alt={reply.username || 'User'}
                                        className="reply-avatar"
                                        onClick={() => reply.user_id && navigate(`/groups/${id}/user/${reply.user_id}`)}
                                        style={{ cursor: reply.user_id ? 'pointer' : 'default' }}
                                      />
                                    ) : (
                                      <div className="reply-avatar" />
                                    )}
                                    <span className="reply-username">{reply.username}</span>
                                  </div>
                                  <div className="reply-content">{reply.content}</div>
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="reply-input-container">
                            <input
                              type="text"
                              className="reply-input"
                              placeholder="Write a reply..."
                              value={replyContent[post.id] || ''}
                              onChange={(e) => setReplyContent(prev => ({ ...prev, [post.id]: e.target.value }))}
                              onKeyPress={(e) => {
                                if (e.key === 'Enter' && replyContent[post.id]?.trim()) {
                                  handleReply(post.id);
                                }
                              }}
                            />
                            <button
                              className="btn btn-primary"
                              onClick={() => handleReply(post.id)}
                              style={{ padding: '8px 16px', fontSize: '14px' }}
                            >
                              Reply
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Create Post Form at Bottom */}
            <div className="create-post-container">
              {(postPhotos.length > 0 || postType === 'poll' || postType === 'event') && (
                <div className="create-post-form">
                  {postType === 'text' && postPhotos.length > 0 && (
                    <div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                        {postPhotos.map((photo, idx) => (
                          <div key={idx} style={{ position: 'relative', display: 'inline-block' }}>
                            <img
                              src={URL.createObjectURL(photo)}
                              alt={`Preview ${idx + 1}`}
                              style={{ width: '80px', height: '80px', objectFit: 'cover', borderRadius: '8px' }}
                            />
                            <button
                              type="button"
                              onClick={() => setPostPhotos(postPhotos.filter((_, i) => i !== idx))}
                              style={{
                                position: 'absolute',
                                top: '-8px',
                                right: '-8px',
                                background: '#FF3B30',
                                color: 'white',
                                border: 'none',
                                borderRadius: '50%',
                                width: '24px',
                                height: '24px',
                                cursor: 'pointer',
                                fontSize: '14px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {postType === 'poll' && (
                    <form onSubmit={handlePollPost}>
                      <div className="form-group">
                        <textarea
                          value={postContent}
                          onChange={(e) => setPostContent(e.target.value)}
                          placeholder="Optional description"
                          rows={2}
                        />
                      </div>
                      <div className="form-group">
                        <label>Poll Question</label>
                        <input
                          type="text"
                          value={pollQuestion}
                          onChange={(e) => setPollQuestion(e.target.value)}
                          required
                        />
                      </div>
                      {pollOptions.map((opt, idx) => (
                        <div key={idx} className="form-group">
                          <label>Option {idx + 1}</label>
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const newOptions = [...pollOptions];
                              newOptions[idx] = e.target.value;
                              setPollOptions(newOptions);
                            }}
                            required
                          />
                        </div>
                      ))}
                      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setPollOptions([...pollOptions, ''])}
                          style={{ flex: 1 }}
                        >
                          Add Option
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={resetForm}
                          style={{ flex: 1 }}
                        >
                          Cancel
                        </button>
                      </div>
                      <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>Create Poll</button>
                    </form>
                  )}

                  {postType === 'event' && (
                    <form onSubmit={handleCreateEventFromFeed}>
                      <div className="form-group">
                        <label>Event Title *</label>
                        <input
                          type="text"
                          value={eventForm.title}
                          onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                          required
                        />
                      </div>
                      <div className="form-group">
                        <label>Description</label>
                        <textarea
                          value={eventForm.description}
                          onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                          rows={3}
                        />
                      </div>
                      <div className="form-group">
                        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                          <div style={{ flex: 1 }}>
                            <label>Start Date & Time *</label>
                            <input
                              type="datetime-local"
                              value={eventForm.event_date}
                              onChange={(e) => setEventForm({ ...eventForm, event_date: e.target.value })}
                              required
                              style={{ width: '100%' }}
                            />
                          </div>
                          <div style={{ flex: 1 }}>
                            <label>End Date & Time (Optional)</label>
                            <input
                              type="datetime-local"
                              value={eventForm.end_date}
                              onChange={(e) => setEventForm({ ...eventForm, end_date: e.target.value })}
                              min={eventForm.event_date || undefined}
                              style={{ width: '100%' }}
                            />
                            {eventForm.end_date && new Date(eventForm.end_date) < new Date(eventForm.event_date) && (
                              <div style={{ color: '#FF3B30', fontSize: '12px', marginTop: '4px' }}>
                                End date must be after start date
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="form-group">
                        <label>Location</label>
                        <input
                          type="text"
                          value={eventForm.location}
                          onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label>Cover Photo</label>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => setEventCoverImage(e.target.files?.[0] || null)}
                        />
                        {eventCoverImage && (
                          <div style={{ marginTop: '8px', fontSize: '12px', color: '#666' }}>
                            Selected: {eventCoverImage.name}
                          </div>
                        )}
                      </div>
                      {eventError && <div className="error" style={{ marginBottom: '12px' }}>{eventError}</div>}
                      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => {
                            setPostType(null);
                            setEventForm({ title: '', description: '', event_date: '', end_date: '', location: '' });
                            setEventCoverImage(null);
                            setEventError('');
                          }}
                          style={{ flex: 1 }}
                        >
                          Cancel
                        </button>
                      </div>
                      <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>Create Event</button>
                    </form>
                  )}
                </div>
              )}

              <div className="post-input-bar">
                <div className="input-container">
                  <input
                    type="text"
                    className="message-input"
                    placeholder="Message"
                    value={postContent}
                    onChange={(e) => setPostContent(e.target.value)}
                    onKeyPress={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        // Allow sending if there's text OR photos attached
                        if (postPhotos.length > 0) {
                          e.preventDefault();
                          handlePhotoPost(e as any);
                        } else if (postContent.trim()) {
                          e.preventDefault();
                          handleTextPost(e);
                        }
                      }
                    }}
                  />
                  <div style={{ position: 'relative' }}>
                    <button
                      className="plus-button"
                      onClick={() => setShowDropdown(!showDropdown)}
                      type="button"
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                      </svg>
                    </button>
                    
                    {showDropdown && (
                      <div className="dropdown-menu">
                        <div className="dropdown-item">
                          <label style={{ cursor: 'pointer', width: '100%', display: 'block', margin: 0 }}>
                            <span>📝 Add Photo</span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              onChange={(e) => {
                                handleFileSelect(e);
                                setShowDropdown(false);
                              }}
                              style={{ display: 'none' }}
                            />
                          </label>
                        </div>
                        <div className="dropdown-item">
                          <label style={{ cursor: 'pointer', width: '100%', display: 'block', margin: 0 }}>
                            <span>🎥 Add Video</span>
                            <input
                              type="file"
                              accept="video/*"
                              multiple
                              onChange={(e) => {
                                handleFileSelect(e);
                                setShowDropdown(false);
                              }}
                              style={{ display: 'none' }}
                            />
                          </label>
                        </div>
                        <div
                          className="dropdown-item"
                          onClick={() => {
                            setPostType('poll');
                            setShowDropdown(false);
                          }}
                        >
                          <span>📊 Poll</span>
                        </div>
                        <div
                          className="dropdown-item"
                          onClick={() => {
                            setPostType('event');
                            setShowEventForm(false);
                            setShowDropdown(false);
                          }}
                        >
                          <span>📅 Create Event</span>
                        </div>
                      <div className="dropdown-item">
                        <label style={{ cursor: 'pointer', width: '100%', display: 'block', margin: 0 }}>
                          <span>📎 Choose Files</span>
                          <input
                            type="file"
                            accept="image/*,video/*"
                            multiple
                            onChange={handleFileSelect}
                            style={{ display: 'none' }}
                          />
                        </label>
                      </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'calendar' && (
          <div>
            <div className="card">
              {!showEventForm ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setShowEventForm(true)}
                  style={{ width: '100%' }}
                >
                  📅 Create Event
                </button>
              ) : (
                <div>
                  <h3>Create Event</h3>
                  <form onSubmit={handleCreateEvent}>
                {eventError && <div className="error" style={{ marginBottom: '12px' }}>{eventError}</div>}
                <div className="form-group">
                  <label>Event Title *</label>
                  <input type="text" name="title" required />
                </div>
                <div className="form-group">
                  <label>Description</label>
                  <textarea name="description" rows={3} />
                </div>
                <div className="form-group">
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                    <div style={{ flex: 1 }}>
                      <label>Start Date & Time *</label>
                      <input type="datetime-local" name="event_date" required style={{ width: '100%' }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label>End Date & Time (Optional)</label>
                      <input type="datetime-local" name="end_date" style={{ width: '100%' }} />
                    </div>
                  </div>
                </div>
                <div className="form-group">
                  <label>Location</label>
                  <input type="text" name="location" />
                </div>
                <div className="form-group">
                  <label>Cover Photo</label>
                  <input
                    type="file"
                    name="cover_image"
                    accept="image/*"
                    onChange={(e) => setEventCoverImage(e.target.files?.[0] || null)}
                  />
                  {eventCoverImage && (
                    <div style={{ marginTop: '8px', fontSize: '12px', color: '#666' }}>
                      Selected: {eventCoverImage.name}
                    </div>
                  )}
                </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => {
                          setShowEventForm(false);
                          setEventCoverImage(null);
                          setEventError('');
                        }}
                        style={{ flex: 1 }}
                      >
                        Cancel
                      </button>
                      <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>Create Event</button>
                    </div>
                  </form>
                </div>
              )}
            </div>

            <Calendar
              events={events}
              onRSVP={handleRSVP}
              rsvpLoading={rsvpLoading}
              onEdit={handleEditEvent}
              onDelete={handleDeleteEvent}
              onTransfer={(eventId) => setShowTransferModal(eventId)}
              currentUserId={user?.id}
              onAddComment={async (eventId, content) => {
                await handleAddComment(eventId, content);
              }}
              onDeleteComment={async (eventId, commentId) => {
                await handleDeleteComment(eventId, commentId);
              }}
              onFetchComments={fetchEventComments}
              eventComments={eventComments}
              commentContent={commentContent}
              onCommentContentChange={(eventId, content) => {
                setCommentContent(prev => ({ ...prev, [eventId]: content }));
              }}
              expandedComments={expandedComments}
              onToggleComments={toggleComments}
            />
          </div>
        )}

        {activeTab === 'members' && (
          <div>
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '20px', fontWeight: '600', margin: 0 }}>
                  Members ({members.length})
                </h3>
                <button
                  className="btn btn-primary"
                  onClick={() => setShowInviteModal(true)}
                  style={{ padding: '8px 16px', fontSize: '14px' }}
                >
                  ➕ Invite
                </button>
              </div>
              <div className="members-list">
                {members.map((member) => (
                  <div
                    key={member.id}
                    className="member-item"
                    onClick={() => navigate(`/groups/${id}/user/${member.id}`)}
                    style={{ cursor: 'pointer' }}
                  >
                    {member.profile_picture ? (
                      <img
                        src={`http://localhost:5000${member.profile_picture}`}
                        alt={member.username}
                        className="member-avatar"
                      />
                    ) : (
                      <div className="member-avatar" />
                    )}
                    <div className="member-info">
                      <div className="member-name">{member.username}</div>
                      <div className="member-role">{member.role}</div>
                      <div className="member-joined">
                        Joined {new Date(member.joined_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        </div>
      </div>

      {/* Edit Event Modal */}
      {editingEvent && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            backgroundColor: 'white',
            padding: '24px',
            borderRadius: '12px',
            maxWidth: '500px',
            width: '90%',
            maxHeight: '90vh',
            overflowY: 'auto'
          }}>
            <h3 style={{ marginBottom: '20px' }}>Edit Event</h3>
            <form onSubmit={handleUpdateEvent}>
              <div className="form-group">
                <label>Event Title *</label>
                <input
                  type="text"
                  value={editingEvent.title}
                  onChange={(e) => setEditingEvent({ ...editingEvent, title: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  value={editingEvent.description || ''}
                  onChange={(e) => setEditingEvent({ ...editingEvent, description: e.target.value })}
                  rows={3}
                />
              </div>
              <div className="form-group">
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                  <div style={{ flex: 1 }}>
                    <label>Start Date & Time *</label>
                    <input
                      type="datetime-local"
                      value={editingEvent.event_date}
                      onChange={(e) => setEditingEvent({ ...editingEvent, event_date: e.target.value })}
                      required
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label>End Date & Time (Optional)</label>
                    <input
                      type="datetime-local"
                      value={editingEvent.end_date || ''}
                      onChange={(e) => setEditingEvent({ ...editingEvent, end_date: e.target.value })}
                      min={editingEvent.event_date || undefined}
                      style={{ width: '100%' }}
                    />
                    {editingEvent.end_date && new Date(editingEvent.end_date) < new Date(editingEvent.event_date) && (
                      <div style={{ color: '#FF3B30', fontSize: '12px', marginTop: '4px' }}>
                        End date must be after start date
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="form-group">
                <label>Location</label>
                <input
                  type="text"
                  value={editingEvent.location || ''}
                  onChange={(e) => setEditingEvent({ ...editingEvent, location: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Cover Photo</label>
                {editingEvent.cover_image && !eventCoverImage && (
                  <div style={{ marginBottom: '8px' }}>
                    <img
                      src={`http://localhost:5000${editingEvent.cover_image}`}
                      alt="Current cover"
                      style={{ width: '100%', maxHeight: '150px', objectFit: 'cover', borderRadius: '8px' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const formData = new FormData();
                        formData.append('remove_cover_image', 'true');
                        // This will be handled in handleUpdateEvent
                        setEditingEvent({ ...editingEvent, cover_image: undefined });
                      }}
                      className="btn btn-danger"
                      style={{ marginTop: '8px', fontSize: '12px', padding: '4px 8px' }}
                    >
                      Remove Cover Photo
                    </button>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setEventCoverImage(e.target.files?.[0] || null)}
                />
                {eventCoverImage && (
                  <div style={{ marginTop: '8px', fontSize: '12px', color: '#666' }}>
                    New: {eventCoverImage.name}
                  </div>
                )}
              </div>
              {eventError && <div className="error" style={{ marginBottom: '12px' }}>{eventError}</div>}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => { setEditingEvent(null); setEventCoverImage(null); setEventError(''); }} style={{ flex: 1 }}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                  Update Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Ownership Modal */}
      {showTransferModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            backgroundColor: 'white',
            padding: '24px',
            borderRadius: '12px',
            maxWidth: '400px',
            width: '90%'
          }}>
            <h3 style={{ marginBottom: '20px' }}>Transfer Event Ownership</h3>
            <div className="form-group">
              <label>Select New Owner</label>
              <select
                value={transferUserId}
                onChange={(e) => setTransferUserId(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #ddd' }}
              >
                <option value="">Select a member...</option>
                {members.filter(m => m.id !== user?.id).map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.username}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', gap: '8px', marginTop: '20px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => { setShowTransferModal(null); setTransferUserId(''); }}
                style={{ flex: 1 }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleTransferOwnership(showTransferModal)}
                style={{ flex: 1 }}
                disabled={!transferUserId}
              >
                Transfer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invite Modal */}
      {showInviteModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            backgroundColor: 'white',
            padding: '24px',
            borderRadius: '12px',
            maxWidth: '500px',
            width: '90%',
            maxHeight: '90vh',
            overflowY: 'auto'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ margin: 0 }}>Invite to Group</h3>
              <button
                onClick={() => {
                  setShowInviteModal(false);
                  setInviteLink('');
                  setSearchQuery('');
                  setSearchResults([]);
                }}
                style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}
              >
                ×
              </button>
            </div>

            {/* Invite Link Section */}
            <div style={{ marginBottom: '24px' }}>
              <h4 style={{ marginBottom: '12px', fontSize: '16px' }}>Invite Link</h4>
              {!inviteLink ? (
                <button
                  className="btn btn-primary"
                  onClick={generateInviteLink}
                  style={{ width: '100%' }}
                >
                  Generate Invite Link
                </button>
              ) : (
                <div>
                  <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                    <input
                      type="text"
                      value={inviteLink}
                      readOnly
                      style={{
                        flex: 1,
                        padding: '8px 12px',
                        border: '1px solid #ddd',
                        borderRadius: '8px',
                        fontSize: '14px'
                      }}
                    />
                    <button
                      className="btn btn-secondary"
                      onClick={copyInviteLink}
                      style={{ padding: '8px 16px' }}
                    >
                      Copy
                    </button>
                  </div>
                  <p style={{ fontSize: '12px', color: '#666', margin: 0 }}>
                    Share this link with anyone to invite them to the group
                  </p>
                </div>
              )}
            </div>

            {/* Search Users Section */}
            <div>
              <h4 style={{ marginBottom: '12px', fontSize: '16px' }}>Search & Invite Users</h4>
              <input
                type="text"
                placeholder="Search by username or email..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  searchUsers(e.target.value);
                }}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid #ddd',
                  borderRadius: '8px',
                  fontSize: '14px',
                  marginBottom: '12px'
                }}
              />
              {searchLoading && <p style={{ fontSize: '14px', color: '#666' }}>Searching...</p>}
              {searchResults.length > 0 && (
                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  {searchResults.map((user) => {
                    const isMember = members.some(m => m.id === user.id);
                    return (
                      <div
                        key={user.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          padding: '12px',
                          border: '1px solid #e0e0e0',
                          borderRadius: '8px',
                          marginBottom: '8px'
                        }}
                      >
                        {user.profile_picture ? (
                          <img
                            src={`http://localhost:5000${user.profile_picture}`}
                            alt={user.username}
                            style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover' }}
                          />
                        ) : (
                          <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#ddd' }} />
                        )}
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: '500', fontSize: '14px' }}>{user.username}</div>
                          <div style={{ fontSize: '12px', color: '#666' }}>{user.email}</div>
                        </div>
                        {isMember ? (
                          <span style={{ fontSize: '12px', color: '#666' }}>Member</span>
                        ) : (
                          <button
                            className="btn btn-primary"
                            onClick={() => inviteUser(user.id)}
                            style={{ padding: '6px 12px', fontSize: '12px' }}
                          >
                            Invite
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {searchQuery.length >= 2 && !searchLoading && searchResults.length === 0 && (
                <p style={{ fontSize: '14px', color: '#666', textAlign: 'center', padding: '20px' }}>
                  No users found
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GroupDetail;

