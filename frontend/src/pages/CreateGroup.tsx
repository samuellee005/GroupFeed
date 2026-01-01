import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import SidebarMenu from '../components/SidebarMenu';
import '../App.css';

const CreateGroup: React.FC = () => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [error, setError] = useState('');
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const formData = new FormData();
    formData.append('name', name);
    formData.append('description', description);
    if (coverImage) {
      formData.append('cover_image', coverImage);
    }

    try {
      const response = await axios.post('/api/groups', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      navigate(`/groups/${response.data.id}`);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create group');
    }
  };

  return (
    <div className="App">
      <SidebarMenu />
      <div className="container">
        <div style={{ padding: '20px' }}>
          <h1 style={{ marginBottom: '20px', fontSize: '28px', fontWeight: '600' }}>Create New Group</h1>
        
        <div className="card">
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Group Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this group about?"
              />
            </div>
            <div className="form-group">
              <label>Cover Image</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setCoverImage(e.target.files?.[0] || null)}
              />
            </div>
            {error && <div className="error">{error}</div>}
            <button type="submit" className="btn btn-primary">
              Create Group
            </button>
          </form>
        </div>
        </div>
      </div>
    </div>
  );
};

export default CreateGroup;

