/**
 * PSL Smart-Ticketing Portal
 * ==========================
 * Hackathon Demo: Dynamic QR-based stadium entry system.
 * 
 * Features:
 * - View purchased PSL tickets
 * - Reveal dynamic QR code (60-second expiry)
 * - Auto-refresh QR before expiry
 * - Visual countdown timer
 */

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Ticket,
  QrCode,
  Shield,
  Clock,
  RefreshCw,
  CheckCircle,
  XCircle,
  MapPin,
  Calendar,
  Users,
  Loader2,
  AlertTriangle,
  ChevronRight,
  Smartphone,
  Send
} from "lucide-react";
import { useAuth } from "../../../context/AuthContext";
import { useWeb3 } from "../../../context/Web3Context";
import { pslAPI } from "../../../services/api";
import LoadingSpinner from "../../../components/common/LoadingSpinner";
import toast from "react-hot-toast";

const AUTHORIZED_PSL_ISSUERS = ["rohitdhanjee25@gmail.com", "admin@xdrm.com"];
const API_BASE_URL = import.meta.env.VITE_BASE_URL_BACKEND || "http://localhost:8000";
const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/v1\/?$/, "");

const normalizeTicketImageSource = (source) => {
  if (!source || typeof source !== "string") return "";

  const value = source.trim();
  if (!value) return "";

  // Metadata JSON links are not directly renderable in an <img> tag.
  if (value.includes("metadata.json")) return "";

  if (value.startsWith("data:")) return value;
  if (value.startsWith("ipfs://")) {
    return `https://ipfs.io/ipfs/${value.replace("ipfs://", "")}`;
  }
  if (/^https?:\/\//i.test(value)) return value;
  if (/^(Qm|bafy|bafk)/i.test(value)) return `https://ipfs.io/ipfs/${value}`;
  if (value.startsWith("/")) return `${BACKEND_ORIGIN}${value}`;
  if (value.startsWith("api/")) return `${BACKEND_ORIGIN}/${value}`;

  return value;
};

const formatMatchDate = (matchDateTime) => {
  if (!matchDateTime) return "";
  const parsed = new Date(matchDateTime);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString();
};

const formatMatchTime12Hour = (matchDateTime) => {
  if (!matchDateTime || typeof matchDateTime !== "string") return "";

  // Avoid fake 12:00 AM when input contains only date without a time component.
  const hasExplicitTime = /T\d{1,2}:\d{2}|\d{1,2}:\d{2}/.test(matchDateTime);
  if (!hasExplicitTime) return "";

  const parsed = new Date(matchDateTime);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: true });
  }

  // Fallback for plain HH:mm strings.
  const timeMatch = matchDateTime.match(/(\d{1,2}):(\d{2})/);
  if (!timeMatch) return "";

  const hour24 = Number(timeMatch[1]);
  const minute = timeMatch[2];
  if (Number.isNaN(hour24) || hour24 < 0 || hour24 > 23) return "";

  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${minute} ${suffix}`;
};

const PSLTicketPortal = () => {
  const { isAuthenticated, user } = useAuth();
  const isAuthorizedIssuer = !!user?.email && AUTHORIZED_PSL_ISSUERS.includes(user.email.toLowerCase());
  
  // State
  const [tickets, setTickets] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [qrData, setQrData] = useState(null);
  const [isRevealLoading, setIsRevealLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState(null);
  
  // Transfer State
  const [transferTicketObj, setTransferTicketObj] = useState(null);
  const [isTransferring, setIsTransferring] = useState(false);
  const { transferERC721Token, currentNetworkConfig, connected, connectWallet } = useWeb3();
  
  // Refs for intervals
  const countdownRef = useRef(null);
  const autoRefreshRef = useRef(null);

  // Fetch user's PSL tickets
  const fetchTickets = useCallback(async () => {
    // Don't fetch if not authenticated or user is not loaded yet
    if (!isAuthenticated || !user) {
      setIsLoading(false);
      return;
    }
    
    setIsLoading(true);
    setError(null);
    
    try {
      const response = await pslAPI.getMyTickets();
      setTickets(response?.data || []);
    } catch (err) {
      console.error("Failed to fetch tickets:", err);
      // Don't show error for 401 - interceptor handles logout
      if (err.response?.status !== 401) {
        setError("Failed to load tickets. Please try again.");
        toast.error("Failed to load tickets");
      }
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user]);

  // Reveal QR code for a ticket
  const revealQR = useCallback(async (ticket) => {
    if (isAuthorizedIssuer) {
      return;
    }

    // For owners, license_id might be null - use ticket_id instead
    const licenseId = ticket.license_id || ticket.ticket_id;
    
    setIsRevealLoading(true);
    setSelectedTicket(ticket);
    
    try {
      const response = await pslAPI.revealTicket({
        license_id: licenseId,
        ticket_id: ticket.ticket_id
      });
      
      setQrData(response.data);
      setCountdown(response.data.seconds_remaining);
      toast.success("🎫 QR Code revealed!");
      
      // Start countdown
      startCountdown(response.data.seconds_remaining);
      
    } catch (err) {
      console.error("Failed to reveal QR:", err);
      const errorMsg = err.response?.data?.detail || err.message || "Failed to reveal ticket";
      toast.error(errorMsg);
      setSelectedTicket(null);
    } finally {
      setIsRevealLoading(false);
    }
  }, [isAuthorizedIssuer]);

  // Start countdown timer
  const startCountdown = (seconds) => {
    // Clear existing interval
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
    }
    
    setCountdown(seconds);
    
    countdownRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          // Auto-refresh QR when timer hits 0
          if (selectedTicket) {
            refreshQR();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // Refresh QR code
  const refreshQR = useCallback(async () => {
    if (!selectedTicket) return;
    
    // For owners, license_id might be null - use ticket_id instead
    const licenseId = selectedTicket.license_id || selectedTicket.ticket_id;
    
    try {
      const response = await pslAPI.revealTicket({
        license_id: licenseId,
        ticket_id: selectedTicket.ticket_id
      });
      
      setQrData(response.data);
      setCountdown(response.data.seconds_remaining);
      startCountdown(response.data.seconds_remaining);
      
    } catch (err) {
      console.error("Failed to refresh QR:", err);
      const errorMsg = err.response?.data?.detail || err.message || "Failed to refresh QR. Please try again.";
      toast.error(errorMsg);
    }
  }, [selectedTicket]);

  // Close QR modal
  const closeQRModal = () => {
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
    }
    setSelectedTicket(null);
    setQrData(null);
    setCountdown(0);
  };

  // Handle Ticket Transfer
  const handleTransfer = async (recipientWallet, resalePrice, originalPrice = 0) => {
    if (!transferTicketObj) return;
    
    if (!connected) {
      toast.error("Please connect your wallet first");
      await connectWallet();
      return;
    }

    setIsTransferring(true);
    
    try {
      // 1. Web3 transfer (Metamask)
      const tokenId = transferTicketObj.token_id;
      
      if (tokenId === undefined || tokenId === null) {
        toast.error("Error: This ticket has no Token ID registered on-chain.");
        setIsTransferring(false);
        return;
      }

      const contractAddress = currentNetworkConfig.contractAddress;
      console.log(`🚀 Starting transfer for Token #${tokenId} on ${contractAddress}`);
      
      const transferRes = await transferERC721Token(
        contractAddress, 
        recipientWallet, 
        tokenId
      );
      
      // 2. Sync with backend
      await pslAPI.transferTicketSync(transferTicketObj.ticket_id, {
        recipient_wallet: recipientWallet,
        tx_hash: transferRes.transactionHash,
        resale_price: parseFloat(resalePrice) || 0,
        original_price: parseFloat(originalPrice) || 0
      });
      
      toast.success("Ticket Transferred Successfully!");
      setTransferTicketObj(null);
      fetchTickets(); // Refresh
    } catch (err) {
      console.error("Transfer failed:", err);
    } finally {
      setIsTransferring(false);
    }
  };

  // Effects
  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
      if (autoRefreshRef.current) clearInterval(autoRefreshRef.current);
    };
  }, []);

  // Format countdown display
  const formatCountdown = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Get countdown color based on time remaining
  const getCountdownColor = (seconds) => {
    if (seconds <= 10) return "text-red-500";
    if (seconds <= 30) return "text-yellow-500";
    return "text-green-500";
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-gradient-to-r from-green-500 to-emerald-600 rounded-lg">
            <Ticket className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900">PSL Fan Hub</h1>
          <span className="px-3 py-1 bg-amber-100 text-amber-700 text-xs font-semibold rounded-full border border-amber-200">
            DEMO
          </span>
        </div>
        <p className="text-slate-600 text-base">
          {isAuthorizedIssuer
            ? "Your uploaded PSL ticket records"
            : "Your secure PSL match tickets with DRM-protected entry passes"}
        </p>
      </div>

      {/* Security Banner */}
      {isAuthorizedIssuer ? (
        <div className="mb-6 p-4 bg-gradient-to-r from-emerald-50 to-green-50 border border-emerald-200 rounded-2xl shadow-sm">
          <div className="flex items-start gap-3">
            <Ticket className="w-5 h-5 text-emerald-600 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-emerald-700">Issuer Record View</h3>
              <p className="text-sm text-slate-600 mt-1">
                You are viewing uploaded PSL ticket records. QR reveal is disabled for authorized uploaders.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="mb-6 p-5 bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-200 rounded-2xl shadow-sm">
          <div className="flex items-start gap-3">
            <Shield className="w-5 h-5 text-sky-600 mt-0.5" />
            <div>
              <h3 className="text-lg font-semibold text-sky-700">Dynamic QR Protection</h3>
              <p className="text-sm text-slate-600 mt-1">
                Your entry QR code refreshes every 60 seconds. Screenshots become useless - 
                only the verified owner can reveal a valid code at the gate.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl">
          <div className="flex items-center gap-2 text-red-400">
            <AlertTriangle className="w-5 h-5" />
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* Tickets Grid */}
      {tickets.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200 shadow-sm">
          <Ticket className="w-16 h-16 text-slate-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-slate-700 mb-2">No Tickets Found</h3>
          <p className="text-slate-500 text-sm">
            Your purchased or uploaded PSL tickets will appear here
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {tickets.map((ticket) => (
            <TicketCard 
              key={ticket.ticket_id}
              ticket={ticket}
              onReveal={() => revealQR(ticket)}
              onTransferClick={() => setTransferTicketObj(ticket)}
              isAuthorizedIssuer={isAuthorizedIssuer}
              isLoading={isRevealLoading && selectedTicket?.ticket_id === ticket.ticket_id}
            />
          ))}
        </div>
      )}

      {/* QR Reveal Modal */}
      {!isAuthorizedIssuer && selectedTicket && qrData && (
        <QRRevealModal
          ticket={selectedTicket}
          qrData={qrData}
          countdown={countdown}
          onClose={closeQRModal}
          onRefresh={refreshQR}
          formatCountdown={formatCountdown}
          getCountdownColor={getCountdownColor}
        />
      )}

      {/* Transfer Modal */}
      {transferTicketObj && (
        <TransferModal
          ticket={transferTicketObj}
          isOpen={!!transferTicketObj}
          onClose={() => setTransferTicketObj(null)}
          onTransfer={handleTransfer}
          isTransferring={isTransferring}
        />
      )}
    </div>
  );
};

