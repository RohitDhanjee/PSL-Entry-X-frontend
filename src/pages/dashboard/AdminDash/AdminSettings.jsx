import React, { useEffect, useState } from 'react';
import { Card, Button, Input, message, Typography, Divider } from 'antd';
import { Save, Settings } from 'lucide-react';
import axios from 'axios';
import { baseURL } from '../../../utils/backend_url'; // Adjust path as needed

const { Title, Text } = Typography;

const AdminSettings = () => {
  const [fee, setFee] = useState(2.5);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);

  // Fetch current setting on load
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const token = localStorage.getItem('token'); 
        const res = await axios.get(`${baseURL}/admin/settings/platform-fee`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        setFee(res.data.fee_percentage);
      } catch (err) {
        console.error("Error fetching settings", err);
        message.error("Failed to load settings");
      } finally {
        setFetching(false);
      }
    };
    fetchSettings();
  }, []);

  const handleSave = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      await axios.post(
        `${baseURL}/admin/settings/platform-fee`, 
        { fee_percentage: parseFloat(fee) },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      message.success("Global fee updated successfully!");
    } catch (err) {
      console.error(err);
      message.error("Failed to update fee");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6">
      <div className="mb-6">
        <Title level={2} className="!mb-0 flex items-center gap-2">
          <Settings className="w-8 h-8" />
          Platform Settings
        </Title>
        <Text type="secondary">Manage global configurations for the marketplace</Text>
      </div>

      <Card title="Fee Configuration" className="shadow-sm max-w-2xl">
        <div className="flex flex-col gap-4">
          <div>
            <h4 className="font-semibold mb-2">Global Platform Fee (%)</h4>
            <Text type="secondary" className="block mb-3">
              This percentage applies to all <strong>new</strong> artworks registered after this change.
              Existing artworks will retain their current fee unless manually updated.
            </Text>
            
            <div className="flex gap-4 items-center">
              <Input 
                type="number" 
                value={fee} 
                onChange={(e) => setFee(e.target.value)}
                className="max-w-[150px]"
                suffix="%"
                step="0.1"
                min="0"
                max="100"
                disabled={fetching}
              />
              <Button 
                type="primary"
                icon={<Save size={16} />}
                onClick={handleSave} 
                loading={loading}
                disabled={fetching}
                className="bg-purple-600 hover:bg-purple-700" // Matching your theme colors
              >
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
};

export default AdminSettings;