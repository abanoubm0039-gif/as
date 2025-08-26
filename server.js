const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'clinic_management_secret_key_2024';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('.'));

// Initialize SQLite Database
const db = new sqlite3.Database('./clinic.db', (err) => {
  if (err) {
    console.error('Error opening database:', err);
  } else {
    console.log('Connected to SQLite database');
    initializeTables();
  }
});

// Create database tables
function initializeTables() {
  const tables = [
    // Users table
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      user_type TEXT DEFAULT 'user',
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    
    // Patients table
    `CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      name TEXT NOT NULL,
      phone TEXT,
      age INTEGER,
      gender TEXT,
      address TEXT,
      last_visit DATE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id)
    )`,
    
    // Doctors table
    `CREATE TABLE IF NOT EXISTS doctors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      name TEXT NOT NULL,
      specialty TEXT,
      phone TEXT,
      email TEXT,
      available INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id)
    )`,
    
    // Appointments table
    `CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      patient_id INTEGER,
      doctor_id INTEGER,
      date DATE NOT NULL,
      time TEXT NOT NULL,
      status TEXT DEFAULT 'مجدول',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id),
      FOREIGN KEY (patient_id) REFERENCES patients (id),
      FOREIGN KEY (doctor_id) REFERENCES doctors (id)
    )`,
    
    // Invoices table
    `CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      patient_id INTEGER,
      amount DECIMAL(10,2) NOT NULL,
      status TEXT DEFAULT 'غير مدفوعة',
      date DATE NOT NULL,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id),
      FOREIGN KEY (patient_id) REFERENCES patients (id)
    )`,
    
    // Drugs/Inventory table
    `CREATE TABLE IF NOT EXISTS drugs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      name TEXT NOT NULL,
      quantity INTEGER DEFAULT 0,
      min_quantity INTEGER DEFAULT 10,
      price DECIMAL(10,2),
      expiry_date DATE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id)
    )`,
    
    // Medical Records table
    `CREATE TABLE IF NOT EXISTS medical_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      patient_id INTEGER,
      doctor_id INTEGER,
      title TEXT NOT NULL,
      symptoms TEXT,
      diagnosis TEXT,
      treatment TEXT,
      notes TEXT,
      date DATE NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id),
      FOREIGN KEY (patient_id) REFERENCES patients (id),
      FOREIGN KEY (doctor_id) REFERENCES doctors (id)
    )`,
    
    // Prescriptions table
    `CREATE TABLE IF NOT EXISTS prescriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      patient_id INTEGER,
      doctor_id INTEGER,
      medications TEXT, -- JSON string
      date DATE NOT NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id),
      FOREIGN KEY (patient_id) REFERENCES patients (id),
      FOREIGN KEY (doctor_id) REFERENCES doctors (id)
    )`,
    
    // Lab Results table
    `CREATE TABLE IF NOT EXISTS lab_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      patient_id INTEGER,
      test_type TEXT NOT NULL,
      sample_date DATE,
      result_date DATE,
      results TEXT,
      status TEXT DEFAULT 'منتظر',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id),
      FOREIGN KEY (patient_id) REFERENCES patients (id)
    )`,
    
    // Settings table
    `CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      clinic_name TEXT,
      phone TEXT,
      address TEXT,
      settings_json TEXT, -- JSON string for additional settings
      FOREIGN KEY (user_id) REFERENCES users (id)
    )`
  ];

  tables.forEach((table) => {
    db.run(table, (err) => {
      if (err) console.error('Error creating table:', err);
    });
  });
  
  // Create default admin user
  createDefaultAdmin();
}

