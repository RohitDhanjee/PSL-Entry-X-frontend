import { useEffect } from 'react';
import toast from 'react-hot-toast';

/**
 * Custom hook to protect artwork images from right-click, drag, and keyboard shortcuts
 * @param {boolean} enabled - Enable/disable protection (default: true)
 */
export const useImageProtection = (enabled = true) => {
  useEffect(() => {
    if (!enabled) return;

    // Handle right-click (context menu)
    const handleContextMenu = (e) => {
      // Allow right-click on interactive elements (buttons, links, inputs, etc.)
      if (e.target.closest('button, a, input, textarea, select, [role="button"]')) {
        return;
      }
      
      // Block right-click on images and image containers
      if (e.target.tagName === 'IMG' || e.target.closest('.image-container')) {
        e.preventDefault();
        toast.error('Right-click is disabled to protect artwork', {
          duration: 2000,
          icon: '🔒',
        });
        return false;
      }
    };

    // Handle keyboard shortcuts (DevTools, Print Screen, etc.)
    const handleKeyDown = (e) => {
      // Block F12 (DevTools)
      if (e.key === 'F12') {
        e.preventDefault();
        toast.error('Developer tools are disabled', {
          duration: 2000,
          icon: '🔒',
        });
        return false;
      }
      
      // Block Ctrl+Shift+I (DevTools)
      if (e.ctrlKey && e.shiftKey && e.key === 'I') {
        e.preventDefault();
        toast.error('Developer tools are disabled', {
          duration: 2000,
          icon: '🔒',
        });
        return false;
      }
      
      // Block Ctrl+Shift+C (Inspect Element)
      if (e.ctrlKey && e.shiftKey && e.key === 'C') {
        e.preventDefault();
        toast.error('Inspect element is disabled', {
          duration: 2000,
          icon: '🔒',
        });
        return false;
      }
      
      // Block Ctrl+Shift+J (Console)
      if (e.ctrlKey && e.shiftKey && e.key === 'J') {
        e.preventDefault();
        toast.error('Console is disabled', {
          duration: 2000,
          icon: '🔒',
        });
        return false;
      }
      
      // Block Ctrl+U (View Source)
      if (e.ctrlKey && e.key === 'u') {
        e.preventDefault();
        toast.error('View source is disabled', {
          duration: 2000,
          icon: '🔒',
        });
        return false;
      }
      
      // Block Print Screen
      if (e.key === 'PrintScreen') {
        e.preventDefault();
        toast.error('Screenshots are not allowed', {
          duration: 2000,
          icon: '📸',
        });
        return false;
      }
    };

    // Handle text selection on images
    const handleSelectStart = (e) => {
      if (e.target.tagName === 'IMG' || e.target.closest('.image-container')) {
        e.preventDefault();
        return false;
      }
    };

    // Handle drag and drop
    const handleDragStart = (e) => {
      if (e.target.tagName === 'IMG') {
        e.preventDefault();
        return false;
      }
    };

    // Add event listeners
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('selectstart', handleSelectStart);
    document.addEventListener('dragstart', handleDragStart);

    // Cleanup function
    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('selectstart', handleSelectStart);
      document.removeEventListener('dragstart', handleDragStart);
    };
  }, [enabled]);
};