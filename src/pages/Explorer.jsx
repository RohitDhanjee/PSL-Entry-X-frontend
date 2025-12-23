import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useWeb3 } from "../context/Web3Context";
import { useAuth } from "../context/AuthContext";
import { artworksAPI, recommendationAPI } from "../services/api";
import {
  Palette,
  Search,
  Filter,
  ArrowRight,
  ShoppingCart,
  FileText,
  Sparkles,
  History,
  TrendingUp,
  Wallet,
  CreditCard,
  Database,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner";
import toast from "react-hot-toast";
import { CurrencyConverter, ArtworkStatus } from "../utils/currencyUtils"; // Moved this import up

// ArtworkCard component definition - moved before Explorer component
const ArtworkCard = ({ artwork, currentAccount, isRecommended, currentUserId }) => {
  // ✅ Check ownership for both crypto (owner_address) and PayPal (owner_id) artworks
  const isCryptoOwner = 
    currentAccount &&
    artwork.owner_address &&
    currentAccount.toLowerCase() === artwork.owner_address.toLowerCase();
  
  const isPayPalOwner = 
    currentUserId &&
    artwork.owner_id &&
    String(currentUserId).trim() === String(artwork.owner_id).trim();
  
  const isOwner = isCryptoOwner || isPayPalOwner;

  // Get image URL from database (GridFS) instead of IPFS
  const getImageUrl = () => {
    if (artwork.token_id) {
      const baseUrl = import.meta.env.VITE_BASE_URL_BACKEND || '';
      const cleanBaseUrl = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
      return `${cleanBaseUrl}/artwork/${artwork.token_id}/image`;
    }
    return null;
  };

  // Format price display with dual currency
  const formatArtworkPrice = (artwork) => {
    if (!artwork.price) return null;
    
    const ethPrice = artwork.price;
    const usdPrice = CurrencyConverter.ethToUsd(ethPrice);
    
    return (
      <div className="text-center">
        <p className="text-xs text-gray-500">Price</p>
        <p className="text-sm font-semibold text-gray-900">
          {CurrencyConverter.formatEth(ethPrice)}
        </p>
        <p className="text-xs text-gray-400">
          ≈ {CurrencyConverter.formatUsd(usdPrice)}
        </p>
      </div>
    );
  };

  const imageUrl = getImageUrl();

  // ✅ Add registration status badge (NEW: On-chain/Off-chain)
  const getRegistrationBadge = () => {
    const isOnChain = ArtworkStatus.isOnChainArtwork(artwork);
    const registrationMethod = ArtworkStatus.getRegistrationMethod(artwork);
    
    if (registrationMethod === "on-chain") {
      return (
        <span className="absolute top-2 right-2 bg-blue-500 text-white text-xs px-2 py-1 rounded flex items-center gap-1 z-20 whitespace-nowrap">
          <Wallet className="w-3 h-3" />
          On-chain
        </span>
      );
    } else {
      return (
        <span className="absolute top-2 right-2 bg-green-500 text-white text-xs px-2 py-1 rounded flex items-center gap-1 z-20 whitespace-nowrap">
          <CreditCard className="w-3 h-3" />
          Off-chain
        </span>
      );
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-200 hover:shadow-xl transition-all relative">
      {/* Recommended Badge - positioned on left to avoid overlap */}
      {isRecommended && (
        <div className="absolute top-2 left-2 z-30">
          <div className="bg-gradient-to-r from-purple-600 to-purple-700 text-white px-3 py-1.5 rounded-full text-xs font-bold flex items-center shadow-lg border-2 border-white">
            <Sparkles className="w-3.5 h-3.5 mr-1.5 animate-pulse" />
            FOR YOU
          </div>
        </div>
      )}
      
      <div className="bg-gray-100 h-48 flex items-center justify-center relative">
        {imageUrl ? (
          <>
            {/* Registration Badge - top right */}
            {getRegistrationBadge()}
            {/* DB Badge - below registration badge */}
            <div className="absolute top-10 right-2 z-20">
              <div className="bg-blue-500 text-white text-xs px-2 py-1 rounded-full flex items-center shadow-md">
                <Database className="w-3 h-3 mr-1" />
                DB
              </div>
            </div>
            <img
              src={imageUrl}
              alt={artwork.title || `Artwork ${artwork.token_id}`}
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
            <Palette className="w-16 h-16 text-gray-400 mx-auto mb-2" />
            <p className="text-sm text-gray-500">Artwork #{artwork.token_id}</p>
            <p className="text-xs text-gray-400">{artwork.title}</p>
          </div>
        )}
      </div>
      <div className="p-6">
        <div className="flex justify-between items-start mb-2">
          <h3 className="text-lg font-semibold text-gray-900">
            {artwork.title || `Artwork #${artwork.token_id}`}
          </h3>
          <span
            className={`px-2 py-1 text-xs rounded-full ${
              artwork.is_licensed
                ? "bg-green-100 text-green-800"
                : "bg-gray-100 text-gray-800"
            }`}
          >
            {artwork.is_licensed ? "Licensed" : "Available"}
          </span>
        </div>
        <p className="text-sm text-gray-500 mb-4 line-clamp-2">
          {artwork.description || "No description available"}
        </p>
        
        {/* Creator, Price, and Royalty in one line */}
        <div className="flex justify-between items-center mb-4">
          <div className="text-center flex-1">
            <p className="text-xs text-gray-500">Creator</p>
            <p className="text-sm font-mono">
              {artwork.creator_address 
                ? `${artwork.creator_address.substring(0, 6)}...${artwork.creator_address.substring(38)}`
                : artwork.creator_id || "N/A"}
            </p>
          </div>
          
          {/* Price in the middle */}
          {artwork.price && (
            <div className="text-center flex-1 mx-6">
              {formatArtworkPrice(artwork)}
            </div>
          )}
          
          <div className="text-center flex-1">
            <p className="text-xs text-gray-500">Royalty</p>
            <p className="text-sm font-semibold">
              {artwork.royalty_percentage
                ? `${(artwork.royalty_percentage / 100).toFixed(2)}%`
                : "N/A"}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2">
          <Link
            to={`/artwork/${artwork.token_id}`}
            className="flex-1 inline-flex items-center justify-center text-sm font-medium text-purple-600 hover:text-purple-800 border border-purple-200 rounded-lg px-3 py-2 hover:bg-purple-50 transition-colors"
          >
            View details <ArrowRight className="w-4 h-4 ml-1" />
          </Link>

          {isOwner ? (
            <div className="inline-flex items-center justify-center px-3 py-2 text-sm font-medium text-blue-700 bg-blue-100 border border-blue-300 rounded-lg">
              This is your artwork
            </div>
          ) : (
            <>
              <Link
                to={`/sale/${artwork.token_id}`}
                className="inline-flex items-center justify-center px-3 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                title="Purchase this artwork"
              >
                <ShoppingCart className="w-4 h-4 mr-1" />
                Buy
              </Link>

              <Link
                to={`/license/${artwork.token_id}`}
                className="inline-flex items-center justify-center px-3 py-2 text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 rounded-lg transition-colors"
                title="Purchase a license for this artwork"
              >
                <FileText className="w-4 h-4 mr-1" />
                License
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// Main Explorer component
const Explorer = () => {
  const { account, isCorrectNetwork } = useWeb3();
  const { isAuthenticated, user } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  
  // All artworks data
  const [allArtworks, setAllArtworks] = useState([]);
  const [recommendedArtworks, setRecommendedArtworks] = useState([]);
  
  // Display data (merged: recommended first + remaining artworks)
  const [displayedArtworks, setDisplayedArtworks] = useState([]);
  
  const [searchTerm, setSearchTerm] = useState("");
  const [filters, setFilters] = useState({
    licensed: "all",
    royalty: "all",
  });
  const [viewMode, setViewMode] = useState("unified"); // "unified" or "search"
  const [hasRecommendations, setHasRecommendations] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [recommendationAttempts, setRecommendationAttempts] = useState(0);
  
  // ✅ Registration method filter state (on-chain/off-chain)
  const [activeRegistrationFilter, setActiveRegistrationFilter] = useState("all"); // "all", "on-chain", "off-chain"
  const [artworkCounts, setArtworkCounts] = useState({ total: 0, crypto: 0, paypal: 0 });
  
  // ✅ Ref to track if initial load has completed (prevent filter useEffect from running on mount)
  const isInitialMount = useRef(true);
  
  // Helper to extract user ID from various sources
  const getEffectiveUserId = () => {
    // Priority 1: Direct user ID from auth context
    if (user?.id) {
      console.log('✅ Using user.id from auth context:', user.id);
      return user.id;
    }
    
    // Priority 2: Check for user ID in different properties
    if (user?._id) {
      console.log('✅ Using user._id from auth context:', user._id);
      return user._id;
    }
    
    // Priority 3: Extract from JWT token if available
    const token = localStorage.getItem('token') || sessionStorage.getItem('token');
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        const userIdFromToken = payload.userId || payload.user_id || payload.sub || payload.id;
        if (userIdFromToken) {
          console.log('✅ Using user ID from JWT token:', userIdFromToken);
          return userIdFromToken;
        }
      } catch (error) {
        console.error('Error decoding token:', error);
      }
    }
    
    // Priority 4: Use wallet address as fallback (if your backend supports it)
    if (account) {
      console.log('⚠️ Using wallet address as user ID fallback:', account);
      return account.toLowerCase();
    }
    
    console.log('❌ No user ID available from any source');
    return null;
  };

  // Fetch all artworks
  // ✅ Fetch artwork counts
  const fetchArtworkCounts = async () => {
    try {
      console.log("🔄 Fetching artwork counts...");
      const counts = await artworksAPI.getCounts();
      console.log("✅ Artwork counts received:", counts);
      setArtworkCounts(counts);
      return counts;
    } catch (error) {
      console.error("❌ Error fetching artwork counts:", error);
      toast.error("Failed to load artwork counts");
      return { total: 0, on_chain: 0, off_chain: 0, crypto: 0, paypal: 0 };
    }
  };

  const fetchAllArtworks = async () => {
    try {
      // ✅ Filter by registration_method (on-chain/off-chain) using is_on_chain parameter
      // ✅ Further reduced page size for much faster initial load
      const params = { page: 1, size: 20 }; // Reduced to 15 for faster loading
      if (activeRegistrationFilter === "on-chain") {
        params.is_on_chain = true;
      } else if (activeRegistrationFilter === "off-chain") {
        params.is_on_chain = false;
      }
      
      const response = await artworksAPI.getAll(params);
      
      // ✅ Handle multiple response formats - simplified
      let artworks = [];
      if (Array.isArray(response)) {
        artworks = response;
      } else if (response?.data) {
        artworks = Array.isArray(response.data) ? response.data : [];
      } else if (response?.artworks) {
        artworks = Array.isArray(response.artworks) ? response.artworks : [];
      } else if (response?.results) {
        artworks = Array.isArray(response.results) ? response.results : [];
      }
      
      // ✅ Filter out artworks that are not for sale (is_for_sale = false)
      // Backend should already filter, but add frontend filter as safety check
      const artworksForSale = artworks.filter(artwork => {
        return artwork && artwork.is_for_sale !== false;
      });
      
      setAllArtworks(artworksForSale);
      return artworksForSale;
    } catch (error) {
      // Only show error toast if it's not a network error or if it's a real API error
      if (error.response?.status !== 401) {
        toast.error("Failed to load artworks. Please try refreshing the page.");
      }
      
      // Return empty array to prevent crashes
      setAllArtworks([]);
      return [];
    }
  };

  // Fetch personalized recommendations (filtered by registration method)
  const fetchRecommendations = async (effectiveUserId = null) => {
    const userId = effectiveUserId || getEffectiveUserId();
    
    if (!userId) {
      console.log('⚠️ No user ID available - skipping recommendations');
      setRecommendedArtworks([]);
      setHasRecommendations(false);
      return [];
    }
    
    console.log(`🎯 Fetching recommendations for user: ${userId} (registration filter: ${activeRegistrationFilter})`);
    
    try {
      // ✅ Convert registration_method filter to backend API parameter
      // Note: Backend API still uses "payment_method" parameter name for backward compatibility,
      // but it actually filters by registration_method (on-chain/off-chain)
      let registrationFilterParam = null;
      if (activeRegistrationFilter === "on-chain") {
        registrationFilterParam = "crypto"; // Maps to on-chain artworks
      } else if (activeRegistrationFilter === "off-chain") {
        registrationFilterParam = "paypal"; // Maps to off-chain artworks
      }
      
      const response = await recommendationAPI.getRecommendations(userId, 10, registrationFilterParam);
      console.log('📦 Recommendations response:', response);
      
      // Handle different response formats
      let allRecommended = [];
      
      if (response?.recommendations) {
        // New format with categorized recommendations
        allRecommended = [
          ...(response.recommendations.recommended_for_you || []),
          ...(response.recommendations.search_based || []),
          ...(response.recommendations.purchase_based || []),
          ...(response.recommendations.upload_based || []),
          ...(response.recommendations.view_based || [])
        ];
      } else if (response?.results) {
        // Legacy format
        allRecommended = Array.isArray(response.results) ? response.results : [];
      } else if (Array.isArray(response)) {
        // Direct array response
        allRecommended = response;
      }
      
      console.log(`📊 Combined recommendations: ${allRecommended.length} artworks`);
      
      // ✅ Filter out invalid artworks and ensure they're for sale
      const validRecommended = allRecommended.filter(artwork => {
        if (!artwork) return false;
        // Must have an ID
        const hasId = artwork._id || artwork.id || artwork.token_id;
        if (!hasId) {
          console.warn('⚠️ Recommendation missing ID:', artwork);
          return false;
        }
        // Must be for sale
        if (artwork.is_for_sale === false) {
          console.debug('🚫 Filtered out recommendation not for sale:', artwork._id || artwork.id);
          return false;
        }
        return true;
      });
      
      // Remove duplicates from recommendations themselves
      const uniqueRecommended = validRecommended.filter((artwork, index, self) => {
        const artId = artwork._id || artwork.id || artwork.token_id?.toString();
        if (!artId) return false;
        return index === self.findIndex((a) => {
          const aId = a._id || a.id || a.token_id?.toString();
          return aId && aId.toString() === artId.toString();
        });
      });
      
      console.log(`✅ Unique valid recommendations: ${uniqueRecommended.length} artworks`);
      if (uniqueRecommended.length > 0) {
        console.log('🆔 Recommended artwork IDs:', uniqueRecommended.map(a => a._id || a.id || a.token_id));
      }
      
      // ✅ Debug: Log artwork status for recommendations
      if (uniqueRecommended.length > 0) {
        const onChainCount = uniqueRecommended.filter(art => ArtworkStatus.isOnChainArtwork(art)).length;
        const offChainCount = uniqueRecommended.filter(art => ArtworkStatus.isOffChainArtwork(art)).length;
        
        if (activeRegistrationFilter === "all") {
          console.log(`🔍 Recommendations breakdown (all filter): ${onChainCount} on-chain, ${offChainCount} off-chain artworks`);
        } else {
          console.log(`🔍 Checking ${uniqueRecommended.length} recommendations for registration filter: ${activeRegistrationFilter}`);
          console.log(`   Breakdown: ${onChainCount} on-chain, ${offChainCount} off-chain`);
        }
      }
      
      setRecommendedArtworks(uniqueRecommended);
      setHasRecommendations(uniqueRecommended.length > 0);
      return uniqueRecommended;
    } catch (error) {
      console.error("❌ Failed to fetch recommendations:", error);
      console.error("Recommendation error details:", {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status
      });
      
      // If it's a 404 or user not found, don't retry - this is normal for new users
      if (error.response?.status === 404) {
        console.log('👤 User not found in recommendation system - this is normal for new users');
        // Don't show toast for 404 - it's expected for new users
      } else if (error.response?.status !== 401) {
        // Only log warning, don't show error toast - recommendations are not critical
        console.warn('⚠️ Recommendations unavailable, continuing without them');
      }
      
      setRecommendedArtworks([]);
      setHasRecommendations(false);
      return [];
    }
  };

  // Merge recommendations with all artworks (recommended first, no duplicates) - OPTIMIZED
  const mergeArtworks = (recommended, all) => {
    // ✅ Filter out artworks that are not for sale
    const recommendedForSale = recommended.filter(art => art && art.is_for_sale !== false);
    const allForSale = all.filter(art => art && art.is_for_sale !== false);
    
    // Create a Set of recommended artwork IDs for fast lookup
    const recommendedIds = new Set();
    recommendedForSale.forEach(art => {
      const id = art._id || art.id;
      if (id) recommendedIds.add(id.toString());
    });
    
    // Filter out recommended artworks from all artworks
    const remainingArtworks = allForSale.filter(art => {
      const artId = art._id || art.id;
      return !artId || !recommendedIds.has(artId.toString());
    });
    
    // Merge: recommended first, then remaining
    return [...recommendedForSale, ...remainingArtworks];
  };

  // Perform semantic search
  const performSearch = async (query) => {
    if (!query.trim()) {
      // Reset to unified view
      setViewMode("unified");
      // ✅ Re-fetch artworks with current registration filter when resetting from search
      const artworks = await fetchAllArtworks();
      const merged = mergeArtworks(recommendedArtworks, artworks);
      applyFiltersToArtworks(merged);
      return;
    }

    setIsSearching(true);
    try {
      const response = await recommendationAPI.searchArtworks(query, 20);
      const searchResults = response.results || [];
      
      // ✅ Filter out artworks that are not for sale (is_for_sale = false)
      const searchResultsForSale = searchResults.filter(artwork => {
        return artwork.is_for_sale !== false;
      });
      
      setViewMode("search");
      applyFiltersToArtworks(searchResultsForSale);
      
      if (searchResults.length === 0) {
        toast.success("No artworks found matching your search");
      } else {
        toast.success(`Found ${searchResults.length} artworks`);
      }
    } catch (error) {
      console.error("Search failed:", error);
      toast.error("Search failed");
      // Fallback to local search
      handleLocalSearch(query);
    } finally {
      setIsSearching(false);
    }
  };

  // Fallback local search
  const handleLocalSearch = (query) => {
    const searchLower = query.toLowerCase();
    const results = allArtworks.filter((artwork) => {
      if (!artwork) return false;
      
      // ✅ Filter out artworks that are not for sale (is_for_sale = false)
      if (artwork.is_for_sale === false) return false;

      const title = artwork.title || "";
      const description = artwork.description || "";
      const creator = artwork.creator_address || "";
      const tokenId = artwork.token_id?.toString() || "";

      return (
        title.toLowerCase().includes(searchLower) ||
        description.toLowerCase().includes(searchLower) ||
        creator.toLowerCase().includes(searchLower) ||
        tokenId.includes(query)
      );
    });

    setViewMode("search");
    applyFiltersToArtworks(results);
    
    if (results.length === 0) {
      toast.success("No artworks found matching your search");
    } else {
      toast.success(`Found ${results.length} artworks`);
    }
  };

  // Apply filters to artworks with duplicate protection - OPTIMIZED
  const applyFiltersToArtworks = (artworks) => {
    if (!artworks || artworks.length === 0) {
      setDisplayedArtworks([]);
      return;
    }

    let results = artworks;

    // ✅ Filter out artworks that are not for sale
    results = results.filter(artwork => artwork && artwork.is_for_sale !== false);

    // Remove duplicates by ID (optimized with Map for O(n) instead of O(n²))
    const seenIds = new Map();
    const uniqueResults = [];
    
    for (const artwork of results) {
      const artId = artwork?._id || artwork?.id;
      if (!artId) continue;
      
      const idStr = artId.toString();
      if (!seenIds.has(idStr)) {
        seenIds.set(idStr, true);
        uniqueResults.push(artwork);
      }
    }
    
    results = uniqueResults;

    // ✅ Registration method filter (On-chain/Off-chain)
    // Filter is already applied in fetchAllArtworks and fetchRecommendations
    // But apply it here as a safety check for merged artworks
    // IMPORTANT: Always preserve recommendations since they're already filtered by backend
    if (activeRegistrationFilter !== "all") {
      const beforeFilter = results.length;
      const recommendedIds = new Set(recommendedArtworks.map(art => {
        const id = art._id || art.id;
        return id ? id.toString() : null;
      }).filter(id => id !== null));
      
      // Separate recommended and non-recommended artworks
      const recommendedArtworksList = [];
      const otherArtworks = [];
      
      for (const artwork of results) {
        const artworkId = (artwork._id || artwork.id)?.toString();
        const isRecommended = artworkId && recommendedIds.has(artworkId);
        
        if (isRecommended) {
          // Always include recommendations (they're already filtered by backend)
          recommendedArtworksList.push(artwork);
          console.log(`✅ Preserving recommended artwork: ${artwork.title || artwork._id}`, {
            is_on_chain: artwork.is_on_chain,
            registration_method: artwork.registration_method,
            payment_method: artwork.payment_method,
            isOffChain: ArtworkStatus.isOffChainArtwork(artwork),
            isOnChain: ArtworkStatus.isOnChainArtwork(artwork)
          });
        } else {
          // Filter non-recommended artworks by registration_method
          let shouldInclude = true;
          
          if (activeRegistrationFilter === "on-chain") {
            shouldInclude = ArtworkStatus.isOnChainArtwork(artwork);
            if (!shouldInclude) {
              console.debug(`🚫 Filtered out off-chain artwork: ${artwork.title || artwork._id}`);
            }
          } else if (activeRegistrationFilter === "off-chain") {
            shouldInclude = ArtworkStatus.isOffChainArtwork(artwork);
            if (!shouldInclude) {
              console.warn(`🚫 Filtered out on-chain artwork from off-chain filter: ${artwork.title || artwork._id}`, {
                is_on_chain: artwork.is_on_chain,
                registration_method: artwork.registration_method
              });
            }
          }
          
          if (shouldInclude) {
            otherArtworks.push(artwork);
          }
        }
      }
      
      // Merge: recommended first, then filtered others
      results = [...recommendedArtworksList, ...otherArtworks];
      
      const afterFilter = results.length;
      if (beforeFilter !== afterFilter) {
        console.log(`🔍 Registration filter "${activeRegistrationFilter}": ${beforeFilter} → ${afterFilter} artworks (${recommendedArtworksList.length} recommended preserved)`);
      }
    }

    if (filters.licensed !== "all") {
      const isLicensed = filters.licensed === "licensed";
      results = results.filter(
        (artwork) => artwork?.is_licensed === isLicensed
      );
    }

    if (filters.royalty !== "all") {
      results = results.filter((artwork) => {
        if (!artwork || !artwork.royalty_percentage) return false;
        const royalty = artwork.royalty_percentage / 100;
        switch (filters.royalty) {
          case "low":
            return royalty < 5;
          case "medium":
            return royalty >= 5 && royalty < 15;
          case "high":
            return royalty >= 15;
          default:
            return true;
        }
      });
    }

    setDisplayedArtworks(results);
  };

  // Handle search input with debounce
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (searchTerm.trim()) {
        performSearch(searchTerm);
      } else if (viewMode === "search") {
        // Reset to unified view
        setViewMode("unified");
        // ✅ Re-fetch artworks with current registration filter when resetting from search
        fetchAllArtworks().then((artworks) => {
          const merged = mergeArtworks(recommendedArtworks, artworks);
          applyFiltersToArtworks(merged);
        });
      }
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [searchTerm]);

  // Initial load - optimized for speed
  useEffect(() => {
    let isMounted = true;
    
    const initializeExplorer = async () => {
      if (!isMounted) return;
      setIsLoading(true);
      
      try {
        // ✅ OPTIMIZATION: Fetch artworks FIRST (critical), counts can wait
        // Don't wait for counts - show artworks immediately
        const artworksPromise = fetchAllArtworks();
        const countsPromise = fetchArtworkCounts(); // Fire and forget
        
        // Wait only for artworks
        const artworksData = await artworksPromise;
        
        if (!isMounted) return;
        
        // ✅ Show artworks IMMEDIATELY - don't wait for anything else
        if (artworksData.length > 0) {
          // Simple merge without recommendations for now
          const merged = mergeArtworks([], artworksData);
          applyFiltersToArtworks(merged);
        }
        
        setIsLoading(false); // ✅ Show artworks immediately
        
        // Handle counts in background (non-blocking)
        countsPromise.catch(() => {
          // Silently fail - counts are not critical
        });
        
        // ✅ Load recommendations in background (non-blocking)
        const effectiveUserId = getEffectiveUserId();
        if (effectiveUserId && isMounted) {
          // Don't await - let it run in background
          fetchRecommendations(effectiveUserId).then(recommended => {
            if (!isMounted) return;
            if (recommended.length > 0) {
              // Re-merge with recommendations now that they're loaded
              const merged = mergeArtworks(recommended, artworksData.length > 0 ? artworksData : allArtworks);
              applyFiltersToArtworks(merged);
            }
          }).catch(() => {
            // Silently fail - recommendations are not critical
          });
        }
        
      } catch (error) {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    initializeExplorer();
    
    // Mark initial mount as complete after initialization
    const timeoutId = setTimeout(() => {
      isInitialMount.current = false;
    }, 500);
    
    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
    };
  }, [user?.id, isAuthenticated, account]);

  // Retry recommendations if needed
  useEffect(() => {
    const retryRecommendations = async () => {
      if (isAuthenticated && user?.id && allArtworks.length > 0 && 
          !hasRecommendations && recommendationAttempts < 3) {
        
        console.log('🔄 Retrying recommendations... Attempt:', recommendationAttempts + 1);
        setRecommendationAttempts(prev => prev + 1);
        
        const effectiveUserId = getEffectiveUserId();
        if (effectiveUserId) {
          const recommended = await fetchRecommendations(effectiveUserId);
          if (recommended.length > 0) {
            const merged = mergeArtworks(recommended, allArtworks);
            applyFiltersToArtworks(merged);
          }
        }
        
        // Add delay between retries
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    };

    retryRecommendations();
  }, [user?.id, isAuthenticated, allArtworks.length, hasRecommendations]);

  // ✅ Re-fetch counts, artworks, and recommendations when registration filter changes
  useEffect(() => {
    // Skip on initial mount (handled by initial load useEffect)
    if (isInitialMount.current) {
      console.log('⏭️ Skipping filter change on initial mount');
      return;
    }
    
    // Don't run if artworks haven't been loaded yet
    if (allArtworks.length === 0) {
      console.log('⏳ Artworks not loaded yet, waiting for initial load...');
      return;
    }
    
    const refetchData = async () => {
      try {
        // ✅ Always re-fetch counts when filter changes to ensure accuracy
        console.log('🔄 Registration filter changed to:', activeRegistrationFilter);
        
        // ✅ OPTIMIZATION: Fetch counts and artworks in parallel
        const [artworksResult, countsResult] = await Promise.allSettled([
          fetchAllArtworks(),
          fetchArtworkCounts()
        ]);
        
        let artworks = [];
        if (artworksResult.status === 'fulfilled') {
          artworks = artworksResult.value;
          console.log(`📚 Re-fetched ${artworks.length} artworks with registration filter: ${activeRegistrationFilter}`);
        } else {
          console.error('❌ Failed to fetch artworks:', artworksResult.reason);
          toast.error('Failed to update filter');
          return;
        }
        
        if (countsResult.status === 'rejected') {
          console.warn('⚠️ Failed to fetch counts:', countsResult.reason);
        }
        
        // ✅ Update allArtworks state immediately to prevent stale data
        setAllArtworks(artworks);
        
        if (viewMode === "unified") {
          if (isAuthenticated) {
            const effectiveUserId = getEffectiveUserId();
            if (effectiveUserId) {
              console.log('🔄 Re-fetching recommendations for new filter...');
              // ✅ Show artworks immediately, load recommendations in background
              const merged = mergeArtworks([], artworks); // Show artworks first
              applyFiltersToArtworks(merged);
              
              // Load recommendations in background
              fetchRecommendations(effectiveUserId).then(recommended => {
                if (recommended.length > 0) {
                  const mergedWithRecs = mergeArtworks(recommended, artworks);
                  applyFiltersToArtworks(mergedWithRecs);
                }
              }).catch(error => {
                console.warn('⚠️ Recommendations failed:', error);
              });
            } else {
              // If no user, just re-apply filters to existing artworks
              const merged = mergeArtworks(recommendedArtworks, artworks);
              applyFiltersToArtworks(merged);
            }
          } else {
            // If not authenticated, just re-apply filters
            const merged = mergeArtworks(recommendedArtworks, artworks);
            applyFiltersToArtworks(merged);
          }
        }
      } catch (error) {
        console.error('❌ Error refetching data for filter change:', error);
        toast.error('Failed to update filter');
      }
    };
    
    refetchData();
  }, [activeRegistrationFilter, viewMode, isAuthenticated]);

  // Apply filters when filters (licensed/royalty) change
  // Note: This doesn't re-fetch artworks, just re-applies the filter logic
  useEffect(() => {
    if (viewMode === "unified") {
      // ✅ Use current allArtworks state (should already be filtered by activeRegistrationFilter)
      const merged = mergeArtworks(recommendedArtworks, allArtworks);
      applyFiltersToArtworks(merged);
    } else if (viewMode === "search") {
      // Reapply filters to current displayed artworks
      applyFiltersToArtworks(displayedArtworks);
    }
  }, [filters]);

  const resetFilters = () => {
    setSearchTerm("");
    setFilters({ licensed: "all", royalty: "all" });
    setViewMode("unified");
    const merged = mergeArtworks(recommendedArtworks, allArtworks);
    applyFiltersToArtworks(merged);
  };

  // Track artwork view when user clicks on artwork
  const handleArtworkClick = async (artworkId) => {
    const effectiveUserId = getEffectiveUserId();
    if (effectiveUserId) {
      await recommendationAPI.trackArtworkView(artworkId);
    }
  };

  // Check if an artwork is recommended
  const isRecommended = (artworkId) => {
    if (!artworkId) return false;
    
    const artworkIdStr = artworkId.toString();
    const recommended = recommendedArtworks.some(art => {
      const artId = art._id || art.id;
      return artId ? artId.toString() === artworkIdStr : false;
    });
    
    return recommended;
  };

  // Debug: Check for duplicates before rendering
  useEffect(() => {
    if (displayedArtworks.length > 0) {
      const duplicateIds = displayedArtworks
        .map(a => a._id || a.id)
        .filter((id, index, self) => self.indexOf(id) !== index && id !== undefined);
      
      if (duplicateIds.length > 0) {
        console.warn('🚨 DUPLICATES FOUND IN DISPLAY:', duplicateIds);
      } else {
        console.log('✅ No duplicates in displayed artworks');
      }
    }
  }, [displayedArtworks]);

  return (
    <div className="bg-white min-h-screen">
      {/* Hero Section */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-purple-900 to-purple-700 opacity-90"></div>
        <div
          className="absolute inset-0 bg-cover bg-center opacity-20"
          style={{
            backgroundImage:
              "url('https://images.pexels.com/photos-373965/pexels-photo-373965.jpeg?auto=compress&cs=tinysrgb&w=1600')",
          }}
        ></div>
        <div className="relative max-w-4xl mx-auto py-20 px-6 text-center">
          <h1 className="text-4xl font-extrabold text-white mb-4">
            Artwork Explorer
          </h1>
          <p className="text-lg text-purple-100 max-w-2xl mx-auto">
            Discover amazing artworks with AI-powered recommendations and search.
          </p>
          <p className="text-md text-purple-200 mt-2">
            {viewMode === "search" 
              ? `Search results for "${searchTerm}"`
              : hasRecommendations
              ? `${recommendedArtworks.length} personalized recommendations • ${artworkCounts.total} total artworks available`
              : isAuthenticated
              ? `${artworkCounts.total} artworks in our collection • Explore to get recommendations!`
              : `${artworkCounts.total} artworks in our collection • Sign in for personalized recommendations`
            }
          </p>

          {isAuthenticated && (
            <div className="mt-6">
              <Link
                to="/dashboard/upload"
                className="inline-flex items-center px-8 py-3 text-lg font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-md"
              >
                Register Artwork
                <ArrowRight className="ml-2 w-5 h-5" />
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Recommendations Info Banner */}
      {hasRecommendations && viewMode === "unified" ? (
        <div className="max-w-6xl mx-auto px-6 mt-8 mb-4">
          <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
            <div className="flex items-center text-purple-800">
              <Sparkles className="w-5 h-5 mr-2" />
              <span className="font-medium">
                Showing {recommendedArtworks.length} personalized recommendations ({activeRegistrationFilter === "all" ? "all artworks" : activeRegistrationFilter === "on-chain" ? "on-chain" : activeRegistrationFilter === "off-chain" ? "off-chain" : activeRegistrationFilter}) first, followed by other artworks
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-8"></div>
      )}

      {/* Search + Filters */}
      <div className="max-w-6xl mx-auto px-6 mb-8">
        <div className="flex flex-col md:flex-row gap-4 bg-white p-4 rounded-lg shadow-md">
          <div className="relative flex-grow">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-5 w-5 text-gray-600" />
            </div>
            <input
              type="text"
              placeholder="Search by title, description, creator, or token ID..."
              className="block w-full pl-10 pr-3 py-3 border border-gray-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {isSearching && (
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                <LoadingSpinner size="small" />
              </div>
            )}
          </div>
          <div className="flex gap-2 flex-wrap">
            <select
              className="text-sm border border-gray-400 rounded-md px-3 py-2 bg-white"
              value={activeRegistrationFilter}
              onChange={(e) => setActiveRegistrationFilter(e.target.value)}
            >
              <option value="all">All Types {artworkCounts.total > 0 ? `(${artworkCounts.total})` : ''}</option>
              <option value="on-chain">On-chain {(artworkCounts.on_chain || artworkCounts.crypto) > 0 ? `(${artworkCounts.on_chain || artworkCounts.crypto})` : ''}</option>
              <option value="off-chain">Off-chain {(artworkCounts.off_chain || artworkCounts.paypal) > 0 ? `(${artworkCounts.off_chain || artworkCounts.paypal})` : ''}</option>
            </select>

            <select
              className="text-sm border border-gray-400 rounded-md px-3 py-2 bg-white"
              value={filters.licensed}
              onChange={(e) =>
                setFilters({ ...filters, licensed: e.target.value })
              }
            >
              <option value="all">All Licenses</option>
              <option value="licensed">Licensed Only</option>
              <option value="unlicensed">Unlicensed Only</option>
            </select>

            <select
              className="text-sm border border-gray-400 rounded-md px-3 py-2 bg-white"
              value={filters.royalty}
              onChange={(e) =>
                setFilters({ ...filters, royalty: e.target.value })
              }
            >
              <option value="all">All Royalties</option>
              <option value="low">Low (&lt;5%)</option>
              <option value="medium">Medium (5-15%)</option>
              <option value="high">High (&gt;15%)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Artwork Grid */}
      <div className="max-w-7xl mx-auto px-6 pb-16">
        {isLoading ? (
          <div className="flex justify-center p-12">
            <LoadingSpinner size="large" />
          </div>
        ) : displayedArtworks.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-lg shadow border border-gray-200">
            <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500 mb-4">
              {viewMode === "search" 
                ? `No artworks found for "${searchTerm}"`
                : "No artworks found matching your criteria"
              }
            </p>
            <button
              onClick={resetFilters}
              className="text-purple-600 hover:text-purple-800 font-medium"
            >
              {viewMode === "search" ? "Clear search" : "Clear all filters"}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
            {displayedArtworks.map((artwork) => (
              <div key={artwork._id || artwork.id} onClick={() => handleArtworkClick(artwork._id || artwork.id)}>
                <ArtworkCard
                  artwork={artwork}
                  currentAccount={account}
                  isRecommended={isRecommended(artwork._id || artwork.id)}
                  currentUserId={getEffectiveUserId()}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Explorer;