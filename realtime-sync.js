// Real-time Data Synchronization Manager
// This file handles real-time updates and synchronization between Firebase and local storage

class RealTimeSyncManager {
  constructor() {
    this.isOnline = false;
    this.listeners = new Map();
    this.pendingUpdates = new Map();
    this.syncInProgress = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    
    this.initialize();
  }

  async initialize() {
    try {
      // Wait for Firebase service to be ready
      const maxWait = 10000; // 10 seconds
      const startTime = Date.now();
      
      while (!window.firebaseService && (Date.now() - startTime) < maxWait) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      
      if (window.firebaseService) {
        this.setupRealtimeListeners();
        this.setupConnectionMonitoring();
        console.log('🔄 Real-time sync manager initialized');
      } else {
        console.warn('⚠️ Firebase service not available, sync manager disabled');
      }
    } catch (error) {
      console.error('❌ Real-time sync manager initialization failed:', error);
    }
  }

  setupConnectionMonitoring() {
    if (!window.firebaseService) return;

    window.firebaseService.onConnectionChange((isOnline) => {
      const wasOnline = this.isOnline;
      this.isOnline = isOnline;
      
      if (isOnline && !wasOnline) {
        this.onReconnect();
      } else if (!isOnline && wasOnline) {
        this.onDisconnect();
      }
    });
  }

  onReconnect() {
    console.log('🟢 Firebase reconnected - syncing pending updates');
    this.showNotification('🟢 اتصال الإنترنت متاح - جاري مزامنة البيانات', 'success');
    this.processPendingUpdates();
    this.reconnectAttempts = 0;
  }

  onDisconnect() {
    console.log('🔴 Firebase disconnected - switching to offline mode');
    this.showNotification('🔴 فقدان الاتصال - التبديل للوضع المحلي', 'warning');
  }

  setupRealtimeListeners() {
    if (!window.firebaseService) return;

    // Listen for user changes
    this.listenToDataType('users', 'clinic_users', (data) => {
      if (data) {
        const users = Array.isArray(data) ? data : Object.values(data);
        localStorage.setItem('clinic_users', JSON.stringify(users));
        this.notifyDataUpdate('users', users);
      }
    });

    // Listen for clinic data changes
    const clinicId = this.getCurrentClinicId();
    
    // Listen for doctors
    this.listenToDataType(`clinics/${clinicId}/doctors`, 'clinic-demo-v1', (data) => {
      this.updateClinicData('doctors', data);
    });

    // Listen for patients
    this.listenToDataType(`clinics/${clinicId}/patients`, 'clinic-demo-v1', (data) => {
      this.updateClinicData('patients', data);
    });

    // Listen for appointments
    this.listenToDataType(`clinics/${clinicId}/appointments`, 'clinic-demo-v1', (data) => {
      this.updateClinicData('appointments', data);
    });

    // Listen for invoices
    this.listenToDataType(`clinics/${clinicId}/invoices`, 'clinic-demo-v1', (data) => {
      this.updateClinicData('invoices', data);
    });

    // Listen for drugs
    this.listenToDataType(`clinics/${clinicId}/drugs`, 'clinic-demo-v1', (data) => {
      this.updateClinicData('drugs', data);
    });
  }

  listenToDataType(path, localKey, callback) {
    if (!window.firebaseService || !window.firebaseService.db) return;

    try {
      window.firebaseService.listen(`clinic-system/${path}`, callback, localKey);
      this.listeners.set(path, { localKey, callback });
    } catch (error) {
      console.error(`Error setting up listener for ${path}:`, error);
    }
  }

  updateClinicData(dataType, data) {
    if (!data) return;

    try {
      const existingData = JSON.parse(localStorage.getItem('clinic-demo-v1') || '{}');
      existingData[dataType] = Array.isArray(data) ? data : Object.values(data);
      localStorage.setItem('clinic-demo-v1', JSON.stringify(existingData));
      
      // Notify UI components of the update
      this.notifyDataUpdate(dataType, existingData[dataType]);
      
      console.log(`🔄 ${dataType} data updated from Firebase`);
    } catch (error) {
      console.error(`Error updating ${dataType} data:`, error);
    }
  }

  notifyDataUpdate(dataType, data) {
    // Dispatch custom events for UI components to listen to
    const event = new CustomEvent('dataUpdated', {
      detail: { type: dataType, data }
    });
    window.dispatchEvent(event);

    // Update UI if render functions are available
    if (typeof window.renderAll === 'function') {
      window.renderAll();
    }

    // Show notification for real-time updates
    if (this.isOnline) {
      this.showNotification(`تم تحديث بيانات ${this.getTypeLabel(dataType)} تلقائياً`, 'info', 2000);
    }
  }

  // Queue updates when offline
  queueUpdate(dataType, operation, itemId, data) {
    const key = `${dataType}_${operation}_${itemId}`;
    this.pendingUpdates.set(key, {
      dataType,
      operation,
      itemId,
      data,
      timestamp: Date.now()
    });
    
    // Persist pending updates
    const pending = Array.from(this.pendingUpdates.entries());
    localStorage.setItem('pending_firebase_updates', JSON.stringify(pending));
    
    console.log(`📝 Queued ${operation} for ${dataType}:${itemId}`);
  }