// Ticket Card Component
const TicketCard = ({ ticket, onReveal, onTransferClick, isLoading, isAuthorizedIssuer }) => {
  const isRedeemed = ticket.is_redeemed;
  const isIssuerView = isAuthorizedIssuer === true;
  const [imageFailed, setImageFailed] = useState(false);
  const normalizedImageUrl = !imageFailed
    ? normalizeTicketImageSource(ticket.image_url || ticket.metadata_uri)
    : "";
  const matchTime = formatMatchTime12Hour(ticket.match_datetime);
  
  return (
    <div className={`
      relative overflow-hidden rounded-2xl border transition-all duration-300
      ${isRedeemed 
        ? 'bg-slate-100 border-slate-200 opacity-70' 
        : 'bg-white border-slate-200 hover:border-emerald-300 hover:shadow-xl hover:shadow-emerald-100/70'
      }
    `}>
      {/* Ticket Image */}
      <div className="relative h-52 bg-gradient-to-br from-emerald-500 to-green-600 overflow-hidden">
        {normalizedImageUrl ? (
          <img 
            src={normalizedImageUrl}
            alt={ticket.title}
            className="w-full h-full object-cover"
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-white/80 bg-gradient-to-br from-emerald-500 to-green-700">
            <Ticket className="w-14 h-14 text-white/70 mb-2" />
            <p className="text-sm font-medium px-4 text-center truncate w-full">{ticket.title || "PSL Match Ticket"}</p>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/15 via-transparent to-transparent" />
        
        {/* Status Badge */}
        <div className={`
          absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-semibold
          ${isRedeemed 
            ? 'bg-slate-800/85 text-slate-200' 
            : 'bg-emerald-500/95 text-white'
          }
        `}>
          {isRedeemed ? 'Used' : 'Valid'}
        </div>
      </div>

      {/* Ticket Info */}
      <div className="p-4">
        <h3 className="font-semibold text-slate-900 mb-2 truncate">{ticket.title}</h3>
        
        <div className="space-y-2 text-sm text-slate-600 mb-4">
          {ticket.match_info && (
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" />
              <span className="truncate">{ticket.match_info}</span>
            </div>
          )}
          {ticket.seat_number && (
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-600" />
              <span>Seat {ticket.seat_number} {ticket.stand && `• ${ticket.stand}`}</span>
            </div>
          )}
          {ticket.match_datetime && (
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-600" />
              <span>{formatMatchDate(ticket.match_datetime)}</span>
            </div>
          )}
          {matchTime && (
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-600" />
              <span>{matchTime}</span>
            </div>
          )}
        </div>

        {/* Action */}
        {isIssuerView ? (
          <div className="w-full py-3 px-4 rounded-xl font-medium bg-slate-100 text-slate-600 text-center border border-slate-200">
            Uploaded Ticket Record
          </div>
        ) : (
          <div className="flex flex-col gap-2 relative">
            <button
              onClick={onReveal}
              disabled={isRedeemed || isLoading}
              className={`
                w-full py-3 px-4 rounded-xl font-medium transition-all duration-200
                flex items-center justify-center gap-2
                ${isRedeemed
                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  : 'bg-gradient-to-r from-emerald-500 to-green-600 text-white hover:from-emerald-600 hover:to-green-700 hover:shadow-lg hover:shadow-emerald-200'
                }
              `}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : isRedeemed ? (
                <>
                  <XCircle className="w-4 h-4" />
                  <span>Already Used</span>
                </>
              ) : (
                <>
                  <QrCode className="w-4 h-4" />
                  <span>Reveal Pass</span>
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
            
            {!isRedeemed && (
              <button
                onClick={onTransferClick}
                disabled={isLoading}
                className="w-full py-2.5 px-4 rounded-xl font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>Transfer / Resell</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// QR Reveal Modal Component
const QRRevealModal = ({ 
  ticket, 
  qrData, 
  countdown, 
  onClose, 
  onRefresh,
  formatCountdown,
  getCountdownColor 
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-gray-900 rounded-3xl max-w-md w-full overflow-hidden border border-gray-700/50 shadow-2xl">
        {/* Header */}
        <div className="p-6 bg-gradient-to-r from-green-500 to-emerald-600 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Entry Pass</h2>
              <p className="text-sm text-green-100 opacity-80">{ticket.title}</p>
            </div>
            <div className="p-2 bg-white/20 rounded-full">
              <Ticket className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* QR Code Section */}
        <div className="p-6 flex flex-col items-center">
          {/* Countdown Timer */}
          <div className={`
            flex items-center gap-2 mb-4 px-4 py-2 rounded-full
            ${countdown <= 10 ? 'bg-red-500/20' : countdown <= 30 ? 'bg-yellow-500/20' : 'bg-green-500/20'}
          `}>
            <Clock className={`w-5 h-5 ${getCountdownColor(countdown)}`} />
            <span className={`font-mono text-xl font-bold ${getCountdownColor(countdown)}`}>
              {formatCountdown(countdown)}
            </span>
          </div>

          {/* QR Code */}
          <div className="bg-white p-4 rounded-2xl shadow-lg mb-4">
            <img 
              src={qrData.qr_code} 
              alt="Entry QR Code"
              className="w-48 h-48"
            />
          </div>

          {/* Security Notice */}
          <div className="flex items-center gap-2 text-xs text-gray-400 mb-4">
            <Shield className="w-4 h-4 text-green-500" />
            <span>QR refreshes automatically • Screenshots won't work</span>
          </div>

          {/* Ticket Details */}
          <div className="w-full p-4 bg-gray-800/50 rounded-xl mb-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              {ticket.seat_number && (
                <div>
                  <span className="text-gray-500">Seat</span>
                  <p className="text-white font-medium">{ticket.seat_number}</p>
                </div>
              )}
              {ticket.stand && (
                <div>
                  <span className="text-gray-500">Stand</span>
                  <p className="text-white font-medium">{ticket.stand}</p>
                </div>
              )}
            </div>
          </div>

          {/* Instructions */}
          <div className="w-full p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl mb-4">
            <div className="flex items-start gap-2">
              <Smartphone className="w-4 h-4 text-blue-400 mt-0.5" />
              <p className="text-xs text-blue-300">
                Show this QR to the gate scanner. Keep your screen bright and steady.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="w-full flex gap-3">
            <button
              onClick={onRefresh}
              className="flex-1 h-12 px-4 bg-slate-600 hover:bg-slate-500 active:bg-slate-400 text-white rounded-xl font-semibold border border-slate-400/20 shadow-md transition-all duration-200 flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4 text-white" />
              <span className="text-white">Refresh</span>
            </button>
            <button
              onClick={onClose}
              className="flex-1 h-12 px-4 bg-rose-600 hover:bg-rose-500 active:bg-rose-400 text-white rounded-xl font-semibold border border-rose-300/20 shadow-md transition-all duration-200 flex items-center justify-center"
            >
              <span className="text-white">Close</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// Transfer Modal Component
const TransferModal = ({ ticket, isOpen, onClose, onTransfer, isTransferring }) => {
  const [recipientWallet, setRecipientWallet] = useState("");
  const [resalePrice, setResalePrice] = useState("");
  const [errorStatus, setErrorStatus] = useState("");
  
  // Use actual price from database with a minimal fallback if data is somehow missing
  const originalPrice = ticket.price || 0; 
  const maxPrice = originalPrice * 1.5;

  const handlePriceChange = (e) => {
    const val = e.target.value;
    setResalePrice(val);
    
    if (val && parseFloat(val) > maxPrice) {
      setErrorStatus(`Price exceeds 150% anti-scalping cap (Max: ${maxPrice} W)`);
    } else {
      setErrorStatus("");
    }
  };

  const submitTransfer = () => {
    if (!recipientWallet.trim()) {
      setErrorStatus("Recipient wallet is required");
      return;
    }
    if (resalePrice && parseFloat(resalePrice) > maxPrice) {
      setErrorStatus(`Price exceeds 150% anti-scalping cap`);
      return;
    }
    onTransfer(recipientWallet.trim(), resalePrice, originalPrice);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200">
        
        <div className="p-5 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2 text-slate-800">
              <Send className="w-5 h-5 text-emerald-600" />
              Transfer Ticket
            </h2>
            <p className="text-sm text-slate-500 mt-1">Send to a friend or sell safely</p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Ticket mini info */}
          <div className="flex gap-4 p-3 bg-slate-50 rounded-xl border border-slate-100">
            <div className="w-16 h-16 rounded-lg bg-emerald-100 overflow-hidden flex-shrink-0">
              {ticket.image_url ? (
                <img src={normalizeTicketImageSource(ticket.image_url)} className="w-full h-full object-cover" alt="ticket" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-emerald-500"><Ticket className="w-8 h-8 text-white" /></div>
              )}
            </div>
            <div>
              <h4 className="font-semibold text-slate-800 text-sm line-clamp-1">{ticket.title}</h4>
              <p className="text-xs text-slate-500 mt-1">Seat {ticket.seat_number} - {ticket.stand}</p>
              <p className="text-xs font-mono text-emerald-600 mt-1 bg-emerald-100 px-2 py-0.5 rounded inline-block">ID: #{ticket.token_id || ticket.ticket_id.slice(-6)}</p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Recipient Wallet Address</label>
              <input 
                type="text" 
                placeholder="0x..." 
                value={recipientWallet}
                onChange={(e) => setRecipientWallet(e.target.value)}
                className="w-full p-3 bg-white border border-slate-200 rounded-xl outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 transition-all font-mono text-sm"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Resale Price (WIRE)</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">W</span>
                <input 
                  type="number" 
                  placeholder={originalPrice.toString()} 
                  value={resalePrice}
                  onChange={handlePriceChange}
                  className={`w-full p-3 pl-8 bg-white border rounded-xl outline-none transition-all ${errorStatus ? 'border-red-300 focus:ring-red-200 focus:border-red-500' : 'border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200'}`}
                />
              </div>
              <p className="text-xs text-slate-500 mt-1.5 flex justify-between">
                <span>Original: {originalPrice} W</span>
                <span className="text-amber-600 font-medium">Max Allowed: {maxPrice} W</span>
              </p>
            </div>

            {errorStatus && (
              <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 p-3 rounded-xl border border-red-100">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{errorStatus}</span>
              </div>
            )}
            
            <div className="flex items-start gap-2 text-xs text-slate-500 bg-slate-50 p-3 rounded-xl">
              <Shield className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
              <p>This transaction transfers official ownership via the WireFluid Testnet. The ticket will instantly adapt to the new owner's wallet.</p>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-100 bg-slate-50 flex gap-3">
          <button
            onClick={onClose}
            disabled={isTransferring}
            className="flex-1 py-3 px-4 bg-white hover:bg-slate-50 text-slate-700 rounded-xl font-medium border border-slate-200 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={submitTransfer}
            disabled={isTransferring || !!errorStatus || !recipientWallet.trim()}
            className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-medium shadow-lg shadow-emerald-200 transition-all flex items-center justify-center gap-2"
          >
            {isTransferring ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Confirming in Wallet...</>
            ) : (
              <><Send className="w-4 h-4" /> Transfer Now</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PSLTicketPortal;
