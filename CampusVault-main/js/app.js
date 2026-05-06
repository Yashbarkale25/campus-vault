document.addEventListener('DOMContentLoaded', () => {
    // Authentication Check
    const userData = localStorage.getItem('campusVaultUser');
    if (!userData) {
        window.location.href = 'login.html';
        return;
    }
    const user = JSON.parse(userData);

    // ============================================================
    // TOAST NOTIFICATION SYSTEM
    // ============================================================
    const toastContainer = document.getElementById('toastContainer');
    const toast = (message, type = 'info') => {
        const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', info: 'fa-circle-info', warn: 'fa-triangle-exclamation' };
        const el = document.createElement('div');
        el.className = `toast toast-${type}`;
        el.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i><span>${message}</span>`;
        toastContainer.appendChild(el);
        requestAnimationFrame(() => el.classList.add('show'));
        setTimeout(() => {
            el.classList.replace('show', 'hide');
            setTimeout(() => el.remove(), 350);
        }, 3500);
    };

    // ============================================================
    // CUSTOM CONFIRM DIALOG (replaces browser confirm())
    // ============================================================
    const confirmOverlay = document.getElementById('confirmOverlay');
    const confirmOk = document.getElementById('confirmOk');
    const confirmCancel = document.getElementById('confirmCancel');
    const confirmTitle = document.getElementById('confirmTitle');
    const confirmMessage = document.getElementById('confirmMessage');

    const showConfirm = (title, message) => new Promise((resolve) => {
        confirmTitle.textContent = title;
        confirmMessage.textContent = message;
        confirmOverlay.classList.add('active');
        const yes = () => { cleanup(); resolve(true); };
        const no  = () => { cleanup(); resolve(false); };
        const backdrop = (e) => { if (e.target === confirmOverlay) no(); };
        const cleanup = () => {
            confirmOverlay.classList.remove('active');
            confirmOk.removeEventListener('click', yes);
            confirmCancel.removeEventListener('click', no);
            confirmOverlay.removeEventListener('click', backdrop);
        };
        confirmOk.addEventListener('click', yes);
        confirmCancel.addEventListener('click', no);
        confirmOverlay.addEventListener('click', backdrop);
    });

    // ============================================================
    // STATS COUNTER (animated count-up)
    // ============================================================
    const countUp = (el, target, duration = 800) => {
        if (!el) return;
        let start = 0;
        const step = timestamp => {
            if (!start) start = timestamp;
            const progress = Math.min((timestamp - start) / duration, 1);
            el.textContent = Math.floor(progress * target);
            if (progress < 1) requestAnimationFrame(step);
            else el.textContent = target;
        };
        requestAnimationFrame(step);
    };

    const updateStats = (materials) => {
        const subjects    = new Set(materials.map(m => m.subject)).size;
        const categories  = new Set(materials.map(m => m.type)).size;
        const contributors= new Set(materials.map(m => m.uploader)).size;
        countUp(document.getElementById('statFiles'),        materials.length);
        countUp(document.getElementById('statSubjects'),     subjects);
        countUp(document.getElementById('statCategories'),   categories);
        countUp(document.getElementById('statContributors'), contributors);
    };

    // ============================================================
    // KEYBOARD SHORTCUT: Press / to focus search
    // ============================================================
    const searchInput = document.getElementById('searchInput');
    const searchHint  = document.getElementById('searchHint');
    document.addEventListener('keydown', (e) => {
        if (e.key === '/' && document.activeElement !== searchInput) {
            e.preventDefault();
            searchInput.focus();
            if (searchHint) searchHint.classList.add('hidden');
        }
        if (e.key === 'Escape' && document.activeElement === searchInput) {
            searchInput.blur();
            searchInput.value = '';
            filterData();
            if (searchHint) searchHint.classList.remove('hidden');
        }
    });

    // ============================================================
    // SCROLL-REVEAL (Intersection Observer)
    // ============================================================
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.1 });

    const observeAll = () => {
        document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
    };

    // Dynamic Navbar Injection
    const navActions = document.getElementById('navActions');
    
    // Inject Upload Button only for Teachers and Admins
    if (user.role === 'Teacher' || user.role === 'Admin') {
        const heroActions = document.getElementById('heroActions');
        const uploadBtnEl = document.createElement('button');
        uploadBtnEl.id = 'uploadBtn';
        uploadBtnEl.className = 'btn hero-upload-btn';
        uploadBtnEl.innerHTML = `
            <div class="upload-icon-wrapper">
                <i class="fa-solid fa-cloud-arrow-up"></i>
            </div>
            <span>Publish New Material</span>
        `;
        heroActions.appendChild(uploadBtnEl);
    }
    
    // Inject User Profile Area
    const profileEl = document.createElement('div');
    profileEl.className = 'user-profile';
    profileEl.innerHTML = `
        <div class="user-info">
            <span class="user-name">${user.username}</span>
            <span class="user-badge role-${user.role.toLowerCase()}">${user.role}</span>
        </div>
        <button id="logoutBtn" class="btn btn-secondary btn-sm" title="Logout">
            <i class="fa-solid fa-right-from-bracket"></i>
        </button>
    `;
    navActions.appendChild(profileEl);

    // Logout Logic
    document.getElementById('logoutBtn').addEventListener('click', () => {
        localStorage.removeItem('campusVaultUser');
        window.location.href = 'login.html';
    });

    // Admin & Teacher Dashboard View Logic
    if (user.role === 'Admin' || user.role === 'Teacher') {
        const adminDashboard = document.getElementById('adminDashboard');
        
        if(adminDashboard) {
            adminDashboard.style.display = 'block';
            if (user.role === 'Teacher') {
                const dashboardHeader = document.querySelector('#adminDashboard h2');
                if (dashboardHeader) dashboardHeader.textContent = 'Pending Student Approvals';
            }
        }

        renderAdminDashboard();
    }

    async function renderAdminDashboard() {
        const adminTableBody = document.getElementById('adminTableBody');
        const adminEmptyState = document.getElementById('adminEmptyState');
        const pendingCount = document.getElementById('pendingCount');
        if (!adminTableBody) return;
        
        const allUsers = await getUsers(); // from API
        
        // Admins see all pending requests. Teachers see only pending Student requests.
        const pendingUsers = allUsers.filter(u => {
            if (u.status !== 'Pending') return false;
            if (user.role === 'Teacher' && u.role !== 'Student') return false;
            return true;
        });

        adminTableBody.innerHTML = '';
        if(pendingCount) pendingCount.textContent = `${pendingUsers.length} requests`;

        const tableEl = document.querySelector('.table-container table');

        if (pendingUsers.length === 0) {
            if(tableEl) tableEl.style.display = 'none';
            if(adminEmptyState) adminEmptyState.style.display = 'block';
        } else {
            if(tableEl) tableEl.style.display = 'table';
            if(adminEmptyState) adminEmptyState.style.display = 'none';

            pendingUsers.forEach(u => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><strong>${u.username}</strong></td>
                    <td><span class="user-badge role-${u.role.toLowerCase()}">${u.role}</span></td>
                    <td><span class="status-badge pending">Pending</span></td>
                    <td style="display: flex; gap: 0.5rem;">
                        <button class="btn btn-sm btn-approve" data-id="${u.id}" style="background-color: var(--secondary); color: white;">Approve</button>
                        <button class="btn btn-sm btn-reject" data-id="${u.id}" style="background-color: #ef4444; color: white;">Reject</button>
                    </td>
                `;
                adminTableBody.appendChild(tr);
            });

            // Add event listeners
            document.querySelectorAll('.btn-approve').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    await updateUserStatus(e.target.dataset.id, 'Approved');
                    renderAdminDashboard();
                });
            });

            document.querySelectorAll('.btn-reject').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    await updateUserStatus(e.target.dataset.id, 'Rejected');
                    renderAdminDashboard();
                });
            });
        }
    }

    // DOM Elements (searchInput declared above for keyboard shortcut)
    const materialsGrid = document.getElementById('materialsGrid');
    const emptyState = document.getElementById('emptyState');
    const resultCount = document.getElementById('resultCount');
    
    // Filters
    const subjectFilter = document.getElementById('subjectFilter');
    const yearFilter = document.getElementById('yearFilter');
    const typeFilter = document.getElementById('typeFilter');
    
    // Modal Elements
    const uploadModal = document.getElementById('uploadModal');
    const uploadBtn = document.getElementById('uploadBtn');
    const closeModalBtn = document.getElementById('closeModalBtn');
    const cancelUploadBtn = document.getElementById('cancelUploadBtn');
    const uploadForm = document.getElementById('uploadForm');
    
    // File Input Elements
    const fileInput = document.getElementById('fileInput');
    const fileNameDisplay = document.getElementById('fileNameDisplay');
    const fileDropArea = document.getElementById('fileDropArea');

    // In-memory cache
    let cachedMaterials = [];

    // Helper functions for UI
    // FIX 4: Better fallback icons for custom/unknown categories
    const getIconClass = (type) => {
        switch(type) {
            case 'Notes':       return 'fa-book icon-notes';
            case 'PYQs':        return 'fa-file-alt icon-paper';
            case 'Books':       return 'fa-book-open icon-assignment';
            case 'Lab Manuals': return 'fa-flask icon-notes';
            case 'Assignments': return 'fa-edit icon-assignment';
            case 'Slides':      return 'fa-chalkboard icon-paper';
            case 'Projects':    return 'fa-project-diagram icon-assignment';
            case 'Syllabus':    return 'fa-list-ul icon-notes';
            default:            return 'fa-folder-open icon-paper';
        }
    };

    const getBadgeClass = (type) => {
        switch(type) {
            case 'Notes': return 'badge-notes';
            case 'PYQs': return 'badge-paper';
            case 'Books': return 'badge-assignment';
            case 'Lab Manuals': return 'badge-paper';
            case 'Assignments': return 'badge-assignment';
            default: return 'badge-notes';
        }
    };

    // Populate dynamic filter options
    const populateFilters = (data) => {
        const subjects = new Set();
        const years = new Set();
        const types = new Set();
        
        data.forEach(item => {
            if (item.subject) subjects.add(item.subject);
            if (item.year) years.add(item.year);
            if (item.type) types.add(item.type);
        });

        // Save current selection
        const currentSubject = subjectFilter.value;
        const currentYear = yearFilter.value;
        const currentType = typeFilter.value;

        subjectFilter.innerHTML = '<option value="">All Subjects</option>';
        yearFilter.innerHTML = '<option value="">All Years</option>';
        typeFilter.innerHTML = '<option value="">All Types</option>';

        [...subjects].sort().forEach(subject => {
            const option = document.createElement('option');
            option.value = subject;
            option.textContent = subject;
            subjectFilter.appendChild(option);
        });

        [...years].sort().forEach(year => {
            const option = document.createElement('option');
            option.value = year;
            option.textContent = year;
            yearFilter.appendChild(option);
        });
        
        [...types].sort().forEach(type => {
            const option = document.createElement('option');
            option.value = type;
            option.textContent = type;
            typeFilter.appendChild(option);
        });

        // Restore selection
        subjectFilter.value = currentSubject;
        yearFilter.value = currentYear;
        typeFilter.value = currentType;
    };

    // Render materials to the grid
    const renderMaterials = (data) => {
        materialsGrid.innerHTML = '';
        
        if (data.length === 0) {
            materialsGrid.style.display = 'none';
            emptyState.style.display = 'block';
        } else {
            materialsGrid.style.display = 'flex';
            materialsGrid.style.flexDirection = 'column';
            materialsGrid.style.gap = '2.5rem';
            emptyState.style.display = 'none';
            
            // Group by type
            const grouped = {};
            data.forEach(item => {
                if (!grouped[item.type]) grouped[item.type] = [];
                grouped[item.type].push(item);
            });
            
            // Render sections
            Object.keys(grouped).sort().forEach((type) => {
                const section = document.createElement('div');
                section.className = 'material-category reveal';
                
                // Category header with item count badge
                const header = document.createElement('div');
                header.className = 'category-header';
                header.innerHTML = `
                    <h3>${type}</h3>
                    <span class="category-count">${grouped[type].length} item${grouped[type].length !== 1 ? 's' : ''}</span>
                `;
                
                const grid = document.createElement('div');
                grid.className = 'grid-container';
                
                grouped[type].forEach((item, index) => {
                    const card = document.createElement('div');
                    card.className = 'material-card';
                    card.style.animationDelay = `${index * 0.05}s`;
                    const initial = (item.uploader || '?').charAt(0).toUpperCase();
                    // NEW badge: uploaded within 7 days
                    const uploadedAt = new Date(item.upload_date);
                    const isNew = (Date.now() - uploadedAt.getTime()) < 7 * 24 * 60 * 60 * 1000;
                    const saved = getSaved().includes(item.id);
                    card.innerHTML = `
                        ${isNew ? '<span class="badge-new">New</span>' : ''}
                        <div class="card-icon ${getIconClass(item.type).split(' ')[1]}">
                            <i class="fa-solid ${getIconClass(item.type).split(' ')[0]}"></i>
                        </div>
                        <span class="card-badge ${getBadgeClass(item.type)}">${item.type}</span>
                        <h3>${item.title}</h3>
                        <div class="card-uploader">
                            <div class="avatar">${initial}</div>
                            <span class="card-uploader-name">${item.uploader || 'Unknown'}</span>
                        </div>
                        ${item.description ? `<p class="card-description">${item.description}</p>` : ''}
                        <div class="material-meta">
                            <div class="meta-item">
                                <i class="fa-solid fa-graduation-cap"></i>
                                <span>${item.subject} &bull; ${item.year}</span>
                            </div>
                            <div class="meta-item">
                                <i class="fa-regular fa-calendar"></i>
                                <span>Uploaded: ${item.upload_date}</span>
                            </div>
                            <div class="meta-item">
                                <i class="fa-solid fa-hdd"></i>
                                <span>${item.file_size || 'Unknown Size'}</span>
                            </div>
                        </div>
                        <div class="card-actions">
                            <a href="${window.API_BASE}/materials/download/${item.id}" class="card-btn btn-download" title="Download" download>
                                <i class="fa-solid fa-download"></i>
                            </a>
                            <button class="card-btn btn-view" data-url="${window.API_BASE}/materials/view/${item.id}" data-title="${item.title}" title="Preview">
                                <i class="fa-solid fa-eye"></i> View
                            </button>
                            <button class="card-btn btn-bookmark ${saved ? 'saved' : ''}" data-id="${item.id}" title="${saved ? 'Saved!' : 'Bookmark'}">
                                <i class="fa-${saved ? 'solid' : 'regular'} fa-bookmark"></i>
                            </button>
                            ${(user && (user.role === 'Admin' || user.role === 'Teacher')) ? `
                            <button class="card-btn btn-edit" data-id="${item.id}" title="Edit Metadata">
                                <i class="fa-solid fa-pen"></i>
                            </button>
                            <button class="card-btn btn-delete" data-id="${item.id}" title="Delete File">
                                <i class="fa-solid fa-trash"></i>
                            </button>
                            ` : ''}
                        </div>
                    `;
                    grid.appendChild(card);
                });
                
                section.appendChild(header);
                section.appendChild(grid);
                materialsGrid.appendChild(section);
            });
            
            observeAll();
            
            // Attach event listeners for Edit and Delete
            document.querySelectorAll('.btn-delete').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const id = e.currentTarget.dataset.id;
                    const mat = cachedMaterials.find(m => m.id === id);
                    const confirmed = await showConfirm(
                        'Delete Material',
                        `Permanently delete "${mat?.title || 'this material'}"? This cannot be undone.`
                    );
                    if (confirmed) {
                        try {
                            await deleteMaterial(id);
                            cachedMaterials = await getMaterials();
                            populateFilters(cachedMaterials);
                            updateStats(cachedMaterials);
                            filterData();
                            toast('Material deleted successfully', 'success');
                        } catch (err) {
                            toast('Failed to delete: ' + err.message, 'error');
                        }
                    }
                });
            });

            // PDF preview via View button (event delegation)
            document.querySelectorAll('.btn-view').forEach(btn => {
                btn.addEventListener('click', () => {
                    if (window.openPdfPreview) {
                        window.openPdfPreview(btn.dataset.url, btn.dataset.title);
                    }
                });
            });

            document.querySelectorAll('.btn-edit').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const id = e.currentTarget.dataset.id;
                    const mat = cachedMaterials.find(m => m.id === id);
                    if (mat) {
                        document.getElementById('editMaterialId').value = mat.id;
                        document.getElementById('editDocTitle').value = mat.title;
                        document.getElementById('editDocSubject').value = mat.subject;
                        document.getElementById('editDocYear').value = mat.year;
                        document.getElementById('editDocType').value = mat.type;
                        document.getElementById('editDocDescription').value = mat.description || '';
                        openEditModal();
                    }
                });
            });
        }
        
        resultCount.textContent = `${data.length} item${data.length !== 1 ? 's' : ''} found`;
    };

    // FIX 1: Filter uses in-memory cache — no extra network request per keystroke
    const filterData = () => {
        const searchTerm = searchInput.value.toLowerCase();
        const subject = subjectFilter.value;
        const year = yearFilter.value;
        const type = typeFilter.value;
        
        const filtered = cachedMaterials.filter(item => {
            const matchesSearch = item.title.toLowerCase().includes(searchTerm) || 
                                  item.subject.toLowerCase().includes(searchTerm);
            const matchesSubject = subject === '' || item.subject === subject;
            const matchesYear = year === '' || item.year === year;
            const matchesType = type === '' || item.type === type;
            
            return matchesSearch && matchesSubject && matchesYear && matchesType;
        });
        
        renderMaterials(filtered);
    };

    // Event Listeners for Filters (now synchronous — no API call)
    searchInput.addEventListener('input', filterData);
    subjectFilter.addEventListener('change', filterData);
    yearFilter.addEventListener('change', filterData);
    typeFilter.addEventListener('change', filterData);

    // FIX 3: Unified modal system — both upload & edit use .active class consistently
    const openModal = () => {
        if (!uploadModal) return;
        uploadModal.classList.add('active');
        document.body.style.overflow = 'hidden';
    };

    const closeModal = () => {
        if (!uploadModal) return;
        uploadModal.classList.remove('active');
        document.body.style.overflow = 'auto';
        if (uploadForm) uploadForm.reset();
        if (fileNameDisplay) fileNameDisplay.textContent = 'Click to browse or drag file here';
        if (fileDropArea) {
            fileDropArea.style.borderColor = '';
            fileDropArea.style.backgroundColor = '';
            if (fileDropArea.querySelector('i')) fileDropArea.querySelector('i').style.color = '';
        }
    };

    if (uploadBtn) uploadBtn.addEventListener('click', openModal);
    if (closeModalBtn) closeModalBtn.addEventListener('click', closeModal);
    if (cancelUploadBtn) cancelUploadBtn.addEventListener('click', closeModal);
    
    if (uploadModal) {
        uploadModal.addEventListener('click', (e) => {
            if (e.target === uploadModal) closeModal();
        });
    }

    // File Input UI Logic
    if (fileInput) {
        fileInput.addEventListener('change', (e) => {
            if (fileInput.files.length > 0) {
                fileNameDisplay.textContent = fileInput.files[0].name;
                if (fileDropArea) {
                    fileDropArea.style.borderColor = 'var(--secondary)';
                    fileDropArea.style.backgroundColor = 'rgba(16, 185, 129, 0.05)';
                    fileDropArea.querySelector('i').style.color = 'var(--secondary)';
                }
            }
        });
    }

    // Form Submission
    if (uploadForm) {
        uploadForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const file = fileInput.files[0];
            if (!file) {
                alert('Please select a file to upload');
                return;
            }

            const formData = new FormData();
            formData.append('title', document.getElementById('docTitle').value);
            formData.append('subject', document.getElementById('docSubject').value);
            formData.append('year', document.getElementById('docYear').value);
            formData.append('type', document.getElementById('docType').value);
            formData.append('description', document.getElementById('docDescription').value || '');
            formData.append('uploader', user.username);
            formData.append('file', file);
            
            try {
                await uploadMaterial(formData);
                cachedMaterials = await getMaterials();
                populateFilters(cachedMaterials);
                updateStats(cachedMaterials);
                filterData();
                closeModal();
                toast('Material uploaded successfully! 🎉', 'success');
            } catch(err) {
                toast('Failed to upload: ' + err.message, 'error');
            }
        });
    }

    // FIX 3: Edit modal now uses .active class — same as upload modal
    const editModal = document.getElementById('editModal');
    const closeEditModalBtn = document.getElementById('closeEditModalBtn');
    const cancelEditBtn = document.getElementById('cancelEditBtn');
    const editForm = document.getElementById('editForm');

    const openEditModal = () => {
        if (editModal) {
            editModal.classList.add('active');
            document.body.style.overflow = 'hidden';
        }
    };

    const closeEditModal = () => {
        if (editModal) {
            editModal.classList.remove('active');
            document.body.style.overflow = 'auto';
        }
        if (editForm) editForm.reset();
    };

    if (closeEditModalBtn) closeEditModalBtn.addEventListener('click', closeEditModal);
    if (cancelEditBtn) cancelEditBtn.addEventListener('click', closeEditModal);
    
    if (editModal) {
        editModal.addEventListener('click', (e) => {
            if (e.target === editModal) closeEditModal();
        });
    }

    if (editForm) {
        editForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('editMaterialId').value;
            const metadata = {
                title: document.getElementById('editDocTitle').value,
                subject: document.getElementById('editDocSubject').value,
                year: document.getElementById('editDocYear').value,
                type: document.getElementById('editDocType').value,
                description: document.getElementById('editDocDescription').value || ''
            };
            try {
                await updateMaterial(id, metadata);
                cachedMaterials = await getMaterials();
                populateFilters(cachedMaterials);
                updateStats(cachedMaterials);
                filterData();
                closeEditModal();
                toast('Material updated successfully', 'success');
            } catch (err) {
                toast('Failed to update: ' + err.message, 'error');
            }
        });
    }

    // ============================================================
    // INITIAL RENDER
    // ============================================================
    async function init() {
        cachedMaterials = await getMaterials();
        populateFilters(cachedMaterials);
        updateStats(cachedMaterials);
        renderMaterials(cachedMaterials);
        renderAnnouncements();
        setupMyUploads();
        setupPdfModal();
        setupBackToTop();
        setupBookmarks();
    }
    init();

    // ============================================================
    // ANNOUNCEMENTS
    // ============================================================
    async function renderAnnouncements() {
        const banner = document.getElementById('announcementBanner');
        const formArea = document.getElementById('announcementFormArea');
        if (!banner) return;
        const anns = await getAnnouncements();
        if (anns.length > 0) {
            banner.style.display = 'block';
            banner.className = 'announcement-banner';
            banner.innerHTML = anns.map(a => `
                <div class="announcement-item">
                    <i class="fa-solid fa-bullhorn ann-icon"></i>
                    <div class="announcement-text">
                        ${a.text}
                        <div class="announcement-meta">Posted by ${a.created_by} &bull; ${a.created_at}</div>
                    </div>
                    ${user.role === 'Admin' ? `<button class="ann-delete-btn" data-id="${a.id}" title="Delete"><i class="fa-solid fa-times"></i></button>` : ''}
                </div>
            `).join('');
            banner.querySelectorAll('.ann-delete-btn').forEach(btn => {
                btn.addEventListener('click', async () => {
                    await deleteAnnouncement(btn.dataset.id);
                    renderAnnouncements();
                    toast('Announcement removed', 'info');
                });
            });
        } else {
            banner.style.display = 'none';
        }
        // Admin post form
        if (formArea && user.role === 'Admin') {
            formArea.innerHTML = `
                <div class="announcement-form-area">
                    <i class="fa-solid fa-bullhorn" style="color:var(--secondary);"></i>
                    <input type="text" id="annInput" placeholder="Post an announcement to all users...">
                    <button class="btn btn-primary" id="annPostBtn" style="padding:0.6rem 1.25rem;font-size:0.85rem;">
                        <i class="fa-solid fa-paper-plane"></i> Post
                    </button>
                </div>
            `;
            document.getElementById('annPostBtn').addEventListener('click', async () => {
                const text = document.getElementById('annInput').value.trim();
                if (!text) return;
                await postAnnouncement(text, user.username);
                document.getElementById('annInput').value = '';
                renderAnnouncements();
                toast('Announcement posted!', 'success');
            });
        }
    }

    // ============================================================
    // MY UPLOADS TOGGLE (Teachers & Admins)
    // ============================================================
    function setupMyUploads() {
        if (user.role !== 'Teacher' && user.role !== 'Admin') return;
        const heroActions = document.getElementById('heroActions');
        const toggle = document.createElement('button');
        toggle.className = 'my-uploads-toggle';
        toggle.innerHTML = '<span class="upload-icon-wrapper"><i class="fa-solid fa-pencil"></i></span> My Uploads';
        let showingMine = false;
        toggle.addEventListener('click', async () => {
            showingMine = !showingMine;
            toggle.classList.toggle('active', showingMine);
            if (showingMine) {
                cachedMaterials = await getMaterials(user.username);
            } else {
                cachedMaterials = await getMaterials();
            }
            populateFilters(cachedMaterials);
            updateStats(cachedMaterials);
            filterData();
        });
        heroActions.appendChild(toggle);
    }

    // ============================================================
    // PDF PREVIEW MODAL
    // ============================================================
    function setupPdfModal() {
        const pdfModal = document.getElementById('pdfModal');
        const pdfFrame = document.getElementById('pdfFrame');
        const pdfTitle = document.getElementById('pdfModalTitle');
        const pdfDl    = document.getElementById('pdfDownloadBtn');
        const closeBtn = document.getElementById('closePdfModalBtn');
        if (!pdfModal) return;

        window.openPdfPreview = (viewUrl, title) => {
            // Derive download URL from view URL
            const downloadUrl = viewUrl.replace('/view/', '/download/');
            pdfFrame.src = viewUrl;
            if (pdfTitle) pdfTitle.textContent = title || 'Document Preview';
            if (pdfDl)    { pdfDl.href = downloadUrl; pdfDl.removeAttribute('download'); pdfDl.setAttribute('download', title || 'document'); }
            pdfModal.classList.add('active');
            document.body.style.overflow = 'hidden';
        };

        const closePdf = () => {
            pdfModal.classList.remove('active');
            document.body.style.overflow = 'auto';
            setTimeout(() => { pdfFrame.src = ''; }, 400);
        };
        if (closeBtn) closeBtn.addEventListener('click', closePdf);
        pdfModal.addEventListener('click', e => { if (e.target === pdfModal) closePdf(); });
    }

    // ============================================================
    // BACK TO TOP
    // ============================================================
    function setupBackToTop() {
        const btn = document.getElementById('backToTop');
        if (!btn) return;
        window.addEventListener('scroll', () => {
            btn.classList.toggle('visible', window.scrollY > 400);
        });
        btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    }

    // ============================================================
    // BOOKMARKS (localStorage)
    // ============================================================
    function setupBookmarks() {
        // Event delegation — works after every render
        document.addEventListener('click', e => {
            const btn = e.target.closest('.btn-bookmark');
            if (!btn) return;
            const id = btn.dataset.id;
            const saved = getSaved();
            if (saved.includes(id)) {
                setSaved(saved.filter(s => s !== id));
                btn.classList.remove('saved');
                btn.title = 'Bookmark';
                toast('Bookmark removed', 'info');
            } else {
                setSaved([...saved, id]);
                btn.classList.add('saved');
                btn.title = 'Saved!';
                toast('Bookmarked!', 'success');
            }
        });
    }
    const getSaved = () => JSON.parse(localStorage.getItem('cv_bookmarks') || '[]');
    const setSaved = (arr) => localStorage.setItem('cv_bookmarks', JSON.stringify(arr));

    // ============================================================
    // CHAT WITH SUBJECT CHANNELS
    // ============================================================
    const chatToggleBtn = document.getElementById('chatToggleBtn');
    const chatWindow    = document.getElementById('chatWindow');
    const chatCloseBtn  = document.getElementById('chatCloseBtn');
    const chatMessages  = document.getElementById('chatMessages');
    const chatForm      = document.getElementById('chatForm');
    const chatInput     = document.getElementById('chatInput');
    const chatChannels  = document.getElementById('chatChannels');

    let activeChannel = 'General';

    // Build channel tabs from unique subjects + General
    function buildChannelTabs() {
        if (!chatChannels) return;
        const subjects = [...new Set(cachedMaterials.map(m => m.subject).filter(Boolean))].sort();
        chatChannels.innerHTML = `<button class="channel-tab ${activeChannel === 'General' ? 'active' : ''}" data-channel="General">💬 General</button>`
            + subjects.map(s => `<button class="channel-tab ${activeChannel === s ? 'active' : ''}" data-channel="${s}">📚 ${s}</button>`).join('');
        chatChannels.querySelectorAll('.channel-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                activeChannel = tab.dataset.channel;
                chatChannels.querySelectorAll('.channel-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                renderChatMessages();
            });
        });
    }

    const renderChatMessages = async () => {
        const messages = await getMessages(activeChannel);
        chatMessages.innerHTML = '';
        if (messages.length === 0) {
            chatMessages.innerHTML = '<div style="text-align:center;color:var(--text-muted);margin-top:2rem;">No messages in #' + activeChannel + ' yet.</div>';
            return;
        }
        messages.forEach(msg => {
            const isSelf = msg.sender === user.username;
            const el = document.createElement('div');
            el.className = `chat-msg ${isSelf ? 'self' : 'other'}`;
            const timeStr = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            el.innerHTML = `
                <div class="msg-header">
                    <strong>${msg.sender}</strong>
                    <span class="user-badge role-${msg.role.toLowerCase()}" style="font-size:0.6rem;padding:0.1rem 0.3rem;">${msg.role}</span>
                    <span>${timeStr}</span>
                </div>
                <div class="msg-bubble">${msg.text}</div>
            `;
            chatMessages.appendChild(el);
        });
        chatMessages.scrollTop = chatMessages.scrollHeight;
    };

    if (chatToggleBtn && chatWindow) {
        chatToggleBtn.addEventListener('click', () => {
            const isOpen = chatWindow.style.display !== 'none';
            chatWindow.style.display = isOpen ? 'none' : 'flex';
            if (!isOpen) { buildChannelTabs(); renderChatMessages(); chatInput.focus(); }
        });
        chatCloseBtn.addEventListener('click', () => { chatWindow.style.display = 'none'; });
        chatForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const text = chatInput.value.trim();
            if (!text) return;
            await sendMessage(user.username, user.role, text, activeChannel);
            chatInput.value = '';
            renderChatMessages();
        });
        setInterval(() => { if (chatWindow.style.display === 'flex') renderChatMessages(); }, 3000);
    }
});

