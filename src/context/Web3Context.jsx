import React, { createContext, useContext, useState, useEffect } from "react";
import { ethers } from "ethers";
import Web3 from "web3";
import toast from "react-hot-toast";

const Web3Context = createContext();

export const useWeb3 = () => {
  const context = useContext(Web3Context);
  if (!context) {
    throw new Error("useWeb3 must be used within Web3Provider");
  }
  return context;
};

// ==============================
// Network Configurations
// ==============================
const NETWORK_CONFIGS = {
  sepolia: {
    chainId: "0xaa36a7",
    chainIdDecimal: 11155111,
    chainName: "Sepolia Testnet",
    nativeCurrency: {
      name: "Sepolia Ether",
      symbol: "ETH",
      decimals: 18,
    },
    rpcUrls: ["https://ethereum-sepolia.publicnode.com", "https://rpc.sepolia.org"],
    blockExplorerUrls: ["https://sepolia.etherscan.io"],
    faucetUrl: "https://sepoliafaucet.com",
    label: "Ethereum Sepolia",
    shortLabel: "Sepolia",
    icon: "⟠",
    contractAddress: "0xa878B3d4811a1336d085508F2ef2a248141E3A40",
  },
  wirefluid: {
    chainId: "0x16975", // 92533 in hex
    chainIdDecimal: 92533,
    chainName: "WireFluid Testnet",
    nativeCurrency: {
      name: "WIRE",
      symbol: "WIRE",
      decimals: 18,
    },
    rpcUrls: [
      "https://evm.wirefluid.com",
      "https://evm2.wirefluid.com",
      "https://evm3.wirefluid.com",
    ],
    blockExplorerUrls: ["https://wirefluidscan.com"],
    faucetUrl: "https://faucet.wirefluid.com",
    label: "WireFluid Testnet",
    shortLabel: "WireFluid",
    icon: "⚡",
    contractAddress: "0x14bFef74617fe9f3f6a2D53be75448f37e03dE10",
  },
};

export { NETWORK_CONFIGS };

