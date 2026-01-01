import React, { useState } from 'react';
import '../App.css';
import { Event } from '../types';

interface CalendarProps {
  events: Event[];
  onRSVP: (eventId: string, status: string) => void;
  rsvpLoading?: { [eventId: string]: boolean };
  onEdit?: (event: Event) => void;
  onDelete?: (eventId: string) => void;
  onTransfer?: (eventId: string) => void;
  currentUserId?: string;
  onAddComment?: (eventId: string, content: string) => Promise<void>;
  onDeleteComment?: (eventId: string, commentId: string) => Promise<void>;
  onFetchComments?: (eventId: string) => Promise<any[]>;
  eventComments?: { [eventId: string]: any[] };
  commentContent?: { [eventId: string]: string };
  onCommentContentChange?: (eventId: string, content: string) => void;
  expandedComments?: Set<string>;
  onToggleComments?: (eventId: string) => void;
}

const Calendar: React.FC<CalendarProps> = ({ 
  events, 
  onRSVP, 
  rsvpLoading = {}, 
  onEdit, 
  onDelete, 
  onTransfer, 
  currentUserId,
  onAddComment,
  onDeleteComment,
  onFetchComments,
  eventComments = {},
  commentContent = {},
  onCommentContentChange,
  expandedComments = new Set(),
  onToggleComments
}) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);
  const [hoveredEvents, setHoveredEvents] = useState<Event[]>([]);
  const [eventsTab, setEventsTab] = useState<'upcoming' | 'past'>('upcoming');

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  // Get first day of month and number of days
  const firstDayOfMonth = new Date(year, month, 1);
  const lastDayOfMonth = new Date(year, month + 1, 0);
  const daysInMonth = lastDayOfMonth.getDate();
  const startingDayOfWeek = firstDayOfMonth.getDay();

  // Get events for a specific date (including multi-day events)
  const getEventsForDate = (date: Date): Event[] => {
    const dateStr = date.toISOString().split('T')[0];
    return events.filter(event => {
      const eventStartDate = new Date(event.event_date);
      const eventStartDateStr = eventStartDate.toISOString().split('T')[0];
      
      // If event has an end_date, check if date falls within the range
      if (event.end_date) {
        const eventEndDate = new Date(event.end_date);
        const eventEndDateStr = eventEndDate.toISOString().split('T')[0];
        return dateStr >= eventStartDateStr && dateStr <= eventEndDateStr;
      }
      
      // Otherwise, check if date matches the event date
      return eventStartDateStr === dateStr;
    });
  };

  // Format date as YYYY-MM-DD for comparison
  const formatDateKey = (date: Date): string => {
    return date.toISOString().split('T')[0];
  };

  const handleDateHover = (date: Date) => {
    const eventsForDate = getEventsForDate(date);
    if (eventsForDate.length > 0) {
      setHoveredDate(formatDateKey(date));
      setHoveredEvents(eventsForDate);
    }
  };

  const handleDateLeave = () => {
    setHoveredDate(null);
    setHoveredEvents([]);
  };

  const navigateMonth = (direction: 'prev' | 'next') => {
    setCurrentDate(new Date(year, month + (direction === 'next' ? 1 : -1), 1));
  };

  // Get events in the current month (including multi-day events that span into the month)
  const getEventsInMonth = (): Event[] => {
    const startOfMonth = new Date(year, month, 1);
    const endOfMonth = new Date(year, month + 1, 0, 23, 59, 59);
    
    return events.filter(event => {
      const eventStartDate = new Date(event.event_date);
      const eventEndDate = event.end_date ? new Date(event.end_date) : eventStartDate;
      
      // Event is in month if it starts, ends, or spans through the month
      return (eventStartDate <= endOfMonth && eventEndDate >= startOfMonth);
    });
  };

  // Calculate event statistics for the current month
  const monthEvents = getEventsInMonth();
  const totalEventsInMonth = monthEvents.length;
  const userAttendingCount = monthEvents.filter(event => event.user_status === 'going').length;

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Create calendar grid
  const calendarDays: (Date | null)[] = [];
  
  // Add empty cells for days before the first day of the month
  for (let i = 0; i < startingDayOfWeek; i++) {
    calendarDays.push(null);
  }
  
  // Add all days of the month
  for (let day = 1; day <= daysInMonth; day++) {
    calendarDays.push(new Date(year, month, day));
  }

  return (
    <div className="calendar-view">
      <div className="calendar-header">
        <button className="btn btn-secondary" onClick={() => navigateMonth('prev')}>
          ← Prev
        </button>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '0 20px' }}>
          <h2 style={{ margin: '0 0 4px 0' }}>
            {monthNames[month]} {year}
          </h2>
          <div style={{ fontSize: '14px', color: '#666', fontWeight: 'normal' }}>
            {totalEventsInMonth} {totalEventsInMonth === 1 ? 'event' : 'events'}
            {userAttendingCount > 0 && (
              <span style={{ marginLeft: '8px', color: '#007AFF' }}>
                • {userAttendingCount} {userAttendingCount === 1 ? 'you\'re attending' : 'you\'re attending'}
              </span>
            )}
          </div>
        </div>
        <button className="btn btn-secondary" onClick={() => navigateMonth('next')}>
          Next →
        </button>
      </div>

      <div className="calendar-grid">
        {/* Day names header */}
        {dayNames.map(day => (
          <div key={day} className="calendar-day-header">
            {day}
          </div>
        ))}

        {/* Calendar days */}
        {calendarDays.map((date, index) => {
          if (!date) {
            return <div key={`empty-${index}`} className="calendar-day empty" />;
          }

          const dateKey = formatDateKey(date);
          const eventsForDate = getEventsForDate(date);
          const isToday = dateKey === new Date().toISOString().split('T')[0];
          const isHovered = hoveredDate === dateKey;

          return (
            <div
              key={dateKey}
              className={`calendar-day ${isToday ? 'today' : ''} ${eventsForDate.length > 0 ? 'has-events' : ''} ${isHovered ? 'hovered' : ''}`}
              onMouseEnter={() => handleDateHover(date)}
              onMouseLeave={handleDateLeave}
            >
              <div className="calendar-day-number">{date.getDate()}</div>
              {eventsForDate.length > 0 && (
                <div className="calendar-event-indicator">
                  {eventsForDate.length} {eventsForDate.length === 1 ? 'event' : 'events'}
                </div>
              )}
              
              {/* Hover tooltip */}
              {isHovered && hoveredEvents.length > 0 && (
                <div className="calendar-tooltip">
                  <div className="tooltip-header">
                    {date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
                  </div>
                  {hoveredEvents.map(event => (
                    <div key={event.id} className="tooltip-event">
                      <div className="tooltip-event-title">{event.title}</div>
                      {event.location && (
                        <div className="tooltip-event-location">📍 {event.location}</div>
                      )}
                      <div className="tooltip-event-time">
                        {event.end_date 
                          ? `${new Date(event.event_date).toLocaleString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              hour: 'numeric',
                              minute: '2-digit'
                            })} - ${new Date(event.end_date).toLocaleString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              hour: 'numeric',
                              minute: '2-digit'
                            })}`
                          : new Date(event.event_date).toLocaleTimeString('en-US', {
                              hour: 'numeric',
                              minute: '2-digit'
                            })}
                      </div>
                      {event.attendee_count && event.attendee_count > 0 && (
                        <div className="tooltip-event-attendees">
                          {event.attendee_count} {event.attendee_count === 1 ? 'person' : 'people'} going
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Event list below calendar */}
      <div className="calendar-events-list" style={{ marginTop: '30px' }}>
        {/* Tabs */}
        <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', borderBottom: '2px solid #e0e0e0' }}>
          <button
            onClick={() => setEventsTab('upcoming')}
            style={{
              padding: '10px 20px',
              border: 'none',
              background: 'none',
              borderBottom: eventsTab === 'upcoming' ? '3px solid #007AFF' : '3px solid transparent',
              color: eventsTab === 'upcoming' ? '#007AFF' : '#666',
              fontWeight: eventsTab === 'upcoming' ? '600' : '400',
              cursor: 'pointer',
              fontSize: '16px',
              transition: 'all 0.2s'
            }}
          >
            Upcoming Events
          </button>
          <button
            onClick={() => setEventsTab('past')}
            style={{
              padding: '10px 20px',
              border: 'none',
              background: 'none',
              borderBottom: eventsTab === 'past' ? '3px solid #007AFF' : '3px solid transparent',
              color: eventsTab === 'past' ? '#007AFF' : '#666',
              fontWeight: eventsTab === 'past' ? '600' : '400',
              cursor: 'pointer',
              fontSize: '16px',
              transition: 'all 0.2s'
            }}
          >
            Past Events
          </button>
        </div>

        {/* Upcoming Events Tab */}
        {eventsTab === 'upcoming' && (() => {
          const now = new Date();
          const upcomingEvents = events.filter(event => {
            const eventEndDate = event.end_date ? new Date(event.end_date) : new Date(event.event_date);
            return eventEndDate >= now;
          });
          
          if (upcomingEvents.length === 0) {
            return <div className="card">No upcoming events</div>;
          }
          
          return upcomingEvents.map((event) => (
            <div key={event.id} className="event-card">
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
                {event.is_owner && onEdit && onDelete && onTransfer && (
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      className="btn btn-secondary"
                      onClick={() => onEdit(event)}
                      style={{ fontSize: '12px', padding: '4px 8px' }}
                      title="Edit Event"
                    >
                      ✏️
                    </button>
                    <button
                      className="btn btn-secondary"
                      onClick={() => onTransfer(event.id)}
                      style={{ fontSize: '12px', padding: '4px 8px' }}
                      title="Transfer Ownership"
                    >
                      🔄
                    </button>
                    <button
                      className="btn btn-danger"
                      onClick={() => onDelete(event.id)}
                      style={{ fontSize: '12px', padding: '4px 8px' }}
                      title="Delete Event"
                    >
                      🗑️
                    </button>
                  </div>
                )}
              </div>
              {event.description && <div style={{ marginBottom: '10px' }}>{event.description}</div>}
              {event.location && <div style={{ marginBottom: '10px', color: '#666' }}>📍 {event.location}</div>}
              
              <div style={{ marginTop: '15px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  className={`btn ${event.user_status === 'going' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!rsvpLoading[event.id]) {
                      onRSVP(event.id, 'going');
                    }
                  }}
                  disabled={rsvpLoading[event.id]}
                  style={{ 
                    fontSize: '14px', 
                    padding: '6px 12px', 
                    cursor: rsvpLoading[event.id] ? 'wait' : 'pointer',
                    opacity: rsvpLoading[event.id] ? 0.6 : 1
                  }}
                >
                  ✅ Going
                </button>
                <button
                  className={`btn ${event.user_status === 'maybe' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!rsvpLoading[event.id]) {
                      onRSVP(event.id, 'maybe');
                    }
                  }}
                  disabled={rsvpLoading[event.id]}
                  style={{ 
                    fontSize: '14px', 
                    padding: '6px 12px', 
                    cursor: rsvpLoading[event.id] ? 'wait' : 'pointer',
                    opacity: rsvpLoading[event.id] ? 0.6 : 1
                  }}
                >
                  ? Maybe
                </button>
                <button
                  className={`btn ${event.user_status === 'cant_go' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!rsvpLoading[event.id]) {
                      onRSVP(event.id, 'cant_go');
                    }
                  }}
                  disabled={rsvpLoading[event.id]}
                  style={{ 
                    fontSize: '14px', 
                    padding: '6px 12px', 
                    cursor: rsvpLoading[event.id] ? 'wait' : 'pointer',
                    opacity: rsvpLoading[event.id] ? 0.6 : 1
                  }}
                >
                  ❌ Can't Go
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
              {onAddComment && onToggleComments && (
                <div style={{ marginTop: '20px', borderTop: '1px solid #e0e0e0', paddingTop: '15px' }}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onToggleComments) {
                        onToggleComments(event.id);
                      }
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
                          onChange={(e) => {
                            if (onCommentContentChange) {
                              onCommentContentChange(event.id, e.target.value);
                            }
                          }}
                          onKeyPress={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey && onAddComment) {
                              e.preventDefault();
                              const content = commentContent[event.id]?.trim();
                              if (content) {
                                onAddComment(event.id, content);
                              }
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
                            if (onAddComment) {
                              const content = commentContent[event.id]?.trim();
                              if (content) {
                                onAddComment(event.id, content);
                              }
                            }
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
                                    style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover' }}
                                  />
                                ) : (
                                  <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#ddd' }} />
                                )}
                                <span style={{ fontWeight: '500', fontSize: '13px' }}>{comment.username}</span>
                                {(comment.user_id === currentUserId || event.is_owner) && onDeleteComment && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDeleteComment(event.id, comment.id);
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
              )}
            </div>
          ));
        })()}

        {/* Past Events Tab */}
        {eventsTab === 'past' && (() => {
          const now = new Date();
          const pastEvents = events.filter(event => {
            const eventEndDate = event.end_date ? new Date(event.end_date) : new Date(event.event_date);
            return eventEndDate < now;
          }).sort((a, b) => {
            const aEndDate = a.end_date ? new Date(a.end_date) : new Date(a.event_date);
            const bEndDate = b.end_date ? new Date(b.end_date) : new Date(b.event_date);
            return bEndDate.getTime() - aEndDate.getTime();
          });
          
          if (pastEvents.length === 0) {
            return <div className="card">No past events</div>;
          }
          
          return pastEvents.map((event) => (
            <div key={event.id} className="event-card" style={{ opacity: 0.7 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                <div style={{ flex: 1 }}>
                  <div className="event-date">
                    {event.end_date 
                      ? `${new Date(event.event_date).toLocaleString()} - ${new Date(event.end_date).toLocaleString()}`
                      : new Date(event.event_date).toLocaleString()}
                  </div>
                  <div className="event-title">{event.title}</div>
                </div>
                {event.is_owner && onEdit && onDelete && onTransfer && (
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      className="btn btn-secondary"
                      onClick={() => onEdit(event)}
                      style={{ fontSize: '12px', padding: '4px 8px' }}
                      title="Edit Event"
                    >
                      ✏️
                    </button>
                    <button
                      className="btn btn-secondary"
                      onClick={() => onTransfer(event.id)}
                      style={{ fontSize: '12px', padding: '4px 8px' }}
                      title="Transfer Ownership"
                    >
                      🔄
                    </button>
                    <button
                      className="btn btn-danger"
                      onClick={() => onDelete(event.id)}
                      style={{ fontSize: '12px', padding: '4px 8px' }}
                      title="Delete Event"
                    >
                      🗑️
                    </button>
                  </div>
                )}
              </div>
              {event.description && <div style={{ marginBottom: '10px' }}>{event.description}</div>}
              {event.location && <div style={{ marginBottom: '10px', color: '#666' }}>📍 {event.location}</div>}
              
              {/* Show RSVP status for past events (read-only) */}
              <div style={{ marginTop: '15px', fontSize: '14px', color: '#666' }}>
                {event.user_status === 'going' && (
                  <span style={{ color: '#007AFF', fontWeight: '500' }}>✅ You attended this event</span>
                )}
                {event.user_status === 'maybe' && (
                  <span style={{ color: '#666' }}>? You were maybe attending</span>
                )}
                {event.user_status === 'cant_go' && (
                  <span style={{ color: '#666' }}>❌ You couldn't attend</span>
                )}
                {!event.user_status && (
                  <span style={{ color: '#999' }}>You didn't RSVP</span>
                )}
              </div>

              {((event.going && event.going.length > 0) || (event.maybe && event.maybe.length > 0) || (event.cant_go && event.cant_go.length > 0)) && (
                <div className="event-attendees" style={{ marginTop: '15px', fontSize: '13px', color: '#8e8e93' }}>
                  {event.going && event.going.length > 0 && (
                    <div style={{ marginBottom: '10px' }}>
                      <div style={{ marginBottom: '5px', fontWeight: '500' }}>✅ Attended:</div>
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
                      <div style={{ marginBottom: '5px', fontWeight: '500' }}>❌ Couldn't Go:</div>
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

              {/* Comments Section for Past Events */}
              {onAddComment && onToggleComments && (
                <div style={{ marginTop: '20px', borderTop: '1px solid #e0e0e0', paddingTop: '15px' }}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onToggleComments) {
                        onToggleComments(event.id);
                      }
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
                          onChange={(e) => {
                            if (onCommentContentChange) {
                              onCommentContentChange(event.id, e.target.value);
                            }
                          }}
                          onKeyPress={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey && onAddComment) {
                              e.preventDefault();
                              const content = commentContent[event.id]?.trim();
                              if (content) {
                                onAddComment(event.id, content);
                              }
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
                            if (onAddComment) {
                              const content = commentContent[event.id]?.trim();
                              if (content) {
                                onAddComment(event.id, content);
                              }
                            }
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
                                    style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover' }}
                                  />
                                ) : (
                                  <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#ddd' }} />
                                )}
                                <span style={{ fontWeight: '500', fontSize: '13px' }}>{comment.username}</span>
                                {(comment.user_id === currentUserId || event.is_owner) && onDeleteComment && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDeleteComment(event.id, comment.id);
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
              )}
            </div>
          ));
        })()}
      </div>
    </div>
  );
};

export default Calendar;

