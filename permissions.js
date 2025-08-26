// Permission Management System for Clinic Control Panel
// This file provides functions to check and enforce user permissions and limits

class PermissionManager {
  constructor() {
    this.currentUserId = localStorage.getItem('currentUserId') || null;
    this.userPermissions = this.loadUserPermissions();
  }

  // Load current user's permissions
  loadUserPermissions() {
    if (!this.currentUserId) return null;
    
    // Try to get users from Firebase first, then localStorage
    let users = [];
    try {
      users = JSON.parse(localStorage.getItem('clinic_users') || '[]');
    } catch {
      users = [];
    }
    
    const user = users.find(u => u.id === this.currentUserId || u.email === this.currentUserId);
    return user?.permissions || null;
  }

  // Check if user has specific feature permission
  hasPermission(permission) {
    if (!this.userPermissions) return true; // No restrictions if no permissions set
    
    // Check expiry date
    if (this.userPermissions.timeRestrictions?.expiryDate) {
      const expiry = new Date(this.userPermissions.timeRestrictions.expiryDate);
      if (new Date() > expiry) {
        this.showPermissionError('انتهت صلاحية حسابك. يرجى التواصل مع المدير.');
        return false;
      }
    }
    
    // Check working hours
    if (this.userPermissions.timeRestrictions) {
      const now = new Date();
      const currentTime = now.toTimeString().slice(0, 5);
      const { allowedHoursFrom, allowedHoursTo } = this.userPermissions.timeRestrictions;
      
      if (currentTime < allowedHoursFrom || currentTime > allowedHoursTo) {
        this.showPermissionError(`يمكنك الوصول للنظام فقط من ${allowedHoursFrom} إلى ${allowedHoursTo}`);
        return false;
      }
    }
    
    // Check feature permissions
    return this.userPermissions.features?.[permission] !== false;
  }

  // Check if user can add more items (enforce limits)
  canAddMore(type) {
    if (!this.userPermissions?.limits) return { allowed: true, message: '' };
    
    const limit = this.userPermissions.limits[`max${type.charAt(0).toUpperCase() + type.slice(1)}`];
    if (!limit || limit === 0) return { allowed: true, message: '' };
    
    const current = this.getCurrentCount(type);
    const allowed = current < limit;
    
    let message = '';
    if (!allowed) {
      const typeLabel = this.getTypeLabel(type);
      message = `وصلت للحد الأقصى المسموح من ${typeLabel} (${limit})، الحالي: ${current}\nبرجاء الاشتراك في الباقة الأعلى حتى تتمكن من إضافة المزيد`;
    }
    
    return {
      allowed,
      current,
      limit,
      remaining: Math.max(0, limit - current),
      message
    };
  }

  // Get current count of items for a user
  getCurrentCount(type) {
    const storageKeys = {
      doctors: 'clinic-demo-v1',
      patients: 'clinic-demo-v1',
      appointments: 'clinic-demo-v1',
      invoices: 'clinic-demo-v1',
      drugs: 'clinic-demo-v1'
    };
    
    try {
      const data = JSON.parse(localStorage.getItem(storageKeys[type]) || '{}');
      const items = data[type] || [];
      return Array.isArray(items) ? items.length : 0;
    } catch {
      return 0;
    }
  }

  // Show permission error
  showPermissionError(message) {
    // Try to use the existing toast function if available
    if (typeof toast === 'function') {
      toast(message);
    } else if (typeof showNotification === 'function') {
      showNotification(message, 'error');
    } else {
      // Create a custom toast for permission errors
      this.showCustomToast(message);
    }
  }
  
