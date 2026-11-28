import React from 'react'
import { Link } from 'react-router-dom'
import { Facebook, Twitter, Instagram, Youtube, Mail, Phone, MapPin } from 'lucide-react'

export default function Footer() {
  return (
    <footer className="relative bg-[var(--surface-bg)] border-t border-[var(--border-color)] pt-14 pb-10 overflow-hidden transition-all duration-300 text-right mt-16">
      <div className="absolute top-0 right-1/3 w-96 h-96 bg-[var(--primary-color)]/5 rounded-full blur-3xl pointer-events-none"></div>
      
      <div className="max-w-[1180px] w-full mx-auto px-4 sm:px-6 space-y-10">
        
        {/* Main Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          
          {/* Brand & Description */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <img src="/logo.png" alt="شعار خطوتك" className="h-8 w-8 object-contain shrink-0" />
              <h3 className="text-xl font-black text-[var(--text-color)] flex items-center gap-1.5">
                <span className="text-[var(--text-secondary)]">منصة</span>
                <span className="text-[var(--primary-color)]">خطو</span><span className="text-[var(--text-color)]">تك</span>
              </h3>
            </div>
            <p className="text-xs text-[var(--text-muted)] font-medium leading-relaxed">
              منصة تعليمية تفاعلية تجمع أفضل المعلمين والدورات والاختبارات الذكية في مكان واحد، لتمنحك تجربة تساعدك على التفوق بثقة.
            </p>
            <div className="flex gap-2.5 pt-1">
              <a 
                href="https://www.facebook.com/profile.php?id=61591376162499" 
                target="_blank" 
                rel="noopener noreferrer" 
                aria-label="فيسبوك" 
                className="p-2 rounded-xl bg-[var(--card-bg)] hover:bg-[var(--primary-color)]/20 border border-[var(--border-color)] hover:border-[var(--primary-color)]/40 text-[var(--text-secondary)] hover:text-[var(--accent-color)] transition-all duration-200"
              >
                <Facebook className="h-4 w-4" />
              </a>
              <a 
                href="#" 
                aria-label="إنستجرام" 
                className="p-2 rounded-xl bg-[var(--card-bg)] hover:bg-[var(--primary-color)]/20 border border-[var(--border-color)] hover:border-[var(--primary-color)]/40 text-[var(--text-secondary)] hover:text-[var(--accent-color)] transition-all duration-200"
              >
                <Instagram className="h-4 w-4" />
              </a>
              <a 
                href="#" 
                aria-label="تويتر" 
                className="p-2 rounded-xl bg-[var(--card-bg)] hover:bg-[var(--primary-color)]/20 border border-[var(--border-color)] hover:border-[var(--primary-color)]/40 text-[var(--text-secondary)] hover:text-[var(--accent-color)] transition-all duration-200"
              >
                <Twitter className="h-4 w-4" />
              </a>
              <a 
                href="#" 
                aria-label="يوتيوب" 
                className="p-2 rounded-xl bg-[var(--card-bg)] hover:bg-rose-500/20 border border-[var(--border-color)] hover:border-rose-500/40 text-[var(--text-secondary)] hover:text-rose-400 transition-all duration-200"
              >
                <Youtube className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* Links 1 */}
          <div className="space-y-3.5">
            <h4 className="font-black text-sm text-[var(--text-color)] border-r-2 border-[var(--primary-color)] pr-2.5">المراحل والمجالات</h4>
            <ul className="space-y-2 text-xs font-semibold text-[var(--text-muted)]">
              <li><Link to="/courses?category=school" className="hover:text-[var(--accent-color)] transition-colors">المناهج المدرسية</Link></li>
              <li><Link to="/courses?category=programming" className="hover:text-[var(--accent-color)] transition-colors">البرمجة والتطوير</Link></li>
              <li><Link to="/courses?category=design" className="hover:text-[var(--accent-color)] transition-colors">التصميم والميديا</Link></li>
              <li><Link to="/courses?category=business" className="hover:text-[var(--accent-color)] transition-colors">التجارة والأعمال</Link></li>
            </ul>
          </div>

          {/* Links 2 */}
          <div className="space-y-3.5">
            <h4 className="font-black text-sm text-[var(--text-color)] border-r-2 border-[var(--primary-color)] pr-2.5">روابط سريعة</h4>
            <ul className="space-y-2 text-xs font-semibold text-[var(--text-muted)]">
              <li><Link to="/departments" className="hover:text-[var(--accent-color)] transition-colors">أقسام المنصة</Link></li>
              <li><Link to="/courses" className="hover:text-[var(--accent-color)] transition-colors">تصفح الكورسات</Link></li>
              <li><Link to="/teachers" className="hover:text-[var(--accent-color)] transition-colors">معلمو المنصة</Link></li>
              <li><Link to="/login" className="hover:text-[var(--accent-color)] transition-colors">تسجيل الدخول</Link></li>
            </ul>
          </div>

          {/* Contact Details */}
          <div className="space-y-3.5">
            <h4 className="font-black text-sm text-[var(--text-color)] border-r-2 border-[var(--primary-color)] pr-2.5">تواصل معنا</h4>
            <div className="space-y-2.5 text-xs font-semibold text-[var(--text-muted)]">
              <div className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 text-[var(--accent-color)] shrink-0" />
                <span dir="ltr">+20 100 946 9745</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-[var(--accent-color)] shrink-0" />
                <span>btaha7760@gmail.com</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-[var(--accent-color)] shrink-0" />
                <span>القاهرة، جمهورية مصر العربية</span>
              </div>
            </div>
          </div>

        </div>

        {/* Bottom Bar: Exact Spec */}
        <div className="pt-6 border-t border-[var(--border-color)] flex flex-col sm:flex-row items-center justify-between text-[13px] text-[var(--text-dim)] gap-3">
          <p className="font-medium text-center sm:text-right">منصة خطوتك © ٢٠٢٦ - كل الحقوق محفوظة</p>
          <p className="flex items-center gap-1.5 justify-center text-xs text-[var(--text-muted)]">
            <span>Developed By: ENG Belal Ahmed</span>
            <span>•</span>
            <a 
              href="https://belal-portfolio1.vercel.app" 
              target="_blank" 
              rel="noopener noreferrer" 
              className="text-[var(--primary-color)] hover:text-[var(--accent-color)] hover:underline font-bold"
            >
              Portfolio
            </a>
          </p>
        </div>
      </div>
    </footer>
  )
}
