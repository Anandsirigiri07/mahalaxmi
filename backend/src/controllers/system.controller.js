const fs = require('fs');
const path = require('path');
const { query, isUsingFallback, getDbEngine } = require('../config/db');
const {
  getIntegrationStatus,
  sendEmailNotification,
  sendSmsNotification
} = require('../services/notificationService');

const SCHEMA_TABLES = [
  'users',
  'customer_profiles',
  'addresses',
  'categories',
  'products',
  'product_images',
  'product_variants',
  'inventory',
  'inventory_transactions',
  'carts',
  'cart_items',
  'orders',
  'order_items',
  'payments',
  'deliveries',
  'returns',
  'delivery_pincodes',
  'business_settings',
  'notifications'
];

function maskEmail(email) {
  const s = String(email || '');
  const parts = s.split('@');
  if (parts.length !== 2) return '***';
  const local = parts[0];
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${parts[1]}`;
}

function maskPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 4) return '******';
  return `+91 ******${digits.slice(-4)}`;
}

function parseSchemaDefinitions() {
  const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
  const map = {};
  if (!fs.existsSync(schemaPath)) return map;

  const raw = fs.readFileSync(schemaPath, 'utf8');
  const tableRegex = /CREATE TABLE IF NOT EXISTS\s+([a-z0-9_]+)\s*\(([\s\S]*?)\)\s*ENGINE=[^;]+;/gi;
  let match;
  while ((match = tableRegex.exec(raw)) !== null) {
    const tableName = match[1].toLowerCase();
    const ddl = match[0].trim();
    const bodyLines = match[2]
      .split('\n')
      .map(l => l.trim().replace(/,$/, ''))
      .filter(l => l && !l.startsWith('--'));
    const columns = bodyLines
      .filter(l => !/^(PRIMARY|FOREIGN|INDEX|UNIQUE|CONSTRAINT|KEY)\b/i.test(l))
      .map(l => {
        const parts = l.split(/\s+/);
        return {
          name: parts[0],
          definition: parts.slice(1).join(' ').replace(/\s*--.*$/, '')
        };
      });
    map[tableName] = { ddl, columns };
  }
  return map;
}

/**
 * GET /api/system/integrations
 * Live status of Email, SMS, WhatsApp, Gemini AI, Database, and API Endpoints + Recent Logs
 */
async function getIntegrations(req, res) {
  try {
    const integrations = getIntegrationStatus();
    const rawLogs = await query(`SELECT * FROM notifications ORDER BY created_at DESC LIMIT ?`, [20]).catch(() => []);
    const isAdmin = req.user && req.user.role === 'admin';
    const currentUserId = req.user ? Number(req.user.id) : null;

    const notifications = (rawLogs || []).map(n => {
      const isOwnerOfRow = isAdmin || (currentUserId && n.user_id && Number(n.user_id) === currentUserId);
      let safeRecipient = n.recipient || null;
      if (safeRecipient && !isOwnerOfRow) {
        safeRecipient = safeRecipient.includes('@') ? maskEmail(safeRecipient) : maskPhone(safeRecipient);
      }
      return {
        id: n.id,
        title: n.title,
        message: n.message,
        type: n.type || 'system',
        channel: n.channel || 'in_app',
        recipient: safeRecipient,
        status: n.status || 'logged',
        provider: n.provider || 'internal',
        preview_url: n.preview_url || null,
        created_at: n.created_at
      };
    });

    const endpoints = [
      { method: 'GET', path: '/api/health', description: 'Database engine health check & uptime' },
      { method: 'POST', path: '/api/auth/register', description: 'Create username + password account & send welcome Email/SMS' },
      { method: 'POST', path: '/api/auth/login', description: 'Authenticate user via username or email + password' },
      { method: 'GET', path: '/api/products', description: 'Fetch jewellery catalogue with wholesale/retail pricing' },
      { method: 'POST', path: '/api/cart/add', description: 'Add items to persistent MySQL/embedded cart' },
      { method: 'POST', path: '/api/orders', description: 'Checkout with transactional inventory lock & Email/SMS alert' },
      { method: 'GET', path: '/api/settings/pincodes/check', description: 'Validate Kalaburagi hyperlocal delivery PIN codes' },
      { method: 'POST', path: '/api/ai/stylist', description: 'Google Gemini 2.5 Flash AI Jewellery Stylist recommendation' },
      { method: 'GET', path: '/api/system/database', description: 'Inspect all 19 SQL CREATE TABLE schemas & live table rows' },
      { method: 'GET', path: '/api/system/integrations', description: 'Inspect live Email, SMS, AI, and WhatsApp API status' },
      { method: 'POST', path: '/api/system/test-notification', description: 'Dispatch live test Email / SMS notification and log row' }
    ];

    return res.json({
      success: true,
      integrations,
      notifications,
      endpoints
    });
  } catch (error) {
    console.error('Get Integrations Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to inspect API integrations.' });
  }
}

/**
 * POST /api/system/test-notification
 * Trigger a real/sandboxed test Email or SMS notification and persist in notifications table
 */
async function sendTestNotification(req, res) {
  try {
    const {
      channel = 'both',
      email,
      phone,
      message
    } = req.body || {};

    const cleanChannel = String(channel || 'both').toLowerCase();
    const targetEmail = String(email || req.user?.email || 'demo@mahalaxminovelties.com').trim();
    const targetPhone = String(phone || req.user?.phone || '9880042188').replace(/\D/g, '').slice(-10);
    const customMsg = String(
      message ||
      'Namaskara from Mahalaxmi Novelties, Sangam Talkies Complex, Kalaburagi! Your API notification integration (Email + SMS) is live and verified.'
    ).trim();

    if ((cleanChannel === 'email' || cleanChannel === 'both') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid recipient email address.' });
    }
    if ((cleanChannel === 'sms' || cleanChannel === 'both') && targetPhone.length !== 10) {
      return res.status(400).json({ success: false, message: 'Please provide a valid 10-digit Indian mobile number.' });
    }

    const results = [];
    if (cleanChannel === 'email' || cleanChannel === 'both') {
      const emailRes = await sendEmailNotification({
        to: targetEmail,
        subject: 'Mahalaxmi Novelties — Live Email API Verification',
        text: customMsg,
        userId: req.user?.id || null,
        type: 'email',
        useExternalPreview: true
      });
      results.push(emailRes);
    }

    if (cleanChannel === 'sms' || cleanChannel === 'both') {
      const smsRes = await sendSmsNotification({
        to: targetPhone,
        message: customMsg,
        userId: req.user?.id || null,
        type: 'sms'
      });
      results.push(smsRes);
    }

    return res.json({
      success: true,
      message: 'API notification dispatched and recorded in database table `notifications`.',
      results
    });
  } catch (error) {
    console.error('Test Notification Error:', error);
    return res.status(500).json({ success: false, message: 'Notification API test failed: ' + error.message });
  }
}

/**
 * GET /api/system/database
 * Inspect 19 SQL CREATE TABLE schemas, live row counts, and sanitized rows
 */
async function getDatabaseInspector(req, res) {
  try {
    const schemaMap = parseSchemaDefinitions();
    const tables = await Promise.all(
      SCHEMA_TABLES.map(async (tableName) => {
        const countRes = await query(`SELECT COUNT(*) AS cnt FROM ${tableName}`).catch(() => [{ cnt: 0 }]);
        const rowCount = Number(countRes?.[0]?.cnt || 0);
        const meta = schemaMap[tableName] || {
          ddl: `CREATE TABLE IF NOT EXISTS ${tableName} (id INT AUTO_INCREMENT PRIMARY KEY);`,
          columns: [{ name: 'id', definition: 'INT AUTO_INCREMENT PRIMARY KEY' }]
        };
        return {
          table_name: tableName,
          row_count: rowCount,
          column_count: meta.columns.length,
          columns: meta.columns,
          ddl: meta.ddl
        };
      })
    );
    const totalRows = tables.reduce((acc, t) => acc + t.row_count, 0);

    const isAdmin = req.user && req.user.role === 'admin';
    const currentUserId = req.user ? Number(req.user.id) : null;

    const [
      rawUsers,
      categories,
      productsRaw,
      inventoryRaw,
      ordersRaw,
      pincodes,
      settings,
      notificationsRaw
    ] = await Promise.all([
      query(`SELECT * FROM users`).catch(() => []),
      query(`SELECT * FROM categories ORDER BY display_order ASC, id ASC`).catch(() => []),
      query(`SELECT * FROM products`).catch(() => []),
      query(`SELECT product_id, physical_stock, reserved_stock FROM inventory`).catch(() => []),
      query(`SELECT * FROM orders ORDER BY id DESC LIMIT ? OFFSET ?`, [10, 0]).catch(() => []),
      query(`SELECT * FROM delivery_pincodes`).catch(() => []),
      query(`SELECT * FROM business_settings`).catch(() => []),
      query(`SELECT * FROM notifications ORDER BY created_at DESC LIMIT ?`, [10]).catch(() => [])
    ]);

    const categoryMap = new Map((categories || []).map(c => [Number(c.id), c.name_en]));
    const inventoryMap = new Map(
      (inventoryRaw || []).map(i => [
        Number(i.product_id),
        Math.max(0, Number(i.physical_stock || 0) - Number(i.reserved_stock || 0))
      ])
    );

    const users = [...rawUsers]
      .sort((a, b) => Number(b.id) - Number(a.id))
      .slice(0, 12)
      .map(u => {
        const isSelf = isAdmin || (currentUserId && Number(u.id) === currentUserId);
        return {
          id: u.id,
          full_name: u.full_name,
          username: u.username || (u.email ? u.email.split('@')[0] : null),
          email: isSelf ? u.email : maskEmail(u.email),
          phone: isSelf ? u.phone : maskPhone(u.phone),
          password_hash: '$2b$10$••••••••[bcrypt-protected]',
          role: u.role,
          account_type: u.account_type,
          is_active: u.is_active !== false,
          is_current_user: Boolean(currentUserId && Number(u.id) === currentUserId),
          created_at: u.created_at
        };
      });

    const products = (productsRaw || []).slice(0, 12).map(p => ({
      id: p.id,
      sku: p.sku,
      name_en: p.name_en,
      category_name: p.category_name || categoryMap.get(Number(p.category_id)) || `Category #${p.category_id}`,
      retail_price: p.retail_price,
      wholesale_price: p.wholesale_price,
      available_stock: p.available_stock ?? inventoryMap.get(Number(p.id)) ?? null
    }));

    const orders = (ordersRaw || []).slice(0, 10).map(o => ({
      id: o.id,
      order_number: o.order_number,
      order_type: o.order_type,
      order_status: o.order_status,
      payment_status: o.payment_status,
      payment_method: o.payment_method,
      total_amount: o.total_amount,
      created_at: o.created_at
    }));
    const notifications = (notificationsRaw || []).map(n => ({
      id: n.id,
      title: n.title,
      channel: n.channel || 'in_app',
      recipient: n.recipient
        ? (isAdmin || (currentUserId && Number(n.user_id) === currentUserId)
            ? n.recipient
            : (n.recipient.includes('@') ? maskEmail(n.recipient) : maskPhone(n.recipient)))
        : null,
      status: n.status || 'logged',
      provider: n.provider || 'internal',
      created_at: n.created_at
    }));

    const engineType = getDbEngine();
    const engineLabel = engineType === 'postgres'
      ? 'Neon PostgreSQL 18 (Lakebase Postgres)'
      : engineType === 'mysql'
        ? 'MySQL 8+ (InnoDB)'
        : 'Embedded Relational JSON Store (Schema-Synced)';

    return res.json({
      success: true,
      engine: engineLabel,
      total_tables: tables.length,
      total_rows: totalRows,
      tables,
      sample_data: {
        users,
        categories: (categories || []).slice(0, 10).map(c => ({
          id: c.id,
          name_en: c.name_en,
          slug: c.slug,
          display_order: c.display_order
        })),
        products,
        orders,
        delivery_pincodes: (pincodes || []).slice(0, 10),
        business_settings: (settings || []).slice(0, 12),
        notifications
      },
      current_user: req.user
        ? { id: req.user.id, username: req.user.username || null, email: req.user.email, role: req.user.role }
        : null
    });
  } catch (error) {
    console.error('Database Inspector Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to inspect database tables and rows.' });
  }
}

module.exports = {
  getIntegrations,
  sendTestNotification,
  getDatabaseInspector
};
