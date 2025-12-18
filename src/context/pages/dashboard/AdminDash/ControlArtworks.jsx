import React, { useEffect, useState } from 'react';
import { Card, Button, message, Tag, Input } from 'antd'; // Added Input, Tag
import { CheckCircle, XCircle, Eye, Edit2 } from 'lucide-react'; // Added Edit2
import axios from 'axios';

const { Meta } = Card;
//import { baseURL } from '../../../utils/backend_url'; 
const baseURL = "http://127.0.0.1:8000//api/v1/admin";

const ControlArtworks = () => {
  const [artworks, setArtworks] = useState([]);
  const [showPopup, setShowPopup] = useState(false);
  const [selectedArtwork, setSelectedArtwork] = useState(null);
  
  // Fee editing state
  const [editFee, setEditFee] = useState("");
  const [isUpdatingFee, setIsUpdatingFee] = useState(false);

  useEffect(() => {
    fetchArtworks();
  }, []);

  const fetchArtworks = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${baseURL}/admin/artworks/status/pending`, {
         headers: { Authorization: `Bearer ${token}` }
      });
      setArtworks(res.data || []);
    } catch (err) {
      console.error("Error fetching artworks", err);
    }
  };

  const approveArtwork = async (id) => {
    try {
      const token = localStorage.getItem('token');
      await axios.patch(`${baseURL}/admin/artworks/${id}/approve`, {}, {
         headers: { Authorization: `Bearer ${token}` }
      });
      message.success("Artwork approved successfully!");
      fetchArtworks();
    } catch (err) {
      console.error(err);
      message.error("Failed to approve artwork");
    }
  };

  const rejectArtwork = async (id) => {
    if(!window.confirm("Are you sure you want to reject and delete this artwork?")) return;
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${baseURL}/admin/artworks/${id}`, {
         headers: { Authorization: `Bearer ${token}` }
      });
      message.success("Artwork rejected successfully!");
      fetchArtworks();
    } catch (err) {
      console.error(err);
      message.error("Failed to reject artwork");
    }
  };

  // ✅ Updated Popup Logic
  const openPopup = (artwork) => {
    setSelectedArtwork(artwork);
    // Use existing fee or default to 2.5 if missing
    setEditFee(artwork.platform_fee_percentage || 2.5); 
    setShowPopup(true);
  };

  const closePopup = () => {
    setShowPopup(false);
    setSelectedArtwork(null);
  };

  // ✅ New Handler for updating fee
  const handleUpdateFee = async () => {
    if (!selectedArtwork) return;
    setIsUpdatingFee(true);
    try {
        const token = localStorage.getItem('token');
        await axios.patch(
            `${baseURL}/admin/artworks/${selectedArtwork.token_id}/platform-fee`, 
            { fee_percentage: parseFloat(editFee) },
            { headers: { Authorization: `Bearer ${token}` } }
        );
        message.success("Platform fee updated for this artwork!");
        
        // Update local state to reflect change without refetching everything
        setArtworks(prev => prev.map(art => 
            art.token_id === selectedArtwork.token_id 
            ? { ...art, platform_fee_percentage: parseFloat(editFee) } 
            : art
        ));
    } catch (err) {
        console.error(err);
        message.error("Failed to update fee");
    } finally {
        setIsUpdatingFee(false);
    }
  };

  return (
    <div style={{ padding: '20px' }}>
      <h1 style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '20px' }}>
        Pending Artworks ({artworks.length})
      </h1>
      
      {artworks.length === 0 ? (
        <div className="text-center py-10 text-gray-500">No pending artworks found.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '20px' }}>
          {artworks.map((artwork) => (
            <Card
              key={artwork._id || artwork.token_id}
              hoverable
              cover={
                <div style={{ height: 200, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f0f0f0' }}>
                  <img 
                    alt={artwork.title} 
                    src={artwork.image_ipfs_uri || artwork.metadata_uri} 
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={(e) => { e.target.src = 'https://via.placeholder.com/300x200?text=No+Image'; }}
                  />
                </div>
              }
              actions={[
                <Button type="text" icon={<Eye size={20} />} onClick={() => openPopup(artwork)}>View</Button>,
                <Button type="text" icon={<CheckCircle size={20} color="green" />} onClick={() => approveArtwork(artwork._id || artwork.token_id)} />,
                <Button type="text" icon={<XCircle size={20} color="red" />} onClick={() => rejectArtwork(artwork._id || artwork.token_id)} />
              ]}
            >
              <Meta 
                title={artwork.title} 
                description={`Price: ${artwork.price} ETH | Fee: ${artwork.platform_fee_percentage || 2.5}%`} 
              />
            </Card>
          ))}
        </div>
      )}

      {/* Detail Popup */}
      {showPopup && selectedArtwork && (
        <div 
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.5)', 
            display: 'flex', justifyContent: 'center', alignItems: 'center',
            zIndex: 9999,
          }}
          onClick={closePopup}
        >
          <div
            onClick={(e) => e.stopPropagation()} 
            style={{
              backgroundColor: 'white', padding: 24, borderRadius: 12,
              width: '90%', maxWidth: 600, maxHeight: '85vh', overflowY: 'auto',
              position: 'relative'
            }}
          >
            <button 
              onClick={closePopup} 
              style={{ position: 'absolute', top: 15, right: 15, background: 'transparent', border: 'none', fontSize: 24, cursor: 'pointer' }}
            >
              &times;
            </button>
            
            <h2 style={{ fontSize: '22px', fontWeight: 'bold', marginBottom: 16 }}>{selectedArtwork.title}</h2>
            
            <div className="space-y-4">
                <div>
                    <h4 className="font-semibold text-gray-700">Description</h4>
                    <p className="text-gray-600 whitespace-pre-wrap">{selectedArtwork.description || "No description provided."}</p>
                </div>

                <div className="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg">
                    <div>
                        <span className="text-xs text-gray-500 block">Price</span>
                        <span className="font-medium">{selectedArtwork.price} ETH</span>
                    </div>
                    <div>
                        <span className="text-xs text-gray-500 block">Royalty</span>
                        <span className="font-medium">{selectedArtwork.royalty_percentage / 100}%</span>
                    </div>
                    <div>
                        <span className="text-xs text-gray-500 block">Creator</span>
                        <span className="font-mono text-xs">{selectedArtwork.creator_address}</span>
                    </div>
                </div>

                {/* ✅ FEE MANAGEMENT SECTION */}
                <div className="border-t pt-4 mt-4">
                    <div className="flex items-center justify-between mb-2">
                        <h4 className="font-bold text-sm">Admin Override: Platform Fee</h4>
                        <Tag color="blue">Admin Only</Tag>
                    </div>
                    <div className="flex items-center gap-2 bg-blue-50 p-3 rounded-lg border border-blue-100">
                        <span className="text-sm text-gray-600">Fee:</span>
                        <Input 
                            type="number" 
                            value={editFee}
                            onChange={(e) => setEditFee(e.target.value)}
                            style={{ width: '80px' }}
                            step="0.1"
                            size="small"
                        />
                        <span className="text-sm font-bold">%</span>
                        <Button 
                            type="primary" 
                            size="small" 
                            icon={<Edit2 size={14} />}
                            onClick={handleUpdateFee}
                            loading={isUpdatingFee}
                            style={{ marginLeft: 'auto' }}
                        >
                            Update
                        </Button>
                    </div>
                    <p className="text-xs text-gray-500 mt-2">
                        Changing this will only affect this specific artwork's future sales.
                    </p>
                </div>
            </div>

            <div className="flex gap-3 mt-6 justify-end">
                <Button onClick={closePopup}>Close</Button>
                <Button type="primary" danger onClick={() => { rejectArtwork(selectedArtwork.token_id); closePopup(); }}>Reject</Button>
                <Button type="primary" className="bg-green-600" onClick={() => { approveArtwork(selectedArtwork.token_id); closePopup(); }}>Approve</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ControlArtworks;