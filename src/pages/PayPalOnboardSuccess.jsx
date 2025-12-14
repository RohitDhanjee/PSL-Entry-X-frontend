import React, { useEffect,useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { CheckCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

const PayPalOnboardSuccess = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { connectPayPal } = useAuth();
  const [processed, setProcessed] = useState(false);
  
  useEffect(() => {
    if (processed) return; // ✅ Prevent duplicate calls
    
    const handleOnboardingComplete = async () => {
      // ✅ Try multiple query parameter names
      const merchantId = searchParams.get('merchantIdInPayPal') || 
                        searchParams.get('merchantId') || 
                        searchParams.get('merchant_id');
      
      console.log('🔍 Onboarding callback - Merchant ID:', merchantId);
      console.log('🔍 All search params:', Object.fromEntries(searchParams.entries()));
      
      if (merchantId) {
        setProcessed(true); // ✅ Mark as processed
        
        try {
          // ✅ Connect the PayPal account (saves merchant_id to user)
          const result = await connectPayPal(merchantId);
          
          if (result && !result.error) {
            toast.success('PayPal account connected successfully!');
            // ✅ Redirect to dashboard after 2 seconds
            setTimeout(() => {
              navigate('/dashboard');
            }, 2000);
          } else {
            const errorMsg = result?.error || 'Unknown error';
            console.error('❌ PayPal connection failed:', errorMsg);
            toast.error(`Failed to link PayPal account: ${errorMsg}`);
            setTimeout(() => {
              navigate('/dashboard');
            }, 3000);
          }
        } catch (error) {
          console.error('❌ Error connecting PayPal:', error);
          toast.error('Failed to link PayPal account');
          setTimeout(() => {
            navigate('/dashboard');
          }, 3000);
        }
      } else {
        console.warn('⚠️ No merchant ID found in callback URL');
        toast.error('Merchant ID not found. Please try onboarding again.');
        setTimeout(() => {
          navigate('/dashboard');
        }, 3000);
      }
    };

    handleOnboardingComplete();
  }, [searchParams, connectPayPal, navigate, processed]);
  
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-md p-8 text-center">
        <div className="flex justify-center mb-6">
          <CheckCircle className="w-16 h-16 text-green-500" />
        </div>
        <h2 className="text-2xl font-bold text-gray-900 mb-4">
          PayPal Connected Successfully!
        </h2>
        <p className="text-gray-600 mb-6">
          Your PayPal account has been linked. Redirecting...
        </p>
      </div>
    </div>
  );
};

export default PayPalOnboardSuccess;