import os
import uuid
import sqlite3
from datetime import datetime, timezone
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from werkzeug.utils import secure_filename
from werkzeug.security import generate_password_hash, check_password_hash

# Absolute paths — works locally and on PythonAnywhere
BASE_DIR    = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR    = os.path.dirname(BASE_DIR)          # project root (one level up from backend/)
DB_PATH     = os.path.join(BASE_DIR, 'database.sqlite')
UPLOAD_FOLDER = os.path.join(BASE_DIR, 'uploads')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

app = Flask(__name__, static_folder=ROOT_DIR, static_url_path='')
CORS(app)

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    c = conn.cursor()

    # --- USERS ---
    c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE,
            password TEXT,
            role TEXT,
            status TEXT
        )
    ''')

    # --- MATERIALS ---
    c.execute('''
        CREATE TABLE IF NOT EXISTS materials (
            id TEXT PRIMARY KEY,
            title TEXT,
            subject TEXT,
            year TEXT,
            type TEXT,
            description TEXT DEFAULT '',
            uploader TEXT,
            upload_date TEXT,
            file_path TEXT,
            file_name TEXT,
            file_size TEXT
        )
    ''')
    # Migrate: add description column if missing
    try:
        c.execute('ALTER TABLE materials ADD COLUMN description TEXT DEFAULT ""')
    except Exception:
        pass

    # --- MESSAGES (with channel support) ---
    c.execute('''
        CREATE TABLE IF NOT EXISTS messages (
            id TEXT PRIMARY KEY,
            sender TEXT,
            role TEXT,
            text TEXT,
            timestamp TEXT,
            channel TEXT DEFAULT 'General'
        )
    ''')
    # Migrate: add channel column if missing
    try:
        c.execute("ALTER TABLE messages ADD COLUMN channel TEXT DEFAULT 'General'")
    except Exception:
        pass

    # --- ANNOUNCEMENTS ---
    c.execute('''
        CREATE TABLE IF NOT EXISTS announcements (
            id TEXT PRIMARY KEY,
            text TEXT,
            created_by TEXT,
            created_at TEXT
        )
    ''')

    # --- MIGRATE PLAIN-TEXT PASSWORDS TO HASHED ---
    users = conn.execute('SELECT id, password FROM users').fetchall()
    for u in users:
        pw = u['password']
        if not (pw.startswith('scrypt:') or pw.startswith('pbkdf2:')):
            hashed = generate_password_hash(pw)
            conn.execute('UPDATE users SET password = ? WHERE id = ?', (hashed, u['id']))

    # --- SEED ADMIN (if not exists) ---
    c.execute('SELECT id FROM users WHERE username = ?', ('admin',))
    if not c.fetchone():
        c.execute(
            'INSERT INTO users (id, username, password, role, status) VALUES (?, ?, ?, ?, ?)',
            ('u_admin', 'admin', generate_password_hash('123'), 'Admin', 'Approved')
        )

    conn.commit()
    conn.close()

init_db()

# =============================================================
# STATIC
# =============================================================
@app.route('/')
def index():
    return app.send_static_file('index.html')

# =============================================================
# AUTH
# =============================================================
@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.json
    conn = get_db_connection()
    user = conn.execute(
        'SELECT * FROM users WHERE username = ?', (data['username'],)
    ).fetchone()
    conn.close()

    if user and check_password_hash(user['password'], data['password']):
        u = dict(user)
        u.pop('password', None)   # never send password to client
        return jsonify(u)
    return jsonify({'error': 'Invalid credentials'}), 401

@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.json
    conn = get_db_connection()
    existing = conn.execute(
        'SELECT id FROM users WHERE username = ?', (data['username'],)
    ).fetchone()
    if existing:
        conn.close()
        return jsonify({'error': 'Username already exists'}), 400

    user_id = 'u_' + str(uuid.uuid4())
    conn.execute(
        'INSERT INTO users (id, username, password, role, status) VALUES (?, ?, ?, ?, ?)',
        (user_id, data['username'], generate_password_hash(data['password']),
         data['role'], 'Pending')
    )
    conn.commit()
    conn.close()
    return jsonify({'id': user_id, 'username': data['username'],
                    'role': data['role'], 'status': 'Pending'})

# =============================================================
# USERS (admin management)
# =============================================================
@app.route('/api/users', methods=['GET'])
def get_users():
    conn = get_db_connection()
    users = conn.execute('SELECT id, username, role, status FROM users').fetchall()
    conn.close()
    return jsonify([dict(u) for u in users])

@app.route('/api/users/<user_id>/status', methods=['POST'])
def update_status(user_id):
    data = request.json
    conn = get_db_connection()
    conn.execute('UPDATE users SET status = ? WHERE id = ?', (data['status'], user_id))
    conn.commit()
    conn.close()
    return jsonify({'success': True})

# =============================================================
# MATERIALS
# =============================================================
@app.route('/api/materials', methods=['GET'])
def get_materials():
    uploader = request.args.get('uploader')
    conn = get_db_connection()
    if uploader:
        rows = conn.execute(
            'SELECT * FROM materials WHERE uploader = ? ORDER BY upload_date DESC',
            (uploader,)
        ).fetchall()
    else:
        rows = conn.execute(
            'SELECT * FROM materials ORDER BY upload_date DESC'
        ).fetchall()
    conn.close()
    return jsonify([dict(m) for m in rows])

@app.route('/api/materials/upload', methods=['POST'])
def upload_material():
    if 'file' not in request.files:
        return jsonify({'error': 'No file part'}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400

    filename = secure_filename(file.filename)
    file_id  = 'f_' + str(uuid.uuid4())
    save_name = f'{file_id}_{filename}'
    file_path = os.path.join(UPLOAD_FOLDER, save_name)
    file.save(file_path)

    size_bytes = os.path.getsize(file_path)
    size_kb = size_bytes / 1024
    size_str = f'{size_kb / 1024:.1f} MB' if size_kb > 1024 else f'{size_kb:.1f} KB'

    data     = request.form
    date_str = datetime.now().strftime('%B %d, %Y')

    conn = get_db_connection()
    conn.execute('''
        INSERT INTO materials
          (id, title, subject, year, type, description, uploader, upload_date, file_path, file_name, file_size)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (file_id, data.get('title'), data.get('subject'), data.get('year'),
          data.get('type'), data.get('description', ''), data.get('uploader'),
          date_str, save_name, filename, size_str))
    conn.commit()
    conn.close()
    return jsonify({'success': True, 'id': file_id})

