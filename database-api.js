// Database API Integration for Clinic Management System
// This file provides client-side functions to interact with the database API

class ClinicAPI {
  constructor() {
    this.baseURL = window.location.origin;
    this.token = localStorage.getItem('authToken');
  }

  // Set authentication token
  setToken(token) {
    this.token = token;
    localStorage.setItem('authToken', token);
  }

  // Remove authentication token
  removeToken() {
    this.token = null;
    localStorage.removeItem('authToken');
  }

  // Make API request with authentication
  async request(endpoint, options = {}) {
    const url = `${this.baseURL}/api${endpoint}`;
    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      },
      ...options
    };

    if (this.token) {
      config.headers['Authorization'] = `Bearer ${this.token}`;
    }

    try {
      const response = await fetch(url, config);
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || `HTTP ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('API Request Error:', error);
      throw error;
    }
  }

  // Authentication methods
  async login(email, password) {
    const response = await this.request('/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    
    this.setToken(response.token);
    return response;
  }

  async register(email, password, userType = 'user') {
    const response = await this.request('/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, userType })
    });
    
    this.setToken(response.token);
    return response;
  }

  logout() {
    this.removeToken();
  }

  // Generic CRUD operations
  async getAll(resource) {
    return await this.request(`/${resource}`);
  }

  async getById(resource, id) {
    return await this.request(`/${resource}/${id}`);
  }

  async create(resource, data) {
    return await this.request(`/${resource}`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async update(resource, id, data) {
    return await this.request(`/${resource}/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  async delete(resource, id) {
    return await this.request(`/${resource}/${id}`, {
      method: 'DELETE'
    });
  }

  // Specific resource methods
  async getPatients() { return await this.getAll('patients'); }
  async createPatient(data) { return await this.create('patients', data); }
  async updatePatient(id, data) { return await this.update('patients', id, data); }
  async deletePatient(id) { return await this.delete('patients', id); }

  async getDoctors() { return await this.getAll('doctors'); }
  async createDoctor(data) { return await this.create('doctors', data); }
  async updateDoctor(id, data) { return await this.update('doctors', id, data); }
  async deleteDoctor(id) { return await this.delete('doctors', id); }

  async getAppointments() { return await this.getAll('appointments'); }
  async createAppointment(data) { return await this.create('appointments', data); }
  async updateAppointment(id, data) { return await this.update('appointments', id, data); }
  async deleteAppointment(id) { return await this.delete('appointments', id); }

  async getInvoices() { return await this.getAll('invoices'); }
  async createInvoice(data) { return await this.create('invoices', data); }
  async updateInvoice(id, data) { return await this.update('invoices', id, data); }
  async deleteInvoice(id) { return await this.delete('invoices', id); }

  async getDrugs() { return await this.getAll('drugs'); }
  async createDrug(data) { return await this.create('drugs', data); }
  async updateDrug(id, data) { return await this.update('drugs', id, data); }
  async deleteDrug(id) { return await this.delete('drugs', id); }

  async getMedicalRecords() { return await this.getAll('medical_records'); }
  async createMedicalRecord(data) { return await this.create('medical_records', data); }
  async updateMedicalRecord(id, data) { return await this.update('medical_records', id, data); }
  async deleteMedicalRecord(id) { return await this.delete('medical_records', id); }

  async getPrescriptions() { return await this.getAll('prescriptions'); }
  async createPrescription(data) { return await this.create('prescriptions', data); }
  async updatePrescription(id, data) { return await this.update('prescriptions', id, data); }
  async deletePrescription(id) { return await this.delete('prescriptions', id); }

  async getLabResults() { return await this.getAll('lab_results'); }
  async createLabResult(data) { return await this.create('lab_results', data); }
  async updateLabResult(id, data) { return await this.update('lab_results', id, data); }
  async deleteLabResult(id) { return await this.delete('lab_results', id); }

  // Settings
  async getSettings() { return await this.request('/settings'); }
  async saveSettings(data) { 
    return await this.request('/settings', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  // Dashboard stats
  async getDashboardStats() { return await this.request('/dashboard/stats'); }

  // Data synchronization
  async syncAllData() {
    try {
      const [
        patients, doctors, appointments, invoices, drugs,
        medicalRecords, prescriptions, labResults, settings, stats
      ] = await Promise.all([
        this.getPatients(),
        this.getDoctors(),
        this.getAppointments(),
        this.getInvoices(),
        this.getDrugs(),
        this.getMedicalRecords(),
        this.getPrescriptions(),
        this.getLabResults(),
        this.getSettings(),
        this.getDashboardStats()
      ]);

      return {
        patients,
        doctors,
        appointments,
        invoices,
        drugs,
        medicalRecords,
        prescriptions,
        labResults,
        settings,
        stats
      };
    } catch (error) {
      console.error('Data sync error:', error);
      throw error;
    }
  }

  // Backup and restore
  async createBackup() {
    const data = await this.syncAllData();
    const backup = {
      timestamp: new Date().toISOString(),
      version: '1.0',
      data
    };
    
    // Download backup file
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clinic-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    
    return backup;
  }

  // Check if user is authenticated
  isAuthenticated() {
    return !!this.token;
  }

  // Get user info from token
  getUserInfo() {
    if (!this.token) return null;
    
    try {
      const payload = JSON.parse(atob(this.token.split('.')[1]));
      return {
        userId: payload.userId,
        email: payload.email,
        userType: payload.userType,
        exp: payload.exp
      };
    } catch (error) {
      return null;
    }
  }

  // Check if token is expired
  isTokenExpired() {
    const userInfo = this.getUserInfo();
    if (!userInfo) return true;
    
    return Date.now() >= userInfo.exp * 1000;
  }
}

// Initialize API client
window.clinicAPI = new ClinicAPI();

// Auto-refresh token before expiration (only for database authentication)
setInterval(() => {
  // Only check token expiration if user is actually using database authentication
  if (window.clinicAPI.isAuthenticated() && window.clinicAPI.isTokenExpired()) {
    console.log('Database token expired, logging out...');
    window.clinicAPI.logout();
    // Only redirect if currently using database authentication
    if (typeof logout === 'function') {
      logout();
    }
  }
}, 300000); // Check every 5 minutes instead of every minute