import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import SidebarMenu from '../components/SidebarMenu';
import '../App.css';

const EditGroup: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [existingCoverImage, setExistingCoverImage] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [members, setMembers] = useState<any[]>([]);
  const [transferUserId, setTransferUserId] = useState('');
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferLoading, setTransferLoading] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchGroup();
    fetchMembers();
  }, [id]);

  const fetchGroup = async () => {
    try {
      const response = await axios.get(`/api/groups/${id}`);
      const group = response.data;
      if (!group.isAdmin) {
        navigate(`/groups/${id}`);
        return;
      }
      setName(group.name || '');
      setDescription(group.description || '');
      setExistingCoverImage(group.cover_image || null);
    } catch (err: any) {
      console.error('Error fetching group:', err);
      setError(err.response?.data?.error || 'Failed to fetch group');
    }
  };

  const fetchMembers = async () => {
    try {
      const response = await axios.get(`/api/groups/${id}/members`);
      setMembers(response.data);
    } catch (err: any) {
      console.error('Error fetching members:', err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const formData = new FormData();
    formData.append('name', name);
    formData.append('description', description);
    if (coverImage) {
      formData.append('cover_image', coverImage);
    }

    try {
      await axios.put(`/api/groups/${id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setSuccess('Group updated successfully!');
      setTimeout(() => {
        navigate(`/groups/${id}`);
      }, 1500);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update group');
    }
  };

  const handleTransferOwnership = async () => {
    if (!transferUserId) {
      setError('Please select a member to transfer ownership to');
      return;
    }

    setTransferLoading(true);
    setError('');

    try {
      await axios.post(`/api/groups/${id}/transfer-ownership`, {
        newAdminId: transferUserId
      });
      setSuccess('Ownership transferred successfully!');
      setTimeout(() => {
        navigate(`/groups/${id}`);
      }, 1500);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to transfer ownership');
      setTransferLoading(false);
    }
  };

  return (
    <div className="App">
      <SidebarMenu />
      <div className="container">
        <div style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h1 style={{ fontSize: '28px', fontWeight: '600' }}>Edit Group</h1>
            <button
              className="btn btn-secondary"
              onClick={() => navigate(`/groups/${id}`)}
              style={{ padding: '8px 16px' }}
            >
              Cancel
            </button>
          </div>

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
                {existingCoverImage && !coverImage && (
                  <div style={{ marginBottom: '10px' }}>
                    <img
                      src={`http://localhost:5000${existingCoverImage}`}
                      alt="Current cover"
                      style={{ width: '200px', height: '200px', objectFit: 'cover', borderRadius: '8px' }}
                    />
                  </div>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setCoverImage(e.target.files?.[0] || null)}
                />
                {coverImage && (
                  <p style={{ marginTop: '8px', color: '#666', fontSize: '14px' }}>
                    New image selected: {coverImage.name}
                  </p>
                )}
              </div>
              {error && <div className="error">{error}</div>}
              {success && <div style={{ color: '#28a745', marginBottom: '15px' }}>{success}</div>}
              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="submit" className="btn btn-primary">
                  Save Changes
                </button>
              </div>
            </form>
          </div>

          <div className="card" style={{ marginTop: '20px' }}>
            <h2 style={{ marginBottom: '15px', fontSize: '20px', fontWeight: '600' }}>Transfer Ownership</h2>
            <p style={{ color: '#666', marginBottom: '15px', fontSize: '14px' }}>
              Transfer admin rights to another member. You will become a regular member after transferring ownership.
            </p>
            <button
              className="btn btn-warning"
              onClick={() => setShowTransferModal(true)}
              style={{ padding: '8px 16px' }}
            >
              Transfer Ownership
            </button>
          </div>
        </div>
      </div>

      {showTransferModal && (
        <div className="modal-overlay" onClick={() => setShowTransferModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginBottom: '20px' }}>Transfer Ownership</h2>
            <p style={{ marginBottom: '20px', color: '#666' }}>
              Select a member to transfer admin rights to:
            </p>
            <div className="form-group">
              <label>Select Member</label>
              <select
                value={transferUserId}
                onChange={(e) => setTransferUserId(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ddd' }}
              >
                <option value="">-- Select a member --</option>
                {members
                  .filter(member => member.id !== user?.id)
                  .map(member => (
                    <option key={member.id} value={member.id}>
                      {member.username} {member.role === 'admin' ? '(Admin)' : ''}
                    </option>
                  ))}
              </select>
            </div>
            {error && <div className="error">{error}</div>}
            <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
              <button
                className="btn btn-warning"
                onClick={handleTransferOwnership}
                disabled={transferLoading || !transferUserId}
                style={{ flex: 1 }}
              >
                {transferLoading ? 'Transferring...' : 'Transfer Ownership'}
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setShowTransferModal(false);
                  setTransferUserId('');
                  setError('');
                }}
                disabled={transferLoading}
                style={{ flex: 1 }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EditGroup;

