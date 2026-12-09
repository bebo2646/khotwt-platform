<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class VerifySessionToken
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        // Hide admin routes from non-admins even before session-token checks
        if (($request->is('api/admin') || $request->is('api/admin/*')) && (!$user || (!$user->isAdmin() && !$user->is_super_admin && !$user->is_super))) {
            return response()->json([
                'message' => 'نقطة النهاية المطلوبة غير موجودة على المنصة.',
                'code' => 'ENDPOINT_NOT_FOUND',
                'status' => 404,
                'request_id' => \App\Services\SecurityMonitoringService::getRequestId($request),
            ], 404);
        }

        if ($user) {
            $sessionToken = $request->header('X-Session-Token');

            if ($user->current_session_token && $sessionToken !== $user->current_session_token) {
                // Invalidate the current Sanctum token immediately
                $user->currentAccessToken()->delete();

                return response()->json([
                    'message' => 'تم تسجيل الدخول من جهاز آخر.',
                    'code' => 'SESSION_EXPIRED',
                    'session_invalid' => true
                ], 401); // 401 Unauthorized
            }

            // Update last activity
            $user->update([
                'last_activity' => now()
            ]);
        }

        return $next($request);
    }
}