  async processPendingUpdates() {
    if (this.syncInProgress || !this.isOnline) return;

    this.syncInProgress = true;
    const pendingCount = this.pendingUpdates.size;
    
    if (pendingCount === 0) {
      this.syncInProgress = false;
      return;
    }

    console.log(`🔄 Processing ${pendingCount} pending updates...`);
    this.showNotification(`جاري مزامنة ${pendingCount} تحديثات معلقة...`, 'info');

    let successCount = 0;
    let errorCount = 0;

    for (const [key, update] of this.pendingUpdates) {
      try {
        await this.processUpdate(update);
        this.pendingUpdates.delete(key);
        successCount++;
      } catch (error) {
        console.error(`Failed to process update ${key}:`, error);
        errorCount++;
      }
    }

    // Update persisted pending updates
    if (this.pendingUpdates.size === 0) {
      localStorage.removeItem('pending_firebase_updates');
    } else {
      const remaining = Array.from(this.pendingUpdates.entries());
      localStorage.setItem('pending_firebase_updates', JSON.stringify(remaining));
    }

    this.syncInProgress = false;

    // Show sync results
    if (successCount > 0) {
      this.showNotification(`✅ تم مزامنة ${successCount} تحديثات بنجاح`, 'success');
    }
    if (errorCount > 0) {
      this.showNotification(`⚠️ فشل في مزامنة ${errorCount} تحديثات`, 'warning');
    }
  }

  async processUpdate(update) {
    const { dataType, operation, itemId, data } = update;

    switch (operation) {
      case 'create':
        if (dataType === 'users') {
          await window.firebaseService.addUser(data);
        } else {
          await window.firebaseService.addClinicItem(dataType, data);
        }
        break;
      case 'update':
        if (dataType === 'users') {
          await window.firebaseService.updateUser(itemId, data);
        } else {
          await window.firebaseService.updateClinicItem(dataType, itemId, data);
        }
        break;
      case 'delete':
        if (dataType === 'users') {
          // User deletion would need special handling
          console.warn('User deletion sync not implemented');
        } else {
          await window.firebaseService.deleteClinicItem(dataType, itemId);
        }
        break;
    }
  }

  // Load pending updates from storage
  loadPendingUpdates() {
    try {
      const pending = localStorage.getItem('pending_firebase_updates');
      if (pending) {
        const updates = JSON.parse(pending);
        this.pendingUpdates = new Map(updates);
        console.log(`📂 Loaded ${this.pendingUpdates.size} pending updates`);
      }
    } catch (error) {
      console.error('Error loading pending updates:', error);
      localStorage.removeItem('pending_firebase_updates');
    }
  }

  // Sync specific data immediately
  async syncData(dataType, operation = 'update', itemId = null, data = null) {
    if (this.isOnline && window.firebaseService) {
      try {
        await this.processUpdate({ dataType, operation, itemId, data });
        return true;
      } catch (error) {
        console.error(`Sync failed for ${dataType}:`, error);
        this.queueUpdate(dataType, operation, itemId, data);
        return false;
      }
    } else {
      this.queueUpdate(dataType, operation, itemId, data);
      return false;
    }
  }

  // Force full data sync
  async forceSync() {
    if (!this.isOnline || !window.firebaseService) {
      this.showNotification('غير متصل بالإنترنت - لا يمكن المزامنة', 'error');
      return;
    }

    this.showNotification('جاري إجراء مزامنة شاملة...', 'info');

    try {
      // Sync users
      const users = JSON.parse(localStorage.getItem('clinic_users') || '[]');
      if (users.length > 0) {
        await window.firebaseService.write('clinic-system/users', users, 'clinic_users');
      }

      // Sync clinic data
      const clinicData = JSON.parse(localStorage.getItem('clinic-demo-v1') || '{}');
      if (Object.keys(clinicData).length > 0) {
        const clinicId = this.getCurrentClinicId();
        await window.firebaseService.write(`clinic-system/clinics/${clinicId}`, clinicData, 'clinic-demo-v1');
      }

      this.showNotification('✅ تمت المزامنة الشاملة بنجاح', 'success');
    } catch (error) {
      console.error('Force sync failed:', error);
      this.showNotification('❌ فشلت المزامنة الشاملة', 'error');
    }
  }

  getCurrentClinicId() {
    const userId = localStorage.getItem('currentUserId') || 'default';
    return `clinic_${userId}`;
  }

  getTypeLabel(type) {
    const labels = {
      users: 'المستخدمين',
      doctors: 'الأطباء',
      patients: 'المرضى',
      appointments: 'المواعيد',
      invoices: 'الفواتير',
      drugs: 'الأدوية'
    };
    return labels[type] || type;
  }

  showNotification(message, type = 'info', duration = 3000) {
    // Try to use existing notification system
    if (typeof window.toast === 'function') {
      window.toast(message);
    } else if (typeof window.showNotification === 'function') {
      window.showNotification(message, type, duration);
    } else {
      console.log(`[${type.toUpperCase()}] ${message}`);
    }
  }

  // Cleanup
  destroy() {
    this.listeners.forEach((listener, path) => {
      if (window.firebaseService) {
        window.firebaseService.unlisten(path);
      }
    });
    this.listeners.clear();
    this.pendingUpdates.clear();
  }
}

// Initialize real-time sync manager
window.realTimeSyncManager = new RealTimeSyncManager();

// Expose sync functions for manual triggering
window.forceSyncData = () => window.realTimeSyncManager.forceSync();
window.syncSpecificData = (type, op, id, data) => window.realTimeSyncManager.syncData(type, op, id, data);

// Auto-initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  // Load any pending updates from previous sessions
  window.realTimeSyncManager.loadPendingUpdates();
  
  // Process pending updates after a short delay
  setTimeout(() => {
    window.realTimeSyncManager.processPendingUpdates();
  }, 3000);
});

console.log('🔄 Real-time sync manager loaded');