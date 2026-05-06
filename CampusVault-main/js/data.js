// Auto-detect environment: relative URL when deployed, localhost when running locally
const API_BASE = (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')
    ? 'http://127.0.0.1:5001/api'
    : '/api';
window.API_BASE = API_BASE;

// --- AUTH ---
async function getUsers() {
    const res = await fetch(`${API_BASE}/users`);
    return await res.json();
}

async function registerUser(username, password, role) {
    const res = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, role })
    });
    if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || 'Registration failed');
    }
    return await res.json();
}

async function loginUser(username, password) {
    const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
    });
    if (!res.ok) return null;
    return await res.json();
}

async function updateUserStatus(userId, newStatus) {
    const res = await fetch(`${API_BASE}/users/${userId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
    });
    return res.ok;
}

// --- MATERIALS ---
async function getMaterials(uploaderFilter = null) {
    const url = uploaderFilter
        ? `${API_BASE}/materials?uploader=${encodeURIComponent(uploaderFilter)}`
        : `${API_BASE}/materials`;
    const res = await fetch(url);
    return await res.json();
}

async function uploadMaterial(formData) {
    try {
        const res = await fetch(`${API_BASE}/materials/upload`, {
            method: 'POST',
            body: formData
        });
        if (!res.ok) {
            let errorMsg = 'Upload failed';
            try {
                const errorData = await res.json();
                errorMsg = errorData.error || errorMsg;
            } catch (e) {
                errorMsg = await res.text() || errorMsg;
            }
            throw new Error(errorMsg);
        }
        return await res.json();
    } catch (err) {
        console.error('Fetch error:', err);
        throw err;
    }
}

async function deleteMaterial(id) {
    const res = await fetch(`${API_BASE}/materials/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Delete failed');
    return res.ok;
}

async function updateMaterial(id, metadata) {
    const res = await fetch(`${API_BASE}/materials/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(metadata)
    });
    if (!res.ok) throw new Error('Update failed');
    return await res.json();
}

// --- ANNOUNCEMENTS ---
async function getAnnouncements() {
    const res = await fetch(`${API_BASE}/announcements`);
    return await res.json();
}

async function postAnnouncement(text, created_by) {
    const res = await fetch(`${API_BASE}/announcements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, created_by })
    });
    if (!res.ok) throw new Error('Failed to post announcement');
    return await res.json();
}

async function deleteAnnouncement(id) {
    const res = await fetch(`${API_BASE}/announcements/${id}`, { method: 'DELETE' });
    return res.ok;
}

// --- CHAT ---
async function getMessages(channel = 'General') {
    const res = await fetch(`${API_BASE}/chat?channel=${encodeURIComponent(channel)}`);
    return await res.json();
}

async function sendMessage(sender, role, text, channel = 'General') {
    const res = await fetch(`${API_BASE}/chat/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender, role, text, channel })
    });
    return await res.json();
}

// Expose to global scope
window.getUsers          = getUsers;
window.registerUser      = registerUser;
window.loginUser         = loginUser;
window.updateUserStatus  = updateUserStatus;
window.getMaterials      = getMaterials;
window.uploadMaterial    = uploadMaterial;
window.deleteMaterial    = deleteMaterial;
window.updateMaterial    = updateMaterial;
window.getAnnouncements  = getAnnouncements;
window.postAnnouncement  = postAnnouncement;
window.deleteAnnouncement= deleteAnnouncement;
window.getMessages       = getMessages;
window.sendMessage       = sendMessage;
