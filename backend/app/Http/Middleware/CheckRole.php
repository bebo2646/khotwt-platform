<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckRole
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next, ...$roles): Response
    {
        $user = $request->user();

        $isAdminRoute = $request->is('api/admin') || $request->is('api/admin/*') || in_array('admin', $roles, true);
        $notFoundPayload = [
            'message' => 'نقطة النهاية المطلوبة غير موجودة على المنصة.',
            'code' => 'ENDPOINT_NOT_FOUND',
            'status' => 404,
            'request_id' => \App\Services\SecurityMonitoringService::getRequestId($request),
        ];

        if (!$user) {
            if ($isAdminRoute) {
                return response()->json($notFoundPayload, 404);
            }
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        if ($user->is_super_admin || $user->is_super) {
            return $next($request);
        }

        if (!in_array($user->role, $roles)) {
            if ($isAdminRoute) {
                return response()->json($notFoundPayload, 404);
            }
            return response()->json(['message' => 'Unauthorized. This action requires specific permissions.'], 403);
        }

        if ($user->approval_status === 'disabled') {
            return response()->json(['message' => 'Your account has been deactivated. Please contact support.'], 403);
        }

        // Block any unapproved (pending/rejected) user from accessing protected endpoints
        if ($user->approval_status === 'pending') {
            return response()->json([
                'approval_status' => 'pending',
                'message' => 'حسابك قيد المراجعة، وسيتم تفعيله بعد موافقة الإدارة.',
            ], 403);
        }
        if ($user->approval_status === 'rejected') {
            return response()->json([
                'approval_status' => 'rejected',
                'message' => 'تم رفض طلب انضمامك كمعلم.',
                'rejection_reason' => $user->rejection_reason ?? 'لا يوجد سبب محدد',
            ], 403);
        }
        if ($user->approval_status !== 'approved') {
            return response()->json([
                'approval_status' => $user->approval_status,
                'message' => 'حسابك غير مفعل حالياً.',
            ], 403);
        }

        return $next($request);
    }
}
