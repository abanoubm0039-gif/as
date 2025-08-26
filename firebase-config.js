// Firebase Configuration and Initialization
// This file handles Firebase Realtime Database setup and connection

// Firebase Configuration - Replace with your actual Firebase project config
const firebaseConfig = {
  apiKey: "your-api-key-here",
  authDomain: "your-project-id.firebaseapp.com",
  databaseURL: "https://your-project-id-default-rtdb.firebaseio.com/",
  projectId: "your-project-id",
  storageBucket: "your-project-id.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcdef123456"
};

// Production environment detection
const isProduction = window.location.hostname !== 'localhost' && 
                    window.location.hostname !== '127.0.0.1' && 
                    !window.location.hostname.includes('192.168');

// Enhanced error logging for production
function logError(message, error) {
  if (isProduction) {
    console.warn('[Firebase]', message);
  } else {
    console.error('[Firebase]', message, error);
  }
}

// Instructions for Firebase Setup:
/*
To get your Firebase configuration:
1. Go to https://console.firebase.google.com/
2. Create a new project or select existing one
3. Go to Project Settings (gear icon)
4. In "Your apps" section, click "Add app" and select "Web"
5. Register your app and copy the configuration object
6. Replace the firebaseConfig object above with your actual config
7. Enable Realtime Database in Firebase Console:
   - Go to "Realtime Database" in the left menu
   - Click "Create Database"
   - Choose "Start in test mode" for development
   - Select your preferred location
8. Update the databaseURL in the config above with your actual database URL
9. For production deployment:
   - Add your Netlify domain to Firebase Console > Authentication > Settings > Authorized domains
   - Update database rules for production security
*/

// Firebase App and Database instances
let firebaseApp = null;
let database = null;
let isFirebaseConnected = false;

// Initialize Firebase
function initializeFirebase() {
  try {
    // Check if Firebase SDK is loaded
    if (typeof firebase === 'undefined') {
      logError('Firebase SDK not loaded. Using localStorage fallback.');
      showConnectionStatus('error');
      return false;
    }

    // Validate configuration
    if (!firebaseConfig.apiKey || firebaseConfig.apiKey === 'your-api-key-here') {
      logError('Firebase configuration not set. Please update firebase-config.js with your project settings.');
      showConnectionStatus('error');
      return false;
    }

    // Initialize Firebase app
    if (!firebaseApp) {
      firebaseApp = firebase.initializeApp(firebaseConfig);
      database = firebase.database();
      
      // Test connection
      database.ref('.info/connected').on('value', (snapshot) => {
        isFirebaseConnected = snapshot.val();
        if (isFirebaseConnected) {
          console.log('🟢 Firebase connected successfully');
          showConnectionStatus('connected');
        } else {
          console.log('🔴 Firebase disconnected');
          showConnectionStatus('disconnected');
        }
      }, (error) => {
        logError('Firebase connection error:', error);
        showConnectionStatus('error');
      });
    }

    return true;
  } catch (error) {
    logError('Firebase initialization failed:', error);
    showConnectionStatus('error');
    return false;
  }
}

// Show connection status to user
function showConnectionStatus(status) {
  const statusColors = {
    connected: '#10b981',
    disconnected: '#f59e0b',
    error: '#ef4444'
  };

  const statusTexts = {
    connected: '🟢 متصل بالخادم',
    disconnected: '🟡 غير متصل - استخدام التخزين المحلي',
    error: '🔴 خطأ في الاتصال'
  };

  // Remove existing status indicator
  const existingStatus = document.getElementById('firebase-status');
  if (existingStatus) existingStatus.remove();

  // Create status indicator
  const statusDiv = document.createElement('div');
  statusDiv.id = 'firebase-status';
  statusDiv.style.cssText = `
    position: fixed;
    top: 10px;
    right: 10px;
    background: ${statusColors[status]};
    color: white;
    padding: 8px 12px;
    border-radius: 20px;
    font-size: 12px;
    font-weight: 500;
    z-index: 10001;
    box-shadow: 0 2px 10px rgba(0,0,0,0.2);
    transition: all 0.3s ease;
  `;
  statusDiv.textContent = statusTexts[status];

  document.body.appendChild(statusDiv);

  // Auto-hide after 5 seconds if connected
  if (status === 'connected') {
    setTimeout(() => {
      if (statusDiv) statusDiv.style.opacity = '0.5';
    }, 5000);
  }
}

// Export functions for global use
window.initializeFirebase = initializeFirebase;
window.getFirebaseDatabase = () => database;
window.isFirebaseConnected = () => isFirebaseConnected;

// Auto-initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  // Delay initialization to ensure Firebase SDK is loaded
  setTimeout(initializeFirebase, 1000);
});