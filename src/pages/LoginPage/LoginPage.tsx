import React, { useState } from 'react';
import { signUp, signIn } from '../../services/auth.service';
import {
  BrandLogoIcon,
  CameraIcon,
  CloudIcon,
  EyeIcon,
  EyeOffIcon,
  MapPinIcon,
  MicIcon,
  SparklesIcon,
} from '../../components/Icons/Icons';
import './LoginPage.css';

interface LoginPageProps {
  onLoginSuccess: () => void;
  onContinueOffline: () => void;
}

const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess, onContinueOffline }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSignUpMode, setIsSignUpMode] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password.trim()) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    setIsLoading(true);
    try {
      if (isSignUpMode) {
        await signUp(email.trim(), password);
      } else {
        await signIn(email.trim(), password);
      }
      onLoginSuccess();
    } catch (error: any) {
      setErrorMessage(error.message || 'Authentication failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const switchMode = (signUpMode: boolean) => {
    setIsSignUpMode(signUpMode);
    setErrorMessage(null);
  };

  return (
    <div className="auth-shell">
      {/* Left editorial showcase */}
      <section className="auth-showcase" aria-label="Memory Assistant highlights">
        <div className="auth-showcase-inner">
          <div className="auth-brand">
            <span className="auth-brand-mark">
              <BrandLogoIcon size={30} />
            </span>
            <span className="auth-brand-name">Memory Assistant</span>
          </div>

          <div className="auth-hero">
            <h1>Never wonder where you left it.</h1>
            <p>
              A calm, visual memory companion for the everyday things that matter — with instant
              search, last-seen spots, AI photo tagging, and voice notes.
            </p>
          </div>

          <div className="auth-preview-card" aria-hidden="true">
            <div className="auth-preview-top">
              <span className="auth-preview-badge">
                <SparklesIcon size={13} /> Last Remembered
              </span>
              <span className="auth-preview-time">2 min ago</span>
            </div>
            <div className="auth-preview-title">Car Keys &amp; Garage Fob</div>
            <div className="auth-preview-location">
              <MapPinIcon size={15} />
              <span>Entryway bowl near front door</span>
            </div>
            <div className="auth-preview-tags">
              <span>important</span>
              <span>daily</span>
              <span>voice note</span>
            </div>
          </div>

          <ul className="auth-pillars">
            <li>
              <span className="pillar-icon">
                <CameraIcon size={17} />
              </span>
              <div>
                <strong>Visual Snapshots &amp; AI Tagging</strong>
                <span>Snap a photo and auto-detect labels in seconds.</span>
              </div>
            </li>
            <li>
              <span className="pillar-icon">
                <MicIcon size={17} />
              </span>
              <div>
                <strong>Voice Memory Notes</strong>
                <span>Speak naturally in 15+ languages with auto transcription.</span>
              </div>
            </li>
            <li>
              <span className="pillar-icon">
                <CloudIcon size={17} />
              </span>
              <div>
                <strong>Offline-First + Android Sync</strong>
                <span>Works without internet and syncs across Web &amp; Android.</span>
              </div>
            </li>
          </ul>
        </div>
      </section>

      {/* Right auth card */}
      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-mobile-brand">
            <BrandLogoIcon size={28} />
            <span>Memory Assistant</span>
          </div>

          <div className="auth-segmented" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={!isSignUpMode}
              className={!isSignUpMode ? 'active' : ''}
              onClick={() => switchMode(false)}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSignUpMode}
              className={isSignUpMode ? 'active' : ''}
              onClick={() => switchMode(true)}
            >
              Create Account
            </button>
          </div>

          <div className="auth-card-header">
            <h2>{isSignUpMode ? 'Start your memory vault' : 'Welcome back'}</h2>
            <p>
              {isSignUpMode
                ? 'Sync your remembered items privately across Web and Android.'
                : 'Sign in to access your synced items and voice notes.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="auth-form" noValidate>
            <div className="auth-field">
              <label htmlFor="auth-email">Email address</label>
              <input
                type="email"
                id="auth-email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={isLoading}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="auth-password">Password</label>
              <div className="password-input-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="auth-password"
                  autoComplete={isSignUpMode ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isSignUpMode ? 'At least 6 characters' : 'Enter your password'}
                  disabled={isLoading}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                </button>
              </div>
            </div>

            {errorMessage && (
              <div className="auth-error" role="alert">
                {errorMessage}
              </div>
            )}

            <button type="submit" className="auth-submit-btn" disabled={isLoading}>
              {isLoading ? (
                <span className="btn-spinner-wrap">
                  <span className="btn-spinner" />
                  {isSignUpMode ? 'Creating account...' : 'Signing in...'}
                </span>
              ) : isSignUpMode ? (
                'Create Account'
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          <div className="auth-divider">
            <span>or explore right away</span>
          </div>

          <button
            type="button"
            className="auth-guest-btn"
            onClick={onContinueOffline}
            disabled={isLoading}
          >
            Continue Locally (Offline Mode)
          </button>
          <p className="auth-guest-note">
            Stores everything privately on this device via IndexedDB. You can sign in later to enable
            cloud sync.
          </p>
        </div>
      </section>
    </div>
  );
};

export default LoginPage;
