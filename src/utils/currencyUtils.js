// Currency conversion utilities
export class CurrencyConverter {
  static ethToUsdRate = 2700; // Example rate - you should get this from an API
  
  static ethToUsd(ethAmount) {
    return parseFloat(ethAmount) * this.ethToUsdRate;
  }
  
  static usdToEth(usdAmount) {
    return parseFloat(usdAmount) / this.ethToUsdRate;
  }
  
  static formatEth(ethAmount) {
    return `${parseFloat(ethAmount).toFixed(4)} ETH`;
  }
  
  static formatUsd(usdAmount) {
    return `$${parseFloat(usdAmount).toFixed(2)}`;
  }
  
  static formatDual(ethAmount) {
    const usdAmount = this.ethToUsd(ethAmount);
    return `${this.formatEth(ethAmount)} (${this.formatUsd(usdAmount)})`;
  }
}

// User identification utilities
export class UserIdentifier {
  static getUserIdentifier(user) {
    if (!user) {
      // ✅ Fallback: Try to get from localStorage
      try {
        const savedUser = localStorage.getItem('userData');
        if (savedUser) {
          const parsedUser = JSON.parse(savedUser);
          return this.getUserIdentifier(parsedUser);
        }
      } catch (e) {
        console.error('Error parsing saved user data:', e);
      }
      return null;
    }
    
    // ✅ Priority 1: Use user.id (most common)
    if (user.id) {
      return String(user.id);
    }
    
    // ✅ Priority 2: Use user_id (PayPal users)
    if (user.user_id) {
      return String(user.user_id);
    }
    
    // ✅ Priority 3: Use _id (MongoDB ID)
    if (user._id) {
      return String(user._id);
    }
    
    // ✅ Priority 4: Use wallet_address (crypto users)
    if (user.wallet_address) {
      return user.wallet_address;
    }
    
    return null;
  }
  
  static isPayPalUser(user) {
    if (!user) return false;
    // PayPal user: has user_id or id, but no wallet_address
    return (!!user.user_id || !!user.id) && !user.wallet_address;
  }
  
  static isCryptoUser(user) {
    if (!user) return false;
    return !!user.wallet_address;
  }
}