export const Web3Provider = ({ children }) => {
  const [web3, setWeb3] = useState(null);
  const [ethersProvider, setEthersProvider] = useState(null);
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [balance, setBalance] = useState("0");
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [pendingTransactions, setPendingTransactions] = useState(new Set());
  const [selectedNetwork, setSelectedNetwork] = useState(() => {
    return localStorage.getItem("selectedNetwork") || "wirefluid";
  });

  // Get current network config based on selection
  const currentNetworkConfig = NETWORK_CONFIGS[selectedNetwork];
  const EXPECTED_CHAIN_ID = currentNetworkConfig.chainId;
  const EXPECTED_CHAIN_ID_DECIMAL = currentNetworkConfig.chainIdDecimal;

  // Persist network selection
  useEffect(() => {
    localStorage.setItem("selectedNetwork", selectedNetwork);
  }, [selectedNetwork]);

  // Initialize providers with better error handling
  const initializeProviders = () => {
    if (typeof window.ethereum !== "undefined") {
      try {
        console.log("🔄 Initializing Web3 providers...");

        // Create Web3 instance
        const web3Instance = new Web3(window.ethereum);

        // Verify Web3 instance is working
        if (!web3Instance || !web3Instance.utils) {
          throw new Error("Web3 instance created but utils not available");
        }

        console.log("✅ Web3 instance created successfully");

        // Create Ethers provider
        const provider = new ethers.BrowserProvider(window.ethereum);

        return { web3Instance, provider };
      } catch (error) {
        console.error("❌ Error initializing providers:", error);
        return { web3Instance: null, provider: null };
      }
    }
    console.warn("⚠️ MetaMask not detected");
    return { web3Instance: null, provider: null };
  };

  // Web3 utility functions with fallbacks
  const web3Utils = {
    toWei: (value, unit = "ether") => {
      if (!web3 || !web3.utils) {
        console.warn("Using fallback toWei calculation");
        const units = {
          ether: 1e18,
          gwei: 1e9,
          wei: 1,
          kwei: 1e3,
          mwei: 1e6,
        };
        const multiplier = units[unit] || units.ether;
        const result = (parseFloat(value) * multiplier).toString();
        console.log(`Fallback toWei: ${value} ${unit} = ${result} wei`);
        return result;
      }
      return web3.utils.toWei(value.toString(), unit);
    },

    fromWei: (value, unit = "ether") => {
      if (!web3 || !web3.utils) {
        console.warn("Using fallback fromWei calculation");
        const units = {
          ether: 1e18,
          gwei: 1e9,
          wei: 1,
          kwei: 1e3,
          mwei: 1e6,
        };
        const divisor = units[unit] || units.ether;
        const result = (parseFloat(value) / divisor).toString();
        console.log(`Fallback fromWei: ${value} wei = ${result} ${unit}`);
        return result;
      }
      return web3.utils.fromWei(value, unit);
    },

    isAddress: (address) => {
      if (!web3 || !web3.utils) {
        return /^0x[a-fA-F0-9]{40}$/.test(address);
      }
      return web3.utils.isAddress(address);
    },

    toHex: (value) => {
      if (!web3 || !web3.utils) {
        if (typeof value === "number") {
          return "0x" + value.toString(16);
        }
        return value;
      }
      return web3.utils.toHex(value);
    },
  };

  // ==============================
  // Network Switching
  // ==============================
  const switchNetwork = async (networkKey) => {
    const config = NETWORK_CONFIGS[networkKey];
    if (!config) {
      toast.error("Invalid network selected");
      return false;
    }

    if (typeof window.ethereum === "undefined") {
      // No wallet connected, just update the selection
      setSelectedNetwork(networkKey);
      toast.success(`Switched to ${config.label}`);
      return true;
    }

    try {
      // Try to switch to the network
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: config.chainId }],
      });
      setSelectedNetwork(networkKey);
      toast.success(`Switched to ${config.label}`);
      return true;
    } catch (switchError) {
      // If the network doesn't exist in MetaMask, add it
      if (switchError.code === 4902) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: config.chainId,
                chainName: config.chainName,
                nativeCurrency: config.nativeCurrency,
                rpcUrls: config.rpcUrls,
                blockExplorerUrls: config.blockExplorerUrls,
              },
            ],
          });
          setSelectedNetwork(networkKey);
          toast.success(`${config.label} added and activated!`);
          return true;
        } catch (addError) {
          console.error(`Error adding ${config.label}:`, addError);
          toast.error(`Failed to add ${config.label}`);
          return false;
        }
      }
      // User rejected the switch
      if (switchError.code === 4001) {
        toast.error("Network switch rejected");
        return false;
      }
      console.error(`Error switching to ${config.label}:`, switchError);
      toast.error(`Failed to switch to ${config.label}`);
      return false;
    }
  };

  // Legacy function for backward compatibility
  const switchToSepolia = async () => {
    return switchNetwork("sepolia");
  };

  // Connect wallet
  const connectWallet = async () => {
    if (typeof window.ethereum === "undefined") {
      toast.error("MetaMask not installed");
      return false;
    }

    setConnecting(true);

    try {
      console.log("🔄 Requesting accounts...");
      const accounts = await window.ethereum.request({
        method: "eth_requestAccounts",
      });

      if (accounts.length === 0) {
        toast.error("No accounts found");
        return false;
      }

      console.log("✅ Accounts received:", accounts);

      const { web3Instance, provider } = initializeProviders();

      if (!web3Instance || !web3Instance.utils) {
        throw new Error("Failed to initialize Web3");
      }

      const currentChainId = await window.ethereum.request({
        method: "eth_chainId",
      });

      console.log("✅ Setting Web3 state...");
      setWeb3(web3Instance);
      setEthersProvider(provider);
      setAccount(accounts[0]);
      setChainId(currentChainId);
      setConnected(true);

      // ✅ CRITICAL: Force balance update after a short delay to ensure state is set
      setTimeout(async () => {
        console.log("🔄 Force balance update after connection...");
        await updateBalance(accounts[0]);
      }, 1000);

      // Auto-detect which network user is on
      const detectedNetwork = Object.entries(NETWORK_CONFIGS).find(
        ([, config]) => config.chainId === currentChainId
      );

      if (detectedNetwork) {
        setSelectedNetwork(detectedNetwork[0]);
        toast.success(`Wallet connected on ${detectedNetwork[1].label}!`);
      } else if (currentChainId !== EXPECTED_CHAIN_ID) {
        toast.error(
          `Wrong network detected. Please switch to ${currentNetworkConfig.label}`
        );
      } else {
        toast.success("Wallet connected successfully!");
      }

      console.log("✅ Wallet connection completed");
      return true;
    } catch (error) {
      console.error("❌ Error connecting wallet:", error);

      if (error.code === 4001) {
        toast.error("Connection rejected by user");
      } else if (
        error.message.includes("Web3") ||
        error.message.includes("utils")
      ) {
        toast.error(
          "Web3 initialization failed. Please refresh and try again."
        );
      } else {
        toast.error(error.message || "Connection failed");
      }

      return false;
    } finally {
      setConnecting(false);
    }
  };

  // Update balance
  const updateBalance = async (accountAddress) => {
    console.log("🔄 updateBalance called with:", accountAddress);

    if (!accountAddress) {
      console.error("❌ No account address provided");
      setBalance("0");
      return;
    }

    try {
      console.log("💰 Fetching balance for:", accountAddress);

      if (web3 && web3.eth && typeof web3.eth.getBalance === "function") {
        try {
          console.log("💰 Using web3.eth.getBalance...");
          const balanceWei = await web3.eth.getBalance(accountAddress);
          console.log("💰 Raw balance from web3 (wei):", balanceWei);

          if (web3.utils && typeof web3.utils.fromWei === "function") {
            const balanceEth = web3.utils.fromWei(balanceWei, "ether");
            const formattedBalance = parseFloat(balanceEth).toFixed(4);
            console.log(
              `💰 Balance via web3: ${formattedBalance} ${currentNetworkConfig.nativeCurrency.symbol}`
            );
            setBalance(formattedBalance);
            return;
          }
        } catch (web3Error) {
          console.warn(
            "❌ web3.eth.getBalance failed, falling back:",
            web3Error
          );
        }
      }

      // Fallback to direct ethereum provider
      console.log("💰 Using direct ethereum provider fallback...");
      const balanceHex = await window.ethereum.request({
        method: "eth_getBalance",
        params: [accountAddress, "latest"],
      });

      console.log("💰 Balance hex from provider:", balanceHex);
      const balanceWei = parseInt(balanceHex, 16);
      const balanceEth = balanceWei / 1e18;
      const formattedBalance = balanceEth.toFixed(4);
      console.log(
        `💰 Balance via direct provider: ${formattedBalance} ${currentNetworkConfig.nativeCurrency.symbol}`
      );
      setBalance(formattedBalance);
    } catch (error) {
      console.error("❌ All balance fetching methods failed:", error);
      setBalance("0");
    }
  };

  // Refresh balance
  const refreshBalance = async () => {
    console.log("🔄 Manual balance refresh triggered");
    if (account) {
      await updateBalance(account);
    } else {
      console.warn("❌ No account available for balance refresh");
    }
  };

  // Enhanced gas estimation for different transaction types
  const estimateGasForTransaction = async (transactionData) => {
    try {
      let transactionType = "ETH_TRANSFER";

      if (transactionData.data && transactionData.data !== "0x") {
        if (transactionData.data.length > 500) {
          transactionType = "ARTWORK_REGISTRATION";
        } else if (transactionData.data.length > 200) {
          transactionType = "LICENSE_TRANSACTION";
        } else {
          transactionType = "CONTRACT_INTERACTION";
        }
      }

      const defaultGasLimits = {
        ETH_TRANSFER: 21000,
        LICENSE_TRANSACTION: 150000,
        CONTRACT_INTERACTION: 100000,
        ARTWORK_REGISTRATION: 300000,
      };

      let gasEstimate;

      try {
        const estimateParams = {
          from: transactionData.from,
          to: transactionData.to,
          value: transactionData.value || "0",
          data: transactionData.data || "0x",
        };

        if (
          typeof estimateParams.value === "string" &&
          !estimateParams.value.startsWith("0x")
        ) {
          estimateParams.value = web3Utils.toHex(
            web3Utils.toWei(estimateParams.value, "ether")
          );
        }

        gasEstimate = await web3.eth.estimateGas(estimateParams);
      } catch (estimationError) {
        console.warn("Gas estimation failed, using default:", estimationError);
        gasEstimate = defaultGasLimits[transactionType] || 300000;
      }

      const bufferMultipliers = {
        ETH_TRANSFER: 1.1,
        LICENSE_TRANSACTION: 1.3,
        CONTRACT_INTERACTION: 1.2,
        ARTWORK_REGISTRATION: 1.5,
      };

      const gasEstimateNum =
        typeof gasEstimate === "bigint"
          ? Number(gasEstimate)
          : parseInt(gasEstimate);

      const gasWithBuffer = Math.floor(
        gasEstimateNum * (bufferMultipliers[transactionType] || 1.3)
      );

      console.log(
        `Gas estimate for ${transactionType}: ${gasEstimate}, With buffer: ${gasWithBuffer}`
      );
      return gasWithBuffer;
    } catch (error) {
      console.error("Gas estimation failed:", error);
      return 300000;
    }
  };

  // Get optimized gas prices for testnet
  const getOptimizedGasPrices = async () => {
    try {
      try {
        const gasPrice = await web3.eth.getGasPrice();

        let gasPriceValue;
        if (typeof gasPrice === "bigint") {
          gasPriceValue = Number(gasPrice);
        } else if (typeof gasPrice === "string") {
          gasPriceValue = parseInt(gasPrice);
        } else {
          gasPriceValue = gasPrice;
        }

        const bufferedGasPrice = Math.floor(gasPriceValue * 1.2);

        return {
          gasPrice: bufferedGasPrice.toString(),
        };
      } catch (error) {
        console.warn("Error getting gas price, using fallback:", error);
        const fallbackGasPrice = web3Utils.toWei("30", "gwei");
        return {
          gasPrice: fallbackGasPrice.toString(),
        };
      }
    } catch (error) {
      console.error("Error in getOptimizedGasPrices:", error);
      const fallbackGasPrice = web3Utils.toWei("30", "gwei");
      return {
        gasPrice: fallbackGasPrice.toString(),
      };
    }
  };

  // Monitor transaction status
  const monitorTransaction = async (transactionHash) => {
    const toastId = toast.loading("Waiting for blockchain confirmation...");

    try {
      const timeout = 3 * 60 * 1000;
      const startTime = Date.now();

      while (Date.now() - startTime < timeout) {
        try {
          const receipt = await web3.eth.getTransactionReceipt(transactionHash);

          if (receipt) {
            if (receipt.status) {
              toast.success("Transaction confirmed on blockchain!", {
                id: toastId,
              });
              return { success: true, receipt };
            } else {
              toast.error("Transaction failed on blockchain", { id: toastId });
              return { success: false, receipt };
            }
          }

          await new Promise((resolve) => setTimeout(resolve, 3000));
        } catch (pollError) {
          console.warn("Error checking transaction status:", pollError);
          await new Promise((resolve) => setTimeout(resolve, 3000));
        }
      }

      toast.error(
        "Confirmation taking longer than expected. Please check blockchain explorer.",
        { id: toastId }
      );
      return { success: false, error: "Timeout" };
    } catch (error) {
      console.error("Transaction monitoring error:", error);
      toast.error("Confirmation check failed", { id: toastId });
      return { success: false, error };
    }
  };

  // Main sendTransaction function
  const sendTransaction = async (transactionData) => {
    if (!web3 || !account) {
      throw new Error("Web3 not initialized or account not connected");
    }

    const currencySymbol = currentNetworkConfig.nativeCurrency.symbol;
    const toastId = toast.loading("Preparing transaction...");

    try {
      if (!transactionData.to || !web3Utils.isAddress(transactionData.to)) {
        throw new Error("Invalid recipient address");
      }

      const gasPrices = await getOptimizedGasPrices();
      const gasLimit = await estimateGasForTransaction(transactionData);

      const txParams = {
        from: account,
        to: transactionData.to,
        value: transactionData.value || "0",
        data: transactionData.data || "0x",
        gas: web3Utils.toHex(gasLimit),
        gasPrice: gasPrices.gasPrice,
      };

      if (
        typeof txParams.value === "string" &&
        !txParams.value.startsWith("0x")
      ) {
        if (txParams.value.includes(".")) {
          txParams.value = web3Utils.toWei(txParams.value, "ether");
        }
      }

      console.log("Transaction parameters:", {
        ...txParams,
        value:
          web3Utils.fromWei(txParams.value, "ether") + ` ${currencySymbol}`,
        gasPrice: web3Utils.fromWei(txParams.gasPrice, "gwei") + " Gwei",
        gasLimit: gasLimit,
        network: currentNetworkConfig.label,
      });

      // Check balance
      const balanceWei = await web3.eth.getBalance(account);
      const balanceBigInt =
        typeof balanceWei === "bigint" ? balanceWei : BigInt(balanceWei);

      const valueBigInt = BigInt(txParams.value);
      const gasPriceBigInt = BigInt(txParams.gasPrice);
      const gasLimitBigInt = BigInt(gasLimit);

      const totalCost = valueBigInt + gasLimitBigInt * gasPriceBigInt;

      if (balanceBigInt < totalCost) {
        const shortfallEth = web3Utils.fromWei(
          (totalCost - balanceBigInt).toString(),
          "ether"
        );
        throw new Error(
          `Insufficient funds. Need ${parseFloat(shortfallEth).toFixed(
            6
          )} more ${currencySymbol}.`
        );
      }

      toast.loading("Sending transaction... (This may take 1-2 minutes)", {
        id: toastId,
      });

      const sendPromise = web3.eth.sendTransaction(txParams);
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Transaction submission timeout")),
          300000
        )
      );

      const receipt = await Promise.race([sendPromise, timeoutPromise]);
      const transactionHash = receipt.transactionHash || receipt;

      if (!transactionHash) {
        throw new Error("No transaction hash received");
      }

      setPendingTransactions((prev) => new Set(prev).add(transactionHash));

      toast.success("Transaction submitted successfully!", { id: toastId });

      // Start monitoring in background
      monitorTransaction(transactionHash)
        .then((result) => {
          setPendingTransactions((prev) => {
            const newSet = new Set(prev);
            newSet.delete(transactionHash);
            return newSet;
          });

          if (result.success) {
            console.log("✅ Transaction confirmed on chain:", transactionHash);
            toast.success("Transaction confirmed on blockchain!");
            updateBalance(account);
          } else {
            console.warn("⚠️ Transaction failed or timeout:", result);
            toast.error("Transaction confirmation failed or timed out");
          }
        })
        .catch((monitorError) => {
          console.error("❌ Transaction monitoring failed:", monitorError);
          setPendingTransactions((prev) => {
            const newSet = new Set(prev);
            newSet.delete(transactionHash);
            return newSet;
          });
        });

      return { hash: transactionHash, receipt };
    } catch (error) {
      toast.dismiss(toastId);
      console.error("Transaction failed:", error);

      const errorMessages = {
        timeout: "Transaction timed out. Please try again.",
        "insufficient funds": `Insufficient funds. Please add ${currencySymbol} to your wallet.`,
        rejected: "Transaction rejected by user.",
        revert: "Transaction reverted. Check contract requirements.",
        "out of gas": "Transaction requires more gas. Please try again.",
        gas: "Gas estimation failed. Please try again.",
        network: "Network error. Please check your connection.",
        nonce: "Nonce error. Please try again.",
        "invalid recipient address":
          "Invalid contract address. Please contact support.",
      };

      const errorMessage =
        Object.entries(errorMessages).find(([key]) =>
          error.message.toLowerCase().includes(key)
        )?.[1] ||
        error.message ||
        "Transaction failed";

      throw new Error(errorMessage);
    }
  };

  // Check transaction status
  const checkTransactionStatus = async (transactionHash) => {
    try {
      const receipt = await web3.eth.getTransactionReceipt(transactionHash);
      return receipt ? (receipt.status ? "CONFIRMED" : "FAILED") : "PENDING";
    } catch (error) {
      console.error("Error checking transaction status:", error);
      return "UNKNOWN";
    }
  };

  useEffect(() => {
    if (typeof window.ethereum !== "undefined") {
      const handleAccountsChanged = (accounts) => {
        if (accounts.length === 0) {
          setAccount(null);
          setConnected(false);
          setBalance("0");
          setWeb3(null);
          setEthersProvider(null);
          console.log("Wallet disconnected");
        } else {
          setAccount(accounts[0]);
          updateBalance(accounts[0]);
          toast("Wallet account changed");
        }
      };

      const handleChainChanged = (newChainId) => {
        setChainId(newChainId);

        // Auto-detect which of our supported networks the user switched to
        const matchedNetwork = Object.entries(NETWORK_CONFIGS).find(
          ([, config]) => config.chainId === newChainId
        );

        if (matchedNetwork) {
          setSelectedNetwork(matchedNetwork[0]);
          toast.success(`Connected to ${matchedNetwork[1].label}`);
        } else {
          toast.error(
            `Unsupported network. Please switch to ${NETWORK_CONFIGS.sepolia.label} or ${NETWORK_CONFIGS.wirefluid.label}`
          );
        }
      };

      window.ethereum.on("accountsChanged", handleAccountsChanged);
      window.ethereum.on("chainChanged", handleChainChanged);

      // Auto-connect if previously connected
      const autoConnect = async () => {
        try {
          const accounts = await window.ethereum.request({
            method: "eth_accounts",
          });
          if (accounts.length > 0) {
            console.log("🔄 Auto-connecting wallet...");
            const { web3Instance, provider } = initializeProviders();
            const currentChainId = await window.ethereum.request({
              method: "eth_chainId",
            });

            if (web3Instance && web3Instance.utils) {
              setWeb3(web3Instance);
              setEthersProvider(provider);
              setAccount(accounts[0]);
              setChainId(currentChainId);
              setConnected(true);

              // Auto-detect network on reconnect
              const matchedNetwork = Object.entries(NETWORK_CONFIGS).find(
                ([, config]) => config.chainId === currentChainId
              );
              if (matchedNetwork) {
                setSelectedNetwork(matchedNetwork[0]);
              }

              await updateBalance(accounts[0]);
              console.log("✅ Auto-connect successful");
            } else {
              console.warn(
                "⚠️ Auto-connect failed: Web3 not properly initialized"
              );
            }
          }
        } catch (error) {
          console.error("Auto-connect failed:", error);
        }
      };

      autoConnect();

      return () => {
        window.ethereum.removeListener(
          "accountsChanged",
          handleAccountsChanged
        );
        window.ethereum.removeListener("chainChanged", handleChainChanged);
      };
    }
  }, []);

  const disconnectWallet = () => {
    setAccount(null);
    setConnected(false);
    setBalance("0");
    setWeb3(null);
    setEthersProvider(null);
    console.log("Wallet disconnected");
  };

  return (
    <Web3Context.Provider
      value={{
        web3,
        ethersProvider,
        account,
        chainId,
        balance,
        connected,
        connecting,
        pendingTransactions: Array.from(pendingTransactions),
        web3Utils,
        connectWallet,
        disconnectWallet,
        switchToSepolia,
        switchNetwork,
        sendTransaction,
        checkTransactionStatus,
        updateBalance,
        refreshBalance,
        // Network info
        selectedNetwork,
        setSelectedNetwork: switchNetwork,
        currentNetworkConfig,
        networkConfigs: NETWORK_CONFIGS,
        isCorrectNetwork: chainId === EXPECTED_CHAIN_ID,
        expectedChainId: EXPECTED_CHAIN_ID,
        expectedChainIdDecimal: EXPECTED_CHAIN_ID_DECIMAL,
        currencySymbol: currentNetworkConfig.nativeCurrency.symbol,
        explorerUrl: currentNetworkConfig.blockExplorerUrls[0],
        faucetUrl: currentNetworkConfig.faucetUrl,
      }}
    >
      {children}
    </Web3Context.Provider>
  );
};
