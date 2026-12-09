<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckPermission
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next, string ...$permissions): Response
    {
        $user = $request->user();

        $notFoundPayload = [
            'message' => 'نقطة النهاية المطلوبة غير موجودة على المنصة.',
            'code' => 'ENDPOINT_NOT_FOUND',
            'status' => 404,
            'request_id' => \App\Services\SecurityMonitoringService::getRequestId($request),
        ];

        if (!$user) {
            return response()->json($notFoundPayload, 404);
        }

        if ($user->approval_status === 'disabled') {
            return response()->json(['message' => 'Your account has been deactivated. Please contact support.'], 403);
        }

        if ($user->is_super_admin || $user->is_super) {
            return $next($request);
        }

        // Non-admins hitting admin-protected endpoints receive 404 (identical to missing route)
        if (!$user->isAdmin()) {
            return response()->json($notFoundPayload, 404);
        }

        // Flatten comma or pipe separated permissions
        $flatPermissions = [];
        foreach ($permissions as $p) {
            foreach (preg_split('/[,|]/', $p) as $single) {
                $trimmed = trim($single);
                if ($trimmed !== '') {
                    $flatPermissions[] = $trimmed;
                }
            }
        }

        // Check if user has at least one matching permission
        $hasAccess = false;
        foreach ($flatPermissions as $permission) {
            if ($user->hasPermission($permission)) {
                $hasAccess = true;
                break;
            }
        }

        \Illuminate\Support\Facades\Log::info('CheckPermission debug info:', [
            'user_id' => $user->id,
            'email' => $user->email,
            'role' => $user->role,
            'is_super_admin' => $user->is_super_admin,
            'is_super' => $user->is_super,
            'requested_permissions' => $flatPermissions,
            'is_admin' => $user->isAdmin(),
            'has_access' => $hasAccess,
        ]);

        if (!$hasAccess) {
            return response()->json(['message' => 'عذراً، ليس لديك الصلاحية الكافية لإجراء هذه العملية.'], 403);
        }

        return $next($request);
    }
}