// Create default admin user
async function createDefaultAdmin() {
  const defaultEmail = 'admin@clinic.com';
  const defaultPassword = 'admin123';
  
  db.get('SELECT id FROM users WHERE email = ?', [defaultEmail], async (err, row) => {
    if (err) {
      console.error('Error checking admin user:', err);
      return;
    }
    
    if (!row) {
      const hashedPassword = await bcrypt.hash(defaultPassword, 10);
      db.run(
        'INSERT INTO users (email, password_hash, user_type) VALUES (?, ?, ?)',
        [defaultEmail, hashedPassword, 'admin'],
        (err) => {
          if (err) {
            console.error('Error creating admin user:', err);
          } else {
            console.log(`Default admin created: ${defaultEmail} / ${defaultPassword}`);
          }
        }
      );
    }
  });
}

// Middleware to verify JWT token
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid token' });
    }
    req.user = user;
    next();
  });
}

// Authentication Routes
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' });
  }

  db.get(
    'SELECT * FROM users WHERE email = ? AND active = 1',
    [email],
    async (err, user) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }

      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const validPassword = await bcrypt.compare(password, user.password_hash);
      if (!validPassword) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const token = jwt.sign(
        { userId: user.id, email: user.email, userType: user.user_type },
        JWT_SECRET,
        { expiresIn: '24h' }
      );

      res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          userType: user.user_type
        }
      });
    }
  );
});

app.post('/api/register', async (req, res) => {
  const { email, password, userType = 'user' } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    
    db.run(
      'INSERT INTO users (email, password_hash, user_type) VALUES (?, ?, ?)',
      [email, hashedPassword, userType],
      function(err) {
        if (err) {
          if (err.code === 'SQLITE_CONSTRAINT') {
            return res.status(400).json({ error: 'Email already exists' });
          }
          return res.status(500).json({ error: 'Database error' });
        }

        const token = jwt.sign(
          { userId: this.lastID, email, userType },
          JWT_SECRET,
          { expiresIn: '24h' }
        );

        res.status(201).json({
          token,
          user: {
            id: this.lastID,
            email,
            userType
          }
        });
      }
    );
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Generic CRUD operations
function createCrudRoutes(tableName, fields) {
  // GET all records
  app.get(`/api/${tableName}`, authenticateToken, (req, res) => {
    db.all(
      `SELECT * FROM ${tableName} WHERE user_id = ? ORDER BY created_at DESC`,
      [req.user.userId],
      (err, rows) => {
        if (err) {
          return res.status(500).json({ error: 'Database error' });
        }
        res.json(rows || []);
      }
    );
  });

  // GET single record
  app.get(`/api/${tableName}/:id`, authenticateToken, (req, res) => {
    db.get(
      `SELECT * FROM ${tableName} WHERE id = ? AND user_id = ?`,
      [req.params.id, req.user.userId],
      (err, row) => {
        if (err) {
          return res.status(500).json({ error: 'Database error' });
        }
        if (!row) {
          return res.status(404).json({ error: 'Record not found' });
        }
        res.json(row);
      }
    );
  });

  // POST new record
  app.post(`/api/${tableName}`, authenticateToken, (req, res) => {
    const data = req.body;
    data.user_id = req.user.userId;

    const fieldNames = Object.keys(data).join(', ');
    const placeholders = Object.keys(data).map(() => '?').join(', ');
    const values = Object.values(data);

    db.run(
      `INSERT INTO ${tableName} (${fieldNames}) VALUES (${placeholders})`,
      values,
      function(err) {
        if (err) {
          return res.status(500).json({ error: 'Database error' });
        }
        res.status(201).json({ id: this.lastID, ...data });
      }
    );
  });

  // PUT update record
  app.put(`/api/${tableName}/:id`, authenticateToken, (req, res) => {
    const data = req.body;
    delete data.id;
    delete data.user_id;
    delete data.created_at;

    const setClause = Object.keys(data).map(key => `${key} = ?`).join(', ');
    const values = [...Object.values(data), req.params.id, req.user.userId];

    db.run(
      `UPDATE ${tableName} SET ${setClause} WHERE id = ? AND user_id = ?`,
      values,
      function(err) {
        if (err) {
          return res.status(500).json({ error: 'Database error' });
        }
        if (this.changes === 0) {
          return res.status(404).json({ error: 'Record not found' });
        }
        res.json({ id: req.params.id, ...data });
      }
    );
  });

  // DELETE record
  app.delete(`/api/${tableName}/:id`, authenticateToken, (req, res) => {
    db.run(
      `DELETE FROM ${tableName} WHERE id = ? AND user_id = ?`,
      [req.params.id, req.user.userId],
      function(err) {
        if (err) {
          return res.status(500).json({ error: 'Database error' });
        }
        if (this.changes === 0) {
          return res.status(404).json({ error: 'Record not found' });
        }
        res.json({ message: 'Record deleted successfully' });
      }
    );
  });
}

// Create CRUD routes for all tables
createCrudRoutes('patients');
createCrudRoutes('doctors');
createCrudRoutes('appointments');
createCrudRoutes('invoices');
createCrudRoutes('drugs');
createCrudRoutes('medical_records');
createCrudRoutes('prescriptions');
createCrudRoutes('lab_results');

// Settings routes
app.get('/api/settings', authenticateToken, (req, res) => {
  db.get(
    'SELECT * FROM settings WHERE user_id = ?',
    [req.user.userId],
    (err, row) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }
      res.json(row || {});
    }
  );
});