  // Custom toast implementation
  showCustomToast(message) {
    const existingToast = document.getElementById('permissionToast');
    if (existingToast) existingToast.remove();
    
    const toast = document.createElement('div');
    toast.id = 'permissionToast';
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: linear-gradient(135deg, #ef4444, #dc2626);
      color: white;
      padding: 16px 24px;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(239, 68, 68, 0.3);
      z-index: 10000;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 14px;
      font-weight: 500;
      max-width: 400px;
      animation: slideInRight 0.3s ease-out;
      backdrop-filter: blur(10px);
      border: 1px solid rgba(255, 255, 255, 0.1);
    `;
    
    // Add slide animation styles
    if (!document.getElementById('permissionToastStyles')) {
      const style = document.createElement('style');
      style.id = 'permissionToastStyles';
      style.textContent = `
        @keyframes slideInRight {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        @keyframes slideOutRight {
          from { transform: translateX(0); opacity: 1; }
          to { transform: translateX(100%); opacity: 0; }
        }
      `;
      document.head.appendChild(style);
    }
    
    toast.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        <span style="font-size: 16px;">⚠️</span>
        <span>${message}</span>
      </div>
    `;
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
      toast.style.animation = 'slideOutRight 0.3s ease-in';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  // Check permissions before allowing action
  checkAction(action, type = null) {
    switch (action) {
      case 'export':
        return this.hasPermission('canExportData');
      case 'reports':
        return this.hasPermission('canUseReports');
      case 'manage_users':
        return this.hasPermission('canManageUsers');
      case 'ai':
        return this.hasPermission('canAccessAI');
      case 'settings':
        return this.hasPermission('canModifySettings');
      case 'financials':
        return this.hasPermission('canViewFinancials');
      case 'delete':
        return this.hasPermission('canDeleteData');
      case 'backup':
        return this.hasPermission('canBackupRestore');
      case 'add':
        if (type) {
          const limitCheck = this.canAddMore(type);
          if (!limitCheck.allowed) {
            this.showPermissionError(limitCheck.message);
            return false;
          }
        }
        return true;
      default:
        return true;
    }
  }

  // Get permission summary for UI
  getPermissionSummary() {
    if (!this.userPermissions) return null;
    
    const summary = {
      limits: {},
      features: this.userPermissions.features || {},
      timeRestrictions: this.userPermissions.timeRestrictions || {},
      isExpired: false,
      isOutsideHours: false
    };
    
    // Calculate limits usage
    if (this.userPermissions.limits) {
      Object.keys(this.userPermissions.limits).forEach(key => {
        const type = key.replace('max', '').toLowerCase();
        const limit = this.userPermissions.limits[key];
        const current = this.getCurrentCount(type);
        
        summary.limits[type] = {
          limit,
          current,
          remaining: Math.max(0, limit - current),
          percentage: limit > 0 ? Math.round((current / limit) * 100) : 0
        };
      });
    }
    
    // Check expiry
    if (summary.timeRestrictions.expiryDate) {
      summary.isExpired = new Date() > new Date(summary.timeRestrictions.expiryDate);
    }
    
    // Check working hours
    if (summary.timeRestrictions.allowedHoursFrom && summary.timeRestrictions.allowedHoursTo) {
      const currentTime = new Date().toTimeString().slice(0, 5);
      summary.isOutsideHours = currentTime < summary.timeRestrictions.allowedHoursFrom || 
                              currentTime > summary.timeRestrictions.allowedHoursTo;
    }
    
    return summary;
  }

  // Update current user ID (call when user logs in)
  setCurrentUser(userId) {
    this.currentUserId = userId;
    localStorage.setItem('currentUserId', userId);
    this.userPermissions = this.loadUserPermissions();
  }

  // Initialize permission checks for UI elements
  initializePermissionChecks() {
    // Add permission checks to buttons and features
    this.addPermissionChecksToButtons();
    this.showPermissionStatus();
  }

  // Add permission checks to existing buttons
  addPermissionChecksToButtons() {
    // Export buttons
    const exportButtons = document.querySelectorAll('[onclick*="export"], [onclick*="backup"]');
    exportButtons.forEach(btn => {
      if (!this.hasPermission('canExportData')) {
        btn.disabled = true;
        btn.title = 'ليس لديك صلاحية تصدير البيانات';
        btn.style.opacity = '0.5';
      }
    });

    // Delete buttons
    const deleteButtons = document.querySelectorAll('[onclick*="delete"], [onclick*="remove"]');
    deleteButtons.forEach(btn => {
      if (!this.hasPermission('canDeleteData')) {
        btn.disabled = true;
        btn.title = 'ليس لديك صلاحية حذف البيانات';
        btn.style.opacity = '0.5';
      }
    });

    // Settings buttons
    const settingsButtons = document.querySelectorAll('[data-section="settings"], [onclick*="settings"]');
    settingsButtons.forEach(btn => {
      if (!this.hasPermission('canModifySettings')) {
        btn.disabled = true;
        btn.title = 'ليس لديك صلاحية تعديل الإعدادات';
        btn.style.opacity = '0.5';
      }
    });

    // AI features
    const aiElements = document.querySelectorAll('.ai-chat-button, [onclick*="ai"]');
    aiElements.forEach(el => {
      if (!this.hasPermission('canAccessAI')) {
        el.style.display = 'none';
      }
    });
    
    // Add limit indicators to add buttons
    this.addLimitIndicatorsToButtons();
  }
  
  // Add limit indicators to add buttons
  addLimitIndicatorsToButtons() {
    const addButtons = [
      { selector: '[onclick*="openDoctorModal()"], [onclick*="quickAdd(\'doctor\')"]', type: 'doctors' },
      { selector: '[onclick*="openPatientModal()"], [onclick*="quickAdd(\'patient\')"]', type: 'patients' },
      { selector: '[onclick*="openAppointmentModal()"], [onclick*="quickAdd(\'appointment\')"]', type: 'appointments' },
      { selector: '[onclick*="openInvoiceModal()"], [onclick*="quickAdd(\'invoice\')"]', type: 'invoices' },
      { selector: '[onclick*="openDrugModal()"]', type: 'drugs' }
    ];
    
    addButtons.forEach(({ selector, type }) => {
      const buttons = document.querySelectorAll(selector);
      const limitCheck = this.canAddMore(type);
      
      buttons.forEach(btn => {
        if (!limitCheck.allowed) {
          btn.style.opacity = '0.6';
          btn.style.cursor = 'not-allowed';
          btn.title = `وصلت للحد الأقصى (${limitCheck.limit})\nبرجاء الاشتراك في باقة أعلى`;
        } else if (limitCheck.limit > 0) {
          // Show remaining count for limited users
          const remaining = limitCheck.remaining;
          btn.title = `يمكنك إضافة ${remaining} عنصر آخر`;
        }
      });
    });
  }

  // Show permission status in UI
  showPermissionStatus() {
    const summary = this.getPermissionSummary();
    if (!summary) return;

    // Create permission status indicator
    const statusHTML = `
      <div id="permissionStatus" class="fixed bottom-4 left-4 bg-white border border-gray-200 rounded-lg p-3 shadow-lg z-50" style="max-width: 300px;">
        <div class="flex items-center gap-2 mb-2">
          <i class="fas fa-shield-alt text-blue-600"></i>
          <span class="font-semibold text-sm">حالة الصلاحيات</span>
          <button onclick="document.getElementById('permissionStatus').style.display='none'" class="ml-auto text-gray-400 hover:text-gray-600">
            <i class="fas fa-times"></i>
          </button>
        </div>
        ${summary.isExpired ? '<div class="text-red-600 text-xs mb-1">⚠️ انتهت صلاحية الحساب</div>' : ''}
        ${summary.isOutsideHours ? '<div class="text-yellow-600 text-xs mb-1">⏰ خارج ساعات العمل المسموحة</div>' : ''}
        <div class="space-y-1">
          ${Object.entries(summary.limits).map(([type, data]) => {
            if (data.limit === 0) return '';
            const color = data.percentage > 90 ? 'red' : data.percentage > 70 ? 'yellow' : 'green';
            return `
              <div class="text-xs">
                <span class="capitalize">${this.getTypeLabel(type)}</span>: 
                <span class="text-${color}-600">${data.current}/${data.limit}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    // Remove existing status if any
    const existing = document.getElementById('permissionStatus');
    if (existing) existing.remove();

    // Add new status
    document.body.insertAdjacentHTML('beforeend', statusHTML);

    // Auto-hide after 10 seconds
    setTimeout(() => {
      const status = document.getElementById('permissionStatus');
      if (status) status.style.display = 'none';
    }, 10000);
  }

  // Get Arabic label for data type
  getTypeLabel(type) {
    const labels = {
      doctors: 'الأطباء',
      patients: 'المرضى',
      appointments: 'المواعيد',
      invoices: 'الفواتير',
      drugs: 'الأدوية'
    };
    return labels[type] || type;
  }
}

// Global permission manager instance
window.permissionManager = new PermissionManager();

// Utility functions for easy access
window.checkPermission = (permission) => window.permissionManager.hasPermission(permission);
window.checkLimit = (type) => window.permissionManager.canAddMore(type);
window.checkAction = (action, type) => window.permissionManager.checkAction(action, type);

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  window.permissionManager.initializePermissionChecks();
});

// Example usage in your existing code:
/*
// Before adding a new doctor
if (!checkAction('add', 'doctors')) {
  return; // Don't proceed
}

// Before exporting data
if (!checkAction('export')) {
  return; // Don't proceed
}

// Before showing financial data
if (!checkPermission('canViewFinancials')) {
  hideFinancialElements();
}
*/