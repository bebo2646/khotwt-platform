<?php

namespace App\Http\Controllers;

use App\Models\TeacherApprovalAuditLog;
use App\Models\User;
use App\Services\UserApprovalService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminTeacherApprovalController extends Controller
{
    /**
     * List teacher registration requests (default: pending) plus counts and recent audit logs.
     */
    public function index(Request $request)
    {
        $statusFilter = strtolower(trim((string) $request->query('status', 'pending')));

        $query = User::where('role', 'teacher');
        if (in_array($statusFilter, ['pending', 'approved', 'rejected'], true)) {
            $query->where('approval_status', $statusFilter);
        }

        $requests = $query
            ->orderByDesc('created_at')
            ->get([
                'id',
                'name',
                'email',
                'phone',
                'subject',
                'teaching_mode',
                'bio',
                'approval_status',
                'rejection_reason',
                'approved_at',
                'approved_by',
                'rejected_at',
                'created_at',
            ]);

        $pendingCount = User::where('role', 'teacher')
            ->where('approval_status', 'pending')
            ->count();

        $auditLogs = TeacherApprovalAuditLog::orderByDesc('acted_at')
            ->limit(50)
            ->get();

        return response()->json([
            'pending_count' => $pendingCount,
            'requests' => $requests,
            'audit_logs' => $auditLogs,
        ]);
    }

    /**
     * Lightweight count endpoint for the admin sidebar badge.
     */
    public function count()
    {
        $pendingCount = User::where('role', 'teacher')
            ->where('approval_status', 'pending')
            ->count();

        return response()->json([
            'pending_count' => $pendingCount,
        ]);
    }

    /**
     * Approve a pending teacher account and write an audit log entry.
     * Does NOT activate a paid subscription; the teacher chooses a plan on /teacher/plans.
     */
    public function approve(Request $request, $id)
    {
        $admin = $request->user();

        return DB::transaction(function () use ($request, $id, $admin) {
            $teacher = User::where('id', $id)
                ->where('role', 'teacher')
                ->lockForUpdate()
                ->first();

            if (!$teacher) {
                return response()->json(['message' => 'طلب المعلم غير موجود.'], 404);
            }

            if ($teacher->approval_status === 'approved') {
                return response()->json([
                    'message' => 'تمت الموافقة على هذا المعلم مسبقاً.',
                    'teacher' => $teacher,
                    'already_approved' => true,
                ]);
            }

            $now = now();
            $teacher->approved_at = $now;
            $teacher->approved_by = $admin->id;
            UserApprovalService::setApprovalStatus($teacher, 'approved');

            $auditLog = TeacherApprovalAuditLog::create([
                'teacher_id' => $teacher->id,
                'teacher_name' => $teacher->name,
                'teacher_email' => $teacher->email,
                'admin_id' => $admin->id,
                'admin_name' => $admin->name,
                'admin_email' => $admin->email,
                'action' => 'approved',
                'reason' => null,
                'ip_address' => $request->ip(),
                'user_agent' => substr((string) $request->header('User-Agent'), 0, 500),
                'acted_at' => $now,
            ]);

            return response()->json([
                'message' => 'تمت الموافقة على حساب المعلم وتفعيله بنجاح.',
                'teacher' => $teacher,
                'audit_log' => $auditLog,
            ]);
        });
    }

    /**
     * Reject a pending teacher account with a recorded reason and write an audit log entry.
     */
    public function reject(Request $request, $id)
    {
        $validated = $request->validate([
            'reason' => 'required|string|min:3|max:1000',
        ], [
            'reason.required' => 'يرجى إدخال سبب الرفض.',
            'reason.min' => 'يجب أن يحتوي سبب الرفض على 3 أحرف على الأقل.',
        ]);

        $admin = $request->user();
        $reason = trim($validated['reason']);

        return DB::transaction(function () use ($request, $id, $admin, $reason) {
            $teacher = User::where('id', $id)
                ->where('role', 'teacher')
                ->lockForUpdate()
                ->first();

            if (!$teacher) {
                return response()->json(['message' => 'طلب المعلم غير موجود.'], 404);
            }

            $now = now();
            $teacher->current_session_token = null;
            UserApprovalService::setApprovalStatus($teacher, 'rejected', $reason);

            // Revoke any active Sanctum tokens
            $teacher->tokens()->delete();

            $auditLog = TeacherApprovalAuditLog::create([
                'teacher_id' => $teacher->id,
                'teacher_name' => $teacher->name,
                'teacher_email' => $teacher->email,
                'admin_id' => $admin->id,
                'admin_name' => $admin->name,
                'admin_email' => $admin->email,
                'action' => 'rejected',
                'reason' => $reason,
                'ip_address' => $request->ip(),
                'user_agent' => substr((string) $request->header('User-Agent'), 0, 500),
                'acted_at' => $now,
            ]);

            return response()->json([
                'message' => 'تم رفض طلب المعلم وتسجيل السبب.',
                'teacher' => $teacher,
                'audit_log' => $auditLog,
            ]);
        });
    }
}
