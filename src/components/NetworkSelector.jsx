import React, { useState, useRef, useEffect } from "react";
import { useWeb3 } from "../context/Web3Context";

const NetworkSelector = () => {
  const {
    selectedNetwork,
    setSelectedNetwork,
    currentNetworkConfig,
    networkConfigs,
    connected,
    isCorrectNetwork,
    chainId,
  } = useWeb3();

  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleNetworkSwitch = async (networkKey) => {
    setIsOpen(false);
    if (networkKey !== selectedNetwork) {
      await setSelectedNetwork(networkKey);
    }
  };

  // Determine status indicator color
  const getStatusColor = () => {
    if (!connected) return "#9ca3af"; // gray - not connected
    if (isCorrectNetwork) return "#22c55e"; // green - correct network
    return "#ef4444"; // red - wrong network
  };

  return (
    <div ref={dropdownRef} style={{ position: "relative", zIndex: 9999 }}>
      {/* Network Button */}
      <button
        id="network-selector-button"
        onClick={() => setIsOpen(!isOpen)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          padding: "6px 12px",
          borderRadius: "8px",
          border: "1px solid #e5e7eb",
          backgroundColor: isOpen ? "#f3f4f6" : "#ffffff",
          cursor: "pointer",
          fontSize: "13px",
          fontWeight: 500,
          color: "#374151",
          transition: "all 0.15s ease",
          whiteSpace: "nowrap",
          boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = "#f3f4f6";
          e.currentTarget.style.borderColor = "#d1d5db";
        }}
        onMouseLeave={(e) => {
          if (!isOpen) {
            e.currentTarget.style.backgroundColor = "#ffffff";
            e.currentTarget.style.borderColor = "#e5e7eb";
          }
        }}
      >
        {/* Status dot */}
        <span
          style={{
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            backgroundColor: getStatusColor(),
            flexShrink: 0,
          }}
        />
        {/* Network icon + name */}
        <span>{currentNetworkConfig.icon}</span>
        <span>{currentNetworkConfig.shortLabel}</span>
        {/* Dropdown arrow */}
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          style={{
            transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.2s ease",
            marginLeft: "2px",
          }}
        >
          <path
            d="M3 4.5L6 7.5L9 4.5"
            stroke="#6b7280"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            right: 0,
            minWidth: "220px",
            backgroundColor: "#ffffff",
            borderRadius: "10px",
            border: "1px solid #e5e7eb",
            boxShadow:
              "0 10px 25px -5px rgba(0,0,0,0.1), 0 4px 6px -2px rgba(0,0,0,0.05)",
            overflow: "hidden",
            animation: "fadeIn 0.15s ease",
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: "10px 14px",
              borderBottom: "1px solid #f3f4f6",
              fontSize: "11px",
              fontWeight: 600,
              color: "#9ca3af",
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            Select Network
          </div>

          {/* Network Options */}
          {Object.entries(networkConfigs).map(([key, config]) => {
            const isSelected = key === selectedNetwork;
            const isCurrentChain = connected && chainId === config.chainId;

            return (
              <button
                key={key}
                id={`network-option-${key}`}
                onClick={() => handleNetworkSwitch(key)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  width: "100%",
                  padding: "10px 14px",
                  border: "none",
                  backgroundColor: isSelected ? "#eff6ff" : "#ffffff",
                  cursor: "pointer",
                  transition: "background-color 0.1s ease",
                  gap: "10px",
                  textAlign: "left",
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.backgroundColor = "#f9fafb";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.backgroundColor = "#ffffff";
                  }
                }}
              >
                {/* Network Icon */}
                <span style={{ fontSize: "18px", flexShrink: 0 }}>
                  {config.icon}
                </span>

                {/* Network Info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: "13px",
                      fontWeight: isSelected ? 600 : 500,
                      color: isSelected ? "#1d4ed8" : "#374151",
                    }}
                  >
                    {config.label}
                  </div>
                  <div
                    style={{
                      fontSize: "11px",
                      color: "#9ca3af",
                      marginTop: "1px",
                    }}
                  >
                    {config.nativeCurrency.symbol} • Chain {config.chainIdDecimal}
                  </div>
                </div>

                {/* Status */}
                {isCurrentChain && (
                  <span
                    style={{
                      width: "8px",
                      height: "8px",
                      borderRadius: "50%",
                      backgroundColor: "#22c55e",
                      flexShrink: 0,
                    }}
                  />
                )}
                {isSelected && !isCurrentChain && (
                  <span
                    style={{
                      fontSize: "11px",
                      color: "#f59e0b",
                      fontWeight: 500,
                    }}
                  >
                    Switch
                  </span>
                )}
              </button>
            );
          })}

          {/* Faucet Link */}
          {currentNetworkConfig.faucetUrl && (
            <div
              style={{
                padding: "8px 14px",
                borderTop: "1px solid #f3f4f6",
              }}
            >
              <a
                href={currentNetworkConfig.faucetUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "12px",
                  color: "#6b7280",
                  textDecoration: "none",
                  transition: "color 0.15s ease",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.color = "#3b82f6";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.color = "#6b7280";
                }}
              >
                <span>🚰</span>
                Get test {currentNetworkConfig.nativeCurrency.symbol} tokens
              </a>
            </div>
          )}
        </div>
      )}

      <style>
        {`
          @keyframes fadeIn {
            from { opacity: 0; transform: translateY(-4px); }
            to { opacity: 1; transform: translateY(0); }
          }
        `}
      </style>
    </div>
  );
};

export default NetworkSelector;
