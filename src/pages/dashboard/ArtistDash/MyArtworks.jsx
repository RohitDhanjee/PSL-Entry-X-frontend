import React, { useEffect, useState, useRef } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useWeb3 } from '../../../context/Web3Context';
import { artworksAPI } from '../../../services/api';
import { Palette, ArrowRight, X, Wallet, Loader, Database } from 'lucide-react';
import { UserIdentifier, CurrencyConverter, ArtworkStatus } from '../../../utils/currencyUtils';
import LoadingSpinner from '../../../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';

const MyArtworks = () => {
  const { isAuthenticated, user } = useAuth();
  const { account, isCorrectNetwork, sendTransaction, connectWallet, switchToSepolia } = useWeb3();
  const [artworks, setArtworks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [resaleModalOpen, setResaleModalOpen] = useState(false);
  const [selectedArtwork, setSelectedArtwork] = useState(null);
  const [resalePrice, setResalePrice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [registeringArtworkId, setRegisteringArtworkId] = useState(null);
  const [registrationStep, setRegistrationStep] = useState(null); // 'preparing' | 'confirming'
  
  // ✅ Use ref to track last fetched user ID and prevent unnecessary re-fetches
  const lastFetchedUserId = useRef(null);
  const isInitialMount = useRef(true);

  // ✅ Get user identifier with fallback to JWT token
  const getUserIdentifierWithFallback = () => {
    // Try UserIdentifier first
    const identifier = UserIdentifier.getUserIdentifier(user);
    if (identifier) {
      return identifier;
    }
    
    // ✅ Fallback: Extract from JWT token
    const token = localStorage.getItem('token') || sessionStorage.getItem('token');
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        const userIdFromToken = payload.userId || payload.user_id || payload.sub || payload.id;
        if (userIdFromToken) {
          console.log('✅ Using user ID from JWT token:', userIdFromToken);
          return String(userIdFromToken);
        }
      } catch (error) {
        console.error('Error decoding token:', error);
      }
    }
    
    return null;
  };

  // ✅ Fetch artworks function (moved outside useEffect so it can be called from other functions)
  const fetchArtworks = async (forceRefresh = false) => {
    // ✅ Get user identifier first
    let userIdentifier = getUserIdentifierWithFallback();
    
    // ✅ Wait a bit if user object is not loaded yet (only on initial mount)
    if (!userIdentifier && user === null && isInitialMount.current) {
      console.log('⏳ Waiting for user data to load...');
      await new Promise(resolve => setTimeout(resolve, 1000));
      userIdentifier = getUserIdentifierWithFallback();
    }
    
    // ✅ Skip if same user ID and not forcing refresh
    if (!forceRefresh && userIdentifier && userIdentifier === lastFetchedUserId.current && artworks.length > 0) {
      console.log('⏭️ Skipping fetch - same user ID and artworks already loaded');
      return;
    }
    
    if (!userIdentifier) {
      console.warn('⚠️ No user identifier available');
      if (isInitialMount.current) {
        setError('User identifier not found. Please refresh the page.');
        setIsLoading(false);
      }
      return;
    }
    
    // ✅ Update last fetched user ID
    lastFetchedUserId.current = userIdentifier;
    
    setIsLoading(true);
    setError(null);

    try {
      console.log('🔄 Fetching artworks for user:', userIdentifier);
      
      // Use the artworksAPI with user identifier
      const response = await artworksAPI.getByOwner(userIdentifier, { page: 1, size: 100 });
      
      // Handle different response structures
      let artworksData = response.data || response.artworks || [];
      
      // ✅ Filter out any artworks that might have been deleted (validate token_id exists)
      if (Array.isArray(artworksData)) {
        // Filter out artworks with null/undefined token_id or invalid data
        artworksData = artworksData.filter(artwork => {
          const hasValidTokenId = artwork && artwork.token_id !== null && artwork.token_id !== undefined;
          if (!hasValidTokenId) {
            console.warn('⚠️ Filtered out artwork with invalid token_id:', artwork);
          }
          return hasValidTokenId;
        });
        
        // ✅ Deduplicate artworks by _id, id, or token_id
        const seenIds = new Set();
        const uniqueArtworks = artworksData.filter(artwork => {
          // Try multiple ID fields for deduplication
          const artworkId = artwork._id || artwork.id || artwork.token_id?.toString();
          
          if (!artworkId) {
            console.warn('⚠️ Artwork missing ID fields:', artwork);
            return false;
          }
          
          if (seenIds.has(artworkId)) {
            console.warn('⚠️ Duplicate artwork detected and removed:', artworkId, artwork);
            return false;
          }
          
          seenIds.add(artworkId);
          return true;
        });
        
        if (artworksData.length !== uniqueArtworks.length) {
          console.log(`✅ Deduplicated artworks: ${artworksData.length} -> ${uniqueArtworks.length}`);
        }
        
        setArtworks(uniqueArtworks);
        console.log('✅ Fetched and validated artworks:', uniqueArtworks.length);
      } else {
        console.warn('⚠️ Invalid artworks data received:', artworksData);
        // Don't clear existing artworks if we get invalid data
        if (artworks.length === 0) {
          setArtworks([]);
        }
      }
      
    } catch (error) {
      console.error('❌ Error fetching artworks:', error);
      setError(`Failed to load artworks: ${error.message}`);
      
      // ✅ Don't clear artworks on error if we already have some
      if (artworks.length === 0) {
        setArtworks([]);
        toast.error('Failed to load artworks');
      } else {
        // If we have artworks, just show a warning but keep them
        console.warn('⚠️ Failed to refresh artworks, keeping existing data');
      }
    } finally {
      setIsLoading(false);
      isInitialMount.current = false;
    }
  };

  // Fetch user artworks on mount and when user ID actually changes (not just user object reference)
  useEffect(() => {
    if (!isAuthenticated) {
      // Clear artworks if user logs out
      if (artworks.length > 0) {
        setArtworks([]);
        lastFetchedUserId.current = null;
      }
      return;
    }
    
    // Get stable user identifier
    const userIdentifier = getUserIdentifierWithFallback();
    
    // Only fetch if user ID has actually changed
    if (userIdentifier && userIdentifier !== lastFetchedUserId.current) {
      console.log('🔄 User ID changed, fetching artworks - Old:', lastFetchedUserId.current, 'New:', userIdentifier);
      fetchArtworks(true); // Force refresh for new user
    } else if (userIdentifier && artworks.length === 0 && !isLoading) {
      // Initial fetch if no artworks loaded yet
      console.log('🔄 Initial fetch for user:', userIdentifier);
      fetchArtworks(true);
    } else if (!userIdentifier && isInitialMount.current) {
      // Wait a bit if user data is still loading (only on initial mount)
      const timeoutId = setTimeout(() => {
        const retryIdentifier = getUserIdentifierWithFallback();
        if (retryIdentifier && retryIdentifier !== lastFetchedUserId.current) {
          console.log('🔄 Retry fetch after user data loaded - User ID:', retryIdentifier);
          fetchArtworks(true);
        }
      }, 1000);
      
      return () => clearTimeout(timeoutId);
    }
  }, [isAuthenticated, user?.id, user?._id, user?.user_id]); // ✅ Only depend on stable user ID fields, not entire user object

  // Helper function to format dates safely
  const formatDate = (dateString) => {
    if (!dateString) return 'Unknown Date';
    
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) {
        const altDate = new Date(dateString.replace(/\.\d+Z$/, 'Z'));
        if (!isNaN(altDate.getTime())) {
          return altDate.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          });
        }
        return 'Invalid Date';
      }
      
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch (error) {
      console.error('Error formatting date:', error, dateString);
      return 'Invalid Date';
    }
  };

  // Format price with currency
  const formatPrice = (artwork) => {
    if (!artwork.price) return 'Not set';
    
    // For off-chain artworks, show USD; for on-chain, show ETH
    if (ArtworkStatus.isOffChainArtwork(artwork)) {
      const usdAmount = CurrencyConverter.ethToUsd(artwork.price);
      return CurrencyConverter.formatUsd(usdAmount);
    }
    return CurrencyConverter.formatEth(artwork.price);
  };

  // Open List for Sale Modal
  const openResaleModal = (artwork) => {
    setSelectedArtwork(artwork);
    // Format price to 4 decimal places to match input step="0.0001"
    const formattedPrice = artwork.price ? parseFloat(artwork.price).toFixed(4) : '';
    setResalePrice(formattedPrice); 
    setResaleModalOpen(true);
  };

  const handleDelist = async (artwork) => {
    if (!window.confirm("Are you sure you want to remove this artwork from the marketplace?")) {
        return;
    }

    try {
        // ✅ Use centralized API service (already imported at top)
        console.log('🔗 Delisting artwork:', artwork.token_id);
        await artworksAPI.delist(artwork.token_id);

        toast.success("Artwork removed from sale!");
        // Re-fetch artworks after successful delist
        await fetchArtworks(true);
    } catch (error) {
        console.error("Delist error:", error);
        const errorMessage = error.response?.data?.detail || error.message || "Failed to remove artwork from sale";
        toast.error(errorMessage);
    }
  };

  const handleListForSale = async (e) => {
    e.preventDefault();
    if (!selectedArtwork || !resalePrice || parseFloat(resalePrice) <= 0) {
      toast.error("Please enter a valid price");
      return;
    }

    setIsSubmitting(true);
    try {
      // ✅ Use centralized API service (already imported at top)
      console.log('🔗 Listing artwork for sale:', selectedArtwork.token_id, 'Price:', resalePrice);
      
      const response = await artworksAPI.listForSale(selectedArtwork.token_id, parseFloat(resalePrice));
      
      if (response && response.success) {
        toast.success("Artwork listed for sale successfully!");
        setResaleModalOpen(false);
        setResalePrice('');
        setSelectedArtwork(null);
        // Re-fetch artworks after successful listing
        await fetchArtworks(true);
      } else {
        throw new Error(response?.message || "Failed to list artwork");
      }
    } catch (error) {
      console.error("Resale error:", error);
      const errorMessage = error.response?.data?.detail || error.message || "Failed to list artwork for sale";
      toast.error(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ✅ NEW: Handle blockchain registration for off-chain artworks
  // Follows the same pattern as UploadArtworks.jsx blockchain registration flow
  const handleRegisterOnChain = async (artwork) => {
    if (!artwork) {
      toast.error("Invalid artwork");
      return;
    }
    
    // ✅ Get artwork ID with fallback (try id, _id, or use token_id as last resort)
    const artworkId = artwork.id || artwork._id || artwork.token_id;
    if (!artworkId) {
      toast.error("Artwork ID not found");
      console.error("Artwork object:", artwork);
      return;
    }
    
    console.log(`🔄 Registering artwork on blockchain - ID: ${artworkId}, token_id: ${artwork.token_id}`);

    // Check if artwork is already on-chain
    if (ArtworkStatus.isOnChainArtwork(artwork)) {
      toast.error("This artwork is already registered on blockchain");
      return;
    }

    // Check if user has wallet connected
    if (!account) {
      toast.error("Please connect your wallet first");
      const connected = await connectWallet();
      if (!connected) return;
    }

    // Check network
    if (!isCorrectNetwork) {
      toast.error("Please switch to Sepolia testnet");
      const switched = await switchToSepolia();
      if (!switched) return;
    }

    setRegisteringArtworkId(artworkId);
    setRegistrationStep('preparing');

    try {
      // Step 1: Prepare blockchain registration (uses existing metadata_uri)
      const preparingToast = toast.loading("Preparing blockchain registration...");
      const preparation = await artworksAPI.registerOnChain(artworkId);
      toast.dismiss(preparingToast);
      
      if (!preparation.transaction_data) {
        throw new Error("Backend did not return transaction data");
      }

      setRegistrationStep('confirming');

      // Step 2: Send blockchain transaction via MetaMask (same as UploadArtworks.jsx)
      const txToast = toast.loading("Sending transaction...");
      const txResponse = await sendTransaction({
        ...preparation.transaction_data,
        from: account,
        gas: 500000,
      });
      toast.dismiss(txToast);

      // Step 3: Confirm on-chain registration (converts off-chain to on-chain)
      const finalizingToast = toast.loading("Finalizing registration...");
      try {
        // ✅ Use the correct endpoint for converting off-chain artwork to on-chain
        const confirmation = await artworksAPI.confirmOnChainRegistration(
          artworkId,
          txResponse.hash
        );

        if (!confirmation || !confirmation.success) {
          console.warn("Registration confirmation had issues:", confirmation);
        }

        toast.dismiss(finalizingToast);
        toast.success("Artwork successfully registered on blockchain!");
        
        // ✅ Wait a moment for database to update, then refresh artworks list
        await new Promise(resolve => setTimeout(resolve, 500));
        await fetchArtworks(true);

      } catch (confirmError) {
        console.warn(
          "Registration confirmation failed, but transaction was successful:",
          confirmError
        );
        toast.dismiss(finalizingToast);
        toast.error("Transaction successful but confirmation failed. Please refresh the page.");
      }

    } catch (error) {
      console.error("Blockchain registration error:", error);
      toast.dismiss();
      const errorMessage = error.response?.data?.detail || error.message || "Failed to register artwork on blockchain";
      toast.error(errorMessage);
    } finally {
      setRegisteringArtworkId(null);
      setRegistrationStep(null);
    }
  };


  // Redirect if not authenticated
  if (!isAuthenticated) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="text-center bg-yellow-50 border border-yellow-200 rounded-lg p-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Authentication Required
          </h2>
          <p className="text-gray-600 mb-6">
            Please log in to view your artworks.
          </p>
        </div>
      </div>
    );
  }
  // Debug: Log artwork registration status
  if (artworks.length > 0) {
    console.log('Artworks loaded:', artworks.length);
    const onChainCount = artworks.filter(a => ArtworkStatus.isOnChainArtwork(a)).length;
    const offChainCount = artworks.filter(a => ArtworkStatus.isOffChainArtwork(a)).length;
    console.log(`Registration status: ${onChainCount} on-chain, ${offChainCount} off-chain`);
  }

  return (
    <>
      <div className='mb-6'>
        <h1 className="text-2xl font-bold text-gray-900">My Artworks</h1>
        <p className="mt-1 text-sm text-gray-500">
          View your uploaded artworks
        </p>
        {/* Debug info - remove in production */}
        <p className="mt-2 text-xs text-gray-400">
          User: {UserIdentifier.getUserIdentifier(user) || 'Loading...'} (Methods: {UserIdentifier.getAvailablePaymentMethods(user).join(', ') || 'None'})
        </p>
      </div>

      {/* Error Display */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-800">{error}</p>
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center p-12">
          <LoadingSpinner size="medium" />
        </div>
      ) : artworks.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-lg shadow border border-gray-200">
          <Palette className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <p className="text-gray-500 mb-4">
            You haven't registered any artworks yet
          </p>
          <Link
            to="/dashboard/upload"
            className="text-purple-600 hover:text-purple-800 font-medium"
          >
            Register your first artwork
          </Link>
        </div>
      ) : (
        <div className='grid grid-cols-1 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'>
          {artworks.map((artwork) => {
            const formattedDate = formatDate(artwork.created_at);
            
            // Get image URL from database (GridFS) instead of IPFS
            // Use the same base URL pattern as API calls (baseURL already includes /api/v1/)
            const baseUrl = import.meta.env.VITE_BASE_URL_BACKEND || '';
            // Remove trailing slash if present
            const cleanBaseUrl = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
            // Construct URL: baseURL already includes /api/v1/, so just use /artwork/ path
            const imageUrl = artwork.token_id 
              ? `${cleanBaseUrl}/artwork/${artwork.token_id}/image`
              : null;

            return (
              <div
                key={artwork._id || artwork.id || `artwork-${artwork.token_id}`}
                className="relative bg-white rounded-lg shadow-md overflow-hidden border border-gray-200 hover:shadow-lg transition-shadow"
              >
                <div className="bg-gray-100 h-48 flex items-center justify-center relative">
                  {imageUrl ? (
                    <>
                      {/* DB Badge - indicates image is fetched from database */}
                      <div className="absolute top-2 right-2 z-20">
                        <div className="bg-blue-500 text-white text-xs px-2 py-1 rounded-full flex items-center shadow-md">
                          <Database className="w-3 h-3 mr-1" />
                          DB
                        </div>
                      </div>
                      <img
                        src={imageUrl}
                        alt={artwork.title || `Artwork ${artwork.token_id || artwork.id}`}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          // Hide image and show placeholder on error
                          e.target.style.display = 'none';
                          const placeholder = e.target.parentElement.querySelector('.image-placeholder');
                          if (placeholder) placeholder.style.display = 'flex';
                        }}
                      />
                      <div className="image-placeholder text-center absolute inset-0 flex flex-col items-center justify-center" style={{ display: 'none' }}>
                        <Palette className="w-12 h-12 text-gray-400 mx-auto mb-2" />
                        <p className="text-sm text-gray-500">Image unavailable</p>
                      </div>
                    </>
                  ) : (
                    <div className="text-center">
                      <Palette className="w-12 h-12 text-gray-400 mx-auto mb-2" />
                      <p className="text-sm text-gray-500">No image available</p>
                    </div>
                  )}
                </div>
                
                <div className="p-6">
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="text-lg font-semibold text-gray-900">
                      {artwork.title || `Artwork #${artwork.token_id || artwork.id}`}
                    </h3>
                    <div className="flex flex-col items-end space-y-1">
                      <span
                        className={`px-2 py-1 text-xs rounded-full ${
                          artwork.is_licensed
                            ? "bg-green-100 text-green-800"
                            : "bg-gray-100 text-gray-800"
                        }`}
                      >
                        {artwork.is_licensed ? "Licensed" : "Available"}
                      </span>
                      <span
                        className={`px-2 py-1 text-xs rounded-full whitespace-nowrap ${
                          ArtworkStatus.isOnChainArtwork(artwork)
                            ? "bg-blue-100 text-blue-800"
                            : "bg-green-100 text-green-800"
                        }`}
                      >
                        {ArtworkStatus.isOnChainArtwork(artwork) ? 'On-chain' : 'Off-chain'}
                      </span>
                    </div>
                  </div>
                  
                  <p className="text-sm text-gray-500 mb-4">
                    Created: {formattedDate}
                  </p>
                  
                  {artwork.description && (
                    <p className="text-sm text-gray-600 mb-4 line-clamp-2">
                      {artwork.description}
                    </p>
                  )}
                  
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="text-xs text-gray-500">Royalty</p>
                      <p className="text-sm font-semibold">
                        {artwork.royalty_percentage 
                          ? `${(artwork.royalty_percentage / 100).toFixed(2)}%`
                          : 'N/A'
                        }
                      </p>
                    </div>
                    
                    {artwork.price && (
                      <div>
                        <p className="text-xs text-gray-500">Price</p>
                        <p className="text-sm font-semibold">
                          {formatPrice(artwork)}
                        </p>
                      </div>
                    )}
                    
                    <div className="flex flex-col gap-3 mt-4">
    <Link
      to={`/artwork/${artwork.token_id || artwork.id}`}
      className="inline-flex items-center justify-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 w-full"
    >
      View Details <ArrowRight className="w-4 h-4 ml-2" />
    </Link>
    
    {/* ✅ NEW: Register on Blockchain button for off-chain artworks */}
    {ArtworkStatus.isOffChainArtwork(artwork) && (
      <button
        onClick={() => handleRegisterOnChain(artwork)}
        disabled={registeringArtworkId === artwork.id}
        className="inline-flex items-center justify-center px-4 py-2 border border-purple-200 text-sm font-medium rounded-md text-purple-700 bg-purple-500 hover:bg-purple-600 w-full disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {registeringArtworkId === (artwork.id || artwork._id || artwork.token_id) ? (
          <>
            <Loader className="w-4 h-4 mr-2 animate-spin" />
            {registrationStep === 'preparing' ? 'Preparing...' : 'Confirming...'}
          </>
        ) : (
          <>
            <Wallet className="w-4 h-4 mr-2 text-white" />
            <span className="text-white">Register on Blockchain</span>
          </>
        )}
      </button>
    )}
    
    {artwork.is_for_sale === true ? (
      <button 
        onClick={() => handleDelist(artwork)}
        className="inline-flex items-center justify-center px-4 py-2 border border-red-200 text-sm font-medium rounded-md text-red-600 bg-red-500 hover:bg-red-600 w-full"
      >
        <span className="text-white">Remove from Sale</span>
      </button>
    ) : (
      <button
        onClick={() => openResaleModal(artwork)}
        className="inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 w-full"
      >
        <span className="text-white">List for Sale</span>
      </button>
    )}
</div>
                  </div>

                  {/* Categories */}
                  {(artwork.medium_category || artwork.style_category || artwork.subject_category) && (
                    <div className="mt-4 pt-4 border-t border-gray-200">
                      <div className="flex flex-wrap gap-1">
                        {artwork.medium_category && (
                          <span className="px-2 py-1 text-xs bg-blue-100 text-blue-800 rounded-full">
                            {artwork.medium_category}
                          </span>
                        )}
                        {artwork.style_category && (
                          <span className="px-2 py-1 text-xs bg-purple-100 text-purple-800 rounded-full">
                            {artwork.style_category}
                          </span>
                        )}
                        {artwork.subject_category && (
                          <span className="px-2 py-1 text-xs bg-green-100 text-green-800 rounded-full">
                            {artwork.subject_category}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {resaleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold">List Artwork for Resale</h3>
              <button onClick={() => setResaleModalOpen(false)}><X className="w-6 h-6 text-gray-500" /></button>
            </div>
            
            <form onSubmit={handleListForSale}>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">Set Price (ETH)</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <span className="text-gray-500 sm:text-sm">Ξ</span>
                  </div>
                  <input
                    type="number"
                    step="0.0001"
                    min="0"
                    required
                    className="block w-full pl-7 pr-12 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                    value={resalePrice}
                    onChange={(e) => setResalePrice(e.target.value)}
                  />
                </div>
              </div>
              
              <div className="flex gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setResaleModalOpen(false)}
                  className="flex-1 py-2 px-4 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2 px-4 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
                >
                  <span className="text-white">{isSubmitting ? 'Listing...' : 'Confirm Listing'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default MyArtworks;