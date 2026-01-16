import React, { useEffect, useState } from 'react';
import { Card, Button, Input, message, Typography, Switch, Divider, Alert } from 'antd';
import { Save, Settings, Wallet, CreditCard, Pause, Play } from 'lucide-react';
import axios from 'axios';
import { baseURL } from '../../../utils/backend_url';
// Optional: Import useSettings if you want the admin panel to update immediately via context
// import { useSettings } from '../../../context/SettingsContext';

const { Title, Text } = Typography;

const AdminSettings = () => {
  // const { refreshSettings } = useSettings(); // Use this if you implemented the Context
  const [fee, setFee] = useState(2.5);
  const [enableCrypto, setEnableCrypto] = useState(true);
  const [enablePayPal, setEnablePayPal] = useState(true);

  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [pausing, setPausing] = useState(false);
  const [unpausing, setUnpausing] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  // const [registrationFee, setRegistrationFee] = useState(2.5);

  // Fetch current settings on load
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const token = localStorage.getItem('token');
        // ✅ Corrected URL to match the new backend endpoint
        const res = await axios.get(`${baseURL}/settings/global`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        setFee(res.data.platform_fee);
        setEnableCrypto(res.data.enable_crypto);
        setEnablePayPal(res.data.enable_paypal);
        // // Try to get registration fee from global settings first
        // if (res.data.registration_platform_fee !== undefined) {
        //   setRegistrationFee(res.data.registration_platform_fee);
        // } else {
        //   // Fallback: fetch from separate endpoint
        //   try {
        //     const registrationFeeResponse = await axios.get(`${baseURL}/settings/registration-fee`, {
        //       headers: { Authorization: `Bearer ${token}` }
        //     });
        //     setRegistrationFee(registrationFeeResponse.data.fee_percentage);
        //   } catch (regErr) {
        //     console.warn("Could not fetch registration fee separately", regErr);
        //     // Use default or purchasing fee as fallback
        //     setRegistrationFee(res.data.platform_fee || 2.5);
        //   }
        // }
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
      // ✅ Corrected URL to match the new backend endpoint
      await axios.post(
        `${baseURL}/settings/global`,
        {
          platform_fee: parseFloat(fee),
          enable_crypto: enableCrypto,
          enable_paypal: enablePayPal,
          // registration_platform_fee: parseFloat(registrationFee)
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      message.success("Global settings updated successfully!");
      // if (refreshSettings) refreshSettings(); // Update the global context immediately

    } catch (err) {
      console.error(err);
      message.error("Failed to update settings");
    } finally {
      setLoading(false);
    }
  };

  const handlePause = async () => {
    setPausing(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.post(
        `${baseURL}/artwork/admin/pause`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (res.data.success) {
        setIsPaused(true);
        message.success(res.data.message || "Contract paused successfully!");
      }
    } catch (err) {
      console.error(err);
      const errorMsg = err.response?.data?.detail || "Failed to pause contract";
      message.error(errorMsg);
    } finally {
      setPausing(false);
    }
  };

  const handleUnpause = async () => {
    setUnpausing(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.post(
        `${baseURL}/artwork/admin/unpause`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (res.data.success) {
        setIsPaused(false);
        message.success(res.data.message || "Contract unpaused successfully!");
      }
    } catch (err) {
      console.error(err);
      const errorMsg = err.response?.data?.detail || "Failed to unpause contract";
      message.error(errorMsg);
    } finally {
      setUnpausing(false);
    }
  };

  return (
    <div className="p-6">
      <div className="mb-6">
        <Title level={2} className="!mb-0 flex items-center gap-2">
          <Settings className="w-8 h-8" />
          Platform Settings
        </Title>
        <Text type="secondary">Manage global configurations and payment methods</Text>
      </div>

      <div className="grid grid-cols-1 gap-6 max-w-3xl">
        {/* Contract Control */}
        <Card title="Contract Control" className="shadow-sm border-l-4 border-l-orange-500">
          <div className="space-y-4">
            {isPaused && (
              <Alert
                message="Contract is Paused"
                description="All state-changing functions are currently disabled. Users cannot register artworks, make purchases, or grant licenses."
                type="warning"
                showIcon
                className="mb-4"
              />
            )}

            <div>
              <h4 className="font-semibold mb-2">Emergency Controls</h4>
              <Text type="secondary" className="block mb-4">
                Pause or unpause the smart contract in case of emergencies or security issues.
              </Text>

              <div className="flex gap-3">
                <Button
                  type="default"
                  danger
                  icon={<Pause size={16} />}
                  onClick={handlePause}
                  loading={pausing}
                  disabled={fetching || isPaused}
                  size="large"
                  className="min-w-[150px]"
                >
                  Pause Contract
                </Button>

                <Button
                  type="primary"
                  icon={<Play size={16} />}
                  onClick={handleUnpause}
                  loading={unpausing}
                  disabled={fetching || !isPaused}
                  size="large"
                  className="bg-green-600 hover:bg-green-700 min-w-[150px]"
                >
                  Unpause Contract
                </Button>
              </div>

              <Text type="secondary" className="block mt-3 text-xs">
                ⚠️ Use with caution. Pausing will stop all new transactions on the contract.
              </Text>
            </div>
          </div>
        </Card>

        {/* Fee Configuration */}
        <Card title="Fee Configuration" className="shadow-sm">
          <div>
            <h4 className="font-semibold mb-2">Global Platform Fee (%)</h4>
            <Text type="secondary" className="block mb-3">
            This percentage applies when users <strong>purchase</strong> artworks or licenses.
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
            </div>
          </div>
        </Card>
        {/* <Card title="Registration Fee Configuration" className="shadow-sm">
          <div>
            <h4 className="font-semibold mb-2">Registration Platform Fee (%)</h4>
            <Text type="secondary" className="block mb-3">
              This percentage applies when users <strong>register</strong> new artworks.
            </Text>

            <div className="flex gap-4 items-center">
              <Input
                type="number"
                value={registrationFee}
                onChange={(e) => setRegistrationFee(e.target.value)}
                className="max-w-[150px]"
                suffix="%"
                step="0.1"
                min="0"
                max="100"
                disabled={fetching}
              />
              {/* <Button
                type="primary"
                onClick={handleUpdateRegistrationFee}
                disabled={fetching}
              >
                Update Registration Fee
              </Button> 
            </div>
          </div>
        </Card> */}

        {/* Payment Gateways Control */}
        <Card title="Payment Gateways" className="shadow-sm">
          <div className="space-y-6">

            {/* Crypto Toggle */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-50 rounded-lg">
                  <Wallet className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h4 className="font-medium">Crypto Payments (MetaMask)</h4>
                  <Text type="secondary" className="text-xs">
                    Allow users to connect wallets and pay with blockchain
                  </Text>
                </div>
              </div>
              <Switch
                checked={enableCrypto}
                onChange={setEnableCrypto}
                disabled={fetching}
              />
            </div>

            <Divider className="my-2" />

            {/* PayPal Toggle */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-50 rounded-lg">
                  <CreditCard className="w-5 h-5 text-blue-900" />
                </div>
                <div>
                  <h4 className="font-medium">PayPal Payments</h4>
                  <Text type="secondary" className="text-xs">
                    Allow users to pay via Credit Card/PayPal
                  </Text>
                </div>
              </div>
              <Switch
                checked={enablePayPal}
                onChange={setEnablePayPal}
                disabled={fetching}
              />
            </div>

          </div>
        </Card>

        {/* Save Button Footer */}
        <div className="flex justify-end">
          <Button
            type="primary"
            icon={<Save size={16} />}
            onClick={handleSave}
            loading={loading}
            disabled={fetching}
            size="large"
            className="bg-purple-600 hover:bg-purple-700 min-w-[150px]"
          >
            Save Changes
          </Button>
        </div>

      </div>
    </div>
  );
};

export default AdminSettings;