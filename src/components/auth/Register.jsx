import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import { useGoogleLogin } from '@react-oauth/google';
import './Register.css';

const Register = () => {
  const navigate = useNavigate();
  const [theme, setTheme] = useState('dark');
  const [isLoading, setIsLoading] = useState(false);
  const [password, setPassword] = useState('');
  const [strength, setStrength] = useState(0);

  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
  }, [theme]);

  const calculatePasswordStrength = (pwd) => {
    let score = 0;
    if (pwd.length >= 8) score += 1;
    if (pwd.length >= 12) score += 1;
    if (/[a-z]/.test(pwd)) score += 1;
    if (/[A-Z]/.test(pwd)) score += 1;
    if (/[0-9]/.test(pwd)) score += 1;
    return Math.min(score, 4);
  };

  const handlePasswordChange = (e) => {
    const pwd = e.target.value;
    setPassword(pwd);
    setStrength(calculatePasswordStrength(pwd));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);

    const formData = new FormData(e.target);
    const userData = {
      first_name:      formData.get('firstName'),
      last_name:       formData.get('lastName'),
      email:           formData.get('email'),
      password:        formData.get('password'),
      confirmPassword: formData.get('confirmPassword'),
      contact:         formData.get('contact'),
    };

    // Validate passwords match
    if (userData.password !== userData.confirmPassword) {
      setIsLoading(false);
      Swal.fire({
        title: 'Password Mismatch',
        text: 'Passwords do not match. Please try again.',
        icon: 'error',
        background: 'rgba(15, 23, 42, 0.95)',
        color: '#f8fafc',
        confirmButtonColor: '#3b82f6',
      });
      return;
    }

    try {
      const res = await fetch('http://localhost:8000/auth/register', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          first_name: userData.first_name,
          last_name:  userData.last_name,
          email:      userData.email,
          password:   userData.password,
          contact:    userData.contact,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.detail || 'Registration failed');
      }

      // Store the token received on registration
      localStorage.setItem('adaura_token', data.token);

      if (data.user) localStorage.setItem('adaura_user', JSON.stringify(data.user));
      sessionStorage.setItem('isLoggedIn', 'true');

      Swal.fire({
        title: 'Welcome to AdAura!',
        text: 'Your account has been created successfully.',
        icon: 'success',
        background: 'rgba(15, 23, 42, 0.95)',
        color: '#f8fafc',
        showConfirmButton: false,
        timer: 2000,
        timerProgressBar: true,
        backdrop: `rgba(0, 0, 0, 0.8) backdrop-filter(blur(8px))`,
        customClass: {
          popup: 'premium-swal-popup',
          title: 'premium-swal-title',
        }
      }).then(() => {
        navigate('/projects');
      });
    } catch (err) {
      Swal.fire({
        title: err.message === 'Email already registered' ? 'Email Already Registered' : 'Registration Failed',
        text: err.message || 'Something went wrong. Please try again.',
        icon: 'error',
        background: 'rgba(15, 23, 42, 0.95)',
        color: '#f8fafc',
        confirmButtonColor: '#3b82f6',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const strengthLabels = ['Very Weak', 'Weak', 'Fair', 'Good', 'Strong'];
  const strengthClasses = ['', 'weak', 'fair', 'good', 'strong'];

  const handleGoogleSuccess = async (tokenResponse) => {
    setIsLoading(true);
    try {
      const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
      });
      const googleUser = await infoRes.json();

      const res = await fetch('http://localhost:8000/auth/google/token', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          google_id:   googleUser.sub,
          email:       googleUser.email,
          first_name:  googleUser.given_name  || '',
          last_name:   googleUser.family_name || '',
          picture_url: googleUser.picture      || '',
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Google signup failed');

      localStorage.setItem('adaura_token', data.token);
      localStorage.setItem('adaura_user',  JSON.stringify(data.user));
      sessionStorage.setItem('isLoggedIn', 'true');

      Swal.fire({
        title: `Welcome, ${data.user.first_name}!`,
        text: 'Account ready. Redirecting...',
        icon: 'success',
        background: 'rgba(15, 23, 42, 0.95)',
        color: '#f8fafc',
        showConfirmButton: false,
        timer: 2000,
        timerProgressBar: true,
      }).then(() => navigate('/projects'));
    } catch (err) {
      Swal.fire({
        title: 'Google Signup Failed',
        text: err.message,
        icon: 'error',
        background: 'rgba(15, 23, 42, 0.95)',
        color: '#f8fafc',
        confirmButtonColor: '#3b82f6',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const signupWithGoogle = useGoogleLogin({ onSuccess: handleGoogleSuccess });

  return (
    <div className="register-page-body">
      <div className="stars-background"></div>
      <div className="cosmic-particles"></div>

      <div className="app-container-reg">
        <button 
          className="theme-toggle" 
          style={{ position: 'fixed', top: '2rem', right: '2rem', width: '60px', height: '60px', borderRadius: '50%', background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(10px)', border: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', zIndex: 1000, color: 'white' }}
          onClick={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>

        <div className="registration-container">
          <div className="header-section">
            <div className="logo-container">
              <div className="logo-icon">⚡</div>
              <h1 className="main-title">AdAura</h1>
            </div>
            <p className="subtitle" style={{ color: 'rgba(255,255,255,0.7)' }}>Join us in breaking communication barriers.</p>
          </div>

          <div className="form-container-reg">
            <div className="form-shadow"></div>
            <div className="form-header">
              <h2 style={{ color: 'white' }}>Create Your Account</h2>
              <p style={{ color: 'rgba(255,255,255,0.6)' }}>Register to access advanced capabilities powered by AI.</p>
            </div>

            <form className="registration-form" onSubmit={handleSubmit}>
              <div className="form-row">
                <div className="input-group">
                  <label className="form-label">First Name</label>
                  <input type="text" name="firstName" className="form-input-reg" placeholder="Enter first name" required />
                </div>
                <div className="input-group">
                  <label className="form-label">Last Name</label>
                  <input type="text" name="lastName" className="form-input-reg" placeholder="Enter last name" required />
                </div>
              </div>

              <div className="input-group">
                <label className="form-label">Email Address</label>
                <input type="email" name="email" className="form-input-reg" placeholder="your@email.com" required />
              </div>

              <div className="input-group">
                <label className="form-label">Password</label>
                <input 
                  type="password" 
                  name="password" 
                  className="form-input-reg" 
                  placeholder="Create secure password" 
                  required 
                  value={password}
                  onChange={handlePasswordChange}
                />
                <div className="password-strength">
                  <div className="strength-bars">
                    {[...Array(4)].map((_, i) => (
                      <div key={i} className={`strength-bar ${i < strength ? strengthClasses[strength] : ''}`}></div>
                    ))}
                  </div>
                  <span className="strength-text" style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)' }}>
                    {password.length > 0 ? strengthLabels[strength] : 'Password strength'}
                  </span>
                </div>
              </div>

              <div className="input-group">
                <label className="form-label">Confirm Password</label>
                <input type="password" name="confirmPassword" className="form-input-reg" placeholder="Confirm your password" required />
              </div>

              <div className="input-group">
                <label className="form-label">Contact No.</label>
                <input type="tel" name="contact" className="form-input-reg" placeholder="Enter Contact No." required />
              </div>

              <button type="submit" className="submit-btn">
                <span className="btn-text">Create Account</span>
                <span className="btn-icon">⚡</span>
              </button>
            </form>

            <div style={{ margin: '1.5rem 0 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.12)' }} />
              <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>or sign up with</span>
              <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.12)' }} />
            </div>

            <button
              type="button"
              onClick={() => signupWithGoogle()}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                gap: '0.75rem', padding: '0.75rem 1rem', borderRadius: '10px',
                background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.15)',
                color: 'white', fontWeight: '600', fontSize: '0.95rem', cursor: 'pointer',
                transition: 'background 0.2s',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.12)'}
              onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.06)'}
            >
              <svg width="20" height="20" viewBox="0 0 48 48">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
              </svg>
              Sign up with Google
            </button>

            <div className="form-footer" style={{ textAlign: 'center', marginTop: '2rem', paddingTop: '2rem', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
              <p style={{ color: 'rgba(255,255,255,0.6)' }}>Already have an account? <span className="login-link" onClick={() => navigate('/login')}>Sign in here</span></p>
            </div>
          </div>
        </div>
      </div>

      <div className={`loading-overlay-reg ${isLoading ? 'active' : ''}`}>
        <div className="loading-spinner">
           <div className="spinner-ring" style={{ borderTopColor: '#60a5fa' }}></div>
        </div>
        <p className="loading-text" style={{ color: 'white', marginTop: '1rem' }}>Creating your account...</p>
      </div>
    </div>
  );
};

export default Register;