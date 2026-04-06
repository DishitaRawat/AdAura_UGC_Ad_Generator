import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Swal from 'sweetalert2';
import { useGoogleLogin } from '@react-oauth/google';
import './Login.css';

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/projects';
  const [theme, setTheme] = useState('dark');
  const [isLoading, setIsLoading] = useState(false);
  const starfieldCanvasRef = useRef(null);
  const particlesCanvasRef = useRef(null);
  const mouseTrackerRef = useRef(null);
  const cardRef = useRef(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Starfield logic
  useEffect(() => {
    const canvas = starfieldCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationFrameId;
    let stars = [];
    const numStars = 200;
    const speed = 0.5;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      createStars();
    };

    const createStars = () => {
      stars = [];
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      for (let i = 0; i < numStars; i++) {
        stars.push({
          x: Math.random() * canvas.width - centerX,
          y: Math.random() * canvas.height - centerY,
          z: Math.random() * 1000,
          brightness: Math.random() * 0.8 + 0.2
        });
      }
    };

    const animate = () => {
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      stars.forEach(star => {
        star.z -= speed;
        if (star.z <= 0) {
          star.x = Math.random() * canvas.width - centerX;
          star.y = Math.random() * canvas.height - centerY;
          star.z = 1000;
        }

        const x = (star.x / star.z) * 300 + centerX;
        const y = (star.y / star.z) * 300 + centerY;
        const size = Math.max(0, (1 - star.z / 1000) * 3);

        if (x >= 0 && x <= canvas.width && y >= 0 && y <= canvas.height) {
          ctx.fillStyle = `rgba(255, 255, 255, ${star.brightness})`;
          ctx.beginPath();
          ctx.arc(x, y, size, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      animationFrameId = requestAnimationFrame(animate);
    };

    window.addEventListener('resize', resize);
    resize();
    animate();

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  // Particles logic
  useEffect(() => {
    const canvas = particlesCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationFrameId;
    let stars = [];
    const numStars = 120;
    const baseSpeed = 2.0;

    const randomStar = () => {
      const angle = Math.random() * 2 * Math.PI;
      const radius = Math.random() * 4;
      return {
        angle,
        radius,
        distance: 0,
        speed: Math.random() * 2 + baseSpeed,
        size: Math.random() * 2.2 + 0.6,
        opacity: Math.random() * 0.7 + 0.3,
      };
    };

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      stars = Array.from({ length: numStars }, randomStar);
    };

    const animate = () => {
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      stars.forEach(star => {
        star.distance += star.speed;
        const x = centerX + Math.cos(star.angle) * (star.distance + star.radius);
        const y = centerY + Math.sin(star.angle) * (star.distance + star.radius);

        if (x < 0 || x > canvas.width || y < 0 || y > canvas.height) {
          Object.assign(star, randomStar());
        } else {
          ctx.save();
          ctx.globalAlpha = star.opacity;
          ctx.fillStyle = theme === 'light' ? '#3b82f6' : 'white';
          ctx.shadowBlur = 8;
          ctx.shadowColor = theme === 'light' ? '#3b82f6' : 'rgba(100,200,255,0.14)';
          ctx.beginPath();
          ctx.arc(x, y, star.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      });
      animationFrameId = requestAnimationFrame(animate);
    };

    window.addEventListener('resize', resize);
    resize();
    animate();

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animationFrameId);
    };
  }, [theme]);

  // Mouse tracker
  useEffect(() => {
    let targetX = 0, targetY = 0;
    let mouseX = 0, mouseY = 0;
    
    const handleMouseMove = (e) => {
      targetX = e.clientX;
      targetY = e.clientY;
    };

    const updatePosition = () => {
      mouseX += (targetX - mouseX) * 0.1;
      mouseY += (targetY - mouseY) * 0.1;
      if (mouseTrackerRef.current) {
        mouseTrackerRef.current.style.left = `${mouseX}px`;
        mouseTrackerRef.current.style.top = `${mouseY}px`;
      }
      requestAnimationFrame(updatePosition);
    };

    window.addEventListener('mousemove', handleMouseMove);
    const animationFrame = requestAnimationFrame(updatePosition);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(animationFrame);
    };
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setIsLoading(true);

    const formData = new FormData(e.target);
    const email    = formData.get('username')?.trim();
    const password = formData.get('password')?.trim();

    try {
      const res = await fetch('http://localhost:8000/auth/login', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.detail || 'Login failed');
      }

      // Store JWT and user info
      localStorage.setItem('adaura_token', data.token);
      localStorage.setItem('adaura_user',  JSON.stringify(data.user));
      sessionStorage.setItem('isLoggedIn', 'true');

      Swal.fire({
        title: 'Welcome Back!',
        text: 'Login successful. Redirecting to dashboard...',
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
          timerProgressBar: 'premium-swal-progress'
        }
      }).then(() => {
        navigate(redirectTo);
      });
    } catch (err) {
      Swal.fire({
        title: 'Access Denied',
        text: err.message || 'Invalid credentials. Please try again.',
        icon: 'error',
        background: 'rgba(15, 23, 42, 0.95)',
        color: '#f8fafc',
        confirmButtonText: 'Try Again',
        confirmButtonColor: '#3b82f6',
        backdrop: `rgba(0, 0, 0, 0.8) backdrop-filter(blur(8px))`,
        customClass: {
          popup: 'premium-swal-popup',
          title: 'premium-swal-title',
          confirmButton: 'premium-swal-button'
        }
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSuccess = async (tokenResponse) => {
    // tokenResponse has access_token; we need to fetch user info
    setIsLoading(true);
    try {
      // Get user info from Google
      const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
      });
      const googleUser = await infoRes.json();

      // Build a fake ID-token-like object and send sub + profile to our backend
      // We use the access_token flow, so we send raw user info directly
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
      if (!res.ok) throw new Error(data.detail || 'Google login failed');

      localStorage.setItem('adaura_token', data.token);
      localStorage.setItem('adaura_user',  JSON.stringify(data.user));
      sessionStorage.setItem('isLoggedIn', 'true');

      Swal.fire({
        title: `Welcome, ${data.user.first_name}!`,
        text: 'Signed in with Google. Redirecting...',
        icon: 'success',
        background: 'rgba(15, 23, 42, 0.95)',
        color: '#f8fafc',
        showConfirmButton: false,
        timer: 2000,
        timerProgressBar: true,
      }).then(() => navigate(redirectTo));
    } catch (err) {
      Swal.fire({
        title: 'Google Login Failed',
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

  const loginWithGoogle = useGoogleLogin({ onSuccess: handleGoogleSuccess });

  const handleCardMouseMove = (e) => {
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const offsetX = e.clientX - (rect.left + rect.width / 2);
    const offsetY = e.clientY - (rect.top + rect.height / 2);
    const maxShadowOffset = 10;
    const shadowX = (offsetX / (rect.width / 2)) * maxShadowOffset;
    const shadowY = (offsetY / (rect.height / 2)) * maxShadowOffset;

    card.style.boxShadow = `
        ${-shadowX}px ${-shadowY}px 20px 8px rgba(59, 130, 246, 0.6),
        ${shadowX}px ${shadowY}px 20px 5px rgba(20, 184, 166, 0.5),
        0 0 16px 3px rgba(249, 115, 22, 0.4)
    `;
  };

  const handleCardMouseLeave = () => {
    if (cardRef.current) cardRef.current.style.boxShadow = '';
  };

  return (
    <div className="login-page-body">
      <div className="starfield-container">
        <canvas ref={starfieldCanvasRef} id="starfield-canvas"></canvas>
      </div>
      <div className="particles-container">
        <canvas ref={particlesCanvasRef} id="particles-canvas"></canvas>
      </div>
      <div ref={mouseTrackerRef} id="mouse-tracker"></div>

      <div className="main-container">
        <button 
          className="theme-toggle" 
          onClick={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>

        <div className="login-container">
          <div 
            className="login-card"
            ref={cardRef}
            onMouseMove={handleCardMouseMove}
            onMouseLeave={handleCardMouseLeave}
          >
            <div className="login-header">
              <div className="logo-container">
                <div className="logo-symbol">⚡</div>
                <h1 className="logo-text">AdAura</h1>
              </div>
              <h2 className="login-title">Login</h2>
              <p className="login-subtitle">Enter your credentials to access your account</p>
            </div>

            <form className="login-form" onSubmit={handleLogin}>
              <div className="form-group">
                <label className="form-label">Email</label>
                <input 
                  type="email" 
                  name="username"
                  className="form-input" 
                  placeholder="Enter your email"
                  required 
                />
              </div>

              <div className="form-group">
                <label className="form-label">Password</label>
                <input 
                  type="password" 
                  name="password"
                  className="form-input" 
                  placeholder="Enter your password"
                  required 
                />
              </div>

              <div className="form-options">
                <label className="checkbox-container">
                  <input type="checkbox" id="remember-me" />
                  <span className="checkmark"></span>
                  Remember me
                </label>
                <span className="forgot-password" onClick={() => navigate('/forgot-password')}>Forgot password?</span>
              </div>

              <button type="submit" className="login-button">
                <span className="button-text">Sign In</span>
              </button>
            </form>

            <div style={{ margin: '1.2rem 0', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.12)' }} />
              <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>or continue with</span>
              <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.12)' }} />
            </div>

            <button
              type="button"
              onClick={() => loginWithGoogle()}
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
              Sign in with Google
            </button>

            <div className="login-footer">
              <p>Don't have an account? <span className="contact-link" onClick={() => navigate('/register')}>Sign Up</span></p>
            </div>
          </div>
        </div>
      </div>

      <div className={`loading-overlay ${isLoading ? 'active' : ''}`}>
        <div className="loading-spinner">
          <div className="spinner-ring"></div>
        </div>
        <div className="loading-text" style={{ color: 'white', marginTop: '1rem' }}>Connecting...</div>
      </div>
    </div>
  );
};

export default Login;