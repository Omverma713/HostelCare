import React, { useState, useEffect, useRef } from 'react';
import { SplitCreatorBanner } from '../components/DeveloperCreditWidgets';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/ThemeContext';
import { api } from '../services/api';
import { triggerToast } from '../components/Toast';
import { ADMIN_ROLES } from '../constants';
import { biometricService } from '../services/biometricService';
import { Capacitor } from '@capacitor/core';
import './WarmLinenLogin.css';

export default function Login() {
  const { login, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  // Tab State: 'login' | 'activate'
  const [activeTab, setActiveTab] = useState('login');
  const [loading, setLoading] = useState(false);

  // Role Selection: 'student' | 'admin' (Defaults to student)
  const [selectedRole, setSelectedRole] = useState('student');

  // Login Input States
  const [regNum, setRegNum] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // POP-OUT BUTTON ANIMATION STATE
  // false = button rests inside the password input
  // true = button pops out and expands into full pill shape below
  const [isButtonPopped, setIsButtonPopped] = useState(false);
  const [shakeInputs, setShakeInputs] = useState(false);
  const autoRetractTimerRef = React.useRef(null);

  // Biometric saved user
  const [savedBiometricUser, setSavedBiometricUser] = useState(null);

  // Activation Fields
  const [actRegNum, setActRegNum] = useState('');
  const [actHostel, setActHostel] = useState('');
  const [actRoom, setActRoom] = useState('');
  const [actToken, setActToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // --- PASSWORD MODAL STATES (Change vs Forgot) ---
  const [authModal, setAuthModal] = useState(null); // 'change' | 'forgot' | null

  // Change Password (Old -> New)
  const [cpRegNum, setCpRegNum] = useState('');
  const [cpOldPassword, setCpOldPassword] = useState('');
  const [cpNewPassword, setCpNewPassword] = useState('');
  const [cpConfirmPassword, setCpConfirmPassword] = useState('');
  const [cpShowOld, setCpShowOld] = useState(false);
  const [cpShowNew, setCpShowNew] = useState(false);
  const [cpShowConfirm, setCpShowConfirm] = useState(false);
  const [cpLoading, setCpLoading] = useState(false);

  // Forgot Password (OTP / Email Link / Campus Verify)
  // fpStep: 'init' | 'campusVerify' | 'verifyAndReset'
  const [fpStep, setFpStep] = useState('init');
  const [fpRegNum, setFpRegNum] = useState('');
  const [fpHostel, setFpHostel] = useState('');
  const [fpRoom, setFpRoom] = useState('');
  const [fpEmail, setFpEmail] = useState('');
  const [fpMaskedEmail, setFpMaskedEmail] = useState('');
  const [fpOtp, setFpOtp] = useState('');
  const [fpOtpFocused, setFpOtpFocused] = useState(false);
  const [fpOtpStatus, setFpOtpStatus] = useState('idle'); // 'idle' | 'checking' | 'valid' | 'invalid'
  const [fpOtpError, setFpOtpError] = useState('');
  const fpOtpInputRef = useRef(null);
  const fpNewPasswordInputRef = useRef(null);
  const [fpToken, setFpToken] = useState('');
  const [fpResetAuthToken, setFpResetAuthToken] = useState('');
  const [fpNewPassword, setFpNewPassword] = useState('');
  const [fpConfirmPassword, setFpConfirmPassword] = useState('');
  const [fpShowNew, setFpShowNew] = useState(false);
  const [fpShowConfirm, setFpShowConfirm] = useState(false);
  const [fpLoading, setFpLoading] = useState(false);
  const [fpCountdown, setFpCountdown] = useState(0);
  const [fpResendCount, setFpResendCount] = useState(0);
  const [fpMaxResends, setFpMaxResends] = useState(2);
  const [fpMethod, setFpMethod] = useState('otp'); // 'otp' | 'link'
  const [fpQuotaExceededModal, setFpQuotaExceededModal] = useState(false);
  const [fpResendExceededModal, setFpResendExceededModal] = useState(false);

  const formatTimer = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Detect 1-Click Link Token in URL on mount
  useEffect(() => {
    try {
      const search = window.location.search;
      if (search) {
        const params = new URLSearchParams(search);
        const tokenParam = params.get('token');
        const regParam = params.get('reg');
        if (tokenParam) {
          setFpToken(tokenParam);
          if (regParam) setFpRegNum(regParam);
          setFpStep('verifyAndReset');
          setAuthModal('forgot');
        }
      }
    } catch (_) {}
  }, []);

  // Resend Countdown Timer
  useEffect(() => {
    if (fpCountdown > 0) {
      const timer = setTimeout(() => setFpCountdown(fpCountdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [fpCountdown]);

  // Auto-focus OTP input on step entrance
  useEffect(() => {
    if (fpStep === 'verifyAndReset' && !fpToken) {
      const timer = setTimeout(() => {
        fpOtpInputRef.current?.focus();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [fpStep, fpToken]);

  // Real-time OTP Auto-Verification on 6th digit entry
  useEffect(() => {
    if (fpStep === 'verifyAndReset' && !fpToken && fpOtp.length === 6) {
      let isMounted = true;
      const verifyCode = async () => {
        setFpOtpStatus('checking');
        setFpOtpError('');
        const cleanReg = fpRegNum.trim().toUpperCase();
        try {
          const otpRes = await api.verifyResetOtp(cleanReg, fpOtp.trim());
          if (!isMounted) return;
          if (otpRes.success) {
            setFpOtpStatus('valid');
            setFpResetAuthToken(otpRes.resetAuthToken);
            setFpOtpError('');
            // Smoothly auto-focus New PIN input after small delight delay
            setTimeout(() => {
              fpNewPasswordInputRef.current?.focus();
            }, 300);
          } else {
            setFpOtpStatus('invalid');
            setFpOtpError(otpRes.message || 'Invalid OTP code. Please check and try again.');
            setFpResetAuthToken('');
          }
        } catch (err) {
          if (!isMounted) return;
          setFpOtpStatus('invalid');
          setFpOtpError(err.message || 'Failed to verify OTP code.');
          setFpResetAuthToken('');
        }
      };
      verifyCode();
      return () => {
        isMounted = false;
      };
    } else if (fpOtp.length < 6 && fpOtpStatus !== 'idle') {
      setFpOtpStatus('idle');
      setFpOtpError('');
      setFpResetAuthToken('');
    }
  }, [fpOtp, fpStep, fpToken, fpRegNum]);

  // Handle Change Password (when current passcode is known)
  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!cpRegNum.trim() || !cpOldPassword || !cpNewPassword) {
      triggerToast('error', 'Please fill in all required fields.');
      return;
    }
    if (cpNewPassword.length < 6) {
      triggerToast('error', 'New passcode must be at least 6 characters.');
      return;
    }
    if (cpNewPassword !== cpConfirmPassword) {
      triggerToast('error', 'New passcodes do not match.');
      return;
    }
    setCpLoading(true);
    try {
      const res = await api.changePassword(cpRegNum.trim(), cpOldPassword, cpNewPassword, cpConfirmPassword);
      if (res.success) {
        triggerToast('success', res.message || 'Passcode changed successfully! Please log in.');
        setRegNum(cpRegNum.trim());
        setPassword('');
        setAuthModal(null);
      } else {
        triggerToast('error', res.message || 'Failed to change passcode.');
      }
    } catch (err) {
      triggerToast('error', err.data?.message || err.message || 'Failed to change passcode.');
    } finally {
      setCpLoading(false);
    }
  };

  // Handle Forgot Password - Step 1: Send OTP OR 1-Click Link based on user selection
  const handleForgotSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const cleanReg = fpRegNum.trim().toUpperCase();
    if (!cleanReg) {
      triggerToast('error', 'Please enter your Registration Number.');
      return;
    }
    setFpLoading(true);
    try {
      const res = await api.forgotPassword(cleanReg, fpMethod, false);
      if (res.requiresCampusVerification || res.code === 'NO_EMAIL_LINKED') {
        triggerToast('info', 'No email linked to this account yet. Verify hostel & room to link your email.');
        setFpStep('campusVerify');
      } else if (res.success) {
        triggerToast('success', res.message || 'Recovery instructions dispatched to your email.');
        setFpMaskedEmail(res.maskedEmail || '');
        setFpCountdown(60);
        setFpResendCount(res.resendCount ?? 0);
        if (res.maxResends) setFpMaxResends(res.maxResends);
        setFpStep(fpMethod === 'link' ? 'linkSent' : 'verifyAndReset');
      } else {
        triggerToast('error', res.message || 'Account not found.');
      }
    } catch (err) {
      if (err.data?.code === 'BREVO_DAILY_QUOTA_EXCEEDED' || err.message?.includes('Daily email quota')) {
        setFpQuotaExceededModal(true);
      } else if (err.data?.code === 'RESEND_LIMIT_EXCEEDED') {
        const maxLimit = err.data?.maxResends || 2;
        setFpMaxResends(maxLimit);
        setFpResendCount(err.data?.resendCount ?? maxLimit);
        setFpResendExceededModal(true);
      } else {
        triggerToast('error', err.data?.message || err.message || 'Failed to process request.');
      }
    } finally {
      setFpLoading(false);
    }
  };

  // Handle Resend with 60s Timer & Max Limit Check
  const handleResend = async (resendType = fpMethod) => {
    if (fpResendCount >= fpMaxResends) {
      setFpResendExceededModal(true);
      return;
    }
    if (fpCountdown > 0) return;

    const cleanReg = fpRegNum.trim().toUpperCase();
    if (!cleanReg) return;

    setFpLoading(true);
    try {
      const res = await api.forgotPassword(cleanReg, resendType, true, resendType);
      if (res.success) {
        setFpCountdown(60);
        setFpResendCount(res.resendCount ?? (fpResendCount + 1));
        if (res.maxResends) setFpMaxResends(res.maxResends);
        setFpOtp('');
        setFpResetAuthToken('');
        triggerToast('success', resendType === 'link' ? '1-Click Reset Link resent to your email! (Previous link invalidated)' : 'New 6-digit OTP code resent to your email! (Previous OTP invalidated)');
      } else {
        triggerToast('error', res.message || 'Failed to resend code.');
      }
    } catch (err) {
      if (err.data?.code === 'BREVO_DAILY_QUOTA_EXCEEDED' || err.message?.includes('Daily email quota')) {
        setFpQuotaExceededModal(true);
      } else if (err.data?.code === 'RESEND_LIMIT_EXCEEDED') {
        const maxLimit = err.data?.maxResends || 2;
        setFpMaxResends(maxLimit);
        setFpResendCount(err.data?.resendCount ?? maxLimit);
        setFpResendExceededModal(true);
      } else {
        triggerToast('error', err.data?.message || err.message || 'Failed to resend.');
      }
    } finally {
      setFpLoading(false);
    }
  };

  // Handle Campus Verification (for students without email in DB)
  const handleCampusVerifySubmit = async (e) => {
    e.preventDefault();
    const cleanReg = fpRegNum.trim().toUpperCase();
    const cleanHostel = fpHostel.trim();
    const cleanRoom = fpRoom.trim();
    const cleanEmail = fpEmail.trim().toLowerCase();

    if (!cleanReg || !cleanHostel || !cleanRoom || !cleanEmail) {
      triggerToast('error', 'Please fill all hostel and email details.');
      return;
    }
    setFpLoading(true);
    try {
      const res = await api.forgotPasswordCampusVerify(cleanReg, cleanHostel, cleanRoom, cleanEmail, fpMethod);
      if (res.success) {
        triggerToast('success', res.message || 'Verification email dispatched successfully!');
        setFpMaskedEmail(cleanEmail);
        setFpCountdown(60);
        setFpResendCount(res.resendCount ?? 0);
        if (res.maxResends) setFpMaxResends(res.maxResends);
        setFpStep(fpMethod === 'link' ? 'linkSent' : 'verifyAndReset');
      } else {
        triggerToast('error', res.message || 'Campus verification failed.');
      }
    } catch (err) {
      if (err.data?.code === 'BREVO_DAILY_QUOTA_EXCEEDED' || err.message?.includes('Daily email quota')) {
        setFpQuotaExceededModal(true);
      } else {
        triggerToast('error', err.data?.message || err.message || 'Hostel or room details did not match records.');
      }
    } finally {
      setFpLoading(false);
    }
  };

  // Handle Final Password Reset (with OTP or 1-Click Token)
  const handleFinalResetSubmit = async (e) => {
    e.preventDefault();
    const cleanReg = fpRegNum.trim().toUpperCase();

    if (!fpNewPassword || fpNewPassword.length < 6) {
      triggerToast('error', 'New passcode must be at least 6 characters.');
      return;
    }
    if (fpNewPassword !== fpConfirmPassword) {
      triggerToast('error', 'Passcodes do not match.');
      return;
    }
    if (!fpToken && !fpOtp.trim()) {
      triggerToast('error', 'Please enter the 6-digit OTP from your email.');
      return;
    }

    setFpLoading(true);
    try {
      let authToken = fpResetAuthToken;
      // If student typed OTP, verify OTP first
      if (!fpToken && !authToken && fpOtp.trim()) {
        const otpRes = await api.verifyResetOtp(cleanReg, fpOtp.trim());
        if (!otpRes.success) {
          setFpOtpStatus('invalid');
          setFpOtpError(otpRes.message || 'Invalid OTP code.');
          triggerToast('error', otpRes.message || 'Invalid OTP code.');
          setFpLoading(false);
          return;
        }
        setFpOtpStatus('valid');
        authToken = otpRes.resetAuthToken;
        setFpResetAuthToken(authToken);
      }

      const resetRes = await api.resetPassword({
        registrationNumber: cleanReg,
        token: fpToken || undefined,
        resetAuthToken: authToken || undefined,
        newPassword: fpNewPassword,
        confirmPassword: fpConfirmPassword,
      });

      if (resetRes.success) {
        triggerToast('success', 'Passcode reset successfully! Please sign in with your new passcode.');
        setRegNum(cleanReg);
        setPassword('');
        setAuthModal(null);
        if (window.history.replaceState) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      } else {
        triggerToast('error', resetRes.message || 'Failed to reset passcode.');
      }
    } catch (err) {
      triggerToast('error', err.data?.message || err.message || 'Failed to reset passcode.');
    } finally {
      setFpLoading(false);
    }
  };

  // Auto-retract submit button after 7 seconds of inactivity
  useEffect(() => {
    if (isButtonPopped && !loading) {
      if (autoRetractTimerRef.current) clearTimeout(autoRetractTimerRef.current);
      autoRetractTimerRef.current = setTimeout(() => {
        setIsButtonPopped(false);
      }, 7000);
    }
    return () => {
      if (autoRetractTimerRef.current) clearTimeout(autoRetractTimerRef.current);
    };
  }, [isButtonPopped, loading]);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      const saved = biometricService.getSavedUser();
      if (saved && saved.regNum) {
        setSavedBiometricUser(saved);
        setRegNum((prev) => prev || saved.regNum);
      }
    }
  }, []);

  // Core Login Procedure
  const doLogin = async (reg, pass, options = {}) => {
    setLoading(true);
    try {
      const decodedUser = await login(reg, pass);

      // Role filter check
      if (selectedRole === 'admin' && !ADMIN_ROLES.includes(decodedUser.role)) {
        logout();
        triggerToast('error', '⛔ Access denied. This account is a Student account, not an Admin account.');
        return;
      }

      if (selectedRole === 'student' && decodedUser.role !== 'student') {
        logout();
        triggerToast('error', `⛔ Access denied. This is a ${decodedUser.role} account, not a Student account.`);
        return;
      }

      // Auto-save credentials on Android Mobile APK for 1-Touch Fingerprint
      if (Capacitor.isNativePlatform()) {
        try {
          await biometricService.saveCredentials(reg, pass, decodedUser);
          setSavedBiometricUser({ regNum: String(reg).trim().toUpperCase(), userName: decodedUser?.name });
        } catch (saveErr) {
          console.warn('[Login] auto-save biometric warning:', saveErr);
        }
      }

      const toastTitle = options?.viaBiometric ? '👆 Fingerprint Login' : 'Sanctuary Access';
      triggerToast('success', `Welcome back, ${decodedUser.name || decodedUser.registrationNumber}!`, toastTitle);

      switch (decodedUser.role) {
        case 'student':        navigate('/student', { replace: true }); break;
        case 'caretaker':      navigate('/caretaker', { replace: true }); break;
        case 'warden':         navigate('/warden', { replace: true }); break;
        case 'superintendent': navigate('/superintendent', { replace: true }); break;
        case 'superadmin':     navigate('/superadmin', { replace: true }); break;
        default:               navigate('/', { replace: true });
      }
    } catch (error) {
      const msg = error.data?.message || error.message || 'Login failed. Please verify credentials.';
      triggerToast('error', msg);

      // Trigger tactile shake error on input boxes
      setShakeInputs(true);
      setTimeout(() => setShakeInputs(false), 650);

      // Auto-tuck button back into password box after 5 seconds on error
      if (autoRetractTimerRef.current) clearTimeout(autoRetractTimerRef.current);
      autoRetractTimerRef.current = setTimeout(() => {
        setIsButtonPopped(false);
      }, 5000);
      if (error.status === 403 && msg.toLowerCase().includes('activate')) {
        setActiveTab('activate');
        setActRegNum(reg);
      }
    } finally {
      setLoading(false);
    }
  };

  // Pop-Out & Submit Handler
  const handleTriggerPop = (e) => {
    e?.preventDefault?.();
    if (!isButtonPopped) {
      setIsButtonPopped(true);
    }
    if (autoRetractTimerRef.current) clearTimeout(autoRetractTimerRef.current);
    autoRetractTimerRef.current = setTimeout(() => {
      setIsButtonPopped(false);
    }, 7000);

    // If inputs already filled, submit immediately
    if (regNum.trim() && password) {
      doLogin(regNum.trim(), password);
    } else if (!regNum.trim()) {
      triggerToast('info', 'Please enter your Registration Number');
    } else if (!password) {
      triggerToast('info', 'Please enter your Passcode');
    }
  };

  // Submit Handler
  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!isButtonPopped) {
      setIsButtonPopped(true);
    }
    if (!regNum.trim() || !password) {
      triggerToast('error', 'Please enter registration number and PIN.');
      return;
    }
    doLogin(regNum.trim(), password);
  };

  // Biometric Handler
  const handleBiometricLogin = async () => {
    try {
      setLoading(true);
      const creds = await biometricService.loginWithBiometric();
      if (creds && creds.regNum && creds.password) {
        await doLogin(creds.regNum, creds.password, { viaBiometric: true });
      }
    } catch (err) {
      const msg = err?.message || '';
      if (!msg.toLowerCase().includes('cancel') && !msg.toLowerCase().includes('negative') && !msg.toLowerCase().includes('user cancelled')) {
        triggerToast('error', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  // Activation Submit Handler
  const handleActivateSubmit = async (e) => {
    e.preventDefault();
    if (!actRegNum || !actHostel || !newPassword || !confirmPassword) {
      triggerToast('error', 'All activation fields are required.');
      return;
    }
    if (newPassword !== confirmPassword) {
      triggerToast('error', 'Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.activate(actRegNum, actHostel, actRoom, newPassword, confirmPassword, actToken.trim() || undefined);
      if (res.success) {
        triggerToast('success', 'Account activated successfully! You can now log in.');
        setRegNum(actRegNum);
        setPassword('');
        setActToken('');
        setActiveTab('login');
        setIsButtonPopped(false);
      } else {
        triggerToast('error', res.message || 'Activation failed.');
      }
    } catch (error) {
      triggerToast('error', error.data?.message || error.message || 'Failed to activate account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="wl-login-page">
      {/* Floating Theme Switcher Button */}
      <button
        type="button"
        className="wl-login-theme-toggle"
        onClick={toggleTheme}
        title={theme === 'dark' ? 'Switch to Warm Linen Light' : 'Switch to Espresso Luxury Dark'}
        aria-label="Toggle Theme"
      >
        {theme === 'dark' ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="5"></circle>
            <line x1="12" y1="1" x2="12" y2="3"></line>
            <line x1="12" y1="21" x2="12" y2="23"></line>
            <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
            <line x1="1" y1="12" x2="3" y2="12"></line>
            <line x1="21" y1="12" x2="23" y2="12"></line>
            <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
            <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
          </svg>
        )}
      </button>

      <div className="wl-login-card">

        {/* Top Organic Emblem Badge */}
        <div className="wl-emblem">
          🌿
        </div>

        <div className="text-center">
          <span className="wl-badge-pill">
            HostelCare • {theme === 'dark' ? 'Espresso Dark Edition' : 'Warm Linen Edition'}
          </span>
          <h1 className="wl-title">Welcome Back</h1>
          <p className="wl-subtitle">
            Access your private student sanctuary and hostel services
          </p>
        </div>

        {/* Tab Switcher: Sign In vs Activate Account with Smooth Sliding Pill */}
        <div className="wl-auth-tabs" role="tablist" aria-label="Account Access Options">
          <div 
            className="wl-sliding-indicator" 
            style={{ transform: activeTab === 'login' ? 'translateX(0%)' : 'translateX(100%)' }} 
          />
          <button
            type="button"
            role="tab"
            id="tab-login"
            aria-selected={activeTab === 'login'}
            aria-controls="panel-login"
            className={`wl-auth-tab-btn ${activeTab === 'login' ? 'active' : ''}`}
            onClick={() => { setActiveTab('login'); setIsButtonPopped(false); }}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            id="tab-activate"
            aria-selected={activeTab === 'activate'}
            aria-controls="panel-activate"
            className={`wl-auth-tab-btn ${activeTab === 'activate' ? 'active' : ''}`}
            onClick={() => { setActiveTab('activate'); setIsButtonPopped(false); }}
          >
            Activate Account
          </button>
        </div>

        {/* -------------------------------------------------------------
            TAB 1: SIGN IN (ZEN PAVILION WITH PROMINENT PRIMARY CTA)
            ------------------------------------------------------------- */}
        {activeTab === 'login' ? (
          <form id="panel-login" role="tabpanel" aria-labelledby="tab-login" onSubmit={handleFormSubmit}>

            {/* Dual Role Switcher with Smooth Sliding Pill */}
            <div className="wl-role-grid">
              <div 
                className="wl-role-sliding-indicator" 
                style={{ transform: selectedRole === 'student' ? 'translateX(0%)' : 'translateX(100%)' }} 
              />
              <button
                type="button"
                className={`wl-role-btn ${selectedRole === 'student' ? 'active' : ''}`}
                onClick={() => setSelectedRole('student')}
              >
                <span>🎓</span>
                <span>Student Resident</span>
              </button>
              <button
                type="button"
                className={`wl-role-btn ${selectedRole === 'admin' ? 'active' : ''}`}
                onClick={() => setSelectedRole('admin')}
              >
                <span>🛡️</span>
                <span>Warden & Staff</span>
              </button>
            </div>

            {/* Registration Number Field */}
            <div className="wl-form-group">
              <label className="wl-form-label" htmlFor="regNumInput">
                {selectedRole === 'admin' ? 'Staff / Admin Registration #' : 'Registration Number'}
              </label>
              <div className={`wl-input-wrapper ${shakeInputs ? 'shake-error' : ''}`}>
                <input
                  id="regNumInput"
                  type="text"
                  className="wl-text-input"
                  placeholder={selectedRole === 'admin' ? 'e.g. SUP001 or WRD001' : 'e.g. 24E114B14'}
                  value={regNum}
                  onChange={(e) => setRegNum(e.target.value.trim())}
                  disabled={loading}
                  required
                />
              </div>
            </div>

            {/* PIN Field */}
            <div className="wl-form-group">
              <label className="wl-form-label" htmlFor="passwordInput">
                PIN
              </label>

              {/* Unified Password Box */}
              <div className={`wl-input-wrapper ${shakeInputs ? 'shake-error' : ''}`}>
                <input
                  id="passwordInput"
                  type={showPassword ? 'text' : 'password'}
                  className="wl-text-input"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleTriggerPop();
                    }
                  }}
                  disabled={loading}
                  required
                />

                {/* Password Eye Toggle */}
                <button
                  type="button"
                  className="wl-eye-btn"
                  onClick={() => setShowPassword(!showPassword)}
                  title={showPassword ? "Hide password" : "Show password"}
                  aria-label="Toggle password view"
                >
                  {showPassword ? (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                      <line x1="1" y1="1" x2="23" y2="23"></line>
                    </svg>
                  ) : (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                      <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                  )}
                </button>

                {/* INSIDE STATE: Submit button nestled snugly right inside password box */}
                {!isButtonPopped && (
                  <button
                    type="button"
                    onClick={handleTriggerPop}
                    className="wl-inside-submit-btn"
                    title="Click to launch submit pill button"
                    aria-label="Sign In"
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="5" y1="12" x2="19" y2="12"></line>
                      <polyline points="12 5 19 12 12 19"></polyline>
                    </svg>
                  </button>
                )}
              </div>

              {/* Repositioned Helper Links (Bottom-Right of PIN field) */}
              <div className="wl-pin-actions">
                <button
                  type="button"
                  className="wl-pin-helper-link"
                  onClick={() => {
                    setCpRegNum(regNum);
                    setAuthModal('change');
                  }}
                >
                  Reset PIN
                </button>
                <span className="wl-pin-sep">•</span>
                <button
                  type="button"
                  className="wl-pin-helper-link forgot"
                  onClick={() => {
                    setFpRegNum(regNum);
                    setFpStep('init');
                    setAuthModal('forgot');
                  }}
                >
                  Forgot PIN?
                </button>
              </div>
            </div>

            {/* OUTSIDE STATE: Popped-Out Pill Button (Animated Downward Morph) */}
            {isButtonPopped && (
              <div className="wl-popped-pill-wrap" style={{ overflow: 'visible', background: 'transparent' }}>
                <button
                  type="submit"
                  className="wl-popped-pill-btn"
                  disabled={loading}
                  id="btn-login-submit"
                >
                  {loading ? (
                    <>
                      <span className="wl-spinner"></span>
                      <span>Signing In...</span>
                    </>
                  ) : (
                    <span>Sign In</span>
                  )}
                </button>
                <span 
                  className="wl-retract-hint"
                  onClick={() => setIsButtonPopped(false)}
                  title="Click to tuck button back inside password box"
                >
                  ↩ Tuck back into password box
                </span>
              </div>
            )}

            {/* Biometric Fingerprint Button (Native APK & Supported Browsers) */}
            {(Capacitor.isNativePlatform() || savedBiometricUser) && (
              <div style={{ marginTop: 14 }}>
                <button
                  type="button"
                  onClick={handleBiometricLogin}
                  disabled={loading}
                  style={{
                    width: '100%',
                    padding: '10px 16px',
                    borderRadius: 9999,
                    background: '#F9EBE6',
                    border: '1px solid #F4D3C9',
                    color: '#9C5B49',
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    transition: 'all 0.15s ease'
                  }}
                >
                  <span style={{ fontSize: 15 }}>👆</span>
                  <span>Sign In with Fingerprint {savedBiometricUser?.regNum ? `(${savedBiometricUser.regNum})` : ''}</span>
                </button>
              </div>
            )}

          </form>
        ) : (
          /* -------------------------------------------------------------
              TAB 2: ACTIVATE ACCOUNT
              ------------------------------------------------------------- */
          <form id="panel-activate" role="tabpanel" aria-labelledby="tab-activate" onSubmit={handleActivateSubmit}>
            <div className="wl-form-group">
              <label className="wl-form-label" htmlFor="actReg">Registration Number</label>
              <div className="wl-input-wrapper">
                <input
                  id="actReg"
                  type="text"
                  className="wl-text-input"
                  placeholder="e.g. 24E114B14"
                  value={actRegNum}
                  onChange={(e) => setActRegNum(e.target.value.trim())}
                  disabled={loading}
                  required
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="wl-form-group">
                <label className="wl-form-label" htmlFor="actHostel">Hostel Name</label>
                <div className="wl-input-wrapper">
                  <input
                    id="actHostel"
                    type="text"
                    className="wl-text-input"
                    placeholder="e.g. BH-8"
                    value={actHostel}
                    onChange={(e) => setActHostel(e.target.value.trim())}
                    disabled={loading}
                    required
                  />
                </div>
              </div>

              <div className="wl-form-group">
                <label className="wl-form-label" htmlFor="actRoom">Room Number</label>
                <div className="wl-input-wrapper">
                  <input
                    id="actRoom"
                    type="text"
                    className="wl-text-input"
                    placeholder="e.g. 215"
                    value={actRoom}
                    onChange={(e) => setActRoom(e.target.value.trim())}
                    disabled={loading}
                  />
                </div>
              </div>
            </div>

            <div className="wl-form-group">
              <label className="wl-form-label" htmlFor="newPass">New Password</label>
              <div className="wl-input-wrapper">
                <input
                  id="newPass"
                  type={showNewPassword ? 'text' : 'password'}
                  className="wl-text-input"
                  placeholder="••••••••"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={loading}
                  required
                />
                <button
                  type="button"
                  className="wl-eye-btn"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                >
                  👁️
                </button>
              </div>
            </div>

            <div className="wl-form-group">
              <label className="wl-form-label" htmlFor="confPass">Confirm Password</label>
              <div className="wl-input-wrapper">
                <input
                  id="confPass"
                  type={showConfirmPassword ? 'text' : 'password'}
                  className="wl-text-input"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={loading}
                  required
                />
                <button
                  type="button"
                  className="wl-eye-btn"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                >
                  👁️
                </button>
              </div>
            </div>

            <div className="wl-form-group">
              <label className="wl-form-label" htmlFor="tokenInput">
                Setup Token <span style={{ textTransform: 'none', color: '#9C9B94' }}>(Optional)</span>
              </label>
              <div className="wl-input-wrapper">
                <input
                  id="tokenInput"
                  type="text"
                  className="wl-text-input"
                  placeholder="Paste single-use token if provisioned"
                  value={actToken}
                  onChange={(e) => setActToken(e.target.value.trim())}
                  disabled={loading}
                />
              </div>
            </div>

            <div style={{ marginTop: 18 }}>
              <button
                type="submit"
                className="wl-popped-pill-btn"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <span className="wl-spinner"></span>
                    <span>Activating Account...</span>
                  </>
                ) : (
                  <span>Complete Activation →</span>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Guest Mess Menu Shortcut Card */}
        <div className="wl-guest-mess-card">
          <div>
            <h4 className="wl-mess-title">Hungry right now?</h4>
            <p className="wl-mess-sub">Check weekly mess schedule (No login required)</p>
          </div>
          <button
            type="button"
            className="wl-mess-btn"
            onClick={() => navigate('/mess-menu')}
          >
            Mess Menu →
          </button>
        </div>

        {/* Footer Support Links */}
        <div className="wl-footer-links">
          <a href="#" onClick={(e) => { e.preventDefault(); triggerToast('info', 'Contact campus caretaker for room assistance.'); }}>Need Help?</a>
          <span>•</span>
          <a href="#" onClick={(e) => { e.preventDefault(); triggerToast('info', 'ITER Security Gate 1 active 24/7.'); }}>Campus Security</a>
          <span>•</span>
          <a href="#" onClick={(e) => { e.preventDefault(); triggerToast('info', 'HostelCare v1.2.2 - Campus Living Sanctuary.'); }}>Terms</a>
        </div>

        {/* =========================================================================
            MODAL 1: RESET PIN (WHEN OLD PASSCODE IS KNOWN)
            ========================================================================= */}
        {authModal === 'change' && (
          <div className="wl-modal-backdrop" onClick={() => setAuthModal(null)}>
            <div className="wl-modal-card" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="wl-modal-close-btn"
                onClick={() => setAuthModal(null)}
                aria-label="Close"
              >
                ✕
              </button>

              <div className="wl-modal-header">
                <h3 className="wl-modal-title">Reset PIN</h3>
                <p className="wl-modal-sub">Update your current PIN with your existing credentials.</p>
              </div>

              <form onSubmit={handleChangePassword}>
                <div className="wl-form-group">
                  <label className="wl-form-label">Registration Number</label>
                  <div className="wl-input-wrapper">
                    <input
                      type="text"
                      className="wl-text-input"
                      placeholder="e.g. 24E114B14"
                      value={cpRegNum}
                      onChange={(e) => setCpRegNum(e.target.value.trim().toUpperCase())}
                      disabled={cpLoading}
                      required
                    />
                  </div>
                </div>

                <div className="wl-form-group">
                  <label className="wl-form-label">Old PIN</label>
                  <div className="wl-input-wrapper">
                    <input
                      type={cpShowOld ? 'text' : 'password'}
                      className="wl-text-input"
                      placeholder="Current PIN"
                      value={cpOldPassword}
                      onChange={(e) => setCpOldPassword(e.target.value)}
                      disabled={cpLoading}
                      required
                    />
                    <button
                      type="button"
                      className="wl-eye-btn"
                      onClick={() => setCpShowOld(!cpShowOld)}
                      aria-label="Toggle password"
                    >
                      {cpShowOld ? '👁️' : '👁️‍🗨️'}
                    </button>
                  </div>
                </div>

                <div className="wl-form-group">
                  <label className="wl-form-label">New PIN</label>
                  <div className="wl-input-wrapper">
                    <input
                      type={cpShowNew ? 'text' : 'password'}
                      className="wl-text-input"
                      placeholder="At least 6 characters"
                      value={cpNewPassword}
                      onChange={(e) => setCpNewPassword(e.target.value)}
                      disabled={cpLoading}
                      required
                    />
                    <button
                      type="button"
                      className="wl-eye-btn"
                      onClick={() => setCpShowNew(!cpShowNew)}
                      aria-label="Toggle password"
                    >
                      {cpShowNew ? '👁️' : '👁️‍🗨️'}
                    </button>
                  </div>
                </div>

                <div className="wl-form-group">
                  <label className="wl-form-label">Confirm New PIN</label>
                  <div className="wl-input-wrapper">
                    <input
                      type={cpShowConfirm ? 'text' : 'password'}
                      className="wl-text-input"
                      placeholder="Re-enter new PIN"
                      value={cpConfirmPassword}
                      onChange={(e) => setCpConfirmPassword(e.target.value)}
                      disabled={cpLoading}
                      required
                    />
                    <button
                      type="button"
                      className="wl-eye-btn"
                      onClick={() => setCpShowConfirm(!cpShowConfirm)}
                      aria-label="Toggle password"
                    >
                      {cpShowConfirm ? '👁️' : '👁️‍🗨️'}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="wl-modal-submit-btn"
                  disabled={cpLoading}
                >
                  {cpLoading ? 'Updating PIN...' : 'Save New PIN →'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 2: FORGOT PIN (BREVO OTP / EMAIL LINK / CAMPUS VERIFY)
            ========================================================================= */}
        {authModal === 'forgot' && (
          <div className="wl-modal-backdrop" onClick={() => setAuthModal(null)}>
            <div className="wl-modal-card" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="wl-modal-close-btn"
                onClick={() => setAuthModal(null)}
                aria-label="Close"
              >
                ✕
              </button>

              <div className="wl-modal-header">
                <h3 className="wl-modal-title">Recover Account</h3>
                <p className="wl-modal-sub">
                  {fpStep === 'init' && 'Choose your preferred method to reset your PIN.'}
                  {fpStep === 'campusVerify' && 'Verify your campus hostel & room to securely link your email.'}
                  {fpStep === 'linkSent' && '1-Click reset link has been dispatched to your email.'}
                  {fpStep === 'verifyAndReset' && (fpToken ? 'Set your new PIN below.' : 'Enter your 6-digit OTP code and choose a new PIN.')}
                </p>
              </div>

              {/* STEP 1: REGISTRATION NUMBER & METHOD SELECTION */}
              {fpStep === 'init' && (
                <form onSubmit={handleForgotSubmit}>
                  <div className="wl-form-group">
                    <label className="wl-form-label">Registration Number</label>
                    <div className="wl-input-wrapper">
                      <input
                        type="text"
                        className="wl-text-input"
                        placeholder="e.g. 24E114B14"
                        value={fpRegNum}
                        onChange={(e) => setFpRegNum(e.target.value.trim().toUpperCase())}
                        disabled={fpLoading}
                        required
                        autoFocus
                      />
                    </div>
                  </div>

                  {/* USER SELECTS EITHER OTP OR EMAIL LINK */}
                  <div style={{ marginTop: 12 }}>
                    <label className="wl-form-label">Select How You Want to Reset:</label>
                    <div className="wl-choice-grid">
                      <div
                        className={`wl-choice-card ${fpMethod === 'otp' ? 'active' : ''}`}
                        onClick={() => setFpMethod('otp')}
                      >
                        <div className="wl-choice-icon">🔢</div>
                        <div className="wl-choice-content">
                          <div className="wl-choice-title">6-Digit In-App OTP</div>
                          <div className="wl-choice-desc">Receive a 6-digit code on email to type in this app</div>
                        </div>
                        <div className="wl-choice-radio" />
                      </div>

                      <div
                        className={`wl-choice-card ${fpMethod === 'link' ? 'active' : ''}`}
                        onClick={() => setFpMethod('link')}
                      >
                        <div className="wl-choice-icon">🔗</div>
                        <div className="wl-choice-content">
                          <div className="wl-choice-title">1-Click Direct Email Link</div>
                          <div className="wl-choice-desc">Receive a direct link in email (1 tap to reset, no OTP entry)</div>
                        </div>
                        <div className="wl-choice-radio" />
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="wl-modal-submit-btn"
                    disabled={fpLoading}
                  >
                    {fpLoading ? 'Sending...' : fpMethod === 'link' ? 'Send 1-Click Link →' : 'Send 6-Digit OTP →'}
                  </button>
                </form>
              )}

              {/* STEP 1.5: 1-CLICK EMAIL LINK DISPATCHED CONFIRMATION SCREEN */}
              {fpStep === 'linkSent' && (
                <div style={{ textAlign: 'center', padding: '10px 0 6px 0' }}>
                  <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>📨</div>
                  <h4 style={{ margin: '0 0 6px 0', fontSize: '1.15rem', color: 'var(--text-primary)' }}>1-Click Reset Link Sent!</h4>
                  <p style={{ margin: '0 0 16px 0', fontSize: '0.84rem', color: '#8E8A83', lineHeight: 1.5 }}>
                    We sent a secure password reset link to <strong>{fpMaskedEmail || 'your email'}</strong>.
                  </p>

                  <div className="wl-modal-info-banner" style={{ textAlign: 'left', marginBottom: 18 }}>
                    💡 <strong>Next Step:</strong> Open your email app and click <strong>"Set New Passcode Now"</strong>. It will open HostelCare directly so you can create your new passcode instantly without typing any OTP.
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, fontSize: 11.5, color: '#8E8A83' }}>
                    <span>Resend attempts:</span>
                    <span style={{ fontWeight: 700, color: fpResendCount >= fpMaxResends ? '#EF4444' : '#C07660' }}>
                      {fpResendCount} / {fpMaxResends} <span style={{ fontWeight: 500, fontSize: 10.5, color: '#8E8A83' }}>({Math.max(0, fpMaxResends - fpResendCount)} remaining)</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    className="wl-resend-btn"
                    style={{ width: '100%', marginBottom: 14 }}
                    disabled={fpCountdown > 0 || fpResendCount >= fpMaxResends || fpLoading}
                    onClick={() => handleResend('link')}
                  >
                    {fpCountdown > 0 ? `⏳ Resend Link in ${formatTimer(fpCountdown)}` : '🔗 Resend Reset Link'}
                  </button>

                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', color: '#8E8A83', fontSize: 12, cursor: 'pointer' }}
                    onClick={() => setFpStep('init')}
                  >
                    ← Choose Different Option
                  </button>
                </div>
              )}

              {/* STEP 2: CAMPUS VERIFICATION (FOR USERS WITHOUT LINKED EMAIL) */}
              {fpStep === 'campusVerify' && (
                <form onSubmit={handleCampusVerifySubmit}>
                  <div className="wl-modal-info-banner warning">
                    ⚠️ <strong>Email Not Linked Yet</strong><br />
                    To protect your account, verify your current hostel room records. We'll link your email permanently.
                  </div>

                  <div className="wl-form-group">
                    <label className="wl-form-label">Hostel Name</label>
                    <div className="wl-input-wrapper">
                      <input
                        type="text"
                        className="wl-text-input"
                        placeholder="e.g. BH-8 or GH-2"
                        value={fpHostel}
                        onChange={(e) => setFpHostel(e.target.value.toUpperCase())}
                        disabled={fpLoading}
                        required
                      />
                    </div>
                  </div>

                  <div className="wl-form-group">
                    <label className="wl-form-label">Room Number</label>
                    <div className="wl-input-wrapper">
                      <input
                        type="text"
                        className="wl-text-input"
                        placeholder="e.g. 302"
                        value={fpRoom}
                        onChange={(e) => setFpRoom(e.target.value.trim())}
                        disabled={fpLoading}
                        required
                      />
                    </div>
                  </div>

                  <div className="wl-form-group">
                    <label className="wl-form-label">Your Email ID</label>
                    <div className="wl-input-wrapper">
                      <input
                        type="email"
                        className="wl-text-input"
                        placeholder="yourname@gmail.com"
                        value={fpEmail}
                        onChange={(e) => setFpEmail(e.target.value.trim())}
                        disabled={fpLoading}
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="wl-modal-submit-btn"
                    disabled={fpLoading}
                  >
                    {fpLoading ? 'Verifying Records...' : fpMethod === 'link' ? 'Verify & Send 1-Click Link →' : 'Verify & Send 6-Digit OTP →'}
                  </button>

                  <div style={{ textAlign: 'center', marginTop: 12 }}>
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', color: '#8E8A83', fontSize: 12, cursor: 'pointer' }}
                      onClick={() => setFpStep('init')}
                    >
                      ← Back
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 3: OTP / 1-CLICK VERIFICATION & NEW PASSWORD */}
              {fpStep === 'verifyAndReset' && (
                <form onSubmit={handleFinalResetSubmit}>
                  {fpToken ? (
                    <div className="wl-modal-info-banner">
                      ✅ <strong>1-Click Email Link Verified!</strong><br />
                      Set your new PIN below to complete password recovery.
                    </div>
                  ) : (
                    <>
                      <div className="wl-modal-info-banner">
                        ✉️ 6-digit OTP code sent to <strong>{fpMaskedEmail || 'your email'}</strong>. Valid for 5 minutes only.
                      </div>

                      <div className="wl-form-group">
                        <label className="wl-form-label" style={{ textAlign: 'center', display: 'block', marginBottom: 6 }}>
                          Enter 6-Digit Code
                        </label>
                        <div className="wl-otp-box-wrap" onClick={() => fpOtpInputRef.current?.focus()}>
                          <input
                            ref={fpOtpInputRef}
                            type="tel"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            autoComplete="one-time-code"
                            maxLength={6}
                            className="wl-otp-hidden-native-input"
                            value={fpOtp}
                            onChange={(e) => setFpOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            onFocus={() => setFpOtpFocused(true)}
                            onBlur={() => setFpOtpFocused(false)}
                            disabled={fpLoading}
                            aria-label="6-Digit OTP Code"
                            autoFocus
                            required
                          />

                          <div className={`wl-otp-cells-row ${fpOtpStatus === 'invalid' ? 'shake-row' : ''}`}>
                            {[0, 1, 2, 3, 4, 5].map((index) => {
                              const digit = fpOtp[index];
                              const isFilled = digit !== undefined && digit !== '';
                              const isCurrent = fpOtp.length === index && fpOtpFocused;
                              const isAllFilled = fpOtp.length === 6;

                              let cellStatus = '';
                              if (fpOtpStatus === 'valid') cellStatus = 'valid';
                              else if (fpOtpStatus === 'invalid') cellStatus = 'invalid';
                              else if (fpOtpStatus === 'checking') cellStatus = 'checking';

                              return (
                                <div
                                  key={index}
                                  className={`wl-otp-cell ${isFilled ? 'filled' : ''} ${isCurrent ? 'active' : ''} ${isAllFilled ? 'all-filled' : ''} ${cellStatus}`}
                                  style={{ '--cell-index': index }}
                                >
                                  {isFilled ? (
                                    <span key={`${index}-${digit}`} className="wl-otp-digit-anim">
                                      {digit}
                                    </span>
                                  ) : isCurrent ? (
                                    <span className="wl-otp-blinking-caret" />
                                  ) : (
                                    <span className="wl-otp-placeholder-dot">•</span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Real-time verification status banner */}
                        {fpOtpStatus === 'checking' && (
                          <div className="wl-otp-status-feedback checking">
                            <span className="wl-otp-spinner" />
                            <span>Verifying 6-digit code...</span>
                          </div>
                        )}
                        {fpOtpStatus === 'valid' && (
                          <div className="wl-otp-status-feedback valid">
                            <span>✓</span>
                            <span>Code verified! Please enter your new PIN below.</span>
                          </div>
                        )}
                        {fpOtpStatus === 'invalid' && (
                          <div className="wl-otp-status-feedback invalid">
                            <span>✕</span>
                            <span>{fpOtpError || 'Invalid OTP code. Please check and try again.'}</span>
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  <div className="wl-form-group">
                    <label className="wl-form-label">New PIN</label>
                    <div className="wl-input-wrapper">
                      <input
                        ref={fpNewPasswordInputRef}
                        type={fpShowNew ? 'text' : 'password'}
                        className="wl-text-input"
                        placeholder="At least 6 characters"
                        value={fpNewPassword}
                        onChange={(e) => setFpNewPassword(e.target.value)}
                        disabled={fpLoading}
                        required
                      />
                      <button
                        type="button"
                        className="wl-eye-btn"
                        onClick={() => setFpShowNew(!fpShowNew)}
                        aria-label="Toggle password"
                      >
                        {fpShowNew ? '👁️' : '👁️‍🗨️'}
                      </button>
                    </div>
                  </div>

                  <div className="wl-form-group">
                    <label className="wl-form-label">Confirm New PIN</label>
                    <div className="wl-input-wrapper">
                      <input
                        type={fpShowConfirm ? 'text' : 'password'}
                        className="wl-text-input"
                        placeholder="Re-enter new PIN"
                        value={fpConfirmPassword}
                        onChange={(e) => setFpConfirmPassword(e.target.value)}
                        disabled={fpLoading}
                        required
                      />
                      <button
                        type="button"
                        className="wl-eye-btn"
                        onClick={() => setFpShowConfirm(!fpShowConfirm)}
                        aria-label="Toggle password"
                      >
                        {fpShowConfirm ? '👁️' : '👁️‍🗨️'}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="wl-modal-submit-btn"
                    disabled={fpLoading}
                  >
                    {fpLoading ? 'Resetting PIN...' : 'Reset PIN & Sign In →'}
                  </button>

                  {!fpToken && (
                    <div style={{ marginTop: 18, borderTop: '1px solid rgba(192, 118, 96, 0.15)', paddingTop: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, fontSize: 11.5, color: '#8E8A83' }}>
                        <span>Resend attempts:</span>
                        <span style={{ fontWeight: 700, color: fpResendCount >= fpMaxResends ? '#EF4444' : '#C07660' }}>
                          {fpResendCount} / {fpMaxResends} <span style={{ fontWeight: 500, fontSize: 10.5, color: '#8E8A83' }}>({Math.max(0, fpMaxResends - fpResendCount)} remaining)</span>
                        </span>
                      </div>

                      <button
                        type="button"
                        className="wl-resend-btn"
                        style={{ width: '100%', marginBottom: 12 }}
                        disabled={fpCountdown > 0 || fpResendCount >= fpMaxResends || fpLoading}
                        onClick={() => handleResend('otp')}
                      >
                        {fpCountdown > 0 ? `⏳ Resend OTP in ${formatTimer(fpCountdown)}` : '✉️ Resend OTP Code'}
                      </button>

                      <div style={{ textAlign: 'center', marginTop: 12 }}>
                        <button
                          type="button"
                          style={{ background: 'none', border: 'none', color: '#8E8A83', fontSize: 12, cursor: 'pointer' }}
                          onClick={() => setFpStep('init')}
                        >
                          ← Change Registration Number
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              )}
            </div>
          </div>
        )}

        {/* =========================================================================
            POPUP 1: BREVO DAILY 300 QUOTA EXCEEDED MODAL
            ========================================================================= */}
        {fpQuotaExceededModal && (
          <div className="wl-modal-backdrop" onClick={() => setFpQuotaExceededModal(false)}>
            <div className="wl-modal-card wl-alert-popup-card" onClick={(e) => e.stopPropagation()}>
              <div className="wl-alert-popup-icon">📢</div>
              <h3 className="wl-modal-title" style={{ color: '#C07660', marginBottom: 8 }}>
                Daily Email Limit Reached
              </h3>
              <p className="wl-modal-sub" style={{ fontSize: '0.88rem', lineHeight: 1.55, marginBottom: 18 }}>
                The automated email dispatch service has reached its daily limit of 300 emails today.
                <br /><br />
                <strong>Please visit the Hostel Administration Office / Warden</strong> for immediate in-person passcode reset.
              </p>
              <button
                type="button"
                className="wl-modal-submit-btn"
                onClick={() => setFpQuotaExceededModal(false)}
              >
                Go to Office / Understood
              </button>
            </div>
          </div>
        )}

        {/* =========================================================================
            POPUP 2: RESEND LIMIT EXCEEDED (MAX 2 ATTEMPTS) MODAL
            ========================================================================= */}
        {fpResendExceededModal && (
          <div className="wl-modal-backdrop" onClick={() => setFpResendExceededModal(false)}>
            <div className="wl-modal-card wl-alert-popup-card" onClick={(e) => e.stopPropagation()}>
              <div className="wl-alert-popup-icon">🛑</div>
              <h3 className="wl-modal-title" style={{ color: '#EF4444', marginBottom: 8 }}>
                Resend Limit Exceeded
              </h3>
              <p className="wl-modal-sub" style={{ fontSize: '0.88rem', lineHeight: 1.55, marginBottom: 18 }}>
                You have reached the maximum allowed limit of <strong>2 resend requests</strong>.
                <br /><br />
                For your account security, automated recovery is temporarily locked for your registration number.
                <br /><br />
                <strong>Please visit the Hostel Administration Office</strong> or contact your Hostel Warden to reset your passcode or exempt your limit.
              </p>
              <button
                type="button"
                className="wl-modal-submit-btn"
                style={{ background: 'linear-gradient(135deg, #EF4444 0%, #B91C1C 100%)' }}
                onClick={() => setFpResendExceededModal(false)}
              >
                Go to Administration Office
              </button>
            </div>
          </div>
        )}

        {/* Design 4: Split Creator (LinkedIn) & Antigravity AI Banner */}
        <SplitCreatorBanner />

      </div>
    </div>
  );
}
