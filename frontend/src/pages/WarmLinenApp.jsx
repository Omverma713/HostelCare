import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams, useNavigate } from 'react-router-dom';
import './WarmLinenApp.css';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';
import { DEFAULT_MESS_SCHEDULE, DAYS_ORDER, getKolkataTime, getMealStatusForDay } from '../constants/messMenuData';
import { prioritizeMealDishes } from '../services/messNotificationService';
import { triggerToast } from '../components/Toast';
import { appUpdateService } from '../services/appUpdateService';
import { normalizeStatus, sortByDateDesc, isEmptyDataError } from '../utils/status';
import AcademicsHub from '../components/AcademicsHub';
import WhatsAppBackButton from '../components/WhatsAppBackButton';

const DEPT_ICONS = {
  Electrical: '⚡',
  Plumbing: '🚰',
  Carpentry: '🔨',
  Civil: '🧱',
  Mess: '🍲',
  Other: '🔧',
};

const OTA_VERSION_CHANGELOG = {
  '1.2.2.145': [
    'In-App Word (.docx) & Image Document Viewer directly inside DevChat',
    'Full MIME-type mapping for .docx, .xlsx, .pptx, .csv, .zip, .apk & all formats for direct mobile open/download',
  ],
  '1.2.2.144': [
    'Native FileBridgePlugin APK release: direct save to Downloads/HostelCare & native Open With chooser (zero Chrome redirect)',
    'Fullscreen portal PDF & code viewer with smooth pinch/zoom',
  ],
  '1.2.2.143': [
    'Fixed fullscreen PDF/Code modal rendering above all chat headers & bubbles',
    'Direct Android Downloads export for all formats (.pdf, .pkt, .apk, .docx) via OTA',
  ],
  '1.2.2.142': [
    'In-App PDF Canvas Reader (pdfjs) for direct mobile & web PDF viewing with zoom',
    'Instant offline PDF opening from chat without needing external viewer or new APK',
  ],
  '1.2.2.141': [
    'In-App Code/Text/PDF viewer modal & Android FileBridge native save/open support',
    'Direct save to Downloads/HostelCare & FileProvider open for .pdf, .pkt, .apk, .docx',
  ],
  '1.2.2.140': [
    'Real video frame thumbnails on chat bubbles (replaces Android grey poster)',
    'Slim WhatsApp-style document & attachment bubbles across all file formats',
  ],
  '1.2.2.139': [
    'Universal AAC video audio compatibility (-c:v copy -c:a aac) for full mobile sound',
    'Streaming faststart video playback across Android & Web receivers',
  ],
  '1.2.2.138': [
    'Auto-repair cached video Blob MIME types & Android native share/player open',
    'Smooth video playback with full sound via native player fallback',
  ],
  '1.2.2.137': [
    'Fixed video audio playback MIME inference & explicit unmute on receiver',
    'Added quick Save/External Player button on received video bubbles',
  ],
  '1.2.2.136': [
    'WhatsApp-style frameless edge-to-edge video bubble with center play button',
    'Overlaid HD duration badge & timestamp/ticks directly on video corner',
  ],
  '1.2.2.135': [
    'Universal Any-File E2EE Attachments up to 2 GB (.pkt, .apk, .docx, .mp4, etc.)',
    'WhatsApp-style circular download progress ring with live MB/s speed & device caching',
  ],
  '1.2.2.134': [
    'Test OTA v1.2.2.134 for Celestial Perimeter Comet pill verification',
    'Smooth twinkling starfield & perimeter comet progress ring',
  ],
  '1.2.2.133': [
    'Test OTA v1.2.2.133 to preview Celestial Perimeter Comet pill live',
    'Smooth twinkling starfield & perimeter comet progress ring',
  ],
  '1.2.2.132': [
    'Verification OTA build for Celestial Perimeter Comet floating pill',
    'Smooth progress perimeter glow & starfield polish',
  ],
  '1.2.2.131': [
    'Celestial Perimeter Comet floating update pill with twinkling starfield',
    'Smooth canvas perimeter progress glow & scoped zero-conflict styling',
  ],
  '1.2.2.130': [
    'Low-latency WebRTC video calls (540p @ 24fps, 850kbps adaptive bitrate)',
    'Hardware H.264/VP8 codec priority & faster ICE STUN setup',
  ],
  '1.2.2.129': [
    'Exact WhatsApp-style SVG message read/delivery ticks in DevChat',
    'Crisp single/double grey & blue tick alignment across themes',
  ],
  '1.2.2.128': [
    'Authenticated ITER notice sync & API security hardening',
    'Improved session token validation across academics & chat',
  ],
  '1.2.2.127': [
    'Centered Concept 6 In-App Updater modal card',
    'Clean non-overlapping header & mini-ring pill',
  ],
  '1.2.2.126': [
    'Fixed update header overlap & optimized mobile spacing',
    'Concept 6 Arc Speedometer Gauge + mini-ring pill',
  ],
  '1.2.2.125': [
    'Concept 6 Arc Speedometer Gauge In-App Updater',
    'Live MB/s speed, ETA & glowing milestone badges',
  ],
  '1.2.2.124': [
    'Tactile Liquid Wave bottom-sheet In-App Updater UI',
    'Minimize-to-background pill & 3-step SHA-256 tracker',
  ],
  '1.2.2.123': [
    'Compact version-specific changelog in update card',
    'Cleaner popup without idle progress clutter',
  ],
  '1.2.2.122': [
    'Fixed update card clipping & overlap via portal overlay',
    'Smooth centered backdrop & tap-outside dismiss',
  ],
  '1.2.2.121': [
    'Live Activity 4-bar equalizer & liquid wave animation',
    'Interactive update tracker with SHA-256 check',
  ],
  '1.2.2.120': [
    'Apple Live Activity equalizer bars on OTA pill',
    'Sloshing curved liquid wave progress fill',
  ],
  '1.2.2.119': [
    'Fixed Home meal timing pill overflow on mobile',
    'Interactive side-dish plate builder & Full Menu jump',
  ],
  '1.2.2.118': [
    'Dynamic Island update card & rocket flight tracker',
    'Just-Updated sparkle badge after live OTA reload',
  ],
  '1.2.2.115': [
    'Interactive Mess Spotlight & Special Option picker',
    'Fixed mobile Meal card header spacing & icons',
  ],
  '1.2.2.114': [
    'WhatsApp lockscreen call UI & persistent Hang Up bar',
    '720p HD video boost & reliable camera switch',
  ],
};
export default function WarmLinenApp({ embedded = false, initialTab }) {
  const { user, login, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showBatteryGuide, setShowBatteryGuide] = useState(false);
  const [loginRegNum, setLoginRegNum] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(() => appUpdateService.getState().updateAvailable);
  const [latestVersion, setLatestVersion] = useState(() => appUpdateService.getState().latestVersion);
  const [currentVersion, setCurrentVersion] = useState(() => appUpdateService.getDisplayVersion());
  const [otaStatus, setOtaStatus] = useState(() => appUpdateService.getState().otaStatus || 'idle');
  const [otaProgress, setOtaProgress] = useState(() => appUpdateService.getState().otaProgress || 0);
  const [otaVersion, setOtaVersion] = useState(() => appUpdateService.getState().otaVersion || '');
  const [otaReleaseNotes, setOtaReleaseNotes] = useState(() => appUpdateService.getState().releaseNotes || '');
  const [requiresNativeApk, setRequiresNativeApk] = useState(() => Boolean(appUpdateService.getState().requiresNativeApk));
  const [showVersionIsland, setShowVersionIsland] = useState(false);
  const [justUpdatedVersion, setJustUpdatedVersion] = useState('');
  const versionIslandRef = React.useRef(null);

  useEffect(() => {
    try {
      const prevSeen = localStorage.getItem('hostelcare_last_seen_version');
      if (prevSeen && prevSeen !== currentVersion) {
        setJustUpdatedVersion(currentVersion);
        const timer = setTimeout(() => setJustUpdatedVersion(''), 12000);
        localStorage.setItem('hostelcare_last_seen_version', currentVersion);
        return () => clearTimeout(timer);
      }
      localStorage.setItem('hostelcare_last_seen_version', currentVersion);
    } catch {
      // Ignore storage errors
    }
  }, [currentVersion]);

  useEffect(() => {
    if (!showVersionIsland) return;
    const handleOutside = (e) => {
      if (versionIslandRef.current && !versionIslandRef.current.contains(e.target)) {
        setShowVersionIsland(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [showVersionIsland]);

  useEffect(() => {
    const unsub = appUpdateService.addListener((state) => {
      setUpdateAvailable(Boolean(state.updateAvailable));
      if (state.latestVersion) setLatestVersion(state.latestVersion);
      setCurrentVersion(appUpdateService.getDisplayVersion());
      setOtaStatus(state.otaStatus || 'idle');
      setOtaProgress(typeof state.otaProgress === 'number' ? state.otaProgress : 0);
      setOtaVersion(state.otaVersion || '');
      setOtaReleaseNotes(state.releaseNotes || '');
      setRequiresNativeApk(Boolean(state.requiresNativeApk));
    });
    return unsub;
  }, []);

  const handleCheckUpdate = async () => {
    if (otaStatus === 'downloading') {
      triggerToast('info', `Downloading live update (${Math.max(5, otaProgress)}%)...`);
      return;
    }
    if (otaStatus === 'ready' || otaStatus === 'applied') {
      triggerToast('info', 'Applying downloaded update...');
      try {
        await appUpdateService.downloadAndApplyOta({ reloadImmediately: true });
      } catch {
        window.location.reload();
      }
      return;
    }
    setCheckingUpdate(true);
    triggerToast('info', 'Checking for latest HostelCare updates...');
    try {
      const res = await appUpdateService.checkForUpdates({ manual: false });
      if (res && res.updateAvailable) {
        if (res.otaAvailable && !res.requiresNativeApk) {
          triggerToast('info', `Applying live update v${res.latestVersion}...`);
          await appUpdateService.downloadAndApplyOta({ reloadImmediately: true });
        } else {
          triggerToast('success', `New update v${res.latestVersion} found! Tap to install.`);
        }
      } else {
        triggerToast('success', `You are on the latest version of HostelCare (v${appUpdateService.getDisplayVersion()} 🚀)!`);
      }
    } catch (e) {
      triggerToast('error', e.message || 'Update check failed.');
    } finally {
      setTimeout(() => setCheckingUpdate(false), 800);
    }
  };

  const displayName = user?.name || (isAuthenticated ? 'Resident' : 'Student Resident');
  const displayHostel = user?.hostel || user?.hostelBlock || '';
  const displayRoom = user?.roomNumber 
    ? `Room ${user.roomNumber}${displayHostel ? ` (${displayHostel})` : ''}` 
    : (displayHostel ? `${displayHostel} Resident` : 'Hostel Resident');
  const displayReg = user?.registrationNumber || '';

  const [roomInfo, setRoomInfo] = useState({
    roommates: [],
    warden: null,
    caretaker: null,
    loading: false,
  });

  useEffect(() => {
    let isMounted = true;
    if (isAuthenticated) {
      api.getMyRoom()
        .then((res) => {
          if (isMounted && res && res.success) {
            setRoomInfo({
              roommates: res.roommates || [],
              warden: res.warden || null,
              caretaker: res.caretaker || null,
              loading: false,
            });
          }
        })
        .catch(() => {});
    }
    return () => { isMounted = false; };
  }, [isAuthenticated]);

  const [currentUserRole, setCurrentUserRole] = useState(user?.role === 'superadmin' ? 'admin' : 'student');
  const [adminSubTab, setAdminSubTab] = useState('overview');
  const [broadcastTitle, setBroadcastTitle] = useState('Important Campus Notice');
  const [broadcastBody, setBroadcastBody] = useState(`Water supply maintenance scheduled in ${user?.hostel || 'Hostel'} from 2:00 PM to 4:00 PM.`);
  const [broadcastTarget, setBroadcastTarget] = useState('all');
  const [sessionsData, setSessionsData] = useState([
    { id: 'sess_1', user: 'SA-2026-001', name: 'Master Super Admin', role: 'superadmin', device: 'Edge on Windows', ip: '172.18.0.1', status: 'active', time: 'Just now' },
    { id: 'sess_2', user: '24E101A63', name: 'Bhavya Arnav', role: 'student', device: 'Android App (FCM)', ip: '172.18.0.1', status: 'active', time: '12m ago' },
    { id: 'sess_3', user: '24E122A11', name: 'Om Verma', role: 'student', device: 'Android App (FCM)', ip: '172.18.0.1', status: 'active', time: '35m ago' },
    { id: 'sess_4', user: '24E114B14', name: 'Rakesh Sharma', role: 'student', device: 'Chrome on macOS', ip: '172.18.0.1', status: 'active', time: '1h ago' },
  ]);
  const [searchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const defaultTab = initialTab || urlTab || (window.location.pathname.startsWith('/superadmin') ? 'admin' : 'home');
  const [activeTab, setActiveTab] = useState(defaultTab);

  const handleTabSwitch = (nextTab) => {
    setActiveTab(nextTab);
    if (embedded) {
      if (nextTab === 'home') {
        navigate('/student', { replace: false });
      } else {
        navigate(`/student?tab=${nextTab}`, { replace: false });
      }
    }
  };
  const [selectedDay, setSelectedDay] = useState(() => {
    const d = new Date().getDay();
    const item = DAYS_ORDER[d === 0 ? 6 : d - 1];
    return (item && typeof item === 'object' ? item.key : item) || 'monday';
  });
  const [messViewFilter, setMessViewFilter] = useState('all'); // 'all' | 'upcoming'
  const [pickedMealOptions, setPickedMealOptions] = useState(() => {
    try {
      const saved = localStorage.getItem('hostelcare_mess_picks');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [spotlightPlatePicks, setSpotlightPlatePicks] = useState({});

  const toggleMealOptionPick = (dayKey, slotKey, optionName) => {
    const pickKey = `${dayKey}:${slotKey}`;
    setPickedMealOptions((prev) => {
      const next = {
        ...prev,
        [pickKey]: prev[pickKey] === optionName ? '' : optionName,
      };
      try {
        localStorage.setItem('hostelcare_mess_picks', JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const toggleSpotlightPlateItem = (dishName) => {
    setSpotlightPlatePicks((prev) => ({
      ...prev,
      [dishName]: !prev[dishName],
    }));
  };

  const getMessOptionIcon = (opt) => {
    const lowerName = (opt?.name || '').toLowerCase();
    if (lowerName.includes('banana')) return '🍌';
    if (lowerName.includes('apple')) return '🍎';
    if (lowerName.includes('egg')) return '🥚';
    if (lowerName.includes('fish')) return '🐟';
    if (opt?.type === 'nonveg' || lowerName.includes('chicken') || lowerName.includes('mutton')) return '🍗';
    if (opt?.type === 'egg') return '🥚';
    if (lowerName.includes('paneer')) return '🧀';
    if (lowerName.includes('milk') || lowerName.includes('curd') || lowerName.includes('lassi')) return '🥛';
    if (lowerName.includes('sweet') || lowerName.includes('gulab') || lowerName.includes('kheer')) return '🍮';
    return '🥗';
  };

  useEffect(() => {
    if (urlTab) {
      setActiveTab(urlTab);
      if (searchParams.get('action') === 'qr') setShowQrModal(true);
      if (searchParams.get('action') === 'new-complaint') setShowComplaintModal(true);
    } else if (initialTab) {
      setActiveTab(initialTab);
    } else if (window.location.pathname.startsWith('/superadmin')) {
      setActiveTab('admin');
    } else if (window.location.pathname.startsWith('/student')) {
      setActiveTab('home');
    }
  }, [urlTab, initialTab, searchParams]);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showComplaintModal, setShowComplaintModal] = useState(false);
  const [complaintSubmitted, setComplaintSubmitted] = useState(false);
  const [parcelPickedUp, setParcelPickedUp] = useState(() => {
    return localStorage.getItem('hc_parcel_picked_up') === 'true';
  });
  const [mealRating, setMealRating] = useState(() => {
    return localStorage.getItem('hc_meal_rating_today') || null;
  });
  const [laundryBooked, setLaundryBooked] = useState(false);
  const [rating, setRating] = useState(5);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [broadcastSent, setBroadcastSent] = useState(false);

  // Live Maintenance & Complaints State (Default sample complaints from recent activity)
  const [realComplaints, setRealComplaints] = useState([]);
  const [complaintsLoading, setComplaintsLoading] = useState(false);
  const [newComplaintDept, setNewComplaintDept] = useState('Electrical');
  const [newComplaintDesc, setNewComplaintDesc] = useState('');
  const [isSubmittingComplaint, setIsSubmittingComplaint] = useState(false);

  // Chat state
  const [messages, setMessages] = useState([
    {
      id: 1,
      sender: 'superadmin',
      senderName: 'Hostel Helpdesk',
      text: `Hello ${user?.name || 'Resident'}! Welcome to ${user?.hostel || 'Hostel'} official support line. How can we assist you today?`,
      time: 'Just now',
      read: true,
    },
  ]);
  const [inputMsg, setInputMsg] = useState('');
  const [testingPhonePush, setTestingPhonePush] = useState(false);

  const handleTestMyPhonePush = async () => {
    try {
      setTestingPhonePush(true);
      const dayToTest = selectedDay || 'sunday';
      const dayLabel = dayToTest.charAt(0).toUpperCase() + dayToTest.slice(1);
      const res = await api.testMyDevice({ slotKey: 'snacks', targetDay: dayToTest });
      if (res && res.success) {
        triggerToast('success', `📱 [${dayLabel} Snacks] test push dispatched to this mobile!`);
      } else {
        triggerToast('error', res?.message || 'Failed to dispatch test notification.');
      }
    } catch (err) {
      triggerToast('error', err?.message || 'Push test failed. Check internet.');
    } finally {
      setTestingPhonePush(false);
    }
  };

  const handleTestFullDayPush = async () => {
    try {
      setTestingPhonePush(true);
      const dayToTest = selectedDay || 'sunday';
      const dayLabel = dayToTest.charAt(0).toUpperCase() + dayToTest.slice(1);
      const res = await api.testMyDevice({ slotKey: 'all', targetDay: dayToTest });
      if (res && res.success) {
        triggerToast('success', `🌟 All 4 meals for ${dayLabel} (Breakfast, Lunch, Snacks, Dinner) dispatched to your phone!`);
      } else {
        triggerToast('error', res?.message || 'Failed to dispatch full day simulation.');
      }
    } catch (err) {
      triggerToast('error', err?.message || 'Full day simulation failed. Check internet.');
    } finally {
      setTestingPhonePush(false);
    }
  };

  
  const fetchComplaints = async () => {
    if (!isAuthenticated) return;
    setComplaintsLoading(true);
    try {
      const res = await api.getStudentComplaints();
      if (res && res.success && Array.isArray(res.complaints)) {
        setRealComplaints(sortByDateDesc(res.complaints));
      } else if (Array.isArray(res)) {
        setRealComplaints(sortByDateDesc(res));
      } else {
        setRealComplaints([]);
      }
    } catch (err) {
      if (isEmptyDataError(err)) {
        setRealComplaints([]);
      } else {
        console.warn('Error loading student complaints:', err);
      }
    } finally {
      setComplaintsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchComplaints();
    }
  }, [isAuthenticated, activeTab]);

  const handleCreateComplaint = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setShowLoginModal(true);
      triggerToast('info', 'Please sign in to lodge a maintenance request.');
      return;
    }
    if (!newComplaintDesc.trim() || newComplaintDesc.trim().length < 4) {
      triggerToast('error', 'Please provide a clear description (at least 4 characters).');
      return;
    }

    setIsSubmittingComplaint(true);
    try {
      const res = await api.createComplaint(newComplaintDept, newComplaintDesc.trim());
      if (res && res.success) {
        triggerToast('success', 'Maintenance request lodged successfully! Caretaker notified.');
        setComplaintSubmitted(true);
        setNewComplaintDesc('');
        await fetchComplaints();
      } else {
        triggerToast('error', res?.message || 'Failed to lodge complaint.');
      }
    } catch (err) {
      triggerToast('error', err?.data?.message || err?.message || 'Failed to lodge complaint.');
    } finally {
      setIsSubmittingComplaint(false);
    }
  };

  const activeComplaints = realComplaints.filter(c => normalizeStatus(c.status) !== 'resolved');
  const activeComplaintsCount = activeComplaints.length;
  const latestActiveComplaint = activeComplaints[0] || realComplaints[0];

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (!loginRegNum || !loginPassword) {
      triggerToast('error', 'Please enter registration number and password');
      return;
    }
    setLoginLoading(true);
    try {
      const u = await login(loginRegNum, loginPassword);
      triggerToast('success', `Welcome back, ${u.name || u.registrationNumber}!`);
      setShowLoginModal(false);
      setLoginPassword('');
    } catch (err) {
      triggerToast('error', err.data?.message || err.message || 'Login failed.');
    } finally {
      setLoginLoading(false);
    }
  };

const handleSendMessage = (e) => {
    e.preventDefault();
    if (!inputMsg.trim()) return;

    const newMsg = {
      id: Date.now(),
      sender: 'student',
      senderName: displayName,
      text: inputMsg,
      time: 'Just now',
      read: false,
    };

    setMessages((prev) => [...prev, newMsg]);
    setInputMsg('');

    // Simulate auto caretaker acknowledgment
    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: 'caretaker',
          senderName: 'Caretaker Ramesh',
          text: 'Acknowledged Om! Reaching your room shortly with tools.',
          time: 'Just now',
          read: true,
        },
      ]);
    }, 1800);
  };

  return (
    <div className={embedded ? "warm-linen-embedded" : "app-shell"} style={embedded ? { width: '100%', margin: 0, background: 'transparent' } : {}}>
      {/* 1. TOP NAVBAR */}
      {!embedded && (
        <header className="top-navbar">
        {activeTab !== 'home' ? (
          <div className="wa-navbar-header-group">
            <WhatsAppBackButton
              onClick={() => handleTabSwitch('home')}
              title="Back to Home"
              className="navbar-wa-back-btn"
            />
            <div 
              className="wa-navbar-title-wrap" 
              onClick={() => handleTabSwitch('home')}
              role="button"
              tabIndex={0}
              title="Tap to return"
            >
              <div className="wa-navbar-avatar">
                {activeTab === 'room' ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                    <polyline points="9 22 9 12 15 12 15 22" />
                  </svg>
                ) : activeTab === 'mess' ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                ) : activeTab === 'complaints' ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                  </svg>
                )}
              </div>
              <div className="wa-navbar-text-col">
                <span className="wa-navbar-title">
                  {activeTab === 'room' ? 'My Living Space' : activeTab === 'mess' ? 'Campus Dining' : activeTab === 'complaints' ? 'Maintenance Pipeline' : activeTab === 'academics' ? 'Academics & Schedule' : 'Super Admin Suite'}
                </span>
                <span className="wa-navbar-subtitle">Tap to return home</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="brand-title" onClick={() => handleTabSwitch('home')}>
            <span>HostelCare</span>
            <span className="brand-badge">Warm Linen Edition</span>
          </div>
        )}

        {/* ROLE SWITCHER FOR DEMO VERIFICATION */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ display: 'inline-flex', background: '#EAE5DB', padding: 3, borderRadius: 9999, border: '1px solid #DED8CC' }}>
            <button
              onClick={() => { setCurrentUserRole('student'); if (activeTab === 'admin') setActiveTab('home'); }}
              style={{
                border: 'none',
                background: currentUserRole === 'student' ? 'var(--bg-card, #FFFFFF)' : 'transparent',
                color: currentUserRole === 'student' ? 'var(--text-primary)' : 'var(--text-muted)',
                padding: '6px 16px',
                borderRadius: 9999,
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: currentUserRole === 'student' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              🎓 Student Interface
            </button>
            <button
              onClick={() => { setCurrentUserRole('admin'); setActiveTab('admin'); }}
              style={{
                border: 'none',
                background: currentUserRole === 'admin' ? 'var(--bg-card, #FFFFFF)' : 'transparent',
                color: currentUserRole === 'admin' ? 'var(--text-primary)' : 'var(--text-muted)',
                padding: '6px 16px',
                borderRadius: 9999,
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: currentUserRole === 'admin' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              ⚡ Super Admin Portal
            </button>
          </div>

          <div style={{ position: 'relative' }}>
            <button 
              className="terracotta-menu-btn" 
              title={isAuthenticated ? `Log Out (${displayName})` : "Sign In to HostelCare"}
              aria-label={isAuthenticated ? "Log Out" : "Sign In"}
              onClick={() => {
                if (isAuthenticated) {
                  if (window.confirm(`Logged in as ${displayName} (${displayRoom}). Sign out?`)) {
                    logout();
                    triggerToast('info', 'Signed out successfully');
                  }
                } else {
                  setShowLoginModal(true);
                }
              }}
              style={{
                width: 42,
                height: 42,
                borderRadius: '50%',
                backgroundColor: '#C9826D',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFFFFF',
                boxShadow: '0 3px 12px rgba(201, 130, 109, 0.28)',
                transition: 'all 0.18s ease'
              }}
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                <polyline points="16 17 21 12 16 7"></polyline>
                <line x1="21" y1="12" x2="9" y2="12"></line>
              </svg>
            </button>
          </div>
        </div>
      </header>

      )}
      {/* 2. WORKSPACE LAYOUT (SIDEBAR + MAIN CONTENT) */}
      <div className={embedded ? "embedded-content-layout" : "workspace-layout"}>
        {/* DOCK SPACER TO PRESERVE NATURAL FLEX FLOW ON DESKTOP */}
        {!embedded && <div className="sidebar-dock-spacer" />}

        {/* SLIM VERTICAL ICON SIDEBAR */}
        {!embedded && (
          <aside className="icon-sidebar">
          {/* Home Icon */}
          <div className="sidebar-icon-wrap">
            <button
              className={`sidebar-icon-btn ${activeTab === 'home' ? 'active' : ''}`}
              onClick={() => handleTabSwitch('home')}
              title="Home Sanctuary"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                <polyline points="9 22 9 12 15 12 15 22"></polyline>
              </svg>
            </button>
            {activeTab === 'home' && <div className="active-indicator-bar" />}
          </div>

          {/* Calendar / Mess Icon */}
          <div className="sidebar-icon-wrap">
            <button
              className={`sidebar-icon-btn ${activeTab === 'mess' ? 'active' : ''}`}
              onClick={() => handleTabSwitch('mess')}
              title="Weekly Dining Schedule"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
            </button>
            {activeTab === 'mess' && <div className="active-indicator-bar" />}
          </div>

          {/* Academics, Timetable & Exam Radar Icon */}
          <div className="sidebar-icon-wrap">
            <button
              className={`sidebar-icon-btn ${activeTab === 'academics' ? 'active' : ''}`}
              onClick={() => handleTabSwitch('academics')}
              title="Academics, Class Timetable & Exam Radar"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
                <line x1="9" y1="7" x2="15" y2="7"></line>
                <line x1="9" y1="11" x2="15" y2="11"></line>
              </svg>
            </button>
            {activeTab === 'academics' && <div className="active-indicator-bar" />}
          </div>

          {/* Living Space / Room Icon */}
          <div className="sidebar-icon-wrap">
            <button
              className={`sidebar-icon-btn ${activeTab === 'room' ? 'active' : ''}`}
              onClick={() => handleTabSwitch('room')}
              title="My Living Space & Room Details"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
            </button>
            {activeTab === 'room' && <div className="active-indicator-bar" />}
          </div>

          {/* Complaints / Maintenance Icon */}
          <div className="sidebar-icon-wrap">
            <button
              className={`sidebar-icon-btn ${activeTab === 'complaints' ? 'active' : ''}`}
              onClick={() => handleTabSwitch('complaints')}
              title="Maintenance & Complaints"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>
              </svg>
            </button>
            {activeTab === 'complaints' && <div className="active-indicator-bar" />}
          </div>

          {/* Support Chat Icon */}
          <div className="sidebar-icon-wrap">
            <button
              className={`sidebar-icon-btn ${activeTab === 'chat' ? 'active' : ''}`}
              onClick={() => navigate('/chat')}
              title="Support Chat (E2EE)"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
              </svg>
            </button>
            {activeTab === 'chat' && <div className="active-indicator-bar" />}
          </div>

          {/* Admin Icon (ONLY VISIBLE FOR SUPER ADMINS / WARDENS - NEVER STUDENTS) */}
          {currentUserRole === 'admin' && (
            <div className="sidebar-icon-wrap">
              <button
                className={`sidebar-icon-btn ${activeTab === 'admin' ? 'active' : ''}`}
                onClick={() => setActiveTab('admin')}
                title="Super Admin Command"
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                </svg>
              </button>
              {activeTab === 'admin' && <div className="active-indicator-bar" />}
            </div>
          )}
          </aside>
        )}

        {/* MAIN VIEWPORT */}
        <main className={embedded ? "embedded-viewport" : "main-viewport"} style={embedded ? { padding: '4px 0 88px', flex: 1, width: '100%', margin: 0, boxSizing: 'border-box' } : {}}>
          {/* =========================================================================
              VIEW 1: CONCEPT 1 ESPRESSO LUXURY WORKSPACE DASHBOARD (EXACT MATCH)
             ========================================================================= */}
          {activeTab === 'home' && (
            <div className="concept1-dashboard-container">
              {/* 1. STUDENT SUITE & RESIDENT HEADER CARD (MATCHING IMAGE 1) */}
              <div className="tactile-resident-suite-card">
                <div className="tactile-suite-left">
                  <div className="tactile-suite-avatar">
                    <div 
                      className="tactile-avatar-monogram" 
                      style={{
                        width: 56,
                        height: 56,
                        borderRadius: 18,
                        background: '#9C5B49',
                        color: '#FAF7F2',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: "var(--font-serif, 'Playfair Display', Georgia, serif)",
                        fontSize: 21,
                        fontWeight: 700,
                        letterSpacing: '0.04em',
                        boxShadow: '0 4px 14px rgba(156, 91, 73, 0.35)',
                        flexShrink: 0
                      }}
                    >
                      {displayName ? displayName.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase() : 'HC'}
                    </div>
                  </div>
                  <div className="tactile-suite-details">
                    <h2 className="tactile-suite-title">Resident Dashboard</h2>
                    <p className="tactile-suite-sub">
                      <span>{user?.roomNumber ? `Suite ${user.roomNumber}` : (displayHostel || 'Resident')}</span>
                      {displayHostel && user?.roomNumber && <span>•</span>}
                      {displayHostel && user?.roomNumber && <span>{displayHostel}</span>}
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div className="tactile-status-badge">
                    <span className="tactile-pulse-dot" />
                    <span>In Campus</span>
                  </div>
                  {(() => {
                    const isOtaDownloading = otaStatus === 'downloading';
                    const isOtaReady = otaStatus === 'ready' || otaStatus === 'applied';
                    const isJustUpdated = Boolean(justUpdatedVersion) && !isOtaDownloading && !isOtaReady && !updateAvailable;
                    const clampedPct = Math.max(8, Math.min(100, Math.round(otaProgress || 0)));
                    const stepDownloadActive = isOtaDownloading || isOtaReady;
                    const stepVerifyActive = (isOtaDownloading && clampedPct >= 75) || isOtaReady;
                    const stepReadyActive = isOtaReady;
                    const pillStateClass = isOtaDownloading
                      ? 'is-downloading'
                      : isOtaReady
                      ? 'is-ready'
                      : isJustUpdated
                      ? 'is-celebrating'
                      : updateAvailable
                      ? (requiresNativeApk ? 'is-apk-available' : 'is-ota-available')
                      : checkingUpdate
                      ? 'is-checking'
                      : 'is-idle';

                    return (
                      <div className="version-island-anchor" ref={versionIslandRef}>
                        <button
                          type="button"
                          onClick={() => setShowVersionIsland((prev) => !prev)}
                          aria-expanded={showVersionIsland}
                          title={
                            isOtaDownloading
                              ? `Downloading OTA update (${clampedPct}%) — tap for details`
                              : isOtaReady
                              ? 'Update ready — tap to apply'
                              : 'Tap to view version & update tracker'
                          }
                          className={`version-status-pill ${pillStateClass} ${showVersionIsland ? 'is-open' : ''}`}
                        >
                          {isOtaDownloading && (
                            <>
                              <span
                                className="version-pill-wave-wrap"
                                style={{ width: `${clampedPct}%` }}
                                aria-hidden="true"
                              >
                                <span className="version-pill-wave-body" />
                                <svg className="version-pill-wave-crest" viewBox="0 0 18 32" preserveAspectRatio="none">
                                  <path d="M0,0 Q14,8 5,16 T0,32 L0,32 L0,0 Z" />
                                </svg>
                              </span>
                              <span className="version-pill-shimmer" aria-hidden="true" />
                            </>
                          )}
                          <span className="version-pill-content">
                            {isOtaDownloading ? (
                              <>
                                <span className="version-eq-bars" aria-hidden="true">
                                  <span className="eq-bar" />
                                  <span className="eq-bar" />
                                  <span className="eq-bar" />
                                  <span className="eq-bar" />
                                </span>
                                <span>Updating {clampedPct}%</span>
                              </>
                            ) : isOtaReady ? (
                              <>
                                <span className="version-pill-dot-ready" aria-hidden="true">✓</span>
                                <span>Ready • Tap</span>
                              </>
                            ) : isJustUpdated ? (
                              <>
                                <span aria-hidden="true">✨</span>
                                <span>Updated • v{currentVersion}</span>
                              </>
                            ) : checkingUpdate ? (
                              <>
                                <span className="version-eq-bars" aria-hidden="true">
                                  <span className="eq-bar" />
                                  <span className="eq-bar" />
                                  <span className="eq-bar" />
                                  <span className="eq-bar" />
                                </span>
                                <span>Checking...</span>
                              </>
                            ) : updateAvailable ? (
                              <span>⚡ v{latestVersion}</span>
                            ) : (
                              <span>v{currentVersion} 🚀</span>
                            )}
                          </span>
                        </button>

                        {showVersionIsland && typeof document !== 'undefined' && createPortal(
                          <div
                            className="version-island-backdrop"
                            onClick={() => setShowVersionIsland(false)}
                          >
                            <div
                              className="version-island-popover"
                              role="dialog"
                              aria-label="App Update Status"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="version-island-top">
                                <div className="version-island-ver">
                                  <span className="version-island-ver-badge">v{currentVersion}</span>
                                  <span className="version-island-state-lbl">
                                    {isOtaDownloading
                                      ? `Downloading v${otaVersion || latestVersion || 'OTA'}`
                                      : isOtaReady
                                      ? 'Verified & Ready to Apply'
                                      : isJustUpdated
                                      ? '✨ Just Updated!'
                                      : updateAvailable
                                      ? `Update v${latestVersion} Available`
                                      : 'Up to date • Live OTA'}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className="version-island-close"
                                  onClick={() => setShowVersionIsland(false)}
                                  aria-label="Close update card"
                                >
                                  ✕
                                </button>
                              </div>

                              {/* 3-Step Live Tracker + Rocket Progress Track (Only shown while downloading or ready) */}
                              {(isOtaDownloading || isOtaReady) && (
                                <div className="version-island-steps">
                                  <div className={`island-step ${stepDownloadActive ? (isOtaDownloading && !stepVerifyActive ? 'active' : 'done') : ''}`}>
                                    <span className="island-step-dot">{stepDownloadActive && !isOtaDownloading ? '✓' : '1'}</span>
                                    <span>Download</span>
                                  </div>
                                  <span className="island-step-line" />
                                  <div className={`island-step ${stepVerifyActive ? (isOtaReady ? 'done' : 'active') : ''}`}>
                                    <span className="island-step-dot">{isOtaReady ? '✓' : '🔒'}</span>
                                    <span>SHA-256</span>
                                  </div>
                                  <span className="island-step-line" />
                                  <div className={`island-step ${stepReadyActive ? 'done' : ''}`}>
                                    <span className="island-step-dot">{stepReadyActive ? '✓' : '3'}</span>
                                    <span>Ready</span>
                                  </div>
                                </div>
                              )}

                              {isOtaDownloading && (
                                <div className="version-island-track-wrap">
                                  <div className="version-island-track">
                                    <div className="version-island-track-fill" style={{ width: `${clampedPct}%` }} />
                                    <span
                                      className="version-island-rocket"
                                      style={{ left: `calc(${clampedPct}% - 10px)` }}
                                      aria-hidden="true"
                                    >
                                      🚀
                                    </span>
                                  </div>
                                  <span className="version-island-pct">{clampedPct}%</span>
                                </div>
                              )}

                              {(() => {
                                const activeVer = (isOtaDownloading || isOtaReady)
                                  ? (otaVersion || latestVersion || currentVersion)
                                  : currentVersion;
                                const versionChanges = OTA_VERSION_CHANGELOG[activeVer];
                                const fallbackLine = (!updateAvailable && !isOtaDownloading)
                                  ? 'Performance, UI polish & live OTA stability improvements.'
                                  : (otaReleaseNotes ? otaReleaseNotes.split('\n')[0] : 'New live update ready to apply.');

                                return (
                                  <div className="version-island-changelog">
                                    <div className="version-island-changelog-title">
                                      What's New in v{activeVer}
                                    </div>
                                    {versionChanges ? (
                                      <ul className="version-island-changelog-list">
                                        {versionChanges.map((line, idx) => (
                                          <li key={idx}>{line}</li>
                                        ))}
                                      </ul>
                                    ) : (
                                      <p className="version-island-notes">{fallbackLine}</p>
                                    )}
                                  </div>
                                );
                              })()}

                              <div className="version-island-actions">
                                {isOtaReady ? (
                                  <button
                                    type="button"
                                    className="version-island-btn primary"
                                    onClick={() => {
                                      setShowVersionIsland(false);
                                      handleCheckUpdate();
                                    }}
                                  >
                                    <span>↻ Reload & Apply Now</span>
                                  </button>
                                ) : updateAvailable && requiresNativeApk ? (
                                  <button
                                    type="button"
                                    className="version-island-btn primary"
                                    onClick={() => {
                                      setShowVersionIsland(false);
                                      appUpdateService.checkForUpdates({ manual: true });
                                    }}
                                  >
                                    <span>⚡ Download APK v{latestVersion}</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="version-island-btn"
                                    disabled={checkingUpdate || isOtaDownloading}
                                    onClick={handleCheckUpdate}
                                  >
                                    <span className={checkingUpdate ? 'version-pill-spin' : ''}>↻</span>
                                    <span>{checkingUpdate ? 'Checking...' : isOtaDownloading ? `Updating ${clampedPct}%` : 'Check for Updates'}</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>,
                          document.body
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* 2. TODAY'S ACTIVE MEAL / SNACKS SPOTLIGHT CARD (DYNAMIC IST SERVING NOW vs UPCOMING NEXT) */}
              {(() => {
                const kolkataTime = getKolkataTime();
                const d = new Date().getDay();
                const todayItem = DAYS_ORDER[d === 0 ? 6 : d - 1];
                const todayKey = (todayItem && typeof todayItem === 'object' ? todayItem.key : todayItem) || 'monday';
                const todayMeals = (DEFAULT_MESS_SCHEDULE[todayKey] || DEFAULT_MESS_SCHEDULE.monday)?.meals || {};

                const { activeSlot, nextSlot } = getMealStatusForDay(todayMeals, kolkataTime);
                const isServingNow = Boolean(activeSlot);
                const featuredSlot = activeSlot || nextSlot;

                const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
                const curIdx = days.indexOf(kolkataTime.dayOfWeek);
                const tomorrowDay = days[(curIdx + 1) % 7];
                const tomorrowMeal = DEFAULT_MESS_SCHEDULE[tomorrowDay]?.meals?.breakfast;

                const mealObj = (featuredSlot?.isTomorrow ? tomorrowMeal : featuredSlot?.data) || todayMeals.dinner;
                const slotKey = featuredSlot?.key || 'dinner';
                const slotName = featuredSlot?.name || 'Dinner';
                const slotTiming = featuredSlot?.timing || '08:30 PM – 10:00 PM';
                const countdown = featuredSlot?.countdownText;

                const slotIcon = slotKey === 'breakfast' ? '🍳' : slotKey === 'lunch' ? '🍛' : slotKey === 'snacks' ? '☕' : '🍲';

                const dishes = prioritizeMealDishes(mealObj);
                const headlineDish = dishes[0] || 'Special campus meal menu';
                const accompaniments = dishes.slice(1);
                const pickedHomeSidesCount = accompaniments.filter((item) => spotlightPlatePicks[item]).length;
                const homeStatusLabel = isServingNow
                  ? `Serving Now${countdown ? ` • ${countdown}` : ''}`
                  : `Starts in ${countdown || 'soon'}`;

                return (
                  <div className="tactile-spotlight-card tactile-spotlight-home">
                    <div className="tactile-spotlight-header">
                      <div className="tactile-spotlight-title-group">
                        <span className="tactile-spotlight-icon-box" aria-hidden="true">
                          {slotIcon}
                        </span>
                        <div className="tactile-spotlight-heading-stack">
                          <span className="tactile-spotlight-eyebrow">
                            {isServingNow ? 'Serving Now' : 'Upcoming Next'}
                          </span>
                          <span className="tactile-spotlight-meal-tag">
                            {featuredSlot?.isTomorrow ? "Tomorrow's " : ''}{slotName}
                          </span>
                        </div>
                      </div>

                      <div className="tactile-spotlight-badges">
                        <span
                          className={`tactile-live-badge ${isServingNow ? 'is-live' : 'is-upcoming'}`}
                          title={isServingNow ? 'Currently within official dining hours' : 'Upcoming scheduled dining window'}
                        >
                          <span className="tactile-pulse-dot" />
                          <span>{homeStatusLabel}</span>
                        </span>
                        <span className="tactile-timing-subpill">
                          🕒 {slotTiming}
                        </span>
                      </div>
                    </div>

                    <div className="tactile-section-label">
                      {isServingNow ? 'Main dishes serving now' : 'Scheduled dishes for upcoming meal'}
                    </div>
                    <h3 className="tactile-dish-headline">{headlineDish}</h3>

                    {accompaniments.length > 0 && (
                      <>
                        <div className="tactile-section-label" style={{ marginTop: 10 }}>Accompaniment</div>
                        <div className="tactile-pills-row">
                          {accompaniments.map((item, idx) => {
                            const isPicked = Boolean(spotlightPlatePicks[item]);
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSpotlightPlateItem(item);
                                }}
                                className={`tactile-dish-pill-solid interactive ${isPicked ? 'picked' : ''}`}
                                aria-pressed={isPicked}
                              >
                                {isPicked && <span className="tactile-pill-check">✓</span>}
                                <span>{item}</span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}

                    <div className="tactile-spotlight-actions-bar">
                      <span className="tactile-plate-hint">
                        {pickedHomeSidesCount > 0
                          ? `🍽️ ${pickedHomeSidesCount} side${pickedHomeSidesCount > 1 ? 's' : ''} on your plate`
                          : 'Tap dishes to build your plate'}
                      </span>
                      <button
                        type="button"
                        className="tactile-jump-btn"
                        onClick={() => {
                          if (!isServingNow) {
                            setMessViewFilter('upcoming');
                          }
                          handleTabSwitch('mess');
                        }}
                      >
                        <span>Full Menu</span>
                        <span aria-hidden="true">→</span>
                      </button>
                    </div>
                  </div>
                );
              })()}

{/* 3. TACTILE QUICK ACTION CARDS (FOCUSED 3-CARD COMMAND GRID) */}
              <div className="tactile-quick-grid">
                <div 
                  className="tactile-quick-card"
                  onClick={() => handleTabSwitch('academics')}
                  title="View ITER Class Timetable, Syllabus & Exam Radar"
                >
                  <div className="tactile-quick-icon">🎓</div>
                  <div className="tactile-quick-text">
                    <h4 className="tactile-quick-title">Academics & Schedule</h4>
                    <p className="tactile-quick-sub">Room, Teacher &amp; Exams</p>
                  </div>
                </div>

                <div 
                  className="tactile-quick-card"
                  onClick={() => handleTabSwitch('mess')}
                  title="View full weekly dining timetable"
                >
                  <div className="tactile-quick-icon">🍲</div>
                  <div className="tactile-quick-text">
                    <h4 className="tactile-quick-title">Dining Timetable</h4>
                    <p className="tactile-quick-sub">View menu &amp; dish ratings</p>
                  </div>
                </div>

                <div 
                  className="tactile-quick-card"
                  onClick={() => setShowComplaintModal(true)}
                  title="Report a maintenance or facility issue"
                >
                  <div className="tactile-quick-icon">⚠️</div>
                  <div className="tactile-quick-text">
                    <h4 className="tactile-quick-title">Report Issue</h4>
                    <p className="tactile-quick-sub">Plumbing, Electrical...</p>
                  </div>
                </div>
              </div>

              {/* 4. MAINTENANCE PIPELINE STEPPER (COMPACT POLISHED LAYOUT) */}
              <div 
                className="concept1-card concept1-pipeline-card"
                onClick={() => handleTabSwitch('complaints')}
                title="Click to track maintenance requests"
              >
                <div className="concept1-card-top">
                  <h2 className="concept1-card-title">Maintenance Pipeline</h2>
                  <span className="concept1-matcha-pill">
                    {activeComplaintsCount > 0 ? `${activeComplaintsCount} Active` : 'All Resolved'}
                  </span>
                </div>
                <div className="concept1-pipeline-row">
                  <div className="concept1-pipeline-info">
                    <span className="concept1-label">Latest Request</span>
                    <p className="concept1-stepper-status-text">
                      {latestActiveComplaint 
                        ? `${latestActiveComplaint.department || 'Issue'}: ${latestActiveComplaint.title || latestActiveComplaint.description?.slice(0, 42)}`
                        : 'No pending issues • Everything functioning smoothly'}
                    </p>
                  </div>

                  <div className="concept1-stepper-container">
                    <div className="concept1-step-item active">
                      <div className="concept1-step-circle glow-circle" />
                      <span className="concept1-step-name">1. Registered</span>
                    </div>

                    <div className={`concept1-step-line ${normalizeStatus(latestActiveComplaint?.status) === 'inprogress' || normalizeStatus(latestActiveComplaint?.status) === 'resolved' ? 'glowing-line' : 'dormant-line'}`} />

                    <div className={`concept1-step-item ${normalizeStatus(latestActiveComplaint?.status) === 'inprogress' || normalizeStatus(latestActiveComplaint?.status) === 'resolved' ? 'active' : ''}`}>
                      <div className={`concept1-step-circle ${normalizeStatus(latestActiveComplaint?.status) === 'inprogress' || normalizeStatus(latestActiveComplaint?.status) === 'resolved' ? 'glow-circle' : 'outline-circle'}`} />
                      <span className="concept1-step-name">2. Assigned</span>
                    </div>

                    <div className={`concept1-step-line ${normalizeStatus(latestActiveComplaint?.status) === 'resolved' ? 'glowing-line' : 'dormant-line'}`} />

                    <div className={`concept1-step-item ${normalizeStatus(latestActiveComplaint?.status) === 'resolved' ? 'active' : ''}`}>
                      <div className={`concept1-step-circle ${normalizeStatus(latestActiveComplaint?.status) === 'resolved' ? 'glow-circle' : 'outline-circle'}`} />
                      <span className="concept1-step-name">3. Resolved</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              VIEW 2: WEEKLY MESS TIMETABLE
             ========================================================================= */}
          {activeTab === 'mess' && (() => {
            const kolkataTime = getKolkataTime();
            const currentMins = kolkataTime.totalMinutes;
            const d = new Date().getDay();
            const todayItem = DAYS_ORDER[d === 0 ? 6 : d - 1];
            const todayKey = (todayItem && typeof todayItem === 'object' ? todayItem.key : todayItem) || 'monday';
            const isViewingToday = selectedDay === todayKey;

            const dayData = DEFAULT_MESS_SCHEDULE[selectedDay] || DEFAULT_MESS_SCHEDULE.monday || { meals: {} };
            const meals = dayData.meals || {};
            const mealsList = [
              { key: 'breakfast', slot: meals.breakfast, icon: '🍳', name: 'Breakfast', defaultTime: '07:00 – 09:15 AM' },
              { key: 'lunch', slot: meals.lunch, icon: '🍛', name: 'Lunch', defaultTime: '12:30 – 02:30 PM' },
              { key: 'snacks', slot: meals.snacks, icon: '☕', name: 'Evening Snacks', defaultTime: '05:45 – 07:30 PM' },
              { key: 'dinner', slot: meals.dinner, icon: '🍲', name: 'Dinner', defaultTime: '08:30 – 10:00 PM' },
            ];

            const todayMeals = (DEFAULT_MESS_SCHEDULE[todayKey] || DEFAULT_MESS_SCHEDULE.monday)?.meals || {};
            const { activeSlot, nextSlot } = getMealStatusForDay(todayMeals, kolkataTime);

            return (
              <div className="detailed-view-container">
                <div className="section-head" style={{ marginBottom: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
                    <div>
                      <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 28, margin: '0 0 6px', color: 'var(--text-primary)' }}>Weekly Dining Schedule</h2>
                      <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>Official ITER campus meal timetable with verified portion standards and dietary tags.</p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={handleTestFullDayPush}
                        disabled={testingPhonePush}
                        style={{
                          background: '#FBF5EA',
                          border: '1px solid #D4B483',
                          borderRadius: 9999,
                          padding: '8px 15px',
                          fontSize: 12.5,
                          fontWeight: 700,
                          color: '#7C5A23',
                          cursor: testingPhonePush ? 'not-allowed' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                        title={`Simulate all 4 meals for ${selectedDay ? selectedDay.toUpperCase() : 'SUNDAY'} on this mobile`}
                      >
                        <span>{testingPhonePush ? '⚡ Simulating...' : `🌟 Test Full Day (${selectedDay ? selectedDay.toUpperCase() : 'SUNDAY'})`}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleTestMyPhonePush}
                        disabled={testingPhonePush}
                        style={{
                          background: '#F9EBE6',
                          border: '1px solid #C07660',
                          borderRadius: 9999,
                          padding: '8px 15px',
                          fontSize: 12.5,
                          fontWeight: 700,
                          color: '#3E6649',
                          cursor: testingPhonePush ? 'not-allowed' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          boxShadow: '0 2px 6px rgba(192, 118, 96, 0.2)',
                        }}
                        title="Send immediate test snacks push notification directly to this mobile phone"
                      >
                        <span>{testingPhonePush ? '⚡...' : '📱 Test Snacks Alert'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowBatteryGuide(true)}
                        style={{
                          background: '#FFF1F2',
                          border: '1px solid #FECDD3',
                          borderRadius: 9999,
                          padding: '8px 14px',
                          fontSize: 12,
                          fontWeight: 700,
                          color: '#BE123C',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                        title="Fix missed notifications on Xiaomi, Vivo, Oppo & Samsung"
                      >
                        <span>🔋 100% Alert Guide</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('/mess-menu')}
                        style={{ background: '#FAF8F4', border: '1px solid #E6E0D5', borderRadius: 9999, padding: '8px 16px', fontSize: 12.5, fontWeight: 600, color: '#575854', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <span>Full Matrix Table</span>
                        <span>→</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Quick View Switcher: All Meals vs Upcoming Next */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                  <div style={{ display: 'inline-flex', padding: 4, background: 'rgba(0,0,0,0.04)', borderRadius: 9999, border: '1px solid rgba(0,0,0,0.06)' }}>
                    <button
                      type="button"
                      onClick={() => setMessViewFilter('all')}
                      style={{
                        padding: '6px 18px',
                        borderRadius: 9999,
                        fontSize: 13,
                        fontWeight: 600,
                        border: 'none',
                        cursor: 'pointer',
                        background: messViewFilter === 'all' ? '#C07660' : 'transparent',
                        color: messViewFilter === 'all' ? '#ffffff' : 'inherit',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      🍽️ All Meals
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMessViewFilter('upcoming');
                        setSelectedDay(todayKey);
                      }}
                      style={{
                        padding: '6px 18px',
                        borderRadius: 9999,
                        fontSize: 13,
                        fontWeight: 600,
                        border: 'none',
                        cursor: 'pointer',
                        background: messViewFilter === 'upcoming' ? '#C07660' : 'transparent',
                        color: messViewFilter === 'upcoming' ? '#ffffff' : 'inherit',
                        transition: 'all 0.15s ease',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <span>⏳ Upcoming Next</span>
                      <span style={{ fontSize: 10, background: messViewFilter === 'upcoming' ? 'rgba(255,255,255,0.25)' : 'rgba(192,118,96,0.15)', color: messViewFilter === 'upcoming' ? '#fff' : '#C07660', padding: '2px 6px', borderRadius: 9999, fontWeight: 700 }}>
                        {activeSlot ? 'LIVE' : 'NEXT'}
                      </span>
                    </button>
                  </div>

                  <span style={{ fontSize: 12.5, color: 'var(--text-muted)', fontWeight: 500 }}>
                    🕒 Asia/Kolkata Clock: <strong>{kolkataTime.formattedTime}</strong>
                  </span>
                </div>

                {/* Day Selector Pills (Mon - Sun) */}
                <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 8, marginBottom: 24, scrollbarWidth: 'none' }}>
                  {DAYS_ORDER.map((item) => {
                    const dayKey = typeof item === 'object' ? item.key : item;
                    const isSelected = selectedDay === dayKey;
                    const isToday = dayKey === todayKey;
                    const dayLabel = (typeof item === 'object' && item.label) || DEFAULT_MESS_SCHEDULE[dayKey]?.label || dayKey.toUpperCase();

                    return (
                      <button
                        key={dayKey}
                        onClick={() => {
                          setSelectedDay(dayKey);
                          if (dayKey !== todayKey && messViewFilter === 'upcoming') {
                            setMessViewFilter('all');
                          }
                        }}
                        className={`dining-day-pill ${isSelected ? 'active' : ''}`}
                      >
                        {isToday && <span className="dining-day-dot" />}
                        <span>{dayLabel}</span>
                        {isToday && <span className="dining-day-today-tag">(Today)</span>}
                      </button>
                    );
                  })}
                </div>

                {/* TACTILE FEATURED SPOTLIGHT CARD FOR SELECTED DAY (DYNAMIC LIVE vs UPCOMING) */}
                {(() => {
                  let spotlightSlotKey = 'dinner';
                  let spotlightMeal = meals.dinner;
                  let badgeText = spotlightMeal?.timing || '08:30 PM – 10:00 PM';
                  let isLive = false;
                  let isUpcoming = false;

                  if (isViewingToday) {
                    if (activeSlot) {
                      spotlightSlotKey = activeSlot.key;
                      spotlightMeal = activeSlot.data || meals[activeSlot.key];
                      badgeText = `LIVE NOW • ${activeSlot.timing}${activeSlot.countdownText ? ` (${activeSlot.countdownText})` : ''}`;
                      isLive = true;
                    } else if (nextSlot) {
                      spotlightSlotKey = nextSlot.key;
                      if (nextSlot.isTomorrow) {
                        const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
                        const curIdx = days.indexOf(kolkataTime.dayOfWeek);
                        const tomorrowDay = days[(curIdx + 1) % 7];
                        spotlightMeal = DEFAULT_MESS_SCHEDULE[tomorrowDay]?.meals?.breakfast;
                        badgeText = `UPCOMING NEXT • ${nextSlot.timing} (${nextSlot.countdownText})`;
                      } else {
                        spotlightMeal = nextSlot.data || meals[nextSlot.key];
                        badgeText = `UPCOMING NEXT • ${nextSlot.timing}${nextSlot.countdownText ? ` (${nextSlot.countdownText})` : ''}`;
                      }
                      isUpcoming = true;
                    }
                  } else {
                    spotlightSlotKey = 'dinner';
                    spotlightMeal = meals.dinner || meals.lunch || meals.breakfast;
                    badgeText = spotlightMeal?.timing || '08:30 PM – 10:00 PM';
                  }

                  const spotlightName = spotlightSlotKey.charAt(0).toUpperCase() + spotlightSlotKey.slice(1);
                  const spotlightIcon = spotlightSlotKey === 'breakfast' ? '🍳' : (spotlightSlotKey === 'lunch' ? '🍛' : (spotlightSlotKey === 'snacks' ? '☕' : '🍲'));

                  const prioritized = prioritizeMealDishes(spotlightMeal);
                  const spotlightMain = prioritized[0] || 'Gourmet Campus Special';
                  const spotlightAccompaniments = prioritized.slice(1);

                  const pickedSpotlightCount = spotlightAccompaniments.filter((dish) => spotlightPlatePicks[dish]).length;
                  const spotlightStatusText = isLive
                    ? `Serving Now${activeSlot?.countdownText ? ` • ${activeSlot.countdownText}` : ''}`
                    : isUpcoming
                    ? `Starts in ${nextSlot?.countdownText || 'soon'}`
                    : 'Scheduled';

                  return (
                    <div className="tactile-spotlight-card tactile-spotlight-mess">
                      <div className="tactile-spotlight-header">
                        <div className="tactile-spotlight-title-group">
                          <span className="tactile-spotlight-icon-box" aria-hidden="true">
                            {spotlightIcon}
                          </span>
                          <div className="tactile-spotlight-heading-stack">
                            <span className="tactile-spotlight-eyebrow">
                              {isLive ? 'Serving Now' : isUpcoming ? 'Upcoming Next' : 'Featured Slot'} • {dayData.label || selectedDay.toUpperCase()}
                            </span>
                            <span className="tactile-spotlight-meal-tag">
                              {spotlightName} Spotlight
                            </span>
                          </div>
                        </div>

                        <div className="tactile-spotlight-badges">
                          <span
                            className={`tactile-live-badge ${isUpcoming ? 'is-upcoming' : isLive ? 'is-live' : 'is-scheduled'}`}
                          >
                            <span className="tactile-pulse-dot" />
                            <span>{spotlightStatusText}</span>
                          </span>
                          <span className="tactile-timing-subpill">
                            🕒 {spotlightMeal?.timing || '07:00 AM – 09:15 AM'}
                          </span>
                        </div>
                      </div>

                      <h3 className="tactile-dish-headline">{spotlightMain}</h3>

                      {spotlightAccompaniments.length > 0 && (
                        <div className="tactile-pills-row is-interactive">
                          {spotlightAccompaniments.map((dish, dIdx) => {
                            const isPicked = Boolean(spotlightPlatePicks[dish]);
                            return (
                              <button
                                key={dIdx}
                                type="button"
                                onClick={() => toggleSpotlightPlateItem(dish)}
                                className={`tactile-dish-pill interactive ${isPicked ? 'picked' : ''}`}
                                aria-pressed={isPicked}
                              >
                                <span className="tactile-pill-marker">{isPicked ? '✓' : '•'}</span>
                                <span>{dish}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="tactile-spotlight-actions-bar">
                        <span className="tactile-plate-hint">
                          {pickedSpotlightCount > 0
                            ? `🍽️ ${pickedSpotlightCount} side${pickedSpotlightCount > 1 ? 's' : ''} added to your plate`
                            : 'Tap items above to mark your plate'}
                        </span>
                        <button
                          type="button"
                          className="tactile-jump-btn"
                          onClick={() => {
                            const target = document.getElementById(`meal-slot-${spotlightSlotKey}`);
                            if (target) {
                              target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            } else {
                              setMessViewFilter((prev) => (prev === 'upcoming' ? 'all' : 'upcoming'));
                            }
                          }}
                        >
                          <span>View {spotlightName} Card</span>
                          <span aria-hidden="true">↓</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Real Meal Cards for the Selected Day (Filtered by All or Upcoming) */}
                {messViewFilter === 'upcoming' && isViewingToday && nextSlot?.isTomorrow && !activeSlot && (
                  <div style={{ background: '#FAF8F4', border: '1px solid #E6E0D5', borderRadius: 20, padding: '24px 20px', marginBottom: 20, textAlign: 'center' }}>
                    <div style={{ fontSize: 32, marginBottom: 8 }}>🌙</div>
                    <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 20, color: 'var(--text-primary)', margin: '0 0 6px' }}>Tonight's Dinner has concluded</h3>
                    <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, margin: '0 0 16px' }}>
                      The kitchen is closed for tonight. Next upcoming meal is <strong>Tomorrow's Breakfast</strong> at 07:00 AM.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
                        const curIdx = days.indexOf(kolkataTime.dayOfWeek);
                        const tomorrowDay = days[(curIdx + 1) % 7];
                        setSelectedDay(tomorrowDay);
                        setMessViewFilter('all');
                      }}
                      style={{ background: '#C07660', color: '#ffffff', border: 'none', padding: '10px 22px', borderRadius: 9999, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
                    >
                      View Tomorrow's Timetable →
                    </button>
                  </div>
                )}

                <div className="dining-schedule-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 18 }}>
                  {mealsList
                    .filter(({ key }) => {
                      if (messViewFilter === 'upcoming' && isViewingToday) {
                        if (activeSlot && key === activeSlot.key) return true;
                        if (nextSlot && !nextSlot.isTomorrow && key === nextSlot.key) return true;
                        return false;
                      }
                      return true;
                    })
                    .map(({ key, slot, icon, name, defaultTime }) => {
                    const startMins = (slot?.startHour ?? 0) * 60 + (slot?.startMinute ?? 0);
                    const endMins = (slot?.endHour ?? 24) * 60 + (slot?.endMinute ?? 0);

                    let statusBadge = null;
                    const isCardActive = isViewingToday && activeSlot?.key === key;
                    const isCardImmediateNext = isViewingToday && !activeSlot && nextSlot?.key === key;

                    if (isViewingToday) {
                      if (isCardActive) {
                        statusBadge = (
                          <span className="dining-timing-chip live">
                            <span>● LIVE</span>
                            {activeSlot?.countdownText && <span className="dining-chip-time">• {activeSlot.countdownText}</span>}
                          </span>
                        );
                      } else if (isCardImmediateNext) {
                        statusBadge = (
                          <span className="dining-timing-chip upcoming next-up">
                            <span>⏳ Next</span>
                            {nextSlot?.countdownText && <span className="dining-chip-time">• {nextSlot.countdownText}</span>}
                          </span>
                        );
                      } else if (currentMins > endMins) {
                        statusBadge = <span className="dining-timing-chip finished">✓ Finished</span>;
                      } else {
                        statusBadge = <span className="dining-timing-chip upcoming">Upcoming</span>;
                      }
                    } else {
                      statusBadge = <span className="dining-timing-chip scheduled">{slot?.timing || defaultTime}</span>;
                    }

                    const dishes = prioritizeMealDishes(slot);
                    const mainDish = dishes[0] || name;
                    const otherItems = dishes.slice(1).join(', ');
                    const pickedOptionName = pickedMealOptions[`${selectedDay}:${key}`] || '';

                    return (
                      <div
                        id={`meal-slot-${key}`}
                        key={key}
                        className={`meal-slot-card ${isCardActive ? 'live-slot' : isCardImmediateNext ? 'next-slot' : ''}`}
                      >
                        <div>
                          <div className="meal-card-header">
                            <span className="meal-slot-name">
                              <span className="meal-slot-icon">{icon}</span>
                              <span className="meal-slot-title">{name}</span>
                            </span>
                            {statusBadge}
                          </div>
                          <div className="meal-slot-timing">🕒 {slot?.timing || defaultTime}</div>

                          <h3 className="meal-slot-dish">
                            {mainDish}
                          </h3>

                          {otherItems && (
                            <p className="meal-slot-accompaniments">
                              {otherItems}
                            </p>
                          )}

                          {/* Non-Veg & Veg Dietary Options / Interactive Choices */}
                          {slot?.options && slot.options.length > 0 && (
                            <div className="meal-slot-options-list">
                              <div className="meal-slot-options-heading">
                                <span>⚡</span>
                                <span>Choice / Special Option</span>
                                <span className="meal-options-tap-hint">• Tap to pick</span>
                              </div>
                              {slot.options.map((opt, idx) => {
                                const isNonVeg = opt.type === 'nonveg' || opt.type === 'egg';
                                const optionIcon = getMessOptionIcon(opt);
                                const isSelected = pickedOptionName === opt.name;
                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => toggleMealOptionPick(selectedDay, key, opt.name)}
                                    className={`dining-choice-row interactive ${isNonVeg ? 'choice-nonveg' : 'choice-veg'} ${isSelected ? 'selected' : ''}`}
                                    aria-pressed={isSelected}
                                  >
                                    <div className="choice-left">
                                      <span className="choice-icon">{optionIcon}</span>
                                      <span className="choice-name">
                                        {opt.name}
                                      </span>
                                    </div>
                                    <div className="choice-right">
                                      {isSelected && <span className="choice-picked-tag">✓ Picked</span>}
                                      {opt.portion && (
                                        <span className="choice-portion-pill">
                                          {opt.portion}
                                        </span>
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="meal-card-footer">
                          <span className={`meal-dietary-badge ${slot?.dietary === 'veg' ? 'veg' : 'nonveg'}`}>
                            {slot?.dietary === 'veg' ? '🌱 100% Pure Veg' : '🐟 Veg / Non-Veg'}
                          </span>
                          <span className="meal-mess-vendor">Standard ITER Mess</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* =========================================================================
              VIEW 2.5: ACADEMICS & TIMETABLE HUB
             ========================================================================= */}
          {activeTab === 'academics' && (
            <AcademicsHub
              userRole={currentUserRole}
              onBackToHome={() => handleTabSwitch('home')}
            />
          )}

          {/* =========================================================================
              VIEW 3: LIVING SPACE & ROOM DETAILS
             ========================================================================= */}
          {activeTab === 'room' && (
            <div className="detailed-view-container">
              <div className="section-head">
                <h2>My Living Space</h2>
                <p>Room allocation, roommate registry and hostel digital clearance pass.</p>
              </div>

              <div className="room-living-grid">
                {/* Room Info */}
                <div className="room-info-card living-card">
                  <h3 className="room-info-title">{displayRoom}</h3>
                  <div className="room-info-specs-list">
                    <div className="room-info-row">
                      <span className="room-info-lbl">Assigned Bed:</span>
                      <strong className="room-info-val">
                        {user?.roomNumber ? `Bed ${user.roomNumber}-A` : 'Bed Allocation Pending'}
                      </strong>
                    </div>
                    <div className="room-info-row">
                      <span className="room-info-lbl">Roommate:</span>
                      <strong className="room-info-val">
                        {roomInfo.roommates.length > 0
                          ? roomInfo.roommates.map((r, idx) => `${r.name} (${r.registrationNumber || `Bed ${user?.roomNumber || ''}-${String.fromCharCode(66 + idx)}`})`).join(', ')
                          : 'Single Occupancy / None Assigned'}
                      </strong>
                    </div>
                    <div className="room-info-row">
                      <span className="room-info-lbl">Hostel Warden:</span>
                      <strong className="room-info-val">
                        {roomInfo.warden?.name
                          ? `${roomInfo.warden.name}${roomInfo.warden.contact ? ` (${roomInfo.warden.contact})` : ''}`
                          : `${displayHostel || 'Hostel'} Warden Office`}
                      </strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Inventory Status:</span>
                      <span style={{ color: '#9C5B49', fontWeight: 600 }}>
                        {roomInfo.caretaker?.name ? `Managed by Caretaker ${roomInfo.caretaker.name}` : 'All 12 items verified'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Digital Resident Pass Box */}
                <div className="living-card">
                  <div>
                    <span className="tactile-pill-badge">RESIDENT PASS</span>
                    <h3 className="gate-pass-title">Digital Resident Pass</h3>
                    <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
                      Verified identity pass for {displayHostel ? `${displayHostel}` : 'Hostel'} residence, campus gate entry, and security checkpoints.
                    </p>
                  </div>

                  <button
                    onClick={() => setShowQrModal(true)}
                    style={{ background: '#C07660', color: 'white', border: 'none', padding: '12px 20px', borderRadius: 12, fontSize: 14, fontWeight: 600, cursor: 'pointer', marginTop: 20 }}
                  >
                    View Resident QR Pass →
                  </button>
                </div>

                {/* App System & Updates Card */}
                <div className="living-card">
                  <div>
                    <span className="tactile-pill-badge">SYSTEM &amp; UPDATES</span>
                    <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 22, margin: '14px 0 6px 0', color: 'var(--text-primary)' }}>HostelCare Mobile</h3>
                    <p style={{ margin: '0 0 14px 0', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                      Installed Version: <strong>v{currentVersion} (Build 30) • Live OTA Verified 🚀</strong>
                    </p>
                    <div className={`tactile-status-pill ${updateAvailable ? 'has-update' : 'up-to-date'}`}>
                      <span>{updateAvailable ? '⚡ New Update Available (v' + latestVersion + ')' : '✓ App is Up to Date'}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCheckUpdate}
                    disabled={checkingUpdate}
                    style={{ background: '#9C5B49', color: 'white', border: 'none', padding: '12px 20px', borderRadius: 12, fontSize: 14, fontWeight: 600, cursor: checkingUpdate ? 'not-allowed' : 'pointer', marginTop: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: checkingUpdate ? 'spin 1s linear infinite' : 'none' }}>
                      <polyline points="23 4 23 10 17 10"></polyline>
                      <polyline points="1 20 1 14 7 14"></polyline>
                      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
                    </svg>
                    <span>{checkingUpdate ? 'Checking...' : 'Check for Updates'}</span>
                  </button>
                </div>

                {/* Account & Session Management Card */}
                <div className="living-card room-account-card">
                  <div>
                    <span className="tactile-pill-badge tactile-pill-account">
                      ACCOUNT &amp; SESSION
                    </span>
                    <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 22, margin: '14px 0 6px 0', color: 'var(--text-primary)' }}>
                      {displayName}
                    </h3>
                    <p style={{ margin: '0 0 14px 0', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                      Logged in as <strong>{displayRoom}</strong> • {displayReg}
                    </p>
                    <div className="tactile-status-pill">
                      <span className="tactile-pulse-dot" />
                      <span>Active HostelCare Session ({user?.role || 'student'})</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Sign out of HostelCare, ${displayName}?`)) {
                        logout();
                        navigate('/login');
                      }
                    }}
                    className="living-signout-btn"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                      <polyline points="16 17 21 12 16 7"></polyline>
                      <line x1="21" y1="12" x2="9" y2="12"></line>
                    </svg>
                    <span>Sign Out of HostelCare</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              VIEW 4: MAINTENANCE & COMPLAINTS
             ========================================================================= */}
          {activeTab === 'complaints' && (
            <div className="detailed-view-container">
              <div className="section-head">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <h2>Maintenance Pipeline</h2>
                    <p>Transparent tracking for hostel living space repairs and caretaker requests.</p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button
                      onClick={fetchComplaints}
                      disabled={complaintsLoading}
                      title="Refresh complaints"
                      style={{ background: '#FAF8F5', color: '#9C5B49', border: '1px solid #E6E0D5', padding: '10px 16px', borderRadius: 9999, fontSize: 13, fontWeight: 600, cursor: complaintsLoading ? 'not-allowed' : 'pointer' }}
                    >
                      {complaintsLoading ? '↻ Refreshing...' : '↻ Refresh'}
                    </button>
                    <button
                      onClick={() => { setComplaintSubmitted(false); setShowComplaintModal(true); }}
                      style={{ background: '#C07660', color: 'white', border: 'none', padding: '10px 20px', borderRadius: 9999, fontSize: 13.5, fontWeight: 600, cursor: 'pointer', boxShadow: '0 2px 8px rgba(192, 118, 96, 0.25)' }}
                    >
                      + File New Request
                    </button>
                  </div>
                </div>
              </div>

              {/* Complaints List or Empty State */}
              {complaintsLoading && realComplaints.length === 0 ? (
                <div style={{ background: '#FFFFFF', borderRadius: 24, padding: '48px 32px', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                  <div style={{ width: 36, height: 36, border: '3px solid #E6E0D5', borderTopColor: '#C07660', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 16px' }} />
                  <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>Syncing live living space tickets from server...</p>
                </div>
              ) : realComplaints.length === 0 ? (
                <div style={{ background: '#FFFFFF', borderRadius: 24, padding: '48px 32px', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                  <div style={{ width: 60, height: 60, borderRadius: '50%', background: '#F9EBE6', color: '#9C5B49', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, margin: '0 auto 16px' }}>
                    ✓
                  </div>
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 22, color: 'var(--text-primary)', margin: '0 0 8px' }}>
                    All Clear in Living Space
                  </h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 14, maxWidth: 460, margin: '0 auto 24px', lineHeight: 1.5 }}>
                    You have no active maintenance complaints on record. Everything in {displayRoom} is in running order! If you need any electrical, plumbing, or room repair, lodge a request below.
                  </p>
                  <button
                    onClick={() => { setComplaintSubmitted(false); setShowComplaintModal(true); }}
                    style={{ background: '#C07660', color: 'white', border: 'none', padding: '12px 28px', borderRadius: 9999, fontSize: 14, fontWeight: 600, cursor: 'pointer', boxShadow: '0 4px 12px rgba(192, 118, 96, 0.2)' }}
                  >
                    + Lodge First Request
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  {realComplaints.map((item) => {
                    const normStatus = normalizeStatus(item.status);
                    const ticketNum = item.ticketNumber || (item._id ? `#HC-${String(item._id).slice(-4).toUpperCase()}` : '#HC-TICKET');
                    const filedDate = item.createdAt ? new Date(item.createdAt).toLocaleString('en-IN', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true,
                    }) : 'Recently logged';
                    const deptIcon = DEPT_ICONS[item.department] || '🔧';
                    const caretakerAssigned = item.assignedCaretaker || item.caretaker || (normStatus !== 'pending' ? 'Hostel Caretaker' : null);

                    return (
                      <div key={item._id || ticketNum} className="complaint-item-card" style={{ background: '#FFFFFF', borderRadius: 24, padding: 32, border: '1px solid var(--border-subtle)', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                              <span style={{ fontSize: 11, background: '#FAF8F5', border: '1px solid #E6E0D5', color: '#555', padding: '3px 10px', borderRadius: 9999, fontWeight: 700 }}>
                                {ticketNum}
                              </span>
                              <span style={{ fontSize: 12.5, fontWeight: 600, color: '#C07660' }}>
                                {deptIcon} {item.department || 'Maintenance'}
                              </span>
                            </div>
                            <h3 className="complaint-card-title">{item.description}</h3>
                            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                              Filed: {filedDate} • Location: {item.hostelNo || displayRoom}{item.roomNo ? ` (Rm ${item.roomNo})` : ''}
                            </p>
                          </div>
                          
                          <span 
                            className={`maintenance-status-badge ${normStatus}`}
                          >
                            {normStatus === 'resolved' ? '✓ Resolved & Closed' : normStatus === 'inprogress' ? '● In Progress' : '⏳ Pending Review'}
                          </span>
                        </div>

                        {/* 3-Stage Stepper - Canonical 2-tier responsive layout */}
                        <div className="maintenance-stepper-box">
                          <div className="stepper-dots-bar">
                            <div className="stepper-circle active">✓</div>
                            <div className={`stepper-connector-line ${normStatus !== 'pending' ? 'active' : ''}`} />
                            <div className={`stepper-circle ${normStatus !== 'pending' ? 'active' : ''}`}>
                              {normStatus === 'resolved' ? '✓' : '2'}
                            </div>
                            <div className={`stepper-connector-line ${normStatus === 'resolved' ? 'active' : ''}`} />
                            <div className={`stepper-circle ${normStatus === 'resolved' ? 'active' : ''}`}>
                              {normStatus === 'resolved' ? '✓' : '3'}
                            </div>
                          </div>

                          <div className="stepper-labels-bar">
                            <span className="step-lbl active">1. Registered</span>
                            <span className={`step-lbl ${normStatus !== 'pending' ? 'active' : ''}`}>2. Assigned</span>
                            <span className={`step-lbl ${normStatus === 'resolved' ? 'active' : ''}`}>3. Resolved</span>
                          </div>

                          {caretakerAssigned && normStatus !== 'pending' && (
                            <div className="stepper-caretaker-badge">
                              <span>🛠️ Caretaker:</span>
                              <strong>{caretakerAssigned}</strong>
                            </div>
                          )}
                        </div>

                        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                          {normStatus === 'resolved'
                            ? '✓ This living space maintenance request has been resolved and verified by hostel staff.'
                            : normStatus === 'inprogress'
                            ? 'Caretaker is attending to this request. Estimated resolution window: Within 24 hours.'
                            : 'Your ticket has been logged into the queue. A caretaker will be assigned shortly.'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              VIEW 5: SUPPORT CHAT (E2EE)
             ========================================================================= */}
          {activeTab === 'chat' && (
            <div className="detailed-view-container">
              <div className="section-head">
                <h2>HostelCare Encrypted Chat</h2>
                <p>Real-time end-to-end encrypted messaging with Hostel Warden, Super Admin & Caretaker.</p>
              </div>

              <div style={{ background: '#FFFFFF', borderRadius: 24, border: '1px solid var(--border-subtle)', overflow: 'hidden', display: 'flex', flexDirection: 'column', height: 480 }}>
                {/* Chat Header */}
                <div style={{ background: '#FAF8F5', borderBottom: '1px solid #EFEAE0', padding: '14px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h4 className="chat-header-title">Hostel Caretaker & Admin Line</h4>
                    <span style={{ fontSize: 12, color: '#9C5B49' }}>● Online • AES-256-GCM Secured</span>
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Ticket #HC-2051</span>
                </div>

                {/* Messages Body */}
                <div style={{ flex: 1, padding: 24, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      style={{
                        alignSelf: msg.sender === 'student' ? 'flex-end' : 'flex-start',
                        maxWidth: '75%',
                        background: msg.sender === 'student' ? '#F9EBE6' : '#F6F3EC',
                        borderRadius: 18,
                        padding: '12px 18px',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#9C5B49', marginBottom: 4 }}>{msg.senderName}</div>
                      <div className="chat-msg-text">{msg.text}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'right', marginTop: 4 }}>
                        {msg.time} {msg.sender === 'student' && '✓✓'}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Input Bar */}
                <form onSubmit={handleSendMessage} style={{ padding: 16, background: '#FAF8F5', borderTop: '1px solid #EFEAE0', display: 'flex', gap: 12 }}>
                  <input
                    type="text"
                    value={inputMsg}
                    onChange={(e) => setInputMsg(e.target.value)}
                    placeholder="Type message to Caretaker or Warden..."
                    style={{ flex: 1, padding: '12px 18px', borderRadius: 9999, border: '1px solid #F4D3C9', outline: 'none', fontSize: 14 }}
                  />
                  <button
                    type="submit"
                    style={{ background: '#C07660', color: 'white', border: 'none', padding: '0 24px', borderRadius: 9999, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
                  >
                    Send
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* =========================================================================
              VIEW 6: SUPER ADMIN SUITE (GUARDED)
             ========================================================================= */}
          {activeTab === 'admin' && (
            currentUserRole !== 'admin' ? (
              <div className="detailed-view-container">
                <div style={{ background: '#FFFFFF', borderRadius: 24, padding: 44, border: '1px solid #FEE2E2', textAlign: 'center', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
                  <div style={{ fontSize: 44, marginBottom: 12 }}>🔒</div>
                  <h3 style={{ fontFamily: 'var(--font-serif)', color: '#DC2626', margin: '0 0 8px', fontSize: 24 }}>Restricted Super Admin Area</h3>
                  <p style={{ color: 'var(--text-secondary)', maxWidth: 480, margin: '0 auto 24px', fontSize: 14, lineHeight: 1.5 }}>
                    Students do not have access to this section. Hardware device registries, audit logs, and push broadcast systems are strictly restricted to Wardens & Super Admins.
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
                    <WhatsAppBackButton
                      onClick={() => handleTabSwitch('home')}
                      title="Return to Student Home"
                      label="Return to Home"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="detailed-view-container">
                <div className="section-head" style={{ marginBottom: 20 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
                    <div>
                      <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 28, margin: '0 0 6px', color: 'var(--text-primary)' }}>Super Admin Command Suite</h2>
                      <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>Real-time hardware registry, emergency FCM push broadcast, and campus operations.</p>
                    </div>
                    <div style={{ display: 'flex', gap: 10 }}>
                      <span style={{ background: '#F9EBE6', color: '#9C5B49', padding: '6px 14px', borderRadius: 9999, fontSize: 12.5, fontWeight: 600, border: '1px solid #F4D3C9' }}>
                        ● RBAC SuperAdmin Active
                      </span>
                    </div>
                  </div>
                </div>

                {/* Sub-navigation tabs in Warm Linen Pill style */}
                <div style={{ display: 'inline-flex', background: 'var(--bg-subtle, #EBE6DC)', padding: 5, borderRadius: 9999, border: '1px solid var(--border-subtle, #DFD9CE)', gap: 4, marginBottom: 28 }}>
                  <button
                    onClick={() => setAdminSubTab('overview')}
                    style={{
                      border: 'none',
                      background: adminSubTab === 'overview' ? 'var(--bg-card, #FFFFFF)' : 'transparent',
                      color: adminSubTab === 'overview' ? 'var(--text-primary)' : 'var(--text-muted)',
                      padding: '7px 18px',
                      borderRadius: 9999,
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                      boxShadow: adminSubTab === 'overview' ? '0 2px 8px rgba(0,0,0,0.06)' : 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    Control Overview
                  </button>
                  <button
                    onClick={() => setAdminSubTab('broadcast')}
                    style={{
                      border: 'none',
                      background: adminSubTab === 'broadcast' ? 'var(--bg-card, #FFFFFF)' : 'transparent',
                      color: adminSubTab === 'broadcast' ? 'var(--text-primary)' : 'var(--text-muted)',
                      padding: '7px 18px',
                      borderRadius: 9999,
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                      boxShadow: adminSubTab === 'broadcast' ? '0 2px 8px rgba(0,0,0,0.06)' : 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    Instant FCM Broadcast
                  </button>
                  <button
                    onClick={() => setAdminSubTab('sessions')}
                    style={{
                      border: 'none',
                      background: adminSubTab === 'sessions' ? 'var(--bg-card, #FFFFFF)' : 'transparent',
                      color: adminSubTab === 'sessions' ? 'var(--text-primary)' : 'var(--text-muted)',
                      padding: '7px 18px',
                      borderRadius: 9999,
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                      boxShadow: adminSubTab === 'sessions' ? '0 2px 8px rgba(0,0,0,0.06)' : 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    Active Sessions ({sessionsData.length})
                  </button>
                </div>

                {/* TAB 1: OVERVIEW METRIC CARDS */}
                {adminSubTab === 'overview' && (
                  <div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20, marginBottom: 28 }}>
                      <div style={{ background: 'var(--bg-card)', borderRadius: 24, padding: '24px 28px', border: '1px solid var(--border-subtle)', boxShadow: '0 2px 12px rgba(0,0,0,0.02)' }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Enrolled Residents</div>
                        <div style={{ fontFamily: 'var(--font-serif)', fontSize: 32, fontWeight: 600, color: 'var(--text-primary)', margin: '8px 0 4px' }}>1,280</div>
                        <div style={{ fontSize: 12.5, color: 'var(--accent-terracotta, #9C5B49)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>●</span> Active across 4 Hostel Blocks
                        </div>
                      </div>

                      <div style={{ background: 'var(--bg-card)', borderRadius: 24, padding: '24px 28px', border: '1px solid var(--border-subtle)', boxShadow: '0 2px 12px rgba(0,0,0,0.02)' }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Hardware Devices Paired</div>
                        <div style={{ fontFamily: 'var(--font-serif)', fontSize: 32, fontWeight: 600, color: 'var(--text-primary)', margin: '8px 0 4px' }}>1,420</div>
                        <div style={{ fontSize: 12.5, color: 'var(--accent-terracotta, #9C5B49)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>●</span> FCM Push Active & Subscribed
                        </div>
                      </div>

                      <div style={{ background: 'var(--bg-card)', borderRadius: 24, padding: '24px 28px', border: '1px solid var(--border-subtle)', boxShadow: '0 2px 12px rgba(0,0,0,0.02)' }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Maintenance Queue</div>
                        <div style={{ fontFamily: 'var(--font-serif)', fontSize: 32, fontWeight: 600, color: 'var(--text-primary)', margin: '8px 0 4px' }}>1 In Progress</div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Tube-light replacement • Caretaker Ramesh</div>
                      </div>

                      <div style={{ background: 'var(--bg-card)', borderRadius: 24, padding: '24px 28px', border: '1px solid var(--border-subtle)', boxShadow: '0 2px 12px rgba(0,0,0,0.02)' }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Cloud API Status</div>
                        <div style={{ fontFamily: 'var(--font-serif)', fontSize: 32, fontWeight: 600, color: 'var(--text-primary)', margin: '8px 0 4px' }}>99.98%</div>
                        <div style={{ fontSize: 12.5, color: 'var(--accent-terracotta, #9C5B49)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>●</span> EC2 Production Node Healthy
                        </div>
                      </div>
                    </div>

                    {/* Quick Access Card */}
                    <div style={{ background: 'var(--bg-card)', borderRadius: 24, padding: '28px 32px', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 20 }}>
                      <div>
                        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 20, margin: '0 0 6px', color: 'var(--text-primary)' }}>Full Granular Super Admin Suite</h3>
                        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13.5 }}>Access pilot testing, user provisioning, closed beta management, and sub-admin delegation.</p>
                      </div>
                      <a 
                        href="/superadmin"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#C07660', color: '#FFFFFF', textDecoration: 'none', padding: '10px 22px', borderRadius: 9999, fontWeight: 600, fontSize: 13.5 }}
                      >
                        <span>Launch Advanced Console</span>
                        <span>→</span>
                      </a>
                    </div>
                  </div>
                )}

                {/* TAB 2: INSTANT FCM BROADCAST */}
                {adminSubTab === 'broadcast' && (
                  <div style={{ background: 'var(--bg-card)', borderRadius: 24, padding: 32, border: '1px solid var(--border-subtle)', maxWidth: 720 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
                      <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--primary-matcha-soft, #F9EBE6)', color: 'var(--accent-terracotta, #9C5B49)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
                      </div>
                      <div>
                        <h3 style={{ margin: 0, fontSize: 18, color: 'var(--text-primary)' }}>Emergency Push Dispatcher</h3>
                        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>High-priority lockscreen notifications delivered instantly via Firebase Cloud Messaging.</p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                      <div>
                        <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Target Resident Audience</label>
                        <select 
                          value={broadcastTarget}
                          onChange={(e) => setBroadcastTarget(e.target.value)}
                          style={{ width: '100%', padding: '10px 14px', borderRadius: 12, border: '1px solid var(--border-subtle)', background: 'var(--bg-subtle)', fontSize: 14, color: 'var(--text-primary)', outline: 'none' }}
                        >
                          <option value="all">All Enrolled Residents (1,280 Devices)</option>
                          <option value="bh8">Block BH-8 Boys Hostel (320 Residents)</option>
                          <option value="gh1">Block GH-1 Girls Hostel (280 Residents)</option>
                          <option value="staff">Hostel Caretakers &amp; Wardens Only</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Notification Title</label>
                        <input 
                          type="text"
                          value={broadcastTitle}
                          onChange={(e) => setBroadcastTitle(e.target.value)}
                          style={{ width: '100%', padding: '10px 14px', borderRadius: 12, border: '1px solid var(--border-subtle)', background: 'var(--bg-subtle)', fontSize: 14, color: 'var(--text-primary)', outline: 'none', boxSizing: 'border-box' }}
                        />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Broadcast Message</label>
                        <textarea 
                          rows={3}
                          value={broadcastBody}
                          onChange={(e) => setBroadcastBody(e.target.value)}
                          style={{ width: '100%', padding: '10px 14px', borderRadius: 12, border: '1px solid var(--border-subtle)', background: 'var(--bg-subtle)', fontSize: 14, color: 'var(--text-primary)', outline: 'none', resize: 'vertical', boxSizing: 'border-box' }}
                        />
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                        <span style={{ fontSize: 12.5, color: '#7D7F7A' }}>Instant push bypasses silent mode on Android.</span>
                        <button
                          onClick={() => {
                            setBroadcastSent(true);
                            if (typeof triggerToast === 'function') {
                              triggerToast('Emergency broadcast delivered to 1,280 devices successfully!', 'success');
                            }
                            setTimeout(() => setBroadcastSent(false), 3000);
                          }}
                          style={{ background: broadcastSent ? '#9C5B49' : '#C07660', color: 'white', border: 'none', padding: '11px 26px', borderRadius: 9999, fontSize: 14, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s ease' }}
                        >
                          {broadcastSent ? '✓ Dispatched Successfully' : 'Send Instant Broadcast'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: ACTIVE SESSIONS (WARM LINEN CARDS) */}
                {adminSubTab === 'sessions' && (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                      <p style={{ margin: 0, fontSize: 13.5, color: '#7D7F7A' }}>
                        Showing {sessionsData.length} live hardware and browser sessions across the campus network.
                      </p>
                      <button 
                        onClick={() => {
                          setSessionsData([
                            { id: 'sess_1', user: 'SA-2026-001', name: 'Master Super Admin', role: 'superadmin', device: 'Edge on Windows', ip: '172.18.0.1', status: 'active', time: 'Just now' },
                            { id: 'sess_2', user: '24E101A63', name: 'Bhavya Arnav', role: 'student', device: 'Android App (FCM)', ip: '172.18.0.1', status: 'active', time: '12m ago' },
                            { id: 'sess_3', user: '24E122A11', name: 'Om Verma', role: 'student', device: 'Android App (FCM)', ip: '172.18.0.1', status: 'active', time: '35m ago' },
                            { id: 'sess_4', user: '24E114B14', name: 'Rakesh Sharma', role: 'student', device: 'Chrome on macOS', ip: '172.18.0.1', status: 'active', time: '1h ago' },
                          ]);
                          if (typeof triggerToast === 'function') triggerToast('Hardware session registry refreshed', 'info');
                        }}
                        style={{ background: '#FAF8F4', border: '1px solid #E6E0D5', borderRadius: 9999, padding: '6px 14px', fontSize: 12.5, color: '#575854', cursor: 'pointer', fontWeight: 600 }}
                      >
                        ↻ Refresh Registry
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {sessionsData.map((sess) => (
                        <div 
                          key={sess.id}
                          style={{
                            background: '#FFFFFF',
                            borderRadius: 20,
                            padding: '20px 28px',
                            border: '1px solid #E6E0D5',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 16,
                            boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                            <div style={{ width: 44, height: 44, borderRadius: 14, background: '#FAF8F4', border: '1px solid #E6E0D5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#575854', fontSize: 18 }}>
                              {sess.device.includes('Android') ? '📱' : '💻'}
                            </div>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>{sess.user}</span>
                                <span style={{ fontSize: 11.5, background: sess.role === 'superadmin' ? '#FAF2EE' : '#F9EBE6', color: sess.role === 'superadmin' ? '#C9826D' : '#9C5B49', padding: '2px 8px', borderRadius: 9999, fontWeight: 600, border: `1px solid ${sess.role === 'superadmin' ? '#F4D3C9' : '#F4D3C9'}` }}>
                                  {sess.role.toUpperCase()}
                                </span>
                              </div>
                              <div style={{ fontSize: 13, color: '#7D7F7A', marginTop: 3 }}>
                                {sess.name} • {sess.device} • IP: {sess.ip}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                            <div style={{ textAlign: 'right' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#9C5B49', fontWeight: 600 }}>
                                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#C07660' }}></span>
                                Active
                              </span>
                              <div style={{ fontSize: 11.5, color: '#8E8F8A', marginTop: 2 }}>{sess.time}</div>
                            </div>

                            <button
                              onClick={() => {
                                setSessionsData((prev) => prev.filter((s) => s.id !== sess.id));
                                if (typeof triggerToast === 'function') triggerToast(`Session for ${sess.user} revoked`, 'info');
                              }}
                              style={{
                                background: '#FFF1ED',
                                color: '#C9826D',
                                border: '1px solid #F4D3C9',
                                borderRadius: 9999,
                                padding: '6px 16px',
                                fontSize: 12.5,
                                fontWeight: 600,
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              Revoke
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          )}
        </main>
      </div>

      {/* MODAL: QR GATE PASS */}
      {showQrModal && (
        <div className="modal-overlay" onClick={() => setShowQrModal(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close-btn" onClick={() => setShowQrModal(false)}>×</button>
            <span className="tactile-pill-badge">VERIFIED DIGITAL PASS</span>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 24, margin: '14px 0 6px', color: 'var(--text-primary)' }}>Campus Security Gate Pass</h3>
            <p style={{ margin: '0 0 24px', fontSize: 13.5, color: 'var(--text-secondary)' }}>Show this screen to security officer at {displayHostel ? `${displayHostel} Gate` : 'Campus Security Gate'}.</p>

            <div style={{ background: 'var(--bg-subtle, #FAF8F5)', borderRadius: 20, padding: 24, textAlign: 'center', border: '1px dashed var(--border-subtle, #F4D3C9)' }}>
              <div style={{ width: 140, height: 140, margin: '0 auto 16px', background: 'var(--accent-terracotta, #C07660)', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FAF7F2', fontSize: 12, fontWeight: 700 }}>
                [QR CODE VERIFIED]
              </div>
              <strong style={{ fontSize: 16, color: 'var(--text-primary)', display: 'block' }}>{displayName} • {displayRoom}</strong>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Valid till 09:30 PM • {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: FILE COMPLAINT */}
      {showComplaintModal && (
        <div className="modal-overlay" onClick={() => setShowComplaintModal(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close-btn" onClick={() => setShowComplaintModal(false)}>×</button>
            <h3 className="modal-title" style={{ fontFamily: 'var(--font-serif)', fontSize: 24, margin: '0 0 16px', color: 'var(--text-primary)' }}>File Living Space Request</h3>
            
            {complaintSubmitted ? (
              <div style={{ textAlign: 'center', padding: '24px 0' }}>
                <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#F9EBE6', color: '#9C5B49', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, margin: '0 auto 16px' }}>✓</div>
                <h4 style={{ margin: '0 0 6px', fontSize: 20, fontFamily: 'var(--font-serif)', color: 'var(--text-primary)' }}>Request Lodged!</h4>
                <p style={{ fontSize: 13.5, color: 'var(--text-muted)', margin: '0 0 24px' }}>Caretaker has been notified and ticket is registered in the live pipeline.</p>
                <button 
                  onClick={() => { setComplaintSubmitted(false); setShowComplaintModal(false); }}
                  style={{ background: '#C07660', color: 'white', border: 'none', padding: '12px 32px', borderRadius: 9999, fontSize: 14, fontWeight: 600, cursor: 'pointer', boxShadow: '0 4px 12px rgba(192, 118, 96, 0.2)' }}
                >
                  View in Pipeline →
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateComplaint}>
                <div style={{ marginBottom: 16 }}>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>Category / Department</label>
                  <select 
                    value={newComplaintDept} 
                    onChange={(e) => setNewComplaintDept(e.target.value)}
                    style={{ width: '100%', padding: '12px 14px', borderRadius: 12, border: '1px solid var(--border-subtle, #F4D3C9)', background: 'var(--bg-card, #FFFFFF)', color: 'var(--text-primary)', fontSize: 14, outline: 'none', fontWeight: 500 }}
                  >
                    <option value="Electrical">⚡ Electrical (Tube-light, Fan, Switchboard, AC)</option>
                    <option value="Plumbing">🚰 Plumbing (Tap, Flush, Leakage, Geyser)</option>
                    <option value="Carpentry">🔨 Carpentry (Bed, Study Table, Door Lock, Almirah)</option>
                    <option value="Civil">🧱 Civil (Wall Seepage, Tile, Window Glass)</option>
                    <option value="Mess">🍲 Mess (Food Quality, Hygiene, Dining Hall)</option>
                    <option value="Other">🔧 Other Maintenance</option>
                  </select>
                </div>
                <div style={{ marginBottom: 20 }}>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>Description</label>
                  <textarea 
                    rows={4} 
                    value={newComplaintDesc}
                    onChange={(e) => setNewComplaintDesc(e.target.value)}
                    placeholder="Describe the issue in detail (e.g. Study table tube-light is flickering and needs replacement)..." 
                    style={{ width: '100%', padding: '12px 14px', borderRadius: 12, border: '1px solid var(--border-subtle, #F4D3C9)', background: 'var(--bg-card, #FFFFFF)', color: 'var(--text-primary)', fontSize: 14, outline: 'none', resize: 'vertical', boxSizing: 'border-box' }} 
                  />
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'block', marginTop: 4 }}>
                    Logged for: <strong>{displayName}</strong> • <strong>{displayRoom}</strong>
                  </span>
                </div>
                <button 
                  type="submit" 
                  disabled={isSubmittingComplaint}
                  style={{ width: '100%', background: isSubmittingComplaint ? '#DDA090' : '#C07660', color: 'white', border: 'none', padding: '13px', borderRadius: 14, fontWeight: 600, fontSize: 14, cursor: isSubmittingComplaint ? 'not-allowed' : 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(192, 118, 96, 0.2)' }}
                >
                  {isSubmittingComplaint ? 'Submitting to Caretaker...' : 'Submit Request →'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    
      {/* MODAL: 100% NOTIFICATION BATTERY OPTIMIZATION GUIDE */}
      {showBatteryGuide && (
        <div className="modal-overlay" onClick={() => setShowBatteryGuide(false)}>
          <div className="modal-sheet" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
            <button className="modal-close-btn" onClick={() => setShowBatteryGuide(false)}>×</button>
            <span style={{ fontSize: 11, background: '#F9EBE6', color: '#9C5B49', padding: '4px 10px', borderRadius: 9999, fontWeight: 700 }}>
              ANDROID DOZE & BATTERY GUIDE
            </span>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 22, margin: '14px 0 6px', color: 'var(--text-primary)' }}>
              Ensure 100% On-Time Meal Notifications
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              On Sundays &amp; idle hours, brands like Xiaomi, Vivo, Oppo, Realme, and Samsung kill background sockets to save battery. Follow these 2 quick steps for your phone:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '60vh', overflowY: 'auto', paddingRight: 4 }}>
              {/* Xiaomi / POCO / Redmi */}
              <div style={{ background: 'var(--bg-subtle, #FAF8F5)', border: '1px solid var(--border-subtle, #E6E0D5)', borderRadius: 14, padding: '12px 16px' }}>
                <div style={{ fontWeight: 700, fontSize: 13.5, color: '#D97706', marginBottom: 4 }}>
                  📱 Xiaomi / POCO / Redmi (MIUI / HyperOS)
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  <li>Long press <strong>HostelCare</strong> icon ➔ tap <strong>App Info (ℹ️)</strong>.</li>
                  <li>Go to <strong>Battery Saver</strong> ➔ Select <strong>"No restrictions"</strong>.</li>
                  <li>Enable <strong>Autostart</strong> toggle ➔ tap OK.</li>
                </ul>
              </div>

              {/* Vivo / iQOO */}
              <div style={{ background: 'var(--bg-subtle, #FAF8F5)', border: '1px solid var(--border-subtle, #E6E0D5)', borderRadius: 14, padding: '12px 16px' }}>
                <div style={{ fontWeight: 700, fontSize: 13.5, color: '#2563EB', marginBottom: 4 }}>
                  📱 Vivo / iQOO (Funtouch OS / OriginOS)
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  <li>Go to phone <strong>Settings</strong> ➔ <strong>Battery</strong>.</li>
                  <li>Tap <strong>Background power consumption</strong> ➔ select <strong>HostelCare</strong> ➔ choose <strong>"High background power usage"</strong>.</li>
                  <li>Go to <strong>Settings ➔ Applications ➔ Autostart</strong> ➔ turn <strong>HostelCare ON</strong>.</li>
                </ul>
              </div>

              {/* Oppo / Realme / OnePlus */}
              <div style={{ background: 'var(--bg-subtle, #FAF8F5)', border: '1px solid var(--border-subtle, #E6E0D5)', borderRadius: 14, padding: '12px 16px' }}>
                <div style={{ fontWeight: 700, fontSize: 13.5, color: '#059669', marginBottom: 4 }}>
                  📱 Oppo / Realme / OnePlus (ColorOS / OxygenOS)
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  <li>Long press <strong>HostelCare</strong> icon ➔ <strong>App info</strong> ➔ <strong>Battery usage</strong>.</li>
                  <li>Enable <strong>"Allow background activity"</strong> and <strong>"Allow auto-launch"</strong>.</li>
                </ul>
              </div>

              {/* Samsung */}
              <div style={{ background: 'var(--bg-subtle, #FAF8F5)', border: '1px solid var(--border-subtle, #E6E0D5)', borderRadius: 14, padding: '12px 16px' }}>
                <div style={{ fontWeight: 700, fontSize: 13.5, color: '#7C3AED', marginBottom: 4 }}>
                  📱 Samsung (One UI)
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  <li>Phone <strong>Settings ➔ Apps ➔ HostelCare ➔ Battery</strong> ➔ select <strong>"Unrestricted"</strong>.</li>
                  <li>Under <strong>Device care ➔ Battery ➔ Background usage limits</strong>, ensure HostelCare is not in "Deep sleeping apps".</li>
                </ul>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowBatteryGuide(false)}
              style={{ marginTop: 16, width: '100%', background: '#C07660', color: 'white', border: 'none', padding: '10px', borderRadius: 9999, fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}
            >
              Got it! My alerts are protected ✓
            </button>
          </div>
        </div>
      )}

      {/* MODAL: RESIDENT SIGN IN */}
      {showLoginModal && (
        <div className="modal-overlay" onClick={() => setShowLoginModal(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close-btn" onClick={() => setShowLoginModal(false)}>×</button>
            <span style={{ fontSize: 11, background: '#F9EBE6', color: '#9C5B49', padding: '4px 10px', borderRadius: 9999, fontWeight: 700 }}>RESIDENT AUTHENTICATION</span>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 24, margin: '14px 0 6px', color: 'var(--text-primary)' }}>Sign In to HostelCare</h3>
            <p style={{ margin: '0 0 20px', fontSize: 13.5, color: 'var(--text-secondary)' }}>Access your official room allocation and personal maintenance tickets.</p>

            <form onSubmit={handleAuthSubmit}>
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-primary)' }}>Registration Number</label>
                <input 
                  type="text" 
                  placeholder="e.g. 2021BCS001" 
                  value={loginRegNum} 
                  onChange={(e) => setLoginRegNum(e.target.value)}
                  style={{ width: '100%', padding: '12px 14px', borderRadius: 12, border: '1px solid var(--border-subtle, #E6E0D5)', background: 'var(--bg-card, #FAF8F5)', color: 'var(--text-primary)', fontSize: 14, outline: 'none' }}
                />
              </div>
              <div style={{ marginBottom: 24 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-primary)' }}>Password</label>
                <input 
                  type="password" 
                  placeholder="••••••••" 
                  value={loginPassword} 
                  onChange={(e) => setLoginPassword(e.target.value)}
                  style={{ width: '100%', padding: '12px 14px', borderRadius: 12, border: '1px solid var(--border-subtle, #E6E0D5)', background: 'var(--bg-card, #FAF8F5)', color: 'var(--text-primary)', fontSize: 14, outline: 'none' }}
                />
              </div>
              <button 
                type="submit" 
                disabled={loginLoading}
                style={{ width: '100%', background: '#C07660', color: 'white', border: 'none', padding: '12px', borderRadius: 9999, fontSize: 14, fontWeight: 600, cursor: loginLoading ? 'not-allowed' : 'pointer' }}
              >
                {loginLoading ? 'Signing In...' : 'Sign In →'}
              </button>
            </form>
          </div>
        </div>
      )}

</div>
  );
}        

