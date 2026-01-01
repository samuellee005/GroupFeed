import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import SidebarMenu from '../components/SidebarMenu';
import '../App.css';

interface Group {
  id: string;
  name: string;
  description?: string;
  cover_image?: string;
  member_count: number;
}

const Dashboard: React.FC = () => {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchGroups();
  }, []);

  const fetchGroups = async () => {
    try {
      const response = await axios.get('/api/groups');
      setGroups(response.data);
    } catch (error) {
      console.error('Error fetching groups:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="App">
      <SidebarMenu />
      <div className="container">
        <div style={{ padding: '20px' }}>
          <h1 style={{ marginBottom: '20px', fontSize: '28px', fontWeight: '600' }}>My Groups</h1>
        
        {loading ? (
          <div>Loading...</div>
        ) : groups.length === 0 ? (
          <div className="card">
            <p>You're not a member of any groups yet.</p>
            <button className="btn btn-primary" onClick={() => navigate('/groups/create')} style={{ marginTop: '15px' }}>
              Create Your First Group
            </button>
          </div>
        ) : (
          <div>
            {groups.map((group) => (
              <div
                key={group.id}
                className="group-card"
                onClick={() => navigate(`/groups/${group.id}`)}
              >
                {group.cover_image && (
                  <img src={`http://localhost:5000${group.cover_image}`} alt={group.name} className="group-cover" />
                )}
                <div className="group-name">{group.name}</div>
                {group.description && <div className="group-description">{group.description}</div>}
                <div style={{ color: '#8e8e93', fontSize: '14px' }}>{group.member_count} members</div>
              </div>
            ))}
          </div>
        )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;

