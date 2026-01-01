import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import Calendar from '../components/Calendar';
import SidebarMenu from '../components/SidebarMenu';
import { Event, Post } from '../types';
import '../App.css';

const UserProfileFeed: React.FC = () => {
  const { groupId, userId } = useParams<{ groupId: string; userId: string }>();
  const [user, setUser] = useState<any>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [activeTab, setActiveTab] = useState<'feed' | 'calendar'>('feed');
  const [loading, setLoading] = useState(true);
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());
  const [replyContent, setReplyContent] = useState<{ [postId: string]: string }>({});
  const [replies, setReplies] = useState<{ [postId: string]: any[] }>({});
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [showMoreEmojis, setShowMoreEmojis] = useState(false);
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchUserFeed();
  }, [groupId, userId]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (selectedPostId && !target.closest('.post-bubble') && !target.closest('.post-action-menu')) {
        setSelectedPostId(null);
        setShowMoreEmojis(false);
      }
    };

    if (selectedPostId) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [selectedPostId]);

  const fetchUserFeed = async () => {
    try {
      const response = await axios.get(`/api/feed/group/${groupId}/user/${userId}`);
      setUser(response.data.user);
      setPosts(response.data.posts);
      setEvents(response.data.events);
    } catch (error) {
      console.error('Error fetching user feed:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleVote = async (pollId: string, optionId: string) => {
    try {
      await axios.post(`/api/feed/poll/${pollId}/vote`, { option_id: optionId });
      fetchUserFeed();
    } catch (error) {
      console.error('Error voting:', error);
    }
  };

  const handleRSVP = async (eventId: string, status: string) => {
    try {
      await axios.post(`/api/calendar/event/${eventId}/rsvp`, { status });
      fetchUserFeed();
    } catch (error) {
      console.error('Error RSVPing:', error);
    }
  };

  const handleReaction = async (postId: string, emoji: string) => {
    try {
      await axios.post(`/api/reactions/post/${postId}/react`, { emoji });
      fetchUserFeed();
      setSelectedPostId(null);
      setShowMoreEmojis(false);
    } catch (error) {
      console.error('Error reacting:', error);
    }
  };

  const fetchReplies = async (postId: string) => {
    try {
      const response = await axios.get(`/api/replies/post/${postId}/replies`);
      setReplies(prev => ({ ...prev, [postId]: response.data || [] }));
    } catch (error) {
      console.error('Error fetching replies:', error);
      setReplies(prev => ({ ...prev, [postId]: [] }));
    }
  };

  const handleReply = async (postId: string) => {
    const content = replyContent[postId];
    if (!content || !content.trim()) return;

    try {
      await axios.post(`/api/replies/post/${postId}/reply`, { content });
      setReplyContent(prev => {
        const newState = { ...prev };
        delete newState[postId];
        return newState;
      });
      fetchReplies(postId);
      fetchUserFeed();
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
      if (!replies[postId]) {
        fetchReplies(postId);
      }
    }
    setExpandedReplies(newExpanded);
  };

  if (loading) {
    return <div>Loading...</div>;
  }

  if (!user) {
    return <div>User not found</div>;
  }

  return (
    <div className="App">
      <SidebarMenu />
      <div className="container">
        <div style={{ padding: '20px' }}>
          <button 
            className="btn btn-secondary" 
            onClick={() => navigate(`/groups/${groupId}`)}
            style={{ marginBottom: '20px' }}
          >
            ← Back to Group
          </button>

          <div className="card" style={{ marginBottom: '20px', textAlign: 'center' }}>
            {user.profile_picture ? (
              <img
                src={`http://localhost:5000${user.profile_picture}`}
                alt={user.username}
                style={{ width: '120px', height: '120px', borderRadius: '60px', objectFit: 'cover', marginBottom: '16px' }}
              />
            ) : (
              <div style={{ width: '120px', height: '120px', borderRadius: '60px', backgroundColor: '#e5e5ea', margin: '0 auto 16px' }} />
            )}
            <h1 style={{ fontSize: '28px', fontWeight: '600', marginBottom: '8px' }}>{user.username}</h1>
            {user.bio && <p style={{ color: '#8e8e93', fontSize: '16px' }}>{user.bio}</p>}
          </div>

          <div className="tab-buttons">
            <button
              className={`tab-button ${activeTab === 'feed' ? 'active' : ''}`}
              onClick={() => setActiveTab('feed')}
            >
              Posts ({posts.length})
            </button>
            <button
              className={`tab-button ${activeTab === 'calendar' ? 'active' : ''}`}
              onClick={() => setActiveTab('calendar')}
            >
              Events ({events.length})
            </button>
          </div>

          {activeTab === 'feed' && (
            <div>
              {posts.length === 0 ? (
                <div className="card" style={{ textAlign: 'center', padding: '40px' }}>
                  <p style={{ color: '#8e8e93', fontSize: '16px' }}>No posts yet</p>
                </div>
              ) : (
                <div className="feed">
                  {posts.map((post) => {
                    const isOwnPost = post.user_id === currentUser?.id;
                    return (
                      <div key={post.id} className="post">
                        <div className="post-header">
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
                            onClick={() => {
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
                            {post.content && <div className="post-content">{post.content}</div>}
                            
                            {post.attachments && post.attachments.length > 0 && (
                              <div className="post-images" onClick={(e) => e.stopPropagation()}>
                                {post.attachments.map((att: any) => (
                                  <img
                                    key={att.id}
                                    src={`http://localhost:5000${att.file_path}`}
                                    alt="Post"
                                    className="post-image"
                                  />
                                ))}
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
                          </div>
                          
                          {/* Post Action Menu */}
                          {selectedPostId === post.id && (
                            <div className="post-action-menu" onClick={(e) => e.stopPropagation()}>
                              <div className="action-menu-header">React or Reply</div>
                              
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
                              
                              <div className="action-menu-reply" onClick={(e) => {
                                e.stopPropagation();
                                setSelectedPostId(null);
                                toggleReplies(post.id);
                              }}>
                                <span style={{ fontSize: '18px', marginRight: '8px' }}>💬</span>
                                <span>Reply</span>
                              </div>
                            </div>
                          )}
                          
                          {/* Show existing reactions */}
                          {post.reactions && post.reactions.length > 0 && (
                            <div className="reactions-display-inline">
                              {post.reactions.map((reaction, idx) => (
                                <span
                                  key={idx}
                                  className={`reaction-badge ${post.userReactions?.includes(reaction.emoji) ? 'active' : ''}`}
                                  title={reaction.users && reaction.users.length > 0 ? reaction.users.join(', ') : ''}
                                >
                                  <span className="reaction-emoji">{reaction.emoji}</span>
                                  <span className="reaction-count">{reaction.count}</span>
                                </span>
                              ))}
                            </div>
                          )}
                          
                          <div className="post-meta">
                            {new Date(post.created_at).toLocaleTimeString('en-US', { 
                              hour: 'numeric', 
                              minute: '2-digit' 
                            })}
                          </div>
                          
                          {/* Replies Section */}
                          {expandedReplies.has(post.id) && (
                            <div className="replies-section">
                              {replies[post.id]?.map((reply) => (
                                <div key={reply.id} className="reply-item">
                                  {reply.profile_picture ? (
                                    <img src={`http://localhost:5000${reply.profile_picture}`} alt={reply.username} className="reply-avatar" />
                                  ) : (
                                    <div className="reply-avatar" />
                                  )}
                                  <div className="reply-content-wrapper">
                                    <div className="reply-username">{reply.username}</div>
                                    <div className="reply-content">{reply.content}</div>
                                  </div>
                                </div>
                              ))}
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
              )}
            </div>
          )}

          {activeTab === 'calendar' && (
            <div>
              {events.length === 0 ? (
                <div className="card" style={{ textAlign: 'center', padding: '40px' }}>
                  <p style={{ color: '#8e8e93', fontSize: '16px' }}>No events created yet</p>
                </div>
              ) : (
                <Calendar events={events} onRSVP={handleRSVP} />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default UserProfileFeed;

