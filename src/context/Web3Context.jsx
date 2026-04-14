import React, { createContext, useContext, useState, useEffect } from "react";
import { ethers } from "ethers";
import Web3 from "web3";
import toast from "react-hot-toast";
import { PeraWalletConnect } from "@perawallet/connect";
import * as algosdk from "algosdk";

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
  algorand: {
    type: "algorand",
    chainId: "416002", // Algorand Testnet
    chainName: "Algorand Testnet",
    nativeCurrency: {
      name: "ALGO",
      symbol: "ALGO",
      decimals: 6,
    },
    rpcUrls: ["https://testnet-api.algonode.cloud"],
    indexerUrls: ["https://testnet-idx.algonode.cloud"],
    blockExplorerUrls: ["https://testnet.explorer.perawallet.app"],
    faucetUrl: "https://bank.testnet.algorand.network/",
    label: "Algorand Testnet",
    shortLabel: "Algorand",
    icon: "🅰️",
    appId: 0, // Will be updated from config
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
  
  // Algorand state
  const [peraWallet, setPeraWallet] = useState(null);
  const [algorandAccount, setAlgorandAccount] = useState(null);
  const [algodClient, setAlgodClient] = useState(null);
  const [activeAlgorandWallet, setActiveAlgorandWallet] = useState(() => {
    const savedWallet = localStorage.getItem("activeAlgorandWallet");
    if (savedWallet === "kibisis") return "pera";
    return savedWallet || "pera";
  });

  const normalizeAlgorandAddress = (accountLike) => {
    if (!accountLike) return "";
    if (typeof accountLike === "string") return accountLike.trim();
    if (Array.isArray(accountLike)) return normalizeAlgorandAddress(accountLike[0]);
    if (typeof accountLike === "object") {
      if (typeof accountLike.address === "string") return accountLike.address.trim();
      if (typeof accountLike.addr === "string") return accountLike.addr.trim();
    }
    return String(accountLike).trim();
  };

  const ensureValidAlgorandAddress = (address, contextLabel = "address") => {
    if (!address) {
      throw new Error(`Missing Algorand ${contextLabel}`);
    }

    try {
      algosdk.decodeAddress(address);
      return address;
    } catch (error) {
      throw new Error(`Invalid Algorand ${contextLabel}: ${error.message}`);
    }
  };

  const KIBISIS_TESTNET_CHAIN_CANDIDATES = [
    "algorand:testnet",
    "testnet",
    "algorand_testnet",
    "algorand:416002",
    "416002",
    "algorand",
  ];

  const enableKibisisWithPreferredChains = async (
    chainCandidates = KIBISIS_TESTNET_CHAIN_CANDIDATES
  ) => {
    if (typeof window === "undefined" || typeof window.algorand === "undefined") {
      throw new Error("Kibisis provider is not available");
    }

    let lastError = null;

    for (const chainValue of chainCandidates) {
      try {
        const result = await window.algorand.enable({ chain: chainValue });
        if (result?.accounts?.length) {
          return { result, chainValue };
        }
      } catch (error) {
        lastError = error;
        console.warn(`[Kibisis] enable failed for chain ${chainValue}:`, error?.message || error);
      }
    }

    throw lastError || new Error("Kibisis did not return accounts for any supported chain");
  };

  const hasKibisisSigner = () => {
    if (typeof window === "undefined" || typeof window.algorand === "undefined") {
      return false;
    }

    return (
      typeof window.algorand.signTransactions === "function" ||
      typeof window.algorand.signTxns === "function"
    );
  };

  const uint8ArrayToBase64 = (value) => {
    let binary = "";
    const chunkSize = 0x8000;

    for (let i = 0; i < value.length; i += chunkSize) {
      const chunk = value.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, chunk);
    }

    return btoa(binary);
  };

  const base64ToUint8Array = (value) => {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }

    return bytes;
  };

  const normalizeSignedTransactionBlob = (candidate) => {
    if (!candidate) return null;

    if (candidate instanceof Uint8Array) {
      return candidate;
    }

    if (ArrayBuffer.isView(candidate)) {
      return new Uint8Array(candidate.buffer, candidate.byteOffset, candidate.byteLength);
    }

    if (candidate instanceof ArrayBuffer) {
      return new Uint8Array(candidate);
    }

    if (typeof candidate === "string") {
      try {
        return base64ToUint8Array(candidate);
      } catch {
        return null;
      }
    }

    if (typeof candidate === "object") {
      const objectKeys = [
        "blob",
        "signedTxn",
        "signedTx",
        "txn",
        "tx",
      ];

      for (const key of objectKeys) {
        if (candidate[key]) {
          const normalized = normalizeSignedTransactionBlob(candidate[key]);
          if (normalized) return normalized;
        }
      }
    }

    return null;
  };

  const normalizeSignedTransactions = (response) => {
    if (!response) {
      throw new Error("Wallet returned an empty signing response");
    }

    if (Array.isArray(response)) {
      const normalized = response
        .map(normalizeSignedTransactionBlob)
        .filter(Boolean);

      if (normalized.length > 0) return normalized;
    }

    if (typeof response === "object") {
      const arrayKeys = [
        "signedTxns",
        "signedTransactions",
        "transactions",
        "txns",
        "stxns",
      ];

      for (const key of arrayKeys) {
        if (Array.isArray(response[key])) {
          const normalized = response[key]
            .map(normalizeSignedTransactionBlob)
            .filter(Boolean);

          if (normalized.length > 0) return normalized;
        }
      }
    }

    const single = normalizeSignedTransactionBlob(response);
    if (single) return [single];

    throw new Error("Wallet response did not include signed transaction blobs");
  };

  const signWithKibisis = async (txns, signerAddr) => {
    if (typeof window === "undefined" || typeof window.algorand === "undefined") {
      throw new Error("Kibisis provider is not available");
    }

    const getAuthorizedSigner = async () => {
      const { result, chainValue } = await enableKibisisWithPreferredChains();
      const accounts = (result?.accounts || [])
        .map(normalizeAlgorandAddress)
        .filter(Boolean);

      if (!accounts.length) {
        throw new Error("Kibisis did not return any authorized accounts");
      }

      const preferredSigner = normalizeAlgorandAddress(signerAddr);
      const resolvedSigner = accounts.includes(preferredSigner)
        ? preferredSigner
        : accounts[0];

      if (resolvedSigner !== preferredSigner) {
        console.warn(
          `[Kibisis] signer ${preferredSigner} is not authorized, using ${resolvedSigner} from authorized accounts`
        );
      }

      console.log(`[Kibisis] signing authorization chain: ${chainValue}`);
      return resolvedSigner;
    };

    const methods = [
      { name: "signTxns", fn: window.algorand.signTxns },
      { name: "signTransactions", fn: window.algorand.signTransactions },
    ].filter((method) => typeof method.fn === "function");

    if (!methods.length) {
      throw new Error("Kibisis does not expose signTxns/signTransactions");
    }

    let lastError = null;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const effectiveSigner = await getAuthorizedSigner();
      const rawBytesPayload = txns.map((txn) => txn.toByte());
      const arcPayload = txns.map((txn) => ({
        txn: uint8ArrayToBase64(txn.toByte()),
        signers: [effectiveSigner],
      }));

      // Prioritize payloads Kibisis accepts to reduce noisy decode failures.
      const payloadVariants = [
        { label: "arc-object-wrapper-txns", args: [{ txns: arcPayload }] },
        { label: "arc-object-wrapper-transactions", args: [{ transactions: arcPayload }] },
        { label: "arc-payload", args: [arcPayload] },
        { label: "raw-bytes", args: [rawBytesPayload] },
      ];

      for (const method of methods) {
        for (const variant of payloadVariants) {
          try {
            const response = await method.fn.call(window.algorand, ...variant.args);
            const normalized = normalizeSignedTransactions(response);

            if (normalized.length >= txns.length) {
              return normalized.slice(0, txns.length);
            }

            if (normalized.length > 0) {
              return normalized;
            }
          } catch (error) {
            lastError = error;
            const errorMessage = error?.message || "";

            if (errorMessage.includes("provider does not support network with genesis hashes")) {
              throw new Error(
                `Kibisis is connected to a network that does not match this transaction genesis. Reconnect Kibisis to Algorand Testnet and retry. Original error: ${errorMessage}`
              );
            }

            if (
              errorMessage.includes("has not been authorized") ||
              error?.name === "UnauthorizedSignerError"
            ) {
              console.warn("[Kibisis] app authorization required, refreshing authorization...");
              // Retry once after re-running enable handshake.
              if (attempt === 0) {
                break;
              }
            }

            console.warn(
              `[Kibisis] ${method.name} failed with ${variant.label}:`,
              error?.message || error
            );
          }
        }

        if (
          lastError?.message?.includes("has not been authorized") ||
          lastError?.name === "UnauthorizedSignerError"
        ) {
          break;
        }
      }

      if (
        !(lastError?.message?.includes("has not been authorized") || lastError?.name === "UnauthorizedSignerError")
      ) {
        break;
      }
    }

    const lastMessage = lastError?.message || "Unknown error";
    if (lastMessage.includes("provider does not support network with genesis hashes")) {
      throw new Error(
        `Kibisis is connected to a network that does not match this transaction genesis. Reconnect Kibisis to Algorand Testnet and retry. Original error: ${lastMessage}`
      );
    }

    if (lastMessage.includes("has not been authorized")) {
      throw new Error(
        `Kibisis has not authorized this app for signing yet. Open Kibisis, approve this dApp, then retry. Original error: ${lastMessage}`
      );
    }

    throw new Error(`Kibisis signing failed across all compatible formats: ${lastMessage}`);
  };

  const resolveAlgorandSignerWallet = () => {
    const hasPeraSigner = !!peraWallet && typeof peraWallet.signTransaction === "function";
    const hasKibisisWalletSigner = hasKibisisSigner();
    const preferredWallet = (activeAlgorandWallet || "").toLowerCase();

    if (preferredWallet === "kibisis" && hasKibisisWalletSigner) {
      return { wallet: "kibisis" };
    }

    if (hasPeraSigner) {
      return { wallet: "pera" };
    }

    if (hasKibisisWalletSigner) {
      return { wallet: "kibisis" };
    }

    throw new Error("No Algorand signer is available. Please reconnect Pera or Kibisis wallet.");
  };

  const extractAlgorandTxId = (sendResult) => {
    const txId =
      sendResult?.txId ||
      sendResult?.txid ||
      sendResult?.["tx-id"] ||
      sendResult?.transactionId;

    if (!txId || typeof txId !== "string") {
      throw new Error(
        `Algorand node did not return a valid transaction id. Response: ${JSON.stringify(sendResult)}`
      );
    }

    return txId;
  };

  // Get current network config based on selection
  const currentNetworkConfig = NETWORK_CONFIGS[selectedNetwork];
  const EXPECTED_CHAIN_ID = currentNetworkConfig.chainId;
  const EXPECTED_CHAIN_ID_DECIMAL = currentNetworkConfig.chainIdDecimal;

  // Persist network selection and active wallet
  useEffect(() => {
    localStorage.setItem("selectedNetwork", selectedNetwork);
    if (activeAlgorandWallet) {
      localStorage.setItem("activeAlgorandWallet", activeAlgorandWallet);
    } else {
      localStorage.removeItem("activeAlgorandWallet");
    }
    
    // Initialize Algorand client if needed
    if (selectedNetwork === "algorand") {
      const client = new algosdk.Algodv2("", "https://testnet-api.algonode.cloud", "");
      setAlgodClient(client);
    }
  }, [selectedNetwork, activeAlgorandWallet]);

  // Handle Algorand Wallet persistence (Pera only)
  useEffect(() => {
    const pera = new PeraWalletConnect();
    setPeraWallet(pera);

    pera.reconnectSession().then((accounts) => {
      if (accounts.length) {
        const address = normalizeAlgorandAddress(accounts[0]);
        if (address) {
          setAlgorandAccount(address);
          setConnected(true);
          setAccount(address);
          setActiveAlgorandWallet("pera");
          setSelectedNetwork("algorand");
        }
      }

      pera.on("Disconnect", () => {
        setAlgorandAccount(null);
        setAccount(null);
        setConnected(false);
        setActiveAlgorandWallet(null);
      });
    }).catch((e) => console.log("Pera reconnect error:", e));
  }, [activeAlgorandWallet]);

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
  // Algorand Helpers (Pera & Kibisis)
  // ==============================
  
  /**
   * Connect to Kibisis Browser Extension
   */
  const connectKibisis = async () => {
    if (typeof window.algorand === 'undefined') {
      toast.error("Kibisis Wallet not found. Please install the extension.");
      window.open("https://kibisis.org/", "_blank");
      return null;
    }

    try {
      const { result, chainValue } = await enableKibisisWithPreferredChains();
      if (result.accounts && result.accounts.length > 0) {
        console.log(`[Kibisis] connected with chain: ${chainValue}`);
        const address = normalizeAlgorandAddress(result.accounts[0]);
        if (!address) {
          throw new Error("Kibisis did not return a valid Algorand address");
        }

        setAlgorandAccount(address);
        setAccount(address);
        setActiveAlgorandWallet('kibisis');
        localStorage.setItem("activeAlgorandWallet", "kibisis");
        setSelectedNetwork("algorand");
        setConnected(true);
        await updateBalance(address);
        toast.success("Connected to Kibisis!");
        return address;
      }
    } catch (error) {
      console.error("❌ Kibisis connection failed:", error);
      toast.error("Kibisis connection failed");
    }
    return null;
  };

  /**
   * Helper to sign Algorand transactions using the active wallet
   */
  const signAlgorandTransaction = async (txn) => {
    const signerAddr = ensureValidAlgorandAddress(
      normalizeAlgorandAddress(algorandAccount),
      "signer address"
    );

    const { wallet } = resolveAlgorandSignerWallet();

    if (wallet === "pera") {
      if (!peraWallet) {
        throw new Error("Pera wallet is not initialized");
      }

      const singleTxnGroups = [{ txn, signers: [signerAddr] }];
      const signedTxnsResponse = await peraWallet.signTransaction([singleTxnGroups]);
      const normalizedSignedTxns = normalizeSignedTransactions(signedTxnsResponse);

      if (!normalizedSignedTxns.length) {
        throw new Error("Pera wallet returned no signed transactions");
      }

      return normalizedSignedTxns[0];
    }

    if (wallet === "kibisis") {
      const signedTxns = await signWithKibisis([txn], signerAddr);
      return signedTxns[0];
    }

    throw new Error("No active Algorand wallet for signing");
  };

  /**
   * Helper to sign a group of Algorand transactions
   */
  const signAlgorandTransactionGroup = async (txns) => {
    const signerAddr = ensureValidAlgorandAddress(
      normalizeAlgorandAddress(algorandAccount),
      "signer address"
    );

    const { wallet } = resolveAlgorandSignerWallet();

    if (wallet === "pera") {
      if (!peraWallet) {
        throw new Error("Pera wallet is not initialized");
      }

      const txnGroups = txns.map(txn => ({ txn, signers: [signerAddr] }));
      const signedTxnsResponse = await peraWallet.signTransaction([txnGroups]);
      const normalizedSignedTxns = normalizeSignedTransactions(signedTxnsResponse);

      if (normalizedSignedTxns.length < txns.length) {
        throw new Error(
          `Pera wallet returned ${normalizedSignedTxns.length} signed txn(s) for a ${txns.length}-txn group`
        );
      }

      return normalizedSignedTxns.slice(0, txns.length);
    }

    if (wallet === "kibisis") {
      return signWithKibisis(txns, signerAddr);
    }

    throw new Error("No active Algorand wallet for signing");
  };

  // ==============================
  // Smart Contract Interactions
  // ==============================
  
  /**
   * Transfer an ERC721 token via MetaMask
   */
  const transferERC721Token = async (contractAddress, toAddress, tokenId) => {
    if (!ethersProvider || !account) {
      throw new Error("Wallet not connected or Web3 not initialized");
    }

    try {
      // Minimal ERC721 ABI to execute safeTransferFrom
      const abi = [
        "function safeTransferFrom(address from, address to, uint256 tokenId)"
      ];
      
      const signer = await ethersProvider.getSigner();
      const contract = new ethers.Contract(contractAddress, abi, signer);
      
      const toastId = toast.loading("Confirm transaction in MetaMask...");
      
      // Execute the transfer
      const tx = await contract.safeTransferFrom(account, toAddress, tokenId);
      
      toast.loading("Waiting for blockchain confirmation...", { id: toastId });
      const receipt = await tx.wait();
      
      toast.success("Transaction Confirmed on Blockchain!", { id: toastId });
      
      return { success: true, transactionHash: receipt.hash || receipt.transactionHash, receipt };
    } catch (error) {
      console.error("ERC721 transfer failed:", error);
      let errorMessage = "Transaction failed or was rejected.";
      if (error.reason) errorMessage = error.reason;
      else if (error.message) errorMessage = error.message;
      throw new Error(errorMessage);
    }
  };

  // ==============================
  // Network Switching
  // ==============================
  /**
   * Mint an Algorand Standard Asset (ASA)
   * @param {Object} metadata - Metadata for the asset
   * @returns {Promise<Object>} - Transaction response
   */
  const mintAlgorandASA = async (metadata) => {
    console.log("🚀 MINT_ALGORAND_ASA_V5_LOADED");
    if (!algorandAccount || !algodClient) {
      throw new Error("Algorand wallet not connected");
    }

    try {
      const suggestedParams = await algodClient.getTransactionParams().do();
      
      // Create the Asset Config Transaction (Minting)
      console.log("🛠️ Preparing ASA Mint Transaction...");
      console.log("   - Raw algorandAccount:", algorandAccount);
      console.log("   - Type of algorandAccount:", typeof algorandAccount);

      const senderAddr = ensureValidAlgorandAddress(
        normalizeAlgorandAddress(algorandAccount),
        "sender address"
      );

      const configuredClawbackRaw =
        metadata?.clawback_address || import.meta.env.VITE_ALGORAND_PLATFORM_ADDRESS;
      const configuredClawback = normalizeAlgorandAddress(configuredClawbackRaw);
      let clawbackAddr = senderAddr;
      if (configuredClawback) {
        try {
          clawbackAddr = ensureValidAlgorandAddress(
            configuredClawback,
            "marketplace clawback address"
          );
          console.log("   - Using configured marketplace clawback:", clawbackAddr);
        } catch (clawbackValidationError) {
          console.warn(
            "Invalid VITE_ALGORAND_PLATFORM_ADDRESS/clawback_address; falling back to creator clawback:",
            clawbackValidationError
          );
        }
      }

      console.log("   - Cleaned senderAddr:", senderAddr, "Length:", senderAddr.length);
      console.log("   ✅ Address decoding verification passed");
      
      if (!suggestedParams) {
        throw new Error("Could not fetch Algorand transaction parameters");
      }

      // Use v3 SDK builder shape to avoid legacy field mismatches.
      const assetCreateTxn = algosdk.makeAssetCreateTxnWithSuggestedParamsFromObject({
        sender: senderAddr,
        total: BigInt(1),
        decimals: 0,
        defaultFrozen: false,
        unitName: "DRM",
        assetName: (metadata.title || "XDRM Asset").substring(0, 32),
        manager: senderAddr,
        reserve: senderAddr,
        freeze: senderAddr,
        clawback: clawbackAddr,
        assetURL: metadata.image_uri || "",
        suggestedParams,
      });

      const parseMicroalgos = (value, fieldName) => {
        try {
          const parsed = BigInt(value);
          if (parsed < 0n) {
            throw new Error(`${fieldName} cannot be negative`);
          }
          if (parsed > BigInt(Number.MAX_SAFE_INTEGER)) {
            throw new Error(`${fieldName} exceeds supported range`);
          }
          return Number(parsed);
        } catch {
          throw new Error(`Invalid Algorand amount for ${fieldName}`);
        }
      };

      const registrationPaymentLeg = metadata?.registration_payment_leg;
      const hasRegistrationFeePayment =
        registrationPaymentLeg &&
        registrationPaymentLeg.to &&
        parseMicroalgos(registrationPaymentLeg.amount ?? 0, "registration payment") > 0;

      let sendResult;
      if (hasRegistrationFeePayment) {
        const feeReceiver = ensureValidAlgorandAddress(
          normalizeAlgorandAddress(registrationPaymentLeg.to),
          "registration platform fee receiver"
        );
        const feeAmount = parseMicroalgos(
          registrationPaymentLeg.amount,
          "registration platform fee"
        );

        const feePaymentTxn = algosdk.makePaymentTxnWithSuggestedParamsFromObject({
          sender: senderAddr,
          receiver: feeReceiver,
          amount: feeAmount,
          suggestedParams,
        });

        // Keep asset create as group leader so sendRawTransaction txId maps to ASA creation txn.
        const txns = [assetCreateTxn, feePaymentTxn];
        algosdk.assignGroupID(txns);

        const signedGroup = await signAlgorandTransactionGroup(txns);
        sendResult = await algodClient.sendRawTransaction(signedGroup).do();
      } else {
        const signedTxn = await signAlgorandTransaction(assetCreateTxn);
        sendResult = await algodClient.sendRawTransaction(signedTxn).do();
      }

      const txId = extractAlgorandTxId(sendResult);
      
      console.log("ASA Minted, TxID:", txId);
      
      // Wait for confirmation
      const confirmation = await algosdk.waitForConfirmation(algodClient, txId, 4);
      let assetIndex =
        confirmation?.["asset-index"] ??
        confirmation?.assetIndex ??
        confirmation?.["assetIndex"] ??
        null;

      if (!assetIndex) {
        try {
          const pendingTxn = await algodClient.pendingTransactionInformation(txId).do();
          assetIndex =
            pendingTxn?.["asset-index"] ??
            pendingTxn?.assetIndex ??
            pendingTxn?.["assetIndex"] ??
            null;
        } catch (pendingError) {
          console.warn("Could not fetch pending transaction info for ASA index:", pendingError);
        }
      }

      if (!assetIndex) {
        throw new Error("ASA minted but asset index was not found in confirmation response");
      }
      
      return { hash: txId, assetIndex };
    } catch (error) {
      console.error("Failed to mint Algorand ASA:", error);
      throw error;
    }
  };

  /**
   * Purchase a license on Algorand
   * @param {Object} txData - Transaction data from backend
   * @returns {Promise<Object>} - Transaction response
   */
  const purchaseAlgorandLicense = async (txData) => {
    if (!algorandAccount || !algodClient) {
      throw new Error("Algorand wallet not connected");
    }

    try {
      const suggestedParams = await algodClient.getTransactionParams().do();

      const buyerAddr = ensureValidAlgorandAddress(
        normalizeAlgorandAddress(algorandAccount),
        "buyer address"
      );

      const parseMicroalgos = (value, fieldName) => {
        try {
          const parsed = BigInt(value);
          if (parsed <= 0n) {
            throw new Error(`${fieldName} must be greater than zero`);
          }
          if (parsed > BigInt(Number.MAX_SAFE_INTEGER)) {
            throw new Error(`${fieldName} exceeds supported range`);
          }
          return Number(parsed);
        } catch {
          throw new Error(`Invalid Algorand payment amount for ${fieldName}`);
        }
      };

      const paymentLegs = Array.isArray(txData?.payment_legs) && txData.payment_legs.length > 0
        ? txData.payment_legs
        : [{ to: txData?.to, amount: txData?.value, purpose: "legacy_single_payment" }];

      const paymentTxns = paymentLegs.map((leg, index) => {
        const receiver = ensureValidAlgorandAddress(
          normalizeAlgorandAddress(leg?.to),
          `recipient address (payment leg ${index + 1})`
        );

        const amount = parseMicroalgos(
          leg?.amount ?? leg?.value,
          `payment leg ${index + 1}`
        );

        return algosdk.makePaymentTxnWithSuggestedParamsFromObject({
          sender: buyerAddr,
          receiver,
          amount,
          suggestedParams,
        });
      });

      if (!paymentTxns.length) {
        throw new Error("No Algorand payment legs were provided");
      }

      const hasAppCall = Number(txData?.appId) > 0 && Array.isArray(txData?.appArgs);

      const txns = [];

      const asaIdRaw = txData?.asaId ?? txData?.asa_id;
      if (asaIdRaw !== undefined && asaIdRaw !== null && `${asaIdRaw}`.trim() !== "") {
        const asaId = parseMicroalgos(asaIdRaw, "asaId");

        let isOptedIn = false;
        try {
          const buyerAccountInfo = await algodClient.accountInformation(buyerAddr).do();
          const buyerAssets = Array.isArray(buyerAccountInfo?.assets) ? buyerAccountInfo.assets : [];
          isOptedIn = buyerAssets.some((asset) => Number(asset?.["asset-id"]) === asaId);
        } catch (optInCheckError) {
          throw new Error(`Unable to verify Algorand opt-in status: ${optInCheckError?.message || optInCheckError}`);
        }

        if (!isOptedIn) {
          const optInTxn = algosdk.makeAssetTransferTxnWithSuggestedParamsFromObject({
            sender: buyerAddr,
            receiver: buyerAddr,
            amount: 0,
            assetIndex: asaId,
            suggestedParams,
          });

          txns.push(optInTxn);
        }
      }

      txns.push(...paymentTxns);

      if (hasAppCall) {
        // Optional application call used by backend for purchase audit/verification.
        const appArgs = txData.appArgs.map((arg) =>
          typeof arg === "string" ? new TextEncoder().encode(arg) : algosdk.encodeUint64(arg)
        );

        const appCallTxn = algosdk.makeApplicationNoOpTxnFromObject({
          sender: buyerAddr,
          appIndex: txData.appId,
          appArgs,
          suggestedParams,
        });

        txns.push(appCallTxn);
      }

      // Group transactions
      algosdk.assignGroupID(txns);
      
      // Sign using abstraction helper
      const signedTxns = await signAlgorandTransactionGroup(txns);
      const sendResult = await algodClient.sendRawTransaction(signedTxns).do();
      const txId = extractAlgorandTxId(sendResult);
      
      console.log("Algorand purchase submitted, TxID:", txId);
      
      // Wait for confirmation
      await algosdk.waitForConfirmation(algodClient, txId, 4);
      
      return { hash: txId };
    } catch (error) {
      console.error("Failed to purchase Algorand license:", error);
      throw error;
    }
  };

  const switchNetwork = async (networkKey) => {
    const config = NETWORK_CONFIGS[networkKey];
    if (!config) {
      toast.error("Invalid network selected");
      return false;
    }

    if (typeof window.ethereum === "undefined" || networkKey === "algorand") {
      // No EVM wallet connected or switching to Algorand
      setSelectedNetwork(networkKey);
      setConnected(networkKey === "algorand" ? !!algorandAccount : false);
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

  /**
   * Connect to Pera Wallet
   */
  const connectPeraWallet = async () => {
    try {
      const pera = peraWallet || new PeraWalletConnect();
      if (!peraWallet) {
        setPeraWallet(pera);
      }

      const accounts = await pera.connect();
      const address = normalizeAlgorandAddress(accounts?.[0]);
      if (!address) {
        throw new Error("Pera wallet did not return a valid Algorand address");
      }

      setAlgorandAccount(address);
      setAccount(address);
      setActiveAlgorandWallet('pera');
      localStorage.setItem("activeAlgorandWallet", "pera");
      setSelectedNetwork("algorand");
      setConnected(true);
      toast.success("Pera Wallet connected!");
      await updateBalance(address);
      return address;
    } catch (error) {
      console.error("Pera Wallet connection error:", error);
      toast.error("Failed to connect Pera Wallet");
      return null;
    }
  };

  // Connect wallet
  const connectWallet = async (targetNetwork = selectedNetwork) => {
    setConnecting(true);
    const networkToUse = (targetNetwork || selectedNetwork || "wirefluid").toLowerCase();
    const targetConfig = NETWORK_CONFIGS[networkToUse] || currentNetworkConfig;
    
    // Handle Algorand Connection
    if (networkToUse === "algorand") {
      try {
        const addr = await connectPeraWallet();
        setConnecting(false);
        return addr;
      } catch (e) {
        console.error("Algorand connection error:", e);
        setConnecting(false);
        return null;
      }
    }

    if (typeof window.ethereum === "undefined") {
      toast.error("MetaMask not installed");
      setConnecting(false);
      return false;
    }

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
      } else if (currentChainId !== targetConfig.chainId) {
        toast.error(
          `Wrong network detected. Please switch to ${targetConfig.label}`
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

      // Handle Algorand Balance
      if (selectedNetwork === "algorand" && algodClient) {
        try {
          const accountInfo = await algodClient.accountInformation(accountAddress).do();
          const balanceAlgo = Number(accountInfo.amount) / 1000000;
          const formattedBalance = balanceAlgo.toFixed(4);
          console.log(`💰 Algorand Balance: ${formattedBalance} ALGO`);
          setBalance(formattedBalance);
          return;
        } catch (algoError) {
          console.error("❌ Failed to fetch Algorand balance:", algoError);
        }
      }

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
      const getPreferredNetwork = () =>
        (localStorage.getItem("selectedNetwork") || selectedNetwork || "wirefluid").toLowerCase();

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

        // If user preference is Algorand, avoid overriding selection from EVM provider changes.
        if (getPreferredNetwork() === "algorand") {
          return;
        }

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
          // Preserve Algorand selection across reloads.
          if (getPreferredNetwork() === "algorand") {
            return;
          }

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

  const disconnectWallet = async () => {
    if (selectedNetwork === "algorand" && peraWallet) {
      await peraWallet.disconnect();
      setAlgorandAccount(null);
      setActiveAlgorandWallet(null);
    }
    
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
        transferERC721Token,
        checkTransactionStatus,
        updateBalance,
        refreshBalance,
        // Network info
        selectedNetwork,
        algorandAccount,
        setSelectedNetwork: switchNetwork,
        currentNetworkConfig,
        networkConfigs: NETWORK_CONFIGS,
        isCorrectNetwork: selectedNetwork === "algorand" ? !!algorandAccount : chainId === EXPECTED_CHAIN_ID,
        mintAlgorandASA,
        purchaseAlgorandLicense,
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
