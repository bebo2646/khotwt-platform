<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Wallet;
use App\Services\StudentActivityService;
use App\Services\SecurityMonitoringService;
use App\Services\UserApprovalService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Facades\RateLimiter;

class AuthController extends Controller
{
    /**
     * Register a new student.
     */
    public function register(Request $request)
    {
        $settings = \App\Models\PlatformSetting::first();
        if ($settings && $settings->maintenance_mode) {
            return response()->json([
                'maintenance' => true,
                'message' => $settings->maintenance_message ?? 'نعتذر لكم، يتم حالياً إجراء تحديثات لتحسين المنصة.',
                'eta' => $settings->maintenance_eta,
            ], 503);
        }

        $ip = $request->ip();
        $throttleKey = 'register_attempts:' . $ip;
        if (RateLimiter::tooManyAttempts($throttleKey, 5)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            $minutes = ceil($seconds / 60);
            throw ValidationException::withMessages([
                'email' => ["تم إرسال عدة طلبات تسجيل في وقت قصير. يرجى المحاولة بعد {$minutes} دقيقة."],
            ]);
        }
        RateLimiter::hit($throttleKey, 300);

        $normalizePhone = function ($num) {
            if (!$num || !is_string($num)) return $num;
            $clean = preg_replace('/\D/', '', $num);
            if (str_starts_with($clean, '00201') && strlen($clean) === 14) {
                return '0' . substr($clean, 4);
            } elseif (str_starts_with($clean, '201') && strlen($clean) === 12) {
                return '0' . substr($clean, 2);
            }
            return $clean;
        };

        if ($request->has('phone')) {
            $request->merge(['phone' => $normalizePhone($request->input('phone'))]);
        }
        if ($request->has('parent_phone')) {
            $request->merge(['parent_phone' => $normalizePhone($request->input('parent_phone'))]);
        }

        $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:255', 'regex:/^[\p{L}\s\.\'\-]+$/u'],
            'email' => 'required|string|email|unique:users|max:255',
            'password' => 'required|string|min:6',
            'phone' => ['required', 'string', 'regex:/^01[0125][0-9]{8}$/'],
            'parent_phone' => ['required', 'string', 'regex:/^01[0125][0-9]{8}$/'],
            'grade' => 'required|string|max:100',
            'student_type' => 'required|string|in:online,center',
        ], [
            'name.regex' => 'الاسم يجب أن يتكون من أحرف فقط ولا يمكن أن يحتوي على أرقام.',
            'phone.regex' => 'رقم هاتف الطالب يجب أن يكون رقم هاتف مصري صحيح مكون من 11 رقماً يبدأ بـ 010 أو 011 أو 012 أو 015.',
            'parent_phone.regex' => 'رقم هاتف ولي الأمر يجب أن يكون رقم هاتف مصري صحيح مكون من 11 رقماً يبدأ بـ 010 أو 011 أو 012 أو 015.',
        ]);

        $phone = $request->phone;
        $parentPhone = $request->parent_phone;

        if ($phone === $parentPhone) {
            throw ValidationException::withMessages([
                'parent_phone' => ["The student's phone number cannot be the same as the parent's phone number."],
            ]);
        }

        $settings = \App\Models\PlatformSetting::first();
        $requireApproval = $settings ? (bool)$settings->require_student_approval : false;

        $student = new User([
            'name' => $request->name,
            'email' => $request->email,
            'password' => Hash::make($request->password),
            'role' => 'student',
            'phone' => $request->phone,
            'parent_phone' => $request->parent_phone,
            'grades' => [$request->grade],
            'student_type' => $request->student_type,
        ]);
        UserApprovalService::setApprovalStatus($student, $requireApproval ? 'pending' : 'approved');

        // Auto create wallet for the student
        Wallet::create([
            'student_id' => $student->id,
            'balance' => 0.00,
        ]);

        RateLimiter::clear($throttleKey);

        if ($student->approval_status === 'pending') {
            return response()->json([
                'approval_status' => 'pending',
                'message' => 'سيتم مراجعة بياناتك خلال 24 ساعة للتحقق من صحتها.',
                'user' => $student,
            ], 201);
        }

        $sessionToken = \Illuminate\Support\Str::random(40);
        $currentSessionToken = (string) \Illuminate\Support\Str::uuid();
        $student->update([
            'session_token' => $sessionToken,
            'device_id' => substr($request->header('User-Agent') . ' (' . $request->ip() . ')', 0, 255),
            'last_activity' => now(),
            'current_session_token' => $currentSessionToken,
        ]);

        $token = $student->createToken('auth_token')->plainTextToken;

        return response()->json([
            'user' => $student,
            'token' => $token,
            'session_token' => $currentSessionToken,
            'current_session_token' => $currentSessionToken,
        ], 201);
    }

    /**
     * Self-registration endpoint for new teachers arriving from /teacher/register.
     * Creates an active teacher account, assigns starter subscription shell, and logs them in so they land on /teacher/plans.
     */
    public function registerTeacher(Request $request)
    {
        $settings = \App\Models\PlatformSetting::first();
        if ($settings && $settings->maintenance_mode) {
            return response()->json([
                'maintenance' => true,
                'message' => $settings->maintenance_message ?? 'نعتذر لكم، يتم حالياً إجراء تحديثات لتحسين المنصة.',
                'eta' => $settings->maintenance_eta,
            ], 503);
        }

        $ip = $request->ip();
        $throttleKey = 'teacher_register_attempts:' . $ip;
        if (RateLimiter::tooManyAttempts($throttleKey, 5)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            $minutes = ceil($seconds / 60);
            throw ValidationException::withMessages([
                'email' => ["تم إرسال عدة طلبات تسجيل في وقت قصير. يرجى المحاولة بعد {$minutes} دقيقة."],
            ]);
        }
        RateLimiter::hit($throttleKey, 300);

        if ($request->has('phone') && is_string($request->input('phone'))) {
            $clean = preg_replace('/\D/', '', $request->input('phone'));
            if (str_starts_with($clean, '00201') && strlen($clean) === 14) {
                $clean = '0' . substr($clean, 4);
            } elseif (str_starts_with($clean, '201') && strlen($clean) === 12) {
                $clean = '0' . substr($clean, 2);
            }
            $request->merge(['phone' => $clean]);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:255'],
            'email' => 'required|string|email|unique:users,email|max:255',
            'phone' => ['required', 'string', 'regex:/^01[0125][0-9]{8}$/'],
            'subject' => 'required|string|max:150',
            'teaching_mode' => 'nullable|string|in:online,center,both',
            'bio' => 'nullable|string|max:1000',
            'password' => 'required|string|min:6|confirmed',
        ], [
            'name.required' => 'يرجى إدخال اسمك الكامل.',
            'email.unique' => 'البريد الإلكتروني مسجل مسبقاً.',
            'phone.regex' => 'يرجى إدخال رقم هاتف مصري صحيح مكون من 11 رقماً.',
            'subject.required' => 'يرجى اختيار المادة أو التخصص.',
            'password.confirmed' => 'تأكيد كلمة المرور غير متطابق.',
        ]);

        $baseSlug = trim(preg_replace('/[\s_]+/u', '-', $validated['name']), '-');
        $slug = $baseSlug ?: ('teacher-' . time());
        $suffix = 1;
        while (User::where('slug', $slug)->exists()) {
            $slug = ($baseSlug ?: 'teacher') . '-' . $suffix++;
        }

        $teacher = new User([
            'name' => trim($validated['name']),
            'email' => strtolower(trim($validated['email'])),
            'password' => Hash::make($validated['password']),
            'role' => 'teacher',
            'phone' => $validated['phone'],
            'subject' => $validated['subject'],
            'teaching_mode' => $validated['teaching_mode'] ?? 'online',
            'bio' => $validated['bio'] ?? null,
            'slug' => $slug,
            'must_change_password' => false,
            'device_id' => substr($request->header('User-Agent') . ' (' . $request->ip() . ')', 0, 255),
            'last_activity' => now(),
        ]);
        UserApprovalService::setApprovalStatus($teacher, 'pending');

        RateLimiter::clear($throttleKey);

        // Do NOT create an active subscription and do NOT issue an auth token until admin approves
        return response()->json([
            'message' => 'تم استلام طلب انضمامك كمعلم بنجاح. حسابك قيد المراجعة، وسيتم تفعيله بعد موافقة الإدارة.',
            'approval_status' => 'pending',
            'teacher' => [
                'id' => $teacher->id,
                'name' => $teacher->name,
                'email' => $teacher->email,
                'phone' => $teacher->phone,
                'subject' => $teacher->subject,
                'approval_status' => $teacher->approval_status,
            ],
        ], 201);
    }

    /**
     * Log in a user (Admin, Teacher, or Student) by Registered Email or Registered Student Phone Number.
     */
    public function login(Request $request)
    {
        $request->validate([
            'identifier' => 'nullable|string',
            'email' => 'nullable|string',
            'password' => 'required|string',
        ], [
            'password.required' => 'كلمة المرور مطلوبة.',
        ]);

        $rawIdentifier = $request->input('identifier') ?? $request->input('email');
        if ($rawIdentifier === null || trim((string)$rawIdentifier) === '') {
            throw ValidationException::withMessages([
                'identifier' => ['يرجى إدخال البريد الإلكتروني أو رقم الطالب.'],
            ]);
        }

        // Convert Arabic/Eastern-Arabic digits (٠-٩) to standard ASCII digits (0-9) and trim
        $identifier = trim((string)$rawIdentifier);
        $arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
        $englishDigits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
        $identifier = str_replace($arabicDigits, $englishDigits, $identifier);

        // Security: Check if client IP is currently blocked by brute-force protection
        if ($bruteForceResponse = SecurityMonitoringService::checkLoginBruteForce($request, $rawIdentifier)) {
            return $bruteForceResponse;
        }

        $ip = $request->ip();
        $throttleKey = 'login_attempts:' . \Illuminate\Support\Str::lower($identifier) . '|' . $ip;
        $errorField = $request->has('identifier') ? 'identifier' : 'email';

        if (RateLimiter::tooManyAttempts($throttleKey, 10)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            $minutes = ceil($seconds / 60);
            throw ValidationException::withMessages([
                $errorField => ["محاولات تسجيل دخول كثيرة جداً. يرجى المحاولة بعد {$minutes} دقيقة."],
            ]);
        }

        // Determine identifier type & search user in database:
        if (filter_var($identifier, FILTER_VALIDATE_EMAIL) || str_contains($identifier, '@')) {
            // Case 1: Email matching (case-insensitive)
            $user = User::whereRaw('LOWER(email) = ?', [strtolower($identifier)])->first();
        } else {
            // Case 2: Phone number / Student Number matching (strictly registered phone)
            $cleanDigits = preg_replace('/\D/', '', $identifier);
            
            $normalizedDigits = $cleanDigits;
            if (str_starts_with($cleanDigits, '0020') && strlen($cleanDigits) === 14) {
                $normalizedDigits = '0' . substr($cleanDigits, 4);
            } elseif (str_starts_with($cleanDigits, '20') && strlen($cleanDigits) === 12) {
                $normalizedDigits = '0' . substr($cleanDigits, 2);
            } elseif (strlen($cleanDigits) === 10 && in_array(substr($cleanDigits, 0, 2), ['10', '11', '12', '15'])) {
                $normalizedDigits = '0' . $cleanDigits;
            }

            $core10 = (strlen($normalizedDigits) === 11 && str_starts_with($normalizedDigits, '0')) 
                ? substr($normalizedDigits, 1) 
                : $normalizedDigits;

            // Build all Egyptian and international phone variations
            $phoneVariations = array_unique(array_filter([
                $identifier,
                $cleanDigits,
                $normalizedDigits,
                $core10,
                !empty($core10) ? '0' . $core10 : null,
                !empty($core10) ? '+20' . $core10 : null,
                !empty($core10) ? '20' . $core10 : null,
                !empty($core10) ? '+2' . $core10 : null,
                !empty($core10) ? '2' . $core10 : null,
                !empty($core10) ? '0020' . $core10 : null,
            ]));

            $user = User::where(function ($query) use ($identifier, $phoneVariations) {
                $query->whereIn('phone', $phoneVariations)
                    ->orWhereRaw('LOWER(email) = ?', [strtolower($identifier)]);

                if (config('database.default') === 'pgsql') {
                    $placeholders = implode(',', array_fill(0, count($phoneVariations), '?'));
                    $query->orWhereRaw("REGEXP_REPLACE(phone, '[^0-9]', '', 'g') IN ($placeholders)", array_values($phoneVariations));
                }
            })->first();
        }

        // CASE 1 — ACCOUNT DOES NOT EXIST:
        if (!$user) {
            StudentActivityService::logFailedLogin($identifier, 'الحساب غير موجود', $request);
            if ($blockResponse = SecurityMonitoringService::handleFailedLogin($request, $identifier, 'الحساب غير موجود')) {
                return $blockResponse;
            }
            RateLimiter::hit($throttleKey, 1800); // 30 minutes
            throw ValidationException::withMessages([
                $errorField => ['هذا الحساب غير موجود'],
            ]);
        }

        // CASE 2 — ACCOUNT EXISTS BUT PASSWORD IS WRONG:
        if (!Hash::check($request->password, $user->password)) {
            StudentActivityService::logFailedLogin($user->email ?? $identifier, 'كلمة المرور غير صحيحة', $request);
            if ($blockResponse = SecurityMonitoringService::handleFailedLogin($request, $user->email ?? $identifier, 'كلمة المرور غير صحيحة')) {
                return $blockResponse;
            }
            RateLimiter::hit($throttleKey, 1800); // 30 minutes
            throw ValidationException::withMessages([
                'password' => ['كلمة المرور غير صحيحة'],
            ]);
        }

        // CASE 3 — VALID LOGIN:
        RateLimiter::clear($throttleKey);

        if ($user->approval_status === 'disabled') {
            return response()->json(['message' => 'تم تعطيل هذا الحساب. يرجى التواصل مع الإدارة.'], 403);
        }

        // Check maintenance mode: students and teachers are blocked during maintenance, admins retain access
        $settings = \App\Models\PlatformSetting::first();
        if ($settings && $settings->maintenance_mode && !$user->isAdmin() && !$user->is_super_admin && !$user->is_super) {
            return response()->json([
                'maintenance' => true,
                'message' => $settings->maintenance_message ?? 'نعتذر لكم، يتم حالياً إجراء تحديثات لتحسين المنصة.',
                'eta' => $settings->maintenance_eta,
            ], 503);
        }

        if ($user->approval_status === 'pending') {
            return response()->json([
                'approval_status' => 'pending',
                'role' => $user->role,
                'message' => $user->role === 'teacher'
                    ? 'حسابك قيد المراجعة، وسيتم تفعيله بعد موافقة الإدارة.'
                    : 'حسابك قيد المراجعة.',
            ], 403);
        }

        if ($user->approval_status === 'rejected') {
            return response()->json([
                'approval_status' => 'rejected',
                'role' => $user->role,
                'message' => $user->role === 'teacher'
                    ? 'تم رفض طلب انضمامك كمعلم.'
                    : 'تم رفض الحساب.',
                'rejection_reason' => $user->rejection_reason ?? 'لا يوجد سبب محدد',
            ], 403);
        }

        if ($user->approval_status !== 'approved') {
            return response()->json([
                'approval_status' => $user->approval_status,
                'message' => 'لا يمكن تسجيل الدخول بحالة الحساب الحالية.',
            ], 403);
        }

        // Deactivate previous sessions: delete existing Sanctum tokens
        $user->tokens()->delete();

        $sessionToken = \Illuminate\Support\Str::random(40);
        $currentSessionToken = (string) \Illuminate\Support\Str::uuid();
        $user->update([
            'session_token' => $sessionToken,
            'device_id' => substr($request->header('User-Agent') . ' (' . $request->ip() . ')', 0, 255),
            'last_activity' => now(),
            'current_session_token' => $currentSessionToken,
        ]);

        $token = $user->createToken('auth_token')->plainTextToken;

        if ($user->role === 'student') {
            StudentActivityService::startSession($user, $request);
            StudentActivityService::logLogin($user, $request);
        } elseif ($user->role === 'teacher') {
            \App\Services\TeacherActivityService::startSession($user, $request);
            \App\Services\TeacherActivityService::logLogin($user, $request);
        }

        SecurityMonitoringService::handleSuccessfulLogin($request, $user);

        $userPayload = $user->toArray();
        if ($user->role === 'teacher') {
            $userPayload['has_active_subscription'] = \App\Models\TeacherSubscription::where('teacher_id', $user->id)
                ->whereRaw('LOWER(status) = ?', ['active'])
                ->exists();
        }

        return response()->json([
            'user' => $userPayload,
            'token' => $token,
            'session_token' => $currentSessionToken,
            'current_session_token' => $currentSessionToken,
        ]);
    }

    /**
     * Log out the authenticated user.
     */
    public function logout(Request $request)
    {
        $user = $request->user();
        if ($user) {
            if ($user->role === 'student') {
                StudentActivityService::endSession($user, $request);
            } elseif ($user->role === 'teacher') {
                \App\Services\TeacherActivityService::endSession($user, $request);
            }
            $user->update([
                'current_session_token' => null
            ]);
            $token = $user->currentAccessToken();
            if ($token && method_exists($token, 'delete')) {
                $token->delete();
            }
        }

        return response()->json(['message' => 'تم تسجيل الخروج بنجاح.']);
    }

    /**
     * Get the authenticated user.
     */
    public function me(Request $request)
    {
        $user = $request->user();
        if ($user->isStudent()) {
            $user->load('wallet');
        }
        $payload = $user->toArray();
        if ($user->role === 'teacher') {
            $payload['has_active_subscription'] = \App\Models\TeacherSubscription::where('teacher_id', $user->id)
                ->whereRaw('LOWER(status) = ?', ['active'])
                ->exists();
        }
        return response()->json($payload);
    }

    /**
     * Force or allow changing the user's password.
     */
    public function changePassword(Request $request)
    {
        $user = $request->user();
        
        $rules = [
            'password' => 'required|string|min:6|confirmed',
        ];
        
        if (!$user->must_change_password) {
            $rules['current_password'] = 'required|string';
        }
        
        $request->validate($rules);
        
        if (!$user->must_change_password) {
            if (!Hash::check($request->current_password, $user->password)) {
                throw ValidationException::withMessages([
                    'current_password' => ['كلمة المرور الحالية غير صحيحة.'],
                ]);
            }
        }

        $user->password = Hash::make($request->password);
        $user->must_change_password = false;
        $user->save();

        if ($user->role === 'student') {
            StudentActivityService::logAccountEvent($user, 'changed_password', 'قام بتغيير كلمة المرور بنجاح', $request);
        }

        return response()->json([
            'user' => $user,
            'message' => 'تم تغيير كلمة المرور بنجاح.',
        ]);
    }

    /**
     * Check session token validity.
     */
    public function checkSession(Request $request)
    {
        $user = $request->user();
        $sessionToken = $request->header('X-Session-Token');

        $valid = $user && $user->current_session_token && ($sessionToken === $user->current_session_token);

        return response()->json([
            'valid' => (bool)$valid
        ]);
    }

    /**
     * Delete a rejected student account.
     */
    public function deleteRejectedAccount(Request $request)
    {
        $request->validate([
            'email' => 'required|string|email',
        ]);
        
        $user = User::where('email', $request->email)
            ->where('role', 'student')
            ->where('approval_status', 'rejected')
            ->first();
        if ($user) {
            // Delete Sanctum tokens
            $user->tokens()->delete();
            // Delete wallet
            Wallet::where('student_id', $user->id)->delete();
            // Delete view limits
            \App\Models\StudentCourseViewLimit::where('student_id', $user->id)->delete();
            // Delete view sessions
            \App\Models\VideoViewSession::where('student_id', $user->id)->delete();
            // Delete user itself
            $user->delete();
            
            return response()->json(['message' => 'Account deleted successfully']);
        }
        return response()->json(['message' => 'No rejected account found'], 404);
    }
}
