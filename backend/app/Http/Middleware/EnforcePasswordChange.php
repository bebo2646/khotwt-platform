<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnforcePasswordChange
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        // Hide admin routes from non-admins BEFORE checking must_change_password
        if (($request->is('api/admin') || $request->is('api/admin/*')) && (!$user || (!$user->isAdmin() && !$user->is_super_admin && !$user->is_super))) {
            return response()->json([
                'message' => 'نقطة النهاية المطلوبة غير موجودة على المنصة.',
                'code' => 'ENDPOINT_NOT_FOUND',
                'status' => 404,
                'request_id' => \App\Services\SecurityMonitoringService::getRequestId($request),
            ], 404);
        }

        if ($user && $user->must_change_password) {
            // Allow password change and logout requests only
            if (!$request->is('api/change-password') && !$request->is('api/logout')) {
                return response()->json([
                    'must_change_password' => true,
                    'message' => 'You must change your temporary password before accessing the system.'
                ], 403);
            }
        }

        return $next($request);
    }
}
