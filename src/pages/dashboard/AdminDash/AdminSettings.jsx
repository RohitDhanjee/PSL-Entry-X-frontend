import React, { useEffect, useState } from 'react';
import { Card, Button, Input, message, Typography, Switch, Divider, Alert, Tabs, Space, InputNumber } from 'antd';
import { Save, Settings, Wallet, CreditCard, Pause, Play, Shield, Info } from 'lucide-react';
import axios from 'axios';
import { baseURL } from '../../../utils/backend_url';
import { adminAPI } from '../../../services/api';

const { Title, Text } = Typography;
const { TabPane } = Tabs;

const AdminSettings = () => {
  const [fee, setFee] = useState(2.5);
  const [enableCrypto, setEnableCrypto] = useState(true);
  const [enablePayPal, setEnablePayPal] = useState(true);

  // License Config State
  const [licenseConfig, setLicenseConfig] = useState(null);
  const [configLoading, setConfigLoading] = useState(false);

  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [pausing, setPausing] = useState(false);
  const [unpausing, setUnpausing] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  // Fetch current settings on load
  useEffect(() => {
    const fetchAllSettings = async () => {
      setFetching(true);
      try {
        const token = localStorage.getItem('token');
        
        // 1. Fetch Global Settings
        const res = await axios.get(`${baseURL}/settings/global`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setFee(res.data.platform_fee);
        setEnableCrypto(res.data.enable_crypto);
        setEnablePayPal(res.data.enable_paypal);

        // 2. Fetch License Config
        const configData = await adminAPI.getLicenseConfig();
        setLicenseConfig(configData);

      } catch (err) {
        console.error("Error fetching settings", err);
        message.error("Failed to load settings");
      } finally {
        setFetching(false);
      }
    };
    fetchAllSettings();
  }, []);

  const handleSaveGlobal = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      await axios.post(
        `${baseURL}/settings/global`,
        {
          platform_fee: parseFloat(fee),
          enable_crypto: enableCrypto,
          enable_paypal: enablePayPal,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      message.success("Global platform settings updated!");
    } catch (err) {
      console.error(err);
      message.error("Failed to update global settings");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveLicenseConfig = async () => {
    setConfigLoading(true);
    try {
        // Prepare the update data - matching the LicenseConfigUpdate model
        const updateData = {
            pricing_mode: licenseConfig.pricing_mode,
            license_duration_days: licenseConfig.license_duration_days,
            
            // Percentages
            personal_use_percentage: licenseConfig.personal_use_percentage,
            non_commercial_percentage: licenseConfig.non_commercial_percentage,
            commercial_percentage: licenseConfig.commercial_percentage,
            extended_commercial_percentage: licenseConfig.extended_commercial_percentage,
            exclusive_percentage: licenseConfig.exclusive_percentage,
            responsible_use_percentage: licenseConfig.responsible_use_percentage,
            artwork_ownership_percentage: licenseConfig.artwork_ownership_percentage,
            custom_percentage: licenseConfig.custom_percentage,

            // Fixed Fees
            personal_use_fee_eth: licenseConfig.personal_use_fee_eth,
            non_commercial_fee_eth: licenseConfig.non_commercial_fee_eth,
            commercial_fee_eth: licenseConfig.commercial_fee_eth,
            extended_commercial_fee_eth: licenseConfig.extended_commercial_fee_eth,
            exclusive_fee_eth: licenseConfig.exclusive_fee_eth,
            responsible_use_fee_eth: licenseConfig.responsible_use_fee_eth,
            artwork_ownership_fee_eth: licenseConfig.artwork_ownership_fee_eth,
            custom_fee_eth: licenseConfig.custom_fee_eth,
        };

        await adminAPI.updateLicenseConfig(updateData);
        message.success("License pricing configuration updated!");
    } catch (err) {
        console.error(err);
        message.error("Failed to update license configuration");
    } finally {
        setConfigLoading(false);
    }
  };

  const updateConfigField = (field, value) => {
    setLicenseConfig(prev => ({ ...prev, [field]: value }));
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
        message.success("Contract paused successfully!");
      }
    } catch (err) {
      message.error(err.response?.data?.detail || "Failed to pause contract");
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
        message.success("Contract unpaused successfully!");
      }
    } catch (err) {
      message.error(err.response?.data?.detail || "Failed to unpause contract");
    } finally {
      setUnpausing(false);
    }
  };

  const licenseTiers = [
    { key: 'personal_use', label: 'Personal Use' },
    { key: 'non_commercial', label: 'Non-Commercial' },
    { key: 'commercial', label: 'Commercial' },
    { key: 'extended_commercial', label: 'Extended Commercial' },
    { key: 'exclusive', label: 'Exclusive' },
    { key: 'artwork_ownership', label: 'Artwork Ownership' },
    { key: 'custom', label: 'Custom' },
  ];

  return (
    <div className="p-6">
      <div className="mb-6">
        <Title level={2} className="!mb-0 flex items-center gap-2">
          <Settings className="w-8 h-8" />
          Platform Settings
        </Title>
        <Text type="secondary">Manage global configurations and payment methods</Text>
      </div>

      <Tabs defaultActiveKey="1" className="max-w-4xl">
        {/* TAB 1: General & Payment */}
        <TabPane tab={<span><Settings size={16} className="inline mr-2" />General</span>} key="1">
           <div className="grid grid-cols-1 gap-6 mt-4">
             {/* Contract Control */}
             <Card title="Contract Control" className="shadow-sm border-l-4 border-l-orange-500">
               <div className="space-y-4">
                 {isPaused && (
                   <Alert message="Contract is Paused" type="warning" showIcon className="mb-4" />
                 )}
                 <div>
                   <h4 className="font-semibold mb-2">Emergency Controls</h4>
                   <div className="flex gap-3">
                     <Button danger icon={<Pause size={16} />} onClick={handlePause} loading={pausing} disabled={isPaused} size="large">Pause Contract</Button>
                     <Button type="primary" icon={<Play size={16} />} onClick={handleUnpause} loading={unpausing} disabled={!isPaused} size="large" className="bg-green-600">Unpause Contract</Button>
                   </div>
                 </div>
               </div>
             </Card>

             {/* Fee & Payment Gateways */}
             <Card title="Platform Configuration" className="shadow-sm">
                <div className="space-y-6">
                  <div>
                    <h4 className="font-semibold mb-2">Global Platform Fee (%)</h4>
                    <Input type="number" value={fee} onChange={(e) => setFee(e.target.value)} suffix="%" step="0.1" className="max-w-[150px]" />
                  </div>
                  <Divider />
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span><Wallet className="inline mr-2" size={16} /> Crypto Payments</span>
                      <Switch checked={enableCrypto} onChange={setEnableCrypto} />
                    </div>
                    <div className="flex items-center justify-between">
                      <span><CreditCard className="inline mr-2" size={16} /> PayPal Payments</span>
                      <Switch checked={enablePayPal} onChange={setEnablePayPal} />
                    </div>
                  </div>
                </div>
                <div className="flex justify-end mt-6">
                    <Button type="primary" icon={<Save size={16} />} onClick={handleSaveGlobal} loading={loading}>Save Platform Settings</Button>
                </div>
             </Card>
           </div>
        </TabPane>

        {/* TAB 2: License Pricing */}
        <TabPane tab={<span><Shield size={16} className="inline mr-2" />License Pricing</span>} key="2">
            <Card className="shadow-sm mt-4">
                {licenseConfig ? (
                    <div className="space-y-6">
                        <div className="flex justify-between items-center bg-blue-50 p-4 rounded-lg">
                            <div>
                                <h4 className="font-bold text-blue-800 flex items-center gap-2">
                                    <Info size={16} /> Current Pricing Strategy
                                </h4>
                                <Text className="text-blue-600">Define how many % or how much fixed ETH users pay for each tier.</Text>
                            </div>
                            <div className="flex flex-col items-end">
                                <Text strong>Calculation Mode</Text>
                                <Tabs 
                                    size="small" 
                                    activeKey={licenseConfig.pricing_mode} 
                                    onChange={(val) => updateConfigField('pricing_mode', val)}
                                    className="mb-0"
                                >
                                    <TabPane tab="Percentage %" key="percentage" />
                                    <TabPane tab="Fixed ETH" key="fixed" />
                                </Tabs>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {licenseTiers.map((tier) => (
                                <div key={tier.key} className="p-4 border rounded-lg hover:border-blue-300 transition-colors">
                                    <h5 className="font-semibold mb-3">{tier.label}</h5>
                                    {licenseConfig.pricing_mode === 'percentage' ? (
                                        <Space direction="vertical" className="w-full">
                                            <div className="flex justify-between items-center">
                                                <Text type="secondary">Artwork Price %</Text>
                                                <InputNumber
                                                    min={0}
                                                    max={500}
                                                    value={licenseConfig[`${tier.key}_percentage`]}
                                                    onChange={(val) => updateConfigField(`${tier.key}_percentage`, val)}
                                                    formatter={value => `${value}%`}
                                                    parser={value => value.replace('%', '')}
                                                    className="w-32"
                                                />
                                            </div>
                                        </Space>
                                    ) : (
                                        <Space direction="vertical" className="w-full">
                                            <div className="flex justify-between items-center">
                                                <Text type="secondary">Base Fee (ETH)</Text>
                                                <InputNumber
                                                    min={0}
                                                    step={0.001}
                                                    value={licenseConfig[`${tier.key}_fee_eth`]}
                                                    onChange={(val) => updateConfigField(`${tier.key}_fee_eth`, val)}
                                                    suffix="ETH"
                                                    className="w-32"
                                                />
                                            </div>
                                        </Space>
                                    )}
                                </div>
                            ))}
                        </div>

                        <Divider orientation="left"><Shield size={16} className="inline mr-2" />Addon Surcharge (Responsible Use)</Divider>
                        
                        <Card className="bg-orange-50 border-orange-200">
                            <div className="flex flex-col md:flex-row gap-6 items-center justify-between">
                                <div>
                                    <h5 className="font-bold text-orange-800">Responsible Use Addon</h5>
                                    <Text className="text-orange-700">This surcharge is added when a creator enables Responsible Use during upload.</Text>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Text strong>{licenseConfig.pricing_mode === 'percentage' ? 'Surcharge %' : 'Surcharge (ETH)'}</Text>
                                    {licenseConfig.pricing_mode === 'percentage' ? (
                                        <InputNumber
                                            min={0}
                                            max={100}
                                            value={licenseConfig.responsible_use_percentage}
                                            onChange={(val) => updateConfigField('responsible_use_percentage', val)}
                                            formatter={value => `${value}%`}
                                            parser={value => value.replace('%', '')}
                                            className="w-32"
                                        />
                                    ) : (
                                        <InputNumber
                                            min={0}
                                            step={0.001}
                                            value={licenseConfig.responsible_use_fee_eth}
                                            onChange={(val) => updateConfigField('responsible_use_fee_eth', val)}
                                            suffix="ETH"
                                            className="w-32"
                                        />
                                    )}
                                </div>
                            </div>
                        </Card>

                        <Divider />
                        
                        <div className="flex items-center justify-between bg-gray-50 p-4 rounded-lg">
                            <div>
                                <h4 className="font-semibold">License Duration</h4>
                                <Text type="secondary">
                                    Default days for new licenses {licenseConfig.license_duration_days >= 36500 ? "(Perpetual Mode ON)" : ""}
                                </Text>
                            </div>
                            <InputNumber 
                                min={1} 
                                max={36500} 
                                step={30}
                                value={licenseConfig.license_duration_days}
                                onChange={(val) => updateConfigField('license_duration_days', val)}
                                suffix="Days"
                                className="w-32"
                            />
                        </div>

                        <div className="flex justify-end">
                            <Button 
                                type="primary" 
                                icon={<Save size={16} />} 
                                size="large"
                                onClick={handleSaveLicenseConfig}
                                loading={configLoading}
                                className="bg-blue-600"
                            >
                                Apply Pricing Changes
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="p-12 text-center">Loading license configuration...</div>
                )}
            </Card>
        </TabPane>
      </Tabs>
    </div>
  );
};

export default AdminSettings;