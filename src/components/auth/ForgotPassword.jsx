import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import './Login.css';

const ForgotPassword = () => {
  const navigate = useNavigate();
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

        if (x < 0 || x > canvas.width || y < 0 || y <= canvas.height) {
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

  const handleResetPassword = (e) => {
    e.preventDefault();
    setIsLoading(true);
    
    setTimeout(() => {
      setIsLoading(false);
      Swal.fire({
        title: 'Check Your Email',
        text: 'If an account exists for this email, you will receive reset instructions shortly.',
        icon: 'success',
        background: 'rgba(15, 23, 42, 0.95)',
        color: '#f8fafc',
        confirmButtonText: 'Back to Login',
        confirmButtonColor: '#3b82f6',
        backdrop: `rgba(0, 0, 0, 0.8) backdrop-filter(blur(8px))`,
        customClass: {
          popup: 'premium-swal-popup',
          title: 'premium-swal-title',
          confirmButton: 'premium-swal-button'
        }
      }).then(() => {
        navigate('/login');
      });
    }, 1500);
  };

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
              <h2 className="login-title">Reset Password</h2>
              <p className="login-subtitle">Enter your email and we'll send you a link to get back into your account.</p>
            </div>

            <form className="login-form" onSubmit={handleResetPassword}>
              <div className="form-group">
                <label className="form-label">Email Address</label>
                <input 
                  type="email" 
                  name="email"
                  className="form-input" 
                  placeholder="Enter your registered email"
                  required 
                />
              </div>

              <button type="submit" className="login-button">
                <span className="button-text">Send Reset Link</span>
              </button>
            </form>

            <div className="login-footer" style={{ marginTop: '30px' }}>
              <p>Remembered your password? <span className="contact-link" onClick={() => navigate('/login')}>Back to Login</span></p>
            </div>
          </div>
        </div>
      </div>

      <div className={`loading-overlay ${isLoading ? 'active' : ''}`}>
        <div className="loading-spinner">
          <div className="spinner-ring"></div>
        </div>
        <div className="loading-text" style={{ color: 'white', marginTop: '1rem' }}>Sending link...</div>
      </div>
    </div>
  );
};

export default ForgotPassword;