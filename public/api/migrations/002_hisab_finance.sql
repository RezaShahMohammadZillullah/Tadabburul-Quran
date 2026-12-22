-- Finance-only additive migration. Does not alter users, roles, or existing records.
CREATE TABLE IF NOT EXISTS fee_structures (
 id INTEGER PRIMARY KEY AUTOINCREMENT, academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
 name TEXT NOT NULL, fee_type TEXT NOT NULL CHECK(fee_type IN ('admission','monthly_tuition','exam','other')),
 amount_paisa INTEGER NOT NULL CHECK(amount_paisa>=0), billing_cycle TEXT NOT NULL DEFAULT 'monthly',
 is_active INTEGER NOT NULL DEFAULT 1, created_by INTEGER NOT NULL REFERENCES users(id),
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_hisab_fee_structures ON fee_structures(academy_id,is_active);
CREATE TABLE IF NOT EXISTS student_fee_invoices (
 id INTEGER PRIMARY KEY AUTOINCREMENT, academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
 invoice_no TEXT NOT NULL, student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 fee_structure_id INTEGER REFERENCES fee_structures(id) ON DELETE SET NULL, title TEXT NOT NULL,
 billing_period TEXT, due_date TEXT, amount_paisa INTEGER NOT NULL CHECK(amount_paisa>0),
 discount_paisa INTEGER NOT NULL DEFAULT 0 CHECK(discount_paisa>=0),
 paid_paisa INTEGER NOT NULL DEFAULT 0 CHECK(paid_paisa>=0),
 status TEXT NOT NULL DEFAULT 'unpaid' CHECK(status IN ('unpaid','partial','paid','void')),
 created_by INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 UNIQUE(academy_id,invoice_no), CHECK(discount_paisa<=amount_paisa)
);
CREATE INDEX IF NOT EXISTS idx_hisab_invoices_student ON student_fee_invoices(academy_id,student_user_id,status,due_date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_hisab_invoice_period ON student_fee_invoices(academy_id,student_user_id,fee_structure_id,billing_period) WHERE fee_structure_id IS NOT NULL AND billing_period IS NOT NULL AND status<>'void';
CREATE TABLE IF NOT EXISTS student_fee_payments (
 id INTEGER PRIMARY KEY AUTOINCREMENT, academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
 receipt_no TEXT NOT NULL, invoice_id INTEGER NOT NULL REFERENCES student_fee_invoices(id) ON DELETE RESTRICT,
 student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT, amount_paisa INTEGER NOT NULL CHECK(amount_paisa>0),
 payment_method TEXT NOT NULL CHECK(payment_method IN ('cash','bank','bkash','nagad','rocket','other')),
 reference_no TEXT, paid_date TEXT NOT NULL, note TEXT, received_by INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL,
 UNIQUE(academy_id,receipt_no)
);
CREATE INDEX IF NOT EXISTS idx_hisab_payments_invoice ON student_fee_payments(academy_id,invoice_id,paid_date DESC);
CREATE TABLE IF NOT EXISTS finance_categories (
 id INTEGER PRIMARY KEY AUTOINCREMENT, academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
 type TEXT NOT NULL CHECK(type IN ('income','expense')), name TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1,
 UNIQUE(academy_id,type,name)
);
CREATE TABLE IF NOT EXISTS finance_ledger_entries (
 id INTEGER PRIMARY KEY AUTOINCREMENT, academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
 entry_no TEXT NOT NULL, entry_type TEXT NOT NULL CHECK(entry_type IN ('income','expense')),
 category_id INTEGER REFERENCES finance_categories(id) ON DELETE SET NULL, category_name TEXT NOT NULL,
 entry_date TEXT NOT NULL, amount_paisa INTEGER NOT NULL CHECK(amount_paisa>0), description TEXT,
 created_by INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, UNIQUE(academy_id,entry_no)
);
CREATE INDEX IF NOT EXISTS idx_hisab_ledger_date ON finance_ledger_entries(academy_id,entry_date DESC);
