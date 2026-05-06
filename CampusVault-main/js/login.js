document.addEventListener('DOMContentLoaded', () => {
    // Auth Toggle Elements
    const tabLogin = document.getElementById('tabLogin');
    const tabSignup = document.getElementById('tabSignup');
    const authToggle = document.getElementById('authToggle');
    const loginForm = document.getElementById('loginForm');
    const signupForm = document.getElementById('signupForm');

    // Role Toggle Elements (Signup)
    const btnStudent = document.getElementById('btnStudent');
    const btnTeacher = document.getElementById('btnTeacher');
    const signupRoleText = document.getElementById('signupRoleText');
    const roleSelector = document.getElementById('roleSelector');
    
    let currentRole = 'Student'; // Default role for signup

    // Toggle Login / Signup
    const setAuthMode = (mode) => {
        if (mode === 'Login') {
            tabLogin.classList.add('active');
            tabSignup.classList.remove('active');
            authToggle.classList.remove('is-signup');
            loginForm.style.display = 'block';
            signupForm.style.display = 'none';
        } else {
            tabSignup.classList.add('active');
            tabLogin.classList.remove('active');
            authToggle.classList.add('is-signup');
            signupForm.style.display = 'block';
            loginForm.style.display = 'none';
        }
    };

    if(tabLogin) tabLogin.addEventListener('click', () => setAuthMode('Login'));
    if(tabSignup) tabSignup.addEventListener('click', () => setAuthMode('Signup'));

    // Toggle Role UI for Signup
    const setRole = (role) => {
        currentRole = role;
        if(signupRoleText) signupRoleText.textContent = role;
        
        if (role === 'Student') {
            btnStudent.classList.add('active');
            btnTeacher.classList.remove('active');
            roleSelector.classList.remove('is-teacher');
        } else {
            btnTeacher.classList.add('active');
            btnStudent.classList.remove('active');
            roleSelector.classList.add('is-teacher');
        }
    };

    if(btnStudent) btnStudent.addEventListener('click', () => setRole('Student'));
    if(btnTeacher) btnTeacher.addEventListener('click', () => setRole('Teacher'));

    // Handle Login Submit
    if(loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const username = document.getElementById('loginUsername').value.trim();
            const password = document.getElementById('loginPassword').value;
            
            try {
                const user = await loginUser(username, password); // from data.js
                
                if (!user) {
                    alert('Invalid username or password.');
                    return;
                }

                if (user.status === 'Pending') {
                    alert('Your account is pending admin approval.');
                    return;
                }

                // Mock authentication: save user data to localStorage
                localStorage.setItem('campusVaultUser', JSON.stringify({
                    id: user.id,
                    username: user.username,
                    role: user.role
                }));
                
                // Redirect to main app
                window.location.href = 'index.html';
            } catch (err) {
                alert('An error occurred during login.');
                console.error(err);
            }
        });
    }

    // Handle Signup Submit
    if(signupForm) {
        signupForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const username = document.getElementById('signupUsername').value.trim();
            const password = document.getElementById('signupPassword').value;

            if (!username || !password) {
                alert('Please enter a username and password.');
                return;
            }

            try {
                await registerUser(username, password, currentRole); // from data.js
                alert('Sign up successful! Please wait for Admin approval before logging in.');
                
                // Switch back to login form
                setAuthMode('Login');
                signupForm.reset();
            } catch (err) {
                alert(err.message || 'Registration failed.');
            }
        });
    }
});