@app.route('/api/materials/download/<file_id>', methods=['GET'])
def download_material(file_id):
    conn = get_db_connection()
    mat = conn.execute('SELECT * FROM materials WHERE id = ?', (file_id,)).fetchone()
    conn.close()
    if not mat:
        return jsonify({'error': 'File not found'}), 404
    return send_file(
        os.path.join(UPLOAD_FOLDER, mat['file_path']),
        as_attachment=True,
        download_name=mat['file_name']
    )

@app.route('/api/materials/view/<file_id>', methods=['GET'])
def view_material(file_id):
    """Serve file inline so PDFs open in the browser instead of downloading."""
    conn = get_db_connection()
    mat = conn.execute('SELECT * FROM materials WHERE id = ?', (file_id,)).fetchone()
    conn.close()
    if not mat:
        return jsonify({'error': 'File not found'}), 404
    return send_file(
        os.path.join(UPLOAD_FOLDER, mat['file_path']),
        as_attachment=False,          # ← inline, not attachment
        download_name=mat['file_name']
    )


@app.route('/api/materials/<file_id>', methods=['DELETE'])
def delete_material(file_id):
    conn = get_db_connection()
    mat = conn.execute('SELECT * FROM materials WHERE id = ?', (file_id,)).fetchone()
    if not mat:
        conn.close()
        return jsonify({'error': 'File not found'}), 404
    fp = os.path.join(UPLOAD_FOLDER, mat['file_path'])
    if os.path.exists(fp):
        os.remove(fp)
    conn.execute('DELETE FROM materials WHERE id = ?', (file_id,))
    conn.commit()
    conn.close()
    return jsonify({'success': True})

@app.route('/api/materials/<file_id>', methods=['PUT'])
def update_material(file_id):
    data = request.json
    conn = get_db_connection()
    mat = conn.execute('SELECT id FROM materials WHERE id = ?', (file_id,)).fetchone()
    if not mat:
        conn.close()
        return jsonify({'error': 'File not found'}), 404
    conn.execute('''
        UPDATE materials SET title=?, subject=?, year=?, type=?, description=?
        WHERE id=?
    ''', (data.get('title'), data.get('subject'), data.get('year'),
          data.get('type'), data.get('description', ''), file_id))
    conn.commit()
    conn.close()
    return jsonify({'success': True})

# =============================================================
# ANNOUNCEMENTS
# =============================================================
@app.route('/api/announcements', methods=['GET'])
def get_announcements():
    conn = get_db_connection()
    rows = conn.execute(
        'SELECT * FROM announcements ORDER BY created_at DESC'
    ).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])

@app.route('/api/announcements', methods=['POST'])
def post_announcement():
    data = request.json
    ann_id = 'a_' + str(uuid.uuid4())
    created_at = datetime.now().strftime('%B %d, %Y')
    conn = get_db_connection()
    conn.execute(
        'INSERT INTO announcements (id, text, created_by, created_at) VALUES (?, ?, ?, ?)',
        (ann_id, data['text'], data['created_by'], created_at)
    )
    conn.commit()
    conn.close()
    return jsonify({'success': True, 'id': ann_id})

@app.route('/api/announcements/<ann_id>', methods=['DELETE'])
def delete_announcement(ann_id):
    conn = get_db_connection()
    conn.execute('DELETE FROM announcements WHERE id = ?', (ann_id,))
    conn.commit()
    conn.close()
    return jsonify({'success': True})

# =============================================================
# CHAT (with channel support)
# =============================================================
@app.route('/api/chat', methods=['GET'])
def get_chat():
    channel = request.args.get('channel', 'General')
    conn = get_db_connection()
    rows = conn.execute(
        'SELECT * FROM messages WHERE channel = ? ORDER BY timestamp ASC',
        (channel,)
    ).fetchall()
    conn.close()
    return jsonify([dict(m) for m in rows])

@app.route('/api/chat/send', methods=['POST'])
def send_chat():
    data    = request.json
    msg_id  = 'm_' + str(uuid.uuid4())
    ts      = datetime.now(timezone.utc).isoformat()
    channel = data.get('channel', 'General')
    conn = get_db_connection()
    conn.execute(
        'INSERT INTO messages (id, sender, role, text, timestamp, channel) VALUES (?, ?, ?, ?, ?, ?)',
        (msg_id, data['sender'], data['role'], data['text'], ts, channel)
    )
    conn.commit()
    conn.close()
    return jsonify({'id': msg_id, 'sender': data['sender'], 'role': data['role'],
                    'text': data['text'], 'timestamp': ts, 'channel': channel})

if __name__ == '__main__':
    app.run(debug=True, port=5001)