app.post('/api/settings', authenticateToken, (req, res) => {
  const { clinic_name, phone, address, settings_json } = req.body;

  db.get(
    'SELECT id FROM settings WHERE user_id = ?',
    [req.user.userId],
    (err, row) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }

      if (row) {
        // Update existing settings
        db.run(
          'UPDATE settings SET clinic_name = ?, phone = ?, address = ?, settings_json = ? WHERE user_id = ?',
          [clinic_name, phone, address, settings_json, req.user.userId],
          (err) => {
            if (err) {
              return res.status(500).json({ error: 'Database error' });
            }
            res.json({ message: 'Settings updated successfully' });
          }
        );
      } else {
        // Create new settings
        db.run(
          'INSERT INTO settings (user_id, clinic_name, phone, address, settings_json) VALUES (?, ?, ?, ?, ?)',
          [req.user.userId, clinic_name, phone, address, settings_json],
          (err) => {
            if (err) {
              return res.status(500).json({ error: 'Database error' });
            }
            res.json({ message: 'Settings created successfully' });
          }
        );
      }
    }
  );
});

// Dashboard stats
app.get('/api/dashboard/stats', authenticateToken, (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  
  const queries = [
    { name: 'patients', query: 'SELECT COUNT(*) as count FROM patients WHERE user_id = ?' },
    { name: 'todayAppointments', query: 'SELECT COUNT(*) as count FROM appointments WHERE user_id = ? AND date = ?' },
    { name: 'unpaidInvoices', query: 'SELECT COUNT(*) as count FROM invoices WHERE user_id = ? AND status LIKE "%غير%"' },
    { name: 'lowStock', query: 'SELECT COUNT(*) as count FROM drugs WHERE user_id = ? AND quantity <= min_quantity' },
    { name: 'doctors', query: 'SELECT COUNT(*) as count FROM doctors WHERE user_id = ?' }
  ];

  const stats = {};
  let completed = 0;

  queries.forEach(({ name, query }) => {
    const params = query.includes('date = ?') ? [req.user.userId, today] : [req.user.userId];
    
    db.get(query, params, (err, row) => {
      if (err) {
        stats[name] = 0;
      } else {
        stats[name] = row.count;
      }
      
      completed++;
      if (completed === queries.length) {
        res.json(stats);
      }
    });
  });
});

// Serve static files
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'Control panel.html'));
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Access your clinic management system at: http://localhost:${PORT}`);
});

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down server...');
  db.close((err) => {
    if (err) {
      console.error('Error closing database:', err);
    } else {
      console.log('Database connection closed.');
    }
    process.exit(0);
  });
});