import React from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'
import { useThemeStore } from '../store/themeStore'
import { Sun, Moon, LogOut, Menu, X, Wallet, User as UserIcon, BookOpen, Settings, Bell, Check, CheckCircle, AlertTriangle, AlertCircle, ChevronDown } from 'lucide-react'
import API from '../services/api'
import { ensureHttps } from '../utils/urls'
import { useNotifications } from '../context/NotificationContext'
import { NotificationDropdown } from './NotificationDropdown'
import { UserProfileDropdown } from './UserProfileDropdown'
import { TEACHER_NAV_ITEMS, STUDENT_NAV_ITEMS, ADMIN_NAV_ITEMS } from './navigation/dashboardNavConfig'
import { useResponsiveNav } from '../hooks/useResponsiveNav'

const getNotificationType = (title: string, message: string): 'success' | 'warning' | 'error' | 'info' => {
  const text = (title + ' ' + message).toLowerCase()
  if (text.includes('خطأ') || text.includes('فشل') || text.includes('رفض') || text.includes('منتهي') || text.includes('انتهى') || text.includes('error') || text.includes('fail') || text.includes('reject')) {
    return 'error'
  }
  if (text.includes('تنبيه') || text.includes('تحذير') || text.includes('قريبا') || text.includes('شارف') || text.includes('warning') || text.includes('alert')) {
    return 'warning'
  }
  if (text.includes('نجاح') || text.includes('تم ') || text.includes('تفعيل') || text.includes('موافقة') || text.includes('سداد') || text.includes('دفع') || text.includes('success')) {
    return 'success'
  }
  return 'info'
}

export default function Navbar() {
  const { isLoggedIn, user, logout } = useAuthStore()
  const { theme, toggleTheme } = useThemeStore()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)
  const [isScrolled, setIsScrolled] = React.useState(false)

  // Scroll detection
  React.useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 20) {
        setIsScrolled(true)
      } else {
        setIsScrolled(false)
      }
    }
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  // Notifications States & Logic (consumed from global context)
  const { unreadCount } = useNotifications()
  const [showNotifDropdown, setShowNotifDropdown] = React.useState(false)
  const [showProfileDropdown, setShowProfileDropdown] = React.useState(false)
  const notifRef = React.useRef<HTMLDivElement>(null)
  const profileDropdownRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifDropdown(false)
      }
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(event.target as Node)) {
        setShowProfileDropdown(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
    }
  }, [])

  React.useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      document.body.style.position = '';
      document.documentElement.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
      document.body.style.position = '';
      document.documentElement.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
    setMobileMenuOpen(false)
  }

  const getHomePath = () => {
    if (!isLoggedIn || !user) return '/'
    if (user.role === 'admin') return '/admin/dashboard'
    if (user.role === 'teacher') return '/teacher/dashboard'
    if (user.role === 'student') return '/student/dashboard'
    return '/'
  }

  // Determine active configuration for Teacher, Student, or Admin
  const activeRoleConfig = React.useMemo(() => {
    if (!isLoggedIn || !user) return null
    if (user.role === 'teacher') return TEACHER_NAV_ITEMS
    if (user.role === 'student') return STUDENT_NAV_ITEMS
    if (user.role === 'admin') {
      const isSuper = !!user.is_super_admin || !!user.is_super
      const hasPerm = (perm: string) => isSuper || (!!user.permissions && user.permissions.includes(perm))
      return ADMIN_NAV_ITEMS.filter(item => !item.permission || hasPerm(item.permission))
    }
    return null
  }, [isLoggedIn, user])

  // Shared responsive navigation engine
  const {
    visibleItems,
    overflowItems,
    hasActiveOverflow,
    containerRef: responsiveNavContainerRef,
    measureContainerRef,
  } = useResponsiveNav({
    items: activeRoleConfig || [],
    currentPath: location.pathname,
    safetyBuffer: 12,
  })

  const isLinkActive = (path: string) => {
    if (path === '/' || path === '/teacher/dashboard' || path === '/student/dashboard' || path === '/admin/dashboard') {
      return location.pathname === path
    }
    return location.pathname === path || location.pathname.startsWith(path + '/')
  }

  const navLink = (to: string, label: string, key?: string) => {
    const active = isLinkActive(to)
    return (
      <Link 
        key={key || to}
        to={to} 
        onClick={() => setMobileMenuOpen(false)}
        className={`font-bold text-[14px] lg:text-[15px] transition-all duration-200 relative py-1 px-3 whitespace-nowrap shrink-0 flex flex-col items-center group ${
          active 
            ? 'text-[var(--text-color)] font-extrabold' 
            : 'text-[var(--text-secondary)] hover:text-[var(--text-color)]'
        }`}
      >
        <span>{label}</span>
        {active && (
          <span className="absolute -bottom-1.5 w-6 h-[3px] bg-gradient-to-r from-[var(--primary-color)] to-[var(--accent-color)] rounded-full shadow-[0_0_8px_var(--glow-color)]" />
        )}
      </Link>
    )
  }

  // Desktop navigation links renderer: Adapts to available width
  const renderDesktopNavLinks = () => {
    if (!isLoggedIn || !user) {
      return (
        <>
          {navLink("/", "الرئيسية")}
          {navLink("/departments", "الأقسام")}
          {navLink("/courses", "الكورسات")}
          {navLink("/teachers", "المعلمون")}
          {navLink("/exams", "الامتحانات")}
        </>
      )
    }

    if (activeRoleConfig) {
      return (
        <>
          {visibleItems.map((item) => navLink(item.to, item.label, item.id))}
        </>
      )
    }

    return null
  }

  // Mobile drawer links renderer: Always renders ALL links for the user
  const renderMobileNavLinks = () => {
    if (!isLoggedIn || !user) {
      return (
        <>
          {navLink("/", "الرئيسية")}
          {navLink("/departments", "الأقسام")}
          {navLink("/courses", "الكورسات")}
          {navLink("/teachers", "المعلمون")}
          {navLink("/exams", "الامتحانات")}
        </>
      )
    }

    if (activeRoleConfig) {
      return (
        <>
          {activeRoleConfig.map((item) => navLink(item.to, item.label, `mob-${item.id}`))}
        </>
      )
    }

    return null
  }

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-[1000] px-3 sm:px-6 pt-3 sm:pt-4 pointer-events-none transition-all duration-300">
        <div className="max-w-[1180px] w-full mx-auto pointer-events-auto">
          <nav className="navbar-floating-capsule backdrop-blur-xl px-4 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4 transition-colors">
            
            {/* Logo Section */}
            <div className="flex items-center shrink-0">
              <Link to={getHomePath()} className="flex items-center gap-2.5 sm:gap-3 hover:opacity-95 transition-opacity">
                <img 
                  src="/logo.png" 
                  alt="شعار خطوتك" 
                  className="h-9 w-9 sm:h-[38px] sm:w-[38px] object-contain shrink-0 drop-shadow-[0_0_8px_rgba(109,93,252,0.3)]"
                />
                <span className="text-[19px] sm:text-[22px] font-black tracking-tight select-none leading-none flex items-center gap-1.5">
                  <span className="text-[var(--text-secondary)]">منصة</span>
                  <span className="text-transparent bg-clip-text bg-gradient-to-l from-[#a99bff] to-[var(--primary-color)]">خطوتك</span>
                </span>
              </Link>
            </div>

            {/* Centered Navigation Links */}
            <div 
              ref={activeRoleConfig ? responsiveNavContainerRef : undefined}
              className="hidden md:flex flex-row flex-nowrap items-center justify-center gap-3 lg:gap-5 overflow-hidden whitespace-nowrap py-1 mx-2 flex-1 min-w-0"
            >
              {renderDesktopNavLinks()}
            </div>

            {/* User Controls & Mobile Toggle */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              
              {/* Notifications Bell */}
              {isLoggedIn && (
                <div className="relative shrink-0" ref={notifRef}>
                  <button
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setShowNotifDropdown(!showNotifDropdown);
                    }}
                    onClick={(e) => e.preventDefault()}
                    className="w-9 h-9 rounded-full bg-[var(--card-inner-bg)] hover:bg-[var(--border-color)]/30 border border-[var(--border-color)] flex items-center justify-center shrink-0 cursor-pointer text-[var(--text-color)] relative transition-all duration-200"
                    title="الإشعارات"
                    aria-label="الإشعارات"
                  >
                    <Bell className="h-4 w-4 text-[var(--primary-color)] stroke-[2]" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 bg-rose-500 text-white font-bold text-[9px] w-4 h-4 flex items-center justify-center rounded-full border border-[var(--navbar-bg)] animate-pulse">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {showNotifDropdown && (
                    <NotificationDropdown onClose={() => setShowNotifDropdown(false)} alignRight={true} />
                  )}
                </div>
              )}

              {/* Theme Toggle Button */}
              <button
                onClick={toggleTheme}
                className="w-9 h-9 rounded-full bg-[var(--card-inner-bg)] hover:bg-[var(--border-color)]/30 border border-[var(--border-color)] flex items-center justify-center shrink-0 cursor-pointer text-[var(--text-color)] transition-all"
                title="تغيير المظهر"
                aria-label="تغيير المظهر"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400 stroke-[2]" /> : <Moon className="h-4 w-4 text-[var(--primary-color)] stroke-[2]" />}
              </button>

              {/* Auth Buttons */}
              <div className="hidden sm:flex items-center gap-2 shrink-0">
                {isLoggedIn && user ? (
                  <div className="flex items-center gap-2">
                    {user.role === 'student' && user.wallet && (
                      <div className="flex items-center gap-1.5 px-3 py-1 bg-[var(--primary-color)]/10 border border-[var(--primary-color)]/20 rounded-full text-[var(--accent-color)] text-xs font-bold shadow-sm shrink-0">
                        <Wallet className="h-3.5 w-3.5 shrink-0 text-[var(--accent-color)]" />
                        <span className="whitespace-nowrap">{user.wallet.balance} ج.م</span>
                      </div>
                    )}
                    
                    <div className="relative shrink-0" ref={profileDropdownRef}>
                      <button
                        data-profile-toggle="true"
                        onClick={(e) => {
                          e.preventDefault();
                          const nextState = !showProfileDropdown;
                          setShowProfileDropdown(nextState);
                        }}
                        className={`flex items-center gap-2 px-3 py-1.5 bg-[var(--card-inner-bg)] hover:bg-[var(--border-color)]/30 border rounded-full text-xs font-bold transition cursor-pointer text-[var(--text-color)] shrink-0 ${
                          hasActiveOverflow
                            ? 'border-[var(--primary-color)]/50 bg-[var(--primary-color)]/10 shadow-[0_0_12px_var(--glow-color)]'
                            : 'border-[var(--border-color)]'
                        }`}
                        aria-expanded={showProfileDropdown}
                        aria-haspopup="menu"
                        title={hasActiveOverflow ? 'توجد صفحات نشطة في القائمة' : 'قائمة المستخدم'}
                      >
                        {user.avatar ? (
                          <img src={ensureHttps(user.avatar)} alt="Avatar" className="w-6 h-6 rounded-full object-cover shrink-0" />
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-[var(--primary-color)]/20 text-[var(--primary-color)] font-bold flex items-center justify-center text-[10px] uppercase shrink-0">
                            {user.name.slice(0, 2)}
                          </div>
                        )}
                        <span className="font-bold text-xs text-[var(--text-secondary)] max-w-[100px] sm:max-w-[130px] truncate select-none">
                          {user.name}
                        </span>
                        {hasActiveOverflow && (
                          <span
                            className="w-2 h-2 rounded-full bg-[var(--primary-color)] shrink-0 animate-pulse"
                            title="الصفحة الحالية متوفرة في القائمة"
                          />
                        )}
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 transition-transform duration-200 ${
                            showProfileDropdown ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      
                      {showProfileDropdown && (
                        <UserProfileDropdown
                          onClose={() => setShowProfileDropdown(false)}
                          overflowItems={activeRoleConfig ? overflowItems : undefined}
                        />
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                    <Link 
                      to="/login" 
                      className="px-4 sm:px-5 py-2 text-xs sm:text-sm font-black bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white rounded-full shadow-[0_4px_16px_var(--glow-color)] hover:brightness-110 active:scale-95 transition-all whitespace-nowrap"
                    >
                      تسجيل الدخول
                    </Link>
                    <Link 
                      to="/register" 
                      className="px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-bold bg-[var(--card-inner-bg)] hover:bg-[var(--border-color)]/30 border border-[var(--border-color)] hover:border-[var(--primary-color)]/40 text-[var(--text-color)] rounded-full transition-all whitespace-nowrap active:scale-95"
                    >
                      إنشاء حساب
                    </Link>
                  </div>
                )}
              </div>

              {/* Mobile menu button */}
              <div className="flex md:hidden">
                <button
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  className="w-9 h-9 rounded-full bg-[var(--card-inner-bg)] hover:bg-[var(--border-color)]/30 border border-[var(--border-color)] flex items-center justify-center shrink-0 text-[var(--text-color)] cursor-pointer transition-all"
                  aria-label="القائمة الجانبية"
                >
                  {mobileMenuOpen ? (
                    <X className="h-4 w-4 text-[var(--text-color)] stroke-[2]" />
                  ) : (
                    <Menu className="h-4 w-4 text-[var(--text-color)] stroke-[2]" />
                  )}
                </button>
              </div>

            </div>
          </nav>
        </div>
      </header>

    {/* Hidden Off-Screen Measurement Container for Precise Responsive Calculations */}
    {activeRoleConfig && (
      <div
        ref={measureContainerRef}
        aria-hidden="true"
        className="invisible fixed pointer-events-none flex flex-row flex-nowrap"
        style={{
          position: 'fixed',
          top: -9999,
          left: -9999,
          visibility: 'hidden',
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
        }}
      >
        {activeRoleConfig.map((item) => (
          <span
            key={item.id}
            data-measure-id={item.id}
            className="font-black text-xs py-2 px-3.5 rounded-xl whitespace-nowrap shrink-0 border border-transparent inline-block"
          >
            {item.label}
          </span>
        ))}
      </div>
    )}

    {/* Mobile Menu Drawer */}
    {mobileMenuOpen && (
      <>
        {/* Backdrop Overlay */}
        <div 
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-[999] md:hidden animate-fade-in"
          style={{ backgroundColor: 'rgba(0,0,0,0.35)' }}
        />
        
        {/* Drawer */}
        <div 
          className="fixed top-0 left-0 h-screen w-[min(340px,85vw)] bg-[var(--surface-bg)] border-r border-[var(--border-color)] shadow-[0_0_30px_rgba(0,0,0,0.3)] z-[1000] md:hidden flex flex-col justify-between p-6 overflow-y-auto text-right text-[var(--text-color)] animate-slide-in-left"
          dir="rtl"
        >
            {/* Top part: Header + Navigation */}
            <div className="flex flex-col flex-1">
              {/* Header */}
              <div className="flex justify-between items-center mb-6 pb-4 border-b border-[var(--border-color)]">
                <div className="flex items-center gap-2.5">
                  <img 
                    src="/logo.png" 
                    alt="شعار خطوتك" 
                    className="h-8 w-8 object-contain shrink-0 drop-shadow-[0_0_8px_rgba(109,93,252,0.3)]" 
                  />
                  <span className="text-lg font-black tracking-tight select-none flex items-center gap-1.5">
                    <span className="text-[var(--text-secondary)]">منصة</span>
                    <span className="text-transparent bg-clip-text bg-gradient-to-l from-[#a99bff] to-[var(--primary-color)]">خطوتك</span>
                  </span>
                </div>
                <button 
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-9 h-9 rounded-xl bg-[var(--surface-bg)] hover:bg-[var(--border-color)]/50 border border-[var(--border-color)] text-[var(--text-color)] flex items-center justify-center shrink-0 cursor-pointer transition-all"
                  aria-label="إغلاق القائمة"
                >
                  <X className="w-5 h-5 text-[var(--text-color)] stroke-[2]" />
                </button>
              </div>
              
              {/* Navigation Links */}
              <div className="flex flex-col gap-3">
                {renderMobileNavLinks()}
              </div>
            </div>
            
            {/* Bottom part: User Card / Login Actions */}
            <div className="mt-8 pt-4 border-t border-[var(--border-color)]">
              {isLoggedIn && user ? (
                <div className="w-full space-y-4">
                  {/* User Card */}
                  <div className="px-4 py-3 bg-[var(--surface-bg)] rounded-[18px] border border-[var(--border-color)] flex items-center gap-3">
                    {user.avatar ? (
                      <img 
                        src={ensureHttps(user.avatar)} 
                        alt="Avatar" 
                        className="w-10 h-10 rounded-xl object-cover border border-[var(--border-color)]" 
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 font-black flex items-center justify-center text-sm border border-indigo-500/20 uppercase shrink-0">
                        {user.name.slice(0, 2)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs font-black text-[var(--text-color)] truncate">{user.name}</h4>
                      <span className="text-[10px] text-indigo-400 font-bold mt-0.5 block">
                        {user.role === 'teacher' ? 'معلم معتمد' : user.role === 'admin' ? 'مدير النظام' : 'طالب'}
                      </span>
                    </div>
                  </div>

                  {user.role === 'student' && user.wallet && (
                    <div className="flex justify-between items-center px-4 py-3 bg-brand-primary/5 rounded-xl border border-brand-primary/10">
                      <span className="text-xs text-[var(--text-secondary)]">رصيد المحفظة</span>
                      <span className="text-sm font-black text-brand-primary">{user.wallet.balance} ج.م</span>
                    </div>
                  )}
                  
                  {/* Profile Action Link */}
                  <Link
                    to={user.role === 'student' ? '/student/profile' : user.role === 'teacher' ? '/teacher/dashboard' : '/admin/dashboard'}
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full flex items-center justify-center gap-2.5 px-3 h-11 text-xs font-bold rounded-[12px] bg-[var(--surface-bg)] hover:bg-[var(--border-color)]/30 border border-[var(--border-color)] text-[var(--text-color)] transition-all cursor-pointer"
                  >
                    <UserIcon className="w-4 h-4 text-brand-primary shrink-0" />
                    <span>الملف الشخصي</span>
                  </Link>
                  
                  {/* Logout Button */}
                  <button
                    onClick={() => {
                      logout();
                      setMobileMenuOpen(false);
                      navigate('/login', { replace: true });
                    }}
                    className="w-full flex items-center justify-center gap-3 px-3 h-11 text-xs font-black rounded-[12px] text-rose-500 hover:text-white hover:bg-rose-500/10 transition-all cursor-pointer border-none bg-transparent"
                  >
                    <LogOut className="w-4 h-4 text-rose-500" />
                    <span>تسجيل الخروج</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  <Link 
                    to="/login" 
                    onClick={() => setMobileMenuOpen(false)} 
                    className="w-full py-2.5 text-center text-xs font-black bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white rounded-xl shadow-[0_4px_16px_var(--glow-color)] transition-all cursor-pointer"
                  >
                    تسجيل الدخول
                  </Link>
                  <Link 
                    to="/register" 
                    onClick={() => setMobileMenuOpen(false)} 
                    className="w-full py-2.5 text-center text-xs font-bold bg-[var(--card-inner-bg)] hover:bg-[var(--border-color)]/30 border border-[var(--border-color)] text-[var(--text-color)] rounded-xl transition-all cursor-pointer"
                  >
                    إنشاء حساب
                  </Link>
                </div>
              )}
            </div>
          </div>
        </>
      )}
  </>
)
}
