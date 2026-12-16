import React from 'react'
import { Routes, Route } from 'react-router-dom'
import ProtectedRoute from '../components/ProtectedRoute'
import NotFound from '../pages/NotFound'

const AdminLayout = React.lazy(() => import('../components/AdminLayout').then((m) => ({ default: m.AdminLayout })))
const AdminDashboard = React.lazy(() => import('../pages/admin/Dashboard'))
const AdminTeachersList = React.lazy(() => import('../pages/admin/TeachersList'))
const AdminCreateTeacher = React.lazy(() => import('../pages/admin/CreateTeacher'))
const AdminStudentsList = React.lazy(() => import('../pages/admin/StudentsList'))
const StudentActivity = React.lazy(() => import('../pages/admin/StudentActivity'))
const TeacherActivity = React.lazy(() => import('../pages/admin/TeacherActivity'))
const AdminCoursesList = React.lazy(() => import('../pages/admin/CoursesList'))
const MonthlyExamsManagement = React.lazy(() => import('../pages/admin/MonthlyExamsManagement'))
const PurchaseCodes = React.lazy(() => import('../pages/admin/PurchaseCodes'))
const ReportsPage = React.lazy(() => import('../pages/admin/ReportsPage'))
const AdminFinancialAnalytics = React.lazy(() => import('../pages/admin/FinancialAnalytics'))
const AdminManagement = React.lazy(() => import('../pages/admin/AdminManagement'))
const AdminTeacherSubscription = React.lazy(() => import('../pages/admin/TeacherSubscription'))
const AdminNotifications = React.lazy(() => import('../pages/admin/Notifications'))
const AdminSubscriptionRequests = React.lazy(() => import('../pages/admin/SubscriptionRequests'))
const AdminSubscriptionPlans = React.lazy(() => import('../pages/admin/SubscriptionPlans'))
const AdminBunnyDashboard = React.lazy(() => import('../pages/admin/BunnyDashboard'))
const AdminPayouts = React.lazy(() => import('../pages/admin/Payouts'))
const PendingStudents = React.lazy(() => import('../pages/admin/PendingStudents'))
const TeacherRequests = React.lazy(() => import('../pages/admin/TeacherRequests'))
const PlatformSettings = React.lazy(() => import('../pages/admin/PlatformSettings'))
const AdminTaxonomyManagement = React.lazy(() => import('../pages/admin/TaxonomyManagement'))
const AdminSecurityMonitoring = React.lazy(() => import('../pages/admin/SecurityMonitoring'))
const AdminFinanceSubscriptions = React.lazy(() => import('../pages/admin/FinanceSubscriptions'))
const AdminBalanceMovements = React.lazy(() => import('../pages/admin/BalanceMovements'))

export default function AdminRoutes() {
  return (
    <Routes>
      <Route
        index
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="dashboard.view">
            <AdminLayout><AdminDashboard /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="dashboard"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="dashboard.view">
            <AdminLayout><AdminDashboard /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="teachers"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="teachers.manage">
            <AdminLayout><AdminTeachersList /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="teacher-requests"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="teachers.manage">
            <AdminLayout><TeacherRequests /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="teachers/create"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="teachers.manage">
            <AdminLayout><AdminCreateTeacher /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="teachers/:id/subscription"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="teacher_subscriptions.manage">
            <AdminLayout><AdminTeacherSubscription /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="notifications"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="notifications.send">
            <AdminLayout><AdminNotifications /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="subscriptions/requests"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="subscription_requests.manage">
            <AdminLayout><AdminSubscriptionRequests /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="subscription-plans"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="subscription_plans.manage">
            <AdminLayout><AdminSubscriptionPlans /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="payouts"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="payouts.manage">
            <AdminLayout><AdminPayouts /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="students"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="students.manage">
            <AdminLayout><AdminStudentsList /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="student-activity"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="student_activity.view,students.manage">
            <AdminLayout><StudentActivity /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="teacher-activity"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="teacher_activity.view,teachers.manage">
            <AdminLayout><TeacherActivity /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="security"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="admins.manage">
            <AdminLayout><AdminSecurityMonitoring /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="courses"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="courses.manage">
            <AdminLayout><AdminCoursesList /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="monthly-exams"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="exams.manage">
            <AdminLayout><MonthlyExamsManagement /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="monthly-exams/:examId/attempts"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="exams.manage">
            <AdminLayout><MonthlyExamsManagement /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="codes"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="coupons.manage">
            <AdminLayout><PurchaseCodes /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="reports"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="reports.view">
            <AdminLayout><ReportsPage /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="finance/subscriptions"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="reports.view">
            <AdminLayout><AdminFinanceSubscriptions /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="finance/balance-movements"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="reports.view">
            <AdminLayout><AdminBalanceMovements /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="financial"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="reports.view">
            <AdminLayout><AdminFinancialAnalytics /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="bunny"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="bunny.view">
            <AdminLayout><AdminBunnyDashboard /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="manage"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="admins.manage">
            <AdminLayout><AdminManagement /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="students/pending"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="students.pending">
            <AdminLayout><PendingStudents /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="settings"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="settings.manage">
            <AdminLayout><PlatformSettings /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="taxonomy"
        element={
          <ProtectedRoute allowedRoles={['admin']} requiredPermission="settings.manage">
            <AdminLayout><AdminTaxonomyManagement /></AdminLayout>
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
