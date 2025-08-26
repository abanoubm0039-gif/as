// Firebase Service Layer for Clinic Management System
// This file provides data access layer between the UI and Firebase Realtime Database

class FirebaseService {
  constructor() {
    this.db = null;
    this.currentUser = null;
    this.isOnline = false;
    this.listeners = new Map();
    this.cache = new Map();
    
    // Initialize when Firebase is ready
    this.initialize();
  }

  async initialize() {
    try {
      // Wait for Firebase to be initialized
      const maxRetries = 10;
      let retries = 0;
      
      while (!window.getFirebaseDatabase && retries < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 500));
        retries++;
      }
      
      if (window.getFirebaseDatabase) {
        this.db = window.getFirebaseDatabase();
        this.isOnline = window.isFirebaseConnected();
        console.log('FirebaseService initialized successfully');
      } else {
        console.warn('Firebase database not available, using localStorage fallback');
      }
    } catch (error) {
      console.error('FirebaseService initialization failed:', error);
    }
  }

  // Database Structure:
  /*
  clinic-system/
    ├── users/
    │   ├── {userId}/
    │   │   ├── id
    │   │   ├── email
    │   │   ├── passwordHash
    │   │   ├── role
    │   │   ├── active
    │   │   ├── permissions/
    │   │   ├── createdAt
    │   │   ├── updatedAt
    │   │   └── lastLogin
    ├── clinics/
    │   ├── {clinicId}/
    │   │   ├── info/
    │   │   │   ├── name
    │   │   │   ├── phone
    │   │   │   └── address
    │   │   ├── doctors/
    │   │   │   └── {doctorId}/
    │   │   ├── patients/
    │   │   │   └── {patientId}/
    │   │   ├── appointments/
    │   │   │   └── {appointmentId}/
    │   │   ├── invoices/
    │   │   │   └── {invoiceId}/
    │   │   ├── drugs/
    │   │   │   └── {drugId}/
    │   │   └── settings/
    └── userClinics/
        └── {userId}/
            └── {clinicId}: true
  */

  // Get current user's clinic ID
  getCurrentClinicId() {
    const userId = localStorage.getItem('currentUserId');
    return userId ? `clinic_${userId}` : 'default_clinic';
  }

  // Generic Firebase operations with fallback to localStorage
  async read(path, fallbackKey = null) {
    try {
      if (this.db && this.isOnline) {
        const snapshot = await this.db.ref(path).once('value');
        const data = snapshot.val();
        
        // Cache the data
        this.cache.set(path, data);
        
        // Also store in localStorage as backup
        if (fallbackKey && data) {
          localStorage.setItem(fallbackKey, JSON.stringify(data));
        }
        
        return data;
      } else {
        // Fallback to localStorage
        if (fallbackKey) {
          const data = localStorage.getItem(fallbackKey);
          return data ? JSON.parse(data) : null;
        }
        return this.cache.get(path) || null;
      }
    } catch (error) {
      console.error('Read operation failed:', error);
      // Fallback to localStorage
      if (fallbackKey) {
        const data = localStorage.getItem(fallbackKey);
        return data ? JSON.parse(data) : null;
      }
      return null;
    }
  }

  async write(path, data, fallbackKey = null) {
    try {
      // Always store in localStorage first
      if (fallbackKey) {
        localStorage.setItem(fallbackKey, JSON.stringify(data));
      }
      
      if (this.db && this.isOnline) {
        await this.db.ref(path).set(data);
        console.log(`Data written to Firebase: ${path}`);
      } else {
        console.log(`Data stored locally: ${fallbackKey || path}`);
        // Queue for later sync when online
        this.queueForSync(path, data);
      }
      
      // Update cache
      this.cache.set(path, data);
      
      return true;
    } catch (error) {
      console.error('Write operation failed:', error);
      return false;
    }
  }

  async update(path, updates, fallbackKey = null) {
    try {
      // Update localStorage first
      if (fallbackKey) {
        const existing = localStorage.getItem(fallbackKey);
        const data = existing ? JSON.parse(existing) : {};
        Object.assign(data, updates);
        localStorage.setItem(fallbackKey, JSON.stringify(data));
      }
      
      if (this.db && this.isOnline) {
        await this.db.ref(path).update(updates);
        console.log(`Data updated in Firebase: ${path}`);
      } else {
        console.log(`Data updated locally: ${fallbackKey || path}`);
      }
      
      return true;
    } catch (error) {
      console.error('Update operation failed:', error);
      return false;
    }
  }

  async delete(path, fallbackKey = null, itemId = null) {
    try {
      if (this.db && this.isOnline) {
        await this.db.ref(path).remove();
        console.log(`Data deleted from Firebase: ${path}`);
      }
      
      // Update localStorage
      if (fallbackKey && itemId) {
        const existing = localStorage.getItem(fallbackKey);
        if (existing) {
          const data = JSON.parse(existing);
          if (Array.isArray(data)) {
            const filtered = data.filter(item => item.id !== itemId);
            localStorage.setItem(fallbackKey, JSON.stringify(filtered));
          } else if (data[itemId]) {
            delete data[itemId];
            localStorage.setItem(fallbackKey, JSON.stringify(data));
          }
        }
      }
      
      return true;
    } catch (error) {
      console.error('Delete operation failed:', error);
      return false;
    }
  }

  // Listen for real-time updates
  listen(path, callback, fallbackKey = null) {
    if (this.db && this.isOnline) {
      const ref = this.db.ref(path);
      ref.on('value', (snapshot) => {
        const data = snapshot.val();
        
        // Update localStorage backup
        if (fallbackKey && data) {
          localStorage.setItem(fallbackKey, JSON.stringify(data));
        }
        
        callback(data);
      });
      
      // Store listener for cleanup
      this.listeners.set(path, ref);
    } else {
      // Fallback: call callback with localStorage data
      if (fallbackKey) {
        const data = localStorage.getItem(fallbackKey);
        callback(data ? JSON.parse(data) : null);
      }
    }
  }

  // Stop listening to a path
  unlisten(path) {
    if (this.listeners.has(path)) {
      this.listeners.get(path).off();
      this.listeners.delete(path);
    }
  }

  // Clinic-specific operations
  async getClinicData(dataType) {
    const clinicId = this.getCurrentClinicId();
    const path = `clinic-system/clinics/${clinicId}/${dataType}`;
    const fallbackKey = dataType === 'users' ? 'clinic_users' : 'clinic-demo-v1';
    
    if (dataType === 'users') {
      return await this.read('clinic-system/users', 'clinic_users');
    } else {
      const clinicData = await this.read(`clinic-system/clinics/${clinicId}`, 'clinic-demo-v1');
      return clinicData ? clinicData[dataType] || [] : [];
    }
  }

  async setClinicData(dataType, data) {
    const clinicId = this.getCurrentClinicId();
    
    if (dataType === 'users') {
      return await this.write('clinic-system/users', data, 'clinic_users');
    } else {
      const path = `clinic-system/clinics/${clinicId}/${dataType}`;
      const fallbackKey = 'clinic-demo-v1';
      
      // For clinic data, we need to update the specific section
      const clinicData = await this.read(`clinic-system/clinics/${clinicId}`, fallbackKey) || {};
      clinicData[dataType] = data;
      
      return await this.write(`clinic-system/clinics/${clinicId}`, clinicData, fallbackKey);
    }
  }

  async addClinicItem(dataType, item) {
    const existing = await this.getClinicData(dataType) || [];
    const items = Array.isArray(existing) ? existing : Object.values(existing);
    
    // Generate ID if not provided
    if (!item.id) {
      item.id = Date.now();
    }
    
    items.push(item);
    return await this.setClinicData(dataType, items);
  }

  async updateClinicItem(dataType, itemId, updates) {
    const existing = await this.getClinicData(dataType) || [];
    const items = Array.isArray(existing) ? existing : Object.values(existing);
    
    const index = items.findIndex(item => item.id === itemId);
    if (index >= 0) {
      Object.assign(items[index], updates);
      return await this.setClinicData(dataType, items);
    }
    return false;
  }

  async deleteClinicItem(dataType, itemId) {
    const existing = await this.getClinicData(dataType) || [];
    const items = Array.isArray(existing) ? existing : Object.values(existing);
    
    const filtered = items.filter(item => item.id !== itemId);
    return await this.setClinicData(dataType, filtered);
  }

  // User management operations
  async getUsers() {
    return await this.read('clinic-system/users', 'clinic_users') || [];
  }

  async addUser(user) {
    const users = await this.getUsers();
    const userArray = Array.isArray(users) ? users : Object.values(users);
    userArray.push(user);
    return await this.write('clinic-system/users', userArray, 'clinic_users');
  }

  async updateUser(userId, updates) {
    const users = await this.getUsers();
    const userArray = Array.isArray(users) ? users : Object.values(users);
    
    const index = userArray.findIndex(user => user.id === userId || user.email === userId);
    if (index >= 0) {
      Object.assign(userArray[index], updates);
      return await this.write('clinic-system/users', userArray, 'clinic_users');
    }
    return false;
  }

  // Sync queue for offline operations
  queueForSync(path, data) {
    const syncQueue = JSON.parse(localStorage.getItem('firebase_sync_queue') || '[]');
    syncQueue.push({
      path,
      data,
      timestamp: Date.now(),
      operation: 'write'
    });
    localStorage.setItem('firebase_sync_queue', JSON.stringify(syncQueue));
  }

  async processSyncQueue() {
    if (!this.db || !this.isOnline) return;
    
    const syncQueue = JSON.parse(localStorage.getItem('firebase_sync_queue') || '[]');
    if (syncQueue.length === 0) return;
    
    console.log(`Processing ${syncQueue.length} queued operations...`);
    
    for (const operation of syncQueue) {
      try {
        await this.db.ref(operation.path).set(operation.data);
        console.log(`Synced: ${operation.path}`);
      } catch (error) {
        console.error(`Failed to sync: ${operation.path}`, error);
      }
    }
    
    // Clear the queue
    localStorage.setItem('firebase_sync_queue', '[]');
    console.log('Sync queue processed successfully');
  }

  // Connection status monitoring
  onConnectionChange(callback) {
    if (this.db) {
      this.db.ref('.info/connected').on('value', (snapshot) => {
        this.isOnline = snapshot.val();
        callback(this.isOnline);
        
        // Process sync queue when coming back online
        if (this.isOnline) {
          setTimeout(() => this.processSyncQueue(), 1000);
        }
      });
    }
  }

  // Cleanup
  destroy() {
    // Remove all listeners
    this.listeners.forEach((ref, path) => {
      ref.off();
    });
    this.listeners.clear();
    this.cache.clear();
  }
}

// Create global instance
window.firebaseService = new FirebaseService();

// Export for module use
if (typeof module !== 'undefined' && module.exports) {
  module.exports = FirebaseService;
}