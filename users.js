// ======= USERS CRUD =======
function openUserModal(u) {
  const isEdit = !!u;
  u = u || {email: '', role: 'user', active: true, createdAt: new Date().toISOString().slice(0, 10)};

  openModal(isEdit ? 'تعديل مستخدم' : 'إضافة مستخدم', `
    <div style="display:grid;gap:10px">
      <input class="input" id="uEmail" placeholder="البريد الإلكتروني" type="email" value="${u.email}" ${isEdit ? 'readonly' : ''}>
      ${!isEdit ? '<input class="input" id="uPassword" placeholder="كلمة المرور" type="password">' : ''}
      <label>نوع المستخدم
        <select class="input" id="uRole">
          <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>مدير</option>
          <option value="user" ${u.role === 'user' ? 'selected' : ''}>مستخدم</option>
        </select>
      </label>
      <label>
        <input type="checkbox" id="uActive" ${u.active ? 'checked' : ''}> نشط
      </label>
      <input class="input" id="uCreatedAt" type="date" value="${u.createdAt}" readonly>
    </div>`, async () => {
    const usersKey = 'clinic_users';
    let users = JSON.parse(localStorage.getItem(usersKey) || '[]');

    if (isEdit) {
      // تحديث مستخدم موجود
      const user = users.find(user => user.email === u.email);
      if (user) {
        user.role = val('uRole');
        user.active = document.getElementById('uActive').checked;
        localStorage.setItem(usersKey, JSON.stringify(users));
        toast('تم تحديث المستخدم');
      }
    } else {
      // إضافة مستخدم جديد
      const email = val('uEmail').trim();
      const password = val('uPassword');

      if (!email || !password) {
        toast('الرجاء إدخال البريد الإلكتروني وكلمة المرور');
        return;
      }

      // التحقق من عدم وجود المستخدم مسبقاً
      if (users.some(user => user.email === email)) {
        toast('المستخدم موجود بالفعل');
        return;
      }

      // إنشاء المستخدم الجديد
      const passwordHash = await hash(password);
      users.push({
        email: email,
        passwordHash: passwordHash,
        role: val('uRole'),
        active: document.getElementById('uActive').checked,
        createdAt: val('uCreatedAt')
      });

      localStorage.setItem(usersKey, JSON.stringify(users));
      toast('تمت إضافة المستخدم');
    }

    renderUsers();
  });
}

function renderUsers() {
  const usersKey = 'clinic_users';
  const users = JSON.parse(localStorage.getItem(usersKey) || '[]');

  document.querySelector('#tblUsers tbody').innerHTML = users.map(u => `
    <tr>
      <td>${u.email}</td>
      <td>${u.role === 'admin' ? 'مدير' : 'مستخدم'}</td>
      <td>${u.active ? '<span class="tag success">نشط</span>' : '<span class="tag danger">غير نشط</span>'}</td>
      <td>${u.createdAt}</td>
      <td>
        <button class="btn" onclick="openUserModal(${JSON.stringify(u).replace(/"/g, '&quot;')})">تعديل</button>
        <button class="btn" onclick="deleteUser('${u.email}')">حذف</button>
      </td>
    </tr>`).join('') || `<tr><td colspan="5" class="muted">لا توجد مستخدمين</td></tr>`;
}

function deleteUser(email) {
  if (confirm('هل أنت متأكد من حذف هذا المستخدم؟')) {
    const usersKey = 'clinic_users';
    let users = JSON.parse(localStorage.getItem(usersKey) || '[]');
    users = users.filter(u => u.email !== email);
    localStorage.setItem(usersKey, JSON.stringify(users));
    toast('تم حذف المستخدم');
    renderUsers();
  }
}

// تهيئة قسم المستخدمين عند تحميل الصفحة
document.addEventListener('DOMContentLoaded', function() {
  // إنشاء مستخدم افتراضي إذا لم يكن هناك مستخدمين
  const usersKey = 'clinic_users';
  const users = JSON.parse(localStorage.getItem(usersKey) || '[]');

  if (users.length === 0) {
    // إنشاء حساب مدير افتراضي
    users.push({
      email: 'admin@example.com',
      passwordHash: '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9', // كلمة المرور: admin123
      role: 'admin',
      active: true,
      createdAt: new Date().toISOString().slice(0, 10)
    });

    localStorage.setItem(usersKey, JSON.stringify(users));
  }

  // إضافة دالة renderUsers إلى دالة renderAll
  const originalRenderAll = window.renderAll;
  window.renderAll = function() {
    if (originalRenderAll) originalRenderAll();
    renderUsers();
  };
});
