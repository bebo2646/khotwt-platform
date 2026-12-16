<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Auth;
use Carbon\Carbon;
use App\Models\Exam;
use App\Models\Question;
use App\Models\StudentExam;
use App\Models\StudentAnswer;
use App\Models\ExamPurchase;
use App\Models\ExamViolation;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use App\Models\PlatformEarning;
use App\Models\TeacherEarning;
use App\Models\PaymentHistory;
use App\Services\StudentActivityService;

class MonthlyExamsController extends Controller
{
    /**
     * Public / Student: List all published & active standalone monthly exams.
     */
    public function index(Request $request)
    {
        $stage = $request->input('stage');
        $grade = $request->input('grade');
        $subject = $request->input('subject');
        $month = $request->input('month');
        $teacherId = $request->input('teacher_id');

        $query = Exam::where('type', 'monthly_exam')
            ->where('is_published', true)
            ->where('is_active', true)
            ->with([
                'teacher:id,name,avatar,subject,bio',
            ])
            ->withCount('questions');

        if ($stage) {
            $query->where('stage', $stage);
        }
        if ($grade) {
            $query->where('grade', $grade);
        }
        if ($subject) {
            $query->where('subject', $subject);
        }
        if ($month) {
            $query->where('month', $month);
        }
        if ($teacherId) {
            $query->where('teacher_id', $teacherId);
        }

        $exams = $query->latest()->get();

        // If authenticated as student, check purchase and attempt status
        $user = Auth::guard('sanctum')->user();
        $purchasedExamIds = [];
        $attempts = collect();

        if ($user && $user->role === 'student') {
            $purchasedExamIds = ExamPurchase::where('student_id', $user->id)
                ->pluck('exam_id')
                ->flip()
                ->toArray();

            $attempts = StudentExam::where('student_id', $user->id)
                ->whereIn('exam_id', $exams->pluck('id'))
                ->get()
                ->groupBy('exam_id');
        }

        $exams->transform(function ($exam) use ($purchasedExamIds, $attempts, $user) {
            $exam->availability = $exam->getAvailabilityStatus();

            if ($user && $user->role === 'student') {
                $isPurchased = isset($purchasedExamIds[$exam->id]) || !$exam->is_paid || (float)$exam->price <= 0;
                $examAttempts = $attempts->get($exam->id, collect());
                $latestAttempt = $examAttempts->sortByDesc('created_at')->first();

                $exam->is_purchased = $isPurchased;
                $exam->attempts_count = $examAttempts->count();
                $exam->latest_attempt = $latestAttempt ? [
                    'id' => $latestAttempt->id,
                    'status' => $latestAttempt->status,
                    'score' => $latestAttempt->score,
                    'submitted_at' => $latestAttempt->submitted_at,
                    'is_terminated_for_cheating' => $latestAttempt->isTerminatedForCheating(),
                ] : null;
            }

            return $exam;
        });

        return response()->json($exams);
    }

    /**
     * Public / Student: Get details of a single monthly exam.
     */
    public function show($id, Request $request)
    {
        $exam = Exam::where('type', 'monthly_exam')
            ->with([
                'teacher:id,name,avatar,subject,bio,experience',
            ])
            ->withCount('questions')
            ->findOrFail($id);

        $exam->availability = $exam->getAvailabilityStatus();

        $user = Auth::guard('sanctum')->user();
        if ($user && $user->role === 'student') {
            $isPurchased = ExamPurchase::where('student_id', $user->id)
                ->where('exam_id', $exam->id)
                ->exists() || !$exam->is_paid || (float)$exam->price <= 0;

            $exam->is_purchased = $isPurchased;

            $latestAttempt = StudentExam::where('student_id', $user->id)
                ->where('exam_id', $exam->id)
                ->latest()
                ->first();

            $exam->latest_attempt = $latestAttempt;
        }

        return response()->json($exam);
    }

    /**
     * Student: Purchase a standalone monthly exam using wallet balance.
     */
    public function purchase(Request $request, $id)
    {
        $user = $request->user();
        if (!$user || $user->role !== 'student') {
            return response()->json(['message' => 'غير مصرح للطلاب فقط.'], 403);
        }

        $exam = Exam::with('teacher')->findOrFail($id);

        if ($exam->type !== 'monthly_exam') {
            return response()->json(['message' => 'هذا الامتحان ليس امتحاناً شهرياً مستقلاً.'], 422);
        }

        if (!$exam->is_paid || (float)$exam->price <= 0) {
            return response()->json(['message' => 'هذا الامتحان مجاني ولا يتطلب شراء.'], 422);
        }

        $alreadyPurchased = ExamPurchase::where('student_id', $user->id)
            ->where('exam_id', $exam->id)
            ->exists();

        if ($alreadyPurchased) {
            return response()->json(['message' => 'لقد قمت بشراء هذا الامتحان بالفعل.'], 422);
        }

        $wallet = Wallet::firstOrCreate(
            ['student_id' => $user->id],
            ['balance' => 0]
        );

        if ((float)$wallet->balance < (float)$exam->price) {
            return response()->json([
                'message' => 'رصيد المحفظة غير كافٍ. يرجى شحن المحفظة أولاً.',
                'required_amount' => $exam->price,
                'current_balance' => $wallet->balance,
            ], 422);
        }

        return DB::transaction(function () use ($exam, $user, $wallet) {
            // Deduct from student wallet
            $wallet->balance = (float)$wallet->balance - (float)$exam->price;
            $wallet->save();

            // Record wallet transaction
            WalletTransaction::create([
                'wallet_id' => $wallet->id,
                'type' => 'purchase',
                'amount' => $exam->price,
                'description' => 'شراء امتحان شهري: ' . $exam->title,
                'reference_id' => $exam->id,
            ]);

            // Create purchase record
            $examPurchase = ExamPurchase::create([
                'student_id' => $user->id,
                'exam_id' => $exam->id,
                'purchased_at' => Carbon::now(),
            ]);

            // Log purchase audit activity
            StudentActivityService::logPurchase(
                $user,
                'exam',
                $exam,
                (float)$exam->price,
                'wallet',
                [
                    'exam_id' => $exam->id,
                    'exam_title' => $exam->title,
                    'paid_amount' => (float)$exam->price,
                    'balance_after' => (float)$wallet->balance,
                ]
            );

            // Revenue split strictly from amount_paid in piasters using platform_settings commission
            $amountPaid = max(0.0, (float) $exam->price);
            $amountPiasters = (int) round($amountPaid * 100);
            if ($amountPiasters > 0) {
                if ($exam->teacher_id) {
                    $commissionRate = \App\Services\MoneyLedgerService::resolveCommissionRate((int) $exam->teacher_id);
                    $platformPiasters = (int) round($amountPiasters * ($commissionRate / 100));
                    $teacherPiasters = $amountPiasters - $platformPiasters;
                } else {
                    $commissionRate = 100.0;
                    $platformPiasters = $amountPiasters;
                    $teacherPiasters = 0;
                }

                $teacherShare = round($teacherPiasters / 100, 2);
                $platformShare = round($platformPiasters / 100, 2);

                if ($exam->teacher_id) {
                    TeacherEarning::create([
                        'teacher_id' => $exam->teacher_id,
                        'student_id' => $user->id,
                        'exam_id' => $exam->id,
                        'amount' => $teacherShare,
                        'source' => 'monthly_exam',
                        'description' => 'شراء امتحان شهري: ' . $exam->title,
                    ]);
                }

                PlatformEarning::create([
                    'teacher_id' => $exam->teacher_id,
                    'student_id' => $user->id,
                    'exam_id' => $exam->id,
                    'amount' => $platformShare,
                    'source' => 'monthly_exam',
                ]);

                PaymentHistory::create([
                    'student_id' => $user->id,
                    'teacher_id' => $exam->teacher_id,
                    'amount' => $amountPaid,
                    'original_price' => $amountPaid,
                    'discount_amount' => 0.00,
                    'commission_rate' => $commissionRate,
                    'course_id' => null,
                    'package_id' => null,
                    'lesson_id' => null,
                    'exam_id' => $exam->id,
                    'purchase_code_id' => null,
                    'payment_method' => 'wallet',
                    'status' => 'paid',
                ]);

                $fundingSource = (new \App\Services\FinancialReconciliationService())->inferFundingSourceForPurchase(
                    (int) $user->id,
                    'wallet',
                    null,
                    $amountPiasters
                );

                \App\Services\MoneyLedgerService::recordEvent([
                    'event_type' => 'exam_sale',
                    'amount_paid_piasters' => $amountPiasters,
                    'teacher_share_piasters' => $teacherPiasters,
                    'platform_share_piasters' => $platformPiasters,
                    'commission_rate' => $commissionRate,
                    'teacher_id' => $exam->teacher_id,
                    'student_id' => $user->id,
                    'exam_id' => $exam->id,
                    'payment_method' => 'wallet',
                    'funding_source' => $fundingSource,
                    'source_table' => 'exam_purchases',
                    'source_id' => $examPurchase->id,
                    'description' => 'شراء امتحان شهري: ' . $exam->title,
                    'occurred_at' => Carbon::now(),
                ]);
            }

            return response()->json([
                'success' => true,
                'message' => 'تم شراء الامتحان الشهري بنجاح.',
                'balance' => $wallet->balance,
                'exam_id' => $exam->id,
            ]);
        });
    }

    /**
     * Student: Start a monthly exam attempt (with clean question/option randomization & no correct answers sent).
     */
    public function start(Request $request, $id)
    {
        $user = $request->user();
        if (!$user || $user->role !== 'student') {
            return response()->json(['message' => 'غير مصرح للطلاب فقط.'], 403);
        }

        $exam = Exam::with(['questions'])->findOrFail($id);

        if (!$exam->is_active || !$exam->is_published) {
            return response()->json(['message' => 'هذا الامتحان غير متاح حالياً.'], 403);
        }

        // Verify purchase if paid
        if ($exam->is_paid && (float)$exam->price > 0) {
            $hasPurchased = ExamPurchase::where('student_id', $user->id)
                ->where('exam_id', $exam->id)
                ->exists();

            if (!$hasPurchased) {
                return response()->json(['message' => 'يجب شراء هذا الامتحان أولاً للبدء.'], 403);
            }
        }

        return DB::transaction(function () use ($user, $exam) {
            $allAttempts = StudentExam::where('student_id', $user->id)
                ->where('exam_id', $exam->id)
                ->lockForUpdate()
                ->orderBy('id', 'desc')
                ->get();

            $terminatedAttempt = $allAttempts->first(function ($att) {
                return $att->isTerminatedForCheating();
            });

            if ($terminatedAttempt) {
                return response()->json([
                    'message' => 'تم حرمانك من هذا الامتحان بسبب مخالفات نظام المراقبة.',
                    'terminated' => true,
                    'error_code' => 'TERMINATED_FOR_CHEATING',
                    'attempt_id' => $terminatedAttempt->id,
                ], 403);
            }

            $activeAttempt = $allAttempts->firstWhere('status', 'started');

            if ($activeAttempt) {

                // If still started and not expired, resume active attempt
                $now = Carbon::now();
                $window = $exam->getAvailabilityWindow();
                $endsAt = $window['ends_at'];

                if (!$activeAttempt->expires_at) {
                    $timing = $exam->calculateEffectiveTiming(
                        Carbon::parse($activeAttempt->started_at ?? $now),
                        $activeAttempt->duration_minutes ?: ($exam->time_limit_minutes ?: 60)
                    );
                    $activeAttempt->expires_at = $timing['expires_at'];
                    if (!$activeAttempt->duration_minutes && $timing['effective_duration_minutes']) {
                        $activeAttempt->duration_minutes = $timing['effective_duration_minutes'];
                    }
                    $activeAttempt->save();
                } elseif ($activeAttempt->expires_at && $endsAt && $activeAttempt->expires_at->gt($endsAt)) {
                    // Ensure existing active attempt never exceeds global availability deadline
                    $activeAttempt->expires_at = $endsAt->copy();
                    $activeAttempt->save();
                }

                if ($now->gt($activeAttempt->expires_at)) {
                    // Auto-submit expired attempt
                    $this->finalizeExpiredAttempt($activeAttempt);
                    $activeAttempt = null;
                } else {
                    return $this->buildActiveAttemptResponse($exam, $activeAttempt);
                }
            }

            // Check how many attempts have been consumed
            $now = Carbon::now();
            $consumedCount = $allAttempts->filter(function ($att) use ($now) {
                return in_array($att->status, ['submitted', 'graded', 'terminated_for_cheating'])
                    || $att->isTerminatedForCheating()
                    || ($att->status === 'started' && $att->expires_at && $now->gt($att->expires_at));
            })->count();

            $maxAttempts = (int)($exam->max_attempts ?: 1);
            if ($consumedCount >= $maxAttempts) {
                $lastAttempt = $allAttempts->first();
                return response()->json([
                    'message' => 'لقد استنفدت الحد الأقصى للمحاولات المسموح بها لهذا الامتحان (' . $maxAttempts . ').',
                    'error_code' => 'ATTEMPTS_LIMIT_REACHED',
                    'max_attempts' => $maxAttempts,
                    'attempts_used' => $consumedCount,
                    'attempts_remaining' => 0,
                    'attempt_id' => $lastAttempt?->id,
                ], 403);
            }

            // Enforce availability window BEFORE creating a new attempt
            $avail = $exam->getAvailabilityStatus();
            if (!$avail['is_available']) {
                return response()->json([
                    'message' => $avail['message'],
                    'status' => $avail['status'],
                    'error_code' => $avail['error_code'],
                    'open_datetime' => $avail['open_datetime'] ?? null,
                    'close_datetime' => $avail['close_datetime'] ?? null,
                    'starts_at' => $avail['starts_at'] ?? null,
                    'ends_at' => $avail['ends_at'] ?? null,
                    'countdown_seconds' => $avail['countdown_seconds'] ?? 0,
                    'formatted_dates' => $avail['formatted_dates'] ?? null,
                ], 403);
            }

            // Start new attempt
            $durationMinutes = $exam->time_limit_minutes ?: 60;
            $startedAt = Carbon::now();
            $timing = $exam->calculateEffectiveTiming($startedAt, $durationMinutes);

            // If the deadline is already passed or effective duration is 0, reject start
            if ($timing['expires_at'] && $startedAt->gte($timing['expires_at'])) {
                return response()->json([
                    'message' => 'انتهت مدة إتاحة الامتحان.',
                    'status' => 'expired',
                    'error_code' => 'SCHEDULE_EXPIRED',
                    'ends_at' => $timing['availability_end_at']?->toIso8601String(),
                ], 403);
            }

            $expiresAt = $timing['expires_at'];
            $effectiveDurationMinutes = $timing['effective_duration_minutes'];

            // Prepare question order & randomization
            $questions = $exam->questions;
            if ($questions->isEmpty()) {
                return response()->json(['message' => 'لا توجد أسئلة مضافة لهذا الامتحان بعد.'], 422);
            }

            $questionIds = $questions->pluck('id')->toArray();
            if ($exam->randomize_questions) {
                shuffle($questionIds);
            }

            if ($exam->use_question_bank && $exam->questions_per_attempt && $exam->questions_per_attempt < count($questionIds)) {
                $questionIds = array_slice($questionIds, 0, $exam->questions_per_attempt);
            }

            $shuffleMapping = [
                'question_order' => $questionIds,
                'options_mapping' => [],
            ];

            // Option randomization
            foreach ($questions as $q) {
                if ($exam->randomize_options && !empty($q->options) && is_array($q->options)) {
                    $shuffled = $q->options;
                    shuffle($shuffled);
                    $shuffleMapping['options_mapping'][$q->id] = $shuffled;
                }
            }

            $studentExam = StudentExam::create([
                'student_id' => $user->id,
                'exam_id' => $exam->id,
                'status' => 'started',
                'started_at' => $startedAt,
                'expires_at' => $expiresAt,
                'duration_minutes' => $effectiveDurationMinutes,
                'shuffle_mapping' => $shuffleMapping,
                'cheat_violations_count' => 0,
                'violation_count' => 0,
            ]);

            return $this->buildActiveAttemptResponse($exam, $studentExam);
        });
    }

    /**
     * Build the secure active attempt response without correct answers or explanations.
     */
    private function buildActiveAttemptResponse(Exam $exam, StudentExam $studentExam)
    {
        $shuffleMapping = $studentExam->shuffle_mapping ?? [];
        $questionOrder = $shuffleMapping['question_order'] ?? $exam->questions->pluck('id')->toArray();
        $optionsMapping = $shuffleMapping['options_mapping'] ?? [];

        $allQuestions = $exam->questions->keyBy('id');
        $orderedQuestions = collect();

        foreach ($questionOrder as $qId) {
            if (isset($allQuestions[$qId])) {
                $q = clone $allQuestions[$qId];
                // Apply shuffled options if present
                if (isset($optionsMapping[$qId])) {
                    $q->options = $optionsMapping[$qId];
                }
                // SECURITY: Strip correct_answer and explanation
                unset($q->correct_answer);
                unset($q->explanation);
                $orderedQuestions->push($q);
            }
        }

        // Get saved student draft answers if any
        $savedAnswers = StudentAnswer::where('student_exam_id', $studentExam->id)
            ->get()
            ->keyBy('question_id');

        $serverNow = Carbon::now();
        $window = $exam->getAvailabilityWindow();
        $endsAt = $window['ends_at'];

        if (!$studentExam->expires_at) {
            $timing = $exam->calculateEffectiveTiming(
                Carbon::parse($studentExam->started_at ?? $serverNow),
                $studentExam->duration_minutes ?: ($exam->time_limit_minutes ?: 60)
            );
            $studentExam->expires_at = $timing['expires_at'];
            if (!$studentExam->duration_minutes && $timing['effective_duration_minutes']) {
                $studentExam->duration_minutes = $timing['effective_duration_minutes'];
            }
            $studentExam->save();
        } elseif ($studentExam->expires_at && $endsAt && $studentExam->expires_at->gt($endsAt)) {
            // Ensure existing attempt never exceeds global availability deadline
            $studentExam->expires_at = $endsAt->copy();
            $studentExam->save();
        }

        $timeRemainingSeconds = max(0, (int) $serverNow->diffInSeconds($studentExam->expires_at, false));
        if ($serverNow->gt($studentExam->expires_at)) {
            $timeRemainingSeconds = 0;
        }

        $configuredDurationMinutes = $exam->time_limit_minutes ?: 60;
        $configuredDurationSeconds = $configuredDurationMinutes * 60;
        $effectiveDurationSeconds = ($studentExam->expires_at && $studentExam->started_at)
            ? (int) max(0, $studentExam->started_at->diffInSeconds($studentExam->expires_at, false))
            : $configuredDurationSeconds;
        $effectiveDurationMinutes = $studentExam->duration_minutes
            ?: ($effectiveDurationSeconds ? (int) max(1, (int) ceil($effectiveDurationSeconds / 60)) : $configuredDurationMinutes);

        return response()->json([
            'attempt_id' => $studentExam->id,
            'exam' => [
                'id' => $exam->id,
                'title' => $exam->title,
                'description' => $exam->description,
                'type' => $exam->type,
                'time_limit_minutes' => $exam->time_limit_minutes,
                'max_score' => $exam->max_score,
                'passing_score' => $exam->passing_score,
                'allowed_violations' => $exam->allowed_violations ?: 3,
                'enable_fullscreen' => (bool)$exam->enable_fullscreen,
                'enable_anti_tab_switching' => (bool)$exam->enable_anti_tab_switching,
                'enable_copy_protection' => (bool)$exam->enable_copy_protection,
                'close_datetime' => $endsAt ? $endsAt->toIso8601String() : null,
                'open_datetime' => $window['starts_at'] ? $window['starts_at']->toIso8601String() : null,
            ],
            'started_at' => $studentExam->started_at?->toIso8601String(),
            'availability_end_at' => $endsAt?->toIso8601String(),
            'duration_seconds' => $configuredDurationSeconds,
            'effective_duration_seconds' => $effectiveDurationSeconds,
            'effective_duration_minutes' => $effectiveDurationMinutes,
            'expires_at' => $studentExam->expires_at?->toIso8601String(),
            'server_now' => $serverNow->toIso8601String(),
            'time_remaining_seconds' => $timeRemainingSeconds,
            'violations_count' => $studentExam->cheat_violations_count ?: $studentExam->violation_count ?: 0,
            'questions' => $orderedQuestions,
            'saved_answers' => $savedAnswers,
        ]);
    }

    /**
     * Student: Save draft answer during exam.
     */
    public function saveDraft(Request $request, $id)
    {
        $user = $request->user();
        $studentExam = StudentExam::where('student_id', $user->id)
            ->where('exam_id', $id)
            ->latest()
            ->first();

        if (!$studentExam) {
            return response()->json(['message' => 'لم يتم العثور على محاولة لهذا الامتحان.'], 404);
        }

        if ($studentExam->isTerminatedForCheating() || $studentExam->status === 'terminated_for_cheating') {
            return response()->json([
                'message' => 'تم إنهاء الامتحان بسبب مخالفات نظام المراقبة، ولا يمكن حفظ إجابات جديدة.',
                'terminated' => true,
            ], 403);
        }

        if ($studentExam->status !== 'started') {
            return response()->json(['message' => 'لا توجد محاولة نشطة لحفظ الإجابة.'], 400);
        }

        // Validate expiration with 30s grace period for in-flight requests
        if ($studentExam->expires_at && Carbon::now()->gt($studentExam->expires_at->copy()->addSeconds(30))) {
            return response()->json(['message' => 'انتهى الوقت المحدد للامتحان ولا يمكن حفظ إجابات جديدة.'], 422);
        }

        $questionId = $request->input('question_id');
        $answerText = (string)($request->input('answer_text') ?? '');

        if (!$questionId) {
            return response()->json(['message' => 'رقم السؤال مطلوب.'], 422);
        }

        StudentAnswer::updateOrCreate(
            [
                'student_exam_id' => $studentExam->id,
                'question_id' => $questionId,
            ],
            [
                'answer_text' => $answerText,
                'is_correct' => false,
                'score' => 0,
            ]
        );

        $studentExam->last_heartbeat_at = Carbon::now();
        $studentExam->save();

        return response()->json(['success' => true, 'question_id' => $questionId]);
    }

    /**
     * Student: Log anti-cheat violation and terminate if limit reached.
     */
    public function logViolation(Request $request, $id)
    {
        $user = $request->user();
        $studentExam = StudentExam::where('student_id', $user->id)
            ->where('exam_id', $id)
            ->latest()
            ->first();

        if (!$studentExam) {
            return response()->json(['message' => 'لم يتم العثور على محاولة لهذا الامتحان.'], 404);
        }

        $exam = $studentExam->exam;
        $allowedViolations = (int)($exam->allowed_violations ?: 3);

        // If already terminated or submitted, return authoritative state gracefully
        if ($studentExam->status !== 'started') {
            return response()->json([
                'success' => true,
                'already_terminated' => true,
                'violations_count' => $studentExam->cheat_violations_count ?: $studentExam->violation_count ?: 0,
                'allowed_violations' => $allowedViolations,
                'terminated' => true,
                'status' => $studentExam->status,
                'message' => 'تم إنهاء المحاولة مسبقاً بسبب مخالفات المراقبة.',
            ]);
        }

        $violationType = (string)$request->input('violation_type', 'tab_switch');
        $timeRemaining = (int)$request->input('time_remaining_seconds', 0);
        $metadata = $request->input('metadata', []);

        $terminated = false;
        $violationsCount = 0;

        DB::transaction(function () use ($studentExam, $exam, $user, $violationType, $timeRemaining, $metadata, $allowedViolations, $request, &$terminated, &$violationsCount) {
            $lockedAttempt = StudentExam::where('id', $studentExam->id)->lockForUpdate()->first();

            if (!$lockedAttempt || $lockedAttempt->status !== 'started') {
                $terminated = true;
                $violationsCount = $lockedAttempt?->cheat_violations_count ?: 0;
                return;
            }

            // Deduplication window: within 2.5 seconds, do not record duplicate or correlated events
            $lastViolation = ExamViolation::where('student_exam_id', $lockedAttempt->id)
                ->latest()
                ->first();

            $correlatedTypes = ['tab_switch', 'window_blur', 'focus_loss', 'visibility_hidden'];
            $isDuplicate = false;

            if ($lastViolation && abs(Carbon::now()->diffInMilliseconds($lastViolation->created_at)) < 2500) {
                if ($lastViolation->violation_type === $violationType || 
                    (in_array($lastViolation->violation_type, $correlatedTypes) && in_array($violationType, $correlatedTypes))) {
                    $isDuplicate = true;
                }
            }

            if (!$isDuplicate) {
                ExamViolation::create([
                    'student_id' => $user->id,
                    'exam_id' => $exam->id,
                    'student_exam_id' => $lockedAttempt->id,
                    'violation_type' => $violationType,
                    'time_remaining_seconds' => $timeRemaining,
                    'metadata' => $metadata,
                ]);

                $lockedAttempt->cheat_violations_count = ($lockedAttempt->cheat_violations_count ?: 0) + 1;
                $lockedAttempt->violation_count = $lockedAttempt->cheat_violations_count;

                if ($lockedAttempt->cheat_violations_count >= $allowedViolations) {
                    $lockedAttempt->status = 'terminated_for_cheating';
                    $lockedAttempt->terminated_for_cheating_at = Carbon::now();
                    $lockedAttempt->submission_reason = 'cheat_violations_limit_exceeded';
                    $lockedAttempt->auto_submitted = true;
                    $lockedAttempt->submitted_at = Carbon::now();
                    $lockedAttempt->score = 0;
                    $terminated = true;

                    // Log activity event for cheating termination
                    StudentActivityService::logExamEvent(
                        $user,
                        $exam,
                        'submitted',
                        $lockedAttempt,
                        ['reason' => 'cheat_violations_limit_exceeded', 'score' => 0],
                        $request
                    );
                }

                $lockedAttempt->save();
            } else {
                if ($lockedAttempt->cheat_violations_count >= $allowedViolations) {
                    $terminated = true;
                }
            }

            $violationsCount = $lockedAttempt->cheat_violations_count;
        });

        return response()->json([
            'success' => true,
            'violations_count' => $violationsCount,
            'allowed_violations' => $allowedViolations,
            'terminated' => $terminated,
            'status' => $terminated ? 'terminated_for_cheating' : 'started',
            'message' => $terminated ? 'تم إنهاء الامتحان تلقائياً بسبب تجاوز حد المخالفات.' : null,
        ]);
    }

    /**
     * Student: Submit exam attempt.
     */
    public function submit(Request $request, $id)
    {
        $user = $request->user();
        $studentExam = StudentExam::with('exam.questions')
            ->where('student_id', $user->id)
            ->where('exam_id', $id)
            ->latest()
            ->first();

        if (!$studentExam) {
            return response()->json(['message' => 'لم يتم العثور على محاولة لهذا الامتحان.'], 404);
        }

        $exam = $studentExam->exam;

        // Idempotency: if already submitted or terminated, return existing result gracefully without error
        if ($studentExam->status !== 'started') {
            $isTerminated = $studentExam->status === 'terminated_for_cheating' || $studentExam->isTerminatedForCheating();
            return response()->json([
                'success' => true,
                'already_submitted' => true,
                'terminated' => $isTerminated,
                'message' => $isTerminated ? 'تم إنهاء الامتحان مسبقاً بسبب مخالفات نظام المراقبة.' : 'تم تسليم الامتحان مسبقاً.',
                'attempt_id' => $studentExam->id,
                'score' => $isTerminated ? 0 : $studentExam->score,
                'max_score' => $exam->max_score,
                'status' => $studentExam->status,
                'passed' => $isTerminated ? false : ($studentExam->score >= ($exam->passing_score ?: ($exam->max_score * 0.5))),
            ]);
        }

        // Validate expiration: 30s grace period for in-flight requests
        $isExpired = false;
        if ($studentExam->expires_at && Carbon::now()->gt($studentExam->expires_at->copy()->addSeconds(30))) {
            $isExpired = true;
        }

        $answers = $request->input('answers', []); // [question_id => answer_text]
        if (!is_array($answers)) {
            $answers = [];
        }

        // Fetch pre-saved draft answers to ensure none are lost
        $existingAnswers = StudentAnswer::where('student_exam_id', $studentExam->id)
            ->get()
            ->keyBy('question_id');

        $totalScore = 0;
        $hasPendingEssay = false;

        DB::transaction(function () use ($studentExam, $exam, $answers, $existingAnswers, $isExpired, &$totalScore, &$hasPendingEssay, $user, $request) {
            foreach ($exam->questions as $question) {
                // Check answers submitted in payload, fallback to existing draft in DB, fallback to empty string (NEVER null)
                $submittedAnswer = '';
                if (isset($answers[$question->id]) && $answers[$question->id] !== null) {
                    $submittedAnswer = (string)$answers[$question->id];
                } elseif (isset($existingAnswers[$question->id]) && $existingAnswers[$question->id]->answer_text !== null) {
                    $submittedAnswer = (string)$existingAnswers[$question->id]->answer_text;
                }

                $isCorrect = false;
                $scoreAwarded = 0;

                if ($question->type === 'mcq' || $question->type === 'true_false') {
                    if ($question->isAnswerCorrect($submittedAnswer)) {
                        $isCorrect = true;
                        $scoreAwarded = (int)$question->score;
                        $totalScore += $scoreAwarded;
                    }
                } elseif ($question->type === 'essay') {
                    $hasPendingEssay = true;
                }

                StudentAnswer::updateOrCreate(
                    [
                        'student_exam_id' => $studentExam->id,
                        'question_id' => $question->id,
                    ],
                    [
                        'answer_text' => $submittedAnswer,
                        'is_correct' => $isCorrect,
                        'score' => $scoreAwarded,
                    ]
                );
            }

            $studentExam->submitted_at = Carbon::now();
            $studentExam->status = $hasPendingEssay ? 'submitted' : 'graded';
            $studentExam->score = $totalScore;
            if ($isExpired) {
                $studentExam->auto_submitted = true;
                $studentExam->submission_reason = 'time_expired';
            }
            if (!$hasPendingEssay) {
                $studentExam->graded_at = Carbon::now();
            }
            $studentExam->save();

            StudentActivityService::logExamEvent($user, $exam, 'submitted', $studentExam, ['score' => $studentExam->score], $request);
        });

        $visibilityService = app(\App\Services\ExamResultVisibilityService::class);
        $visibility = $visibilityService->resolveEffectiveVisibility($exam, (int)$user->id);

        return response()->json([
            'success' => true,
            'message' => 'تم تسليم الامتحان بنجاح.',
            'attempt_id' => $studentExam->id,
            'score' => $visibility['show_score'] ? $studentExam->score : null,
            'max_score' => $exam->max_score,
            'status' => $studentExam->status,
            'passed' => $visibility['show_score'] ? ($studentExam->score >= ($exam->passing_score ?: ($exam->max_score * 0.5))) : null,
            'result_visibility' => [
                'show_score' => $visibility['show_score'],
                'show_student_answers' => $visibility['show_student_answers'],
                'show_correct_answers' => $visibility['show_correct_answers'],
                'show_explanations' => $visibility['show_explanations'],
            ],
        ]);
    }

    /**
     * Finalize and grade an expired attempt server-side.
     */
    private function finalizeExpiredAttempt(StudentExam $studentExam)
    {
        $exam = $studentExam->exam()->with('questions')->first();
        if (!$exam) {
            $studentExam->status = 'submitted';
            $studentExam->auto_submitted = true;
            $studentExam->submission_reason = 'time_expired';
            $studentExam->submitted_at = $studentExam->expires_at ?: Carbon::now();
            $studentExam->save();
            return;
        }

        $existingAnswers = StudentAnswer::where('student_exam_id', $studentExam->id)
            ->get()
            ->keyBy('question_id');

        $totalScore = 0;
        $hasPendingEssay = false;

        DB::transaction(function () use ($studentExam, $exam, $existingAnswers, &$totalScore, &$hasPendingEssay) {
            foreach ($exam->questions as $question) {
                $submittedAnswer = (string)($existingAnswers[$question->id]->answer_text ?? '');
                $isCorrect = false;
                $scoreAwarded = 0;

                if ($question->type === 'mcq' || $question->type === 'true_false') {
                    if ($question->isAnswerCorrect($submittedAnswer)) {
                        $isCorrect = true;
                        $scoreAwarded = (int)$question->score;
                        $totalScore += $scoreAwarded;
                    }
                } elseif ($question->type === 'essay') {
                    $hasPendingEssay = true;
                }

                StudentAnswer::updateOrCreate(
                    [
                        'student_exam_id' => $studentExam->id,
                        'question_id' => $question->id,
                    ],
                    [
                        'answer_text' => $submittedAnswer,
                        'is_correct' => $isCorrect,
                        'score' => $scoreAwarded,
                    ]
                );
            }

            $studentExam->submitted_at = $studentExam->expires_at ?: Carbon::now();
            $studentExam->status = $hasPendingEssay ? 'submitted' : 'graded';
            $studentExam->score = $totalScore;
            $studentExam->auto_submitted = true;
            $studentExam->submission_reason = 'time_expired';
            if (!$hasPendingEssay) {
                $studentExam->graded_at = Carbon::now();
            }
            $studentExam->save();
        });
    }

    /**
     * Student: View exam results and answer review.
     */
    public function results(Request $request, $id)
    {
        $user = $request->user();
        $attempt = StudentExam::with([
            'exam.teacher:id,name,avatar',
            'exam.questions',
            'answers.question',
        ])
        ->where('student_id', $user->id)
        ->where('exam_id', $id)
        ->latest()
        ->firstOrFail();

        $canView = $attempt->canViewAnswers();

        $visibilityService = app(\App\Services\ExamResultVisibilityService::class);
        $visibility = $visibilityService->resolveEffectiveVisibility($attempt->exam, (int)$user->id);
        $attempt = $visibilityService->sanitizeAttempt($attempt, $visibility);

        return response()->json([
            'attempt' => $attempt,
            'can_view_answers' => $canView && $visibility['show_correct_answers'],
            'is_terminated_for_cheating' => $attempt->isTerminatedForCheating(),
            'result_visibility' => $attempt->result_visibility,
        ]);
    }

    /**
     * Admin / Teacher: List all monthly exams for management.
     */
    public function adminList(Request $request)
    {
        $user = $request->user();
        $query = Exam::where('type', 'monthly_exam')
            ->with(['teacher:id,name,email', 'course:id,title'])
            ->withCount(['questions', 'attempts', 'purchases']);

        if ($user->role === 'teacher') {
            $query->where('teacher_id', $user->id);
        }

        if ($request->filled('grade')) {
            $query->where('grade', $request->grade);
        }
        if ($request->filled('stage')) {
            $query->where('stage', $request->stage);
        }
        if ($request->filled('month')) {
            $query->where('month', $request->month);
        }
        if ($request->filled('teacher_id') && $user->role === 'admin') {
            $query->where('teacher_id', $request->teacher_id);
        }

        $exams = $query->latest()->get();
        return response()->json($exams);
    }

    /**
     * Admin / Teacher: Show a single monthly exam with questions for editing.
     */
    public function adminShow(Request $request, $id)
    {
        $user = $request->user();
        $query = Exam::where('type', 'monthly_exam')->with(['questions', 'teacher']);
        if ($user->role === 'teacher') {
            $query->where('teacher_id', $user->id);
        }
        $exam = $query->findOrFail($id);
        return response()->json($exam);
    }

    /**
     * Admin / Teacher: Create a new standalone monthly exam.
     */
    public function adminStore(Request $request)
    {
        $user = $request->user();
        
        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'month' => 'required|string|max:50',
            'stage' => 'nullable|string|max:100',
            'grade' => 'required|string|max:100',
            'subject' => 'required|string|max:100',
            'category' => 'nullable|string|max:100',
            'teacher_id' => 'nullable|exists:users,id',
            'time_limit_minutes' => 'required|integer|min:1|max:300',
            'max_score' => 'required|integer|min:1',
            'passing_score' => 'nullable|integer|min:0',
            'price' => 'required|numeric|min:0',
            'is_paid' => 'nullable|boolean',
            'is_published' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
            'allowed_violations' => 'nullable|integer|min:1|max:10',
            'enable_fullscreen' => 'nullable|boolean',
            'enable_anti_tab_switching' => 'nullable|boolean',
            'enable_copy_protection' => 'nullable|boolean',
            'randomize_questions' => 'nullable|boolean',
            'randomize_options' => 'nullable|boolean',
            'show_score' => 'nullable|boolean',
            'show_student_answers' => 'nullable|boolean',
            'show_correct_answers' => 'nullable|boolean',
            'show_explanations' => 'nullable|boolean',
            'questions' => 'nullable|array',
            'questions.*.text' => 'nullable|string',
            'questions.*.image_url' => 'nullable|string',
            'questions.*.type' => 'required|string|in:mcq,true_false,essay',
            'questions.*.options' => 'nullable|array',
            'questions.*.correct_answer' => 'nullable|string',
            'questions.*.score' => 'required|numeric|min:0',
        ]);

        $teacherId = $user->role === 'teacher' ? $user->id : ($validated['teacher_id'] ?? null);
        $isPaid = (float)$validated['price'] > 0;

        return DB::transaction(function () use ($validated, $teacherId, $isPaid, $request, $user) {
            $exam = Exam::create([
                'title' => $validated['title'],
                'description' => $validated['description'] ?? null,
                'type' => 'monthly_exam',
                'month' => $validated['month'],
                'stage' => $validated['stage'] ?? null,
                'grade' => $validated['grade'],
                'subject' => $validated['subject'],
                'category' => $validated['category'] ?? 'school',
                'teacher_id' => $teacherId,
                'course_id' => null,
                'lesson_id' => null,
                'time_limit_minutes' => $validated['time_limit_minutes'],
                'max_score' => $validated['max_score'],
                'passing_score' => $validated['passing_score'] ?? (int)($validated['max_score'] * 0.5),
                'price' => $validated['price'],
                'is_paid' => $isPaid,
                'is_published' => $validated['is_published'] ?? true,
                'is_active' => $validated['is_active'] ?? true,
                'allowed_violations' => $validated['allowed_violations'] ?? 3,
                'enable_fullscreen' => $validated['enable_fullscreen'] ?? true,
                'enable_anti_tab_switching' => $validated['enable_anti_tab_switching'] ?? true,
                'enable_copy_protection' => $validated['enable_copy_protection'] ?? true,
                'randomize_questions' => $validated['randomize_questions'] ?? true,
                'randomize_options' => $validated['randomize_options'] ?? true,
                'show_score' => isset($validated['show_score']) ? (bool)$validated['show_score'] : true,
                'show_student_answers' => isset($validated['show_student_answers']) ? (bool)$validated['show_student_answers'] : true,
                'show_correct_answers' => isset($validated['show_correct_answers']) ? (bool)$validated['show_correct_answers'] : true,
                'show_explanations' => isset($validated['show_explanations']) ? (bool)$validated['show_explanations'] : true,
                'max_attempts' => 1,
            ]);

            if ($request->has('questions') && is_array($request->questions)) {
                foreach ($request->questions as $qData) {
                    Question::create([
                        'exam_id' => $exam->id,
                        'text' => $qData['text'] ?? '',
                        'image_url' => $qData['image_url'] ?? null,
                        'type' => $qData['type'],
                        'options' => $qData['options'] ?? null,
                        'correct_answer' => $qData['correct_answer'] ?? null,
                        'score' => $qData['score'],
                    ]);
                }
            }

            if ($user && $user->role === 'teacher') {
                \App\Services\TeacherActivityService::logExamCreated($user, $exam, $request);
            }

            return response()->json([
                'success' => true,
                'message' => 'تم إنشاء الامتحان الشهري بنجاح.',
                'exam' => $exam->load(['questions', 'teacher']),
            ], 201);
        });
    }

    /**
     * Admin / Teacher: Update a monthly exam.
     */
    public function adminUpdate(Request $request, $id)
    {
        $user = $request->user();
        $query = Exam::where('type', 'monthly_exam');
        if ($user->role === 'teacher') {
            $query->where('teacher_id', $user->id);
        }
        $exam = $query->findOrFail($id);

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'month' => 'required|string|max:50',
            'stage' => 'nullable|string|max:100',
            'grade' => 'required|string|max:100',
            'subject' => 'required|string|max:100',
            'category' => 'nullable|string|max:100',
            'teacher_id' => 'nullable|exists:users,id',
            'time_limit_minutes' => 'required|integer|min:1|max:300',
            'max_score' => 'required|integer|min:1',
            'passing_score' => 'nullable|integer|min:0',
            'price' => 'required|numeric|min:0',
            'is_paid' => 'nullable|boolean',
            'is_published' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
            'allowed_violations' => 'nullable|integer|min:1|max:10',
            'enable_fullscreen' => 'nullable|boolean',
            'enable_anti_tab_switching' => 'nullable|boolean',
            'enable_copy_protection' => 'nullable|boolean',
            'randomize_questions' => 'nullable|boolean',
            'randomize_options' => 'nullable|boolean',
            'show_score' => 'nullable|boolean',
            'show_student_answers' => 'nullable|boolean',
            'show_correct_answers' => 'nullable|boolean',
            'show_explanations' => 'nullable|boolean',
            'questions' => 'nullable|array',
            'questions.*.text' => 'nullable|string',
            'questions.*.image_url' => 'nullable|string',
            'questions.*.type' => 'required|string|in:mcq,true_false,essay',
            'questions.*.options' => 'nullable|array',
            'questions.*.correct_answer' => 'nullable|string',
            'questions.*.score' => 'required|numeric|min:0',
        ]);

        return DB::transaction(function () use ($validated, $exam, $user, $request) {
            if ($user->role === 'admin' && isset($validated['teacher_id'])) {
                $exam->teacher_id = $validated['teacher_id'];
            }

            $exam->title = $validated['title'];
            $exam->description = $validated['description'] ?? $exam->description;
            $exam->month = $validated['month'];
            $exam->stage = $validated['stage'] ?? $exam->stage;
            $exam->grade = $validated['grade'];
            $exam->subject = $validated['subject'];
            $exam->category = $validated['category'] ?? $exam->category;
            $exam->time_limit_minutes = $validated['time_limit_minutes'];
            $exam->max_score = $validated['max_score'];
            $exam->passing_score = $validated['passing_score'] ?? $exam->passing_score;
            $exam->price = $validated['price'];
            $exam->is_paid = (float)$validated['price'] > 0;
            $exam->course_id = null;
            $exam->lesson_id = null;
            $exam->type = 'monthly_exam';
            
            if (isset($validated['is_published'])) $exam->is_published = $validated['is_published'];
            if (isset($validated['is_active'])) $exam->is_active = $validated['is_active'];
            if (isset($validated['allowed_violations'])) $exam->allowed_violations = $validated['allowed_violations'];
            if (isset($validated['enable_fullscreen'])) $exam->enable_fullscreen = $validated['enable_fullscreen'];
            if (isset($validated['enable_anti_tab_switching'])) $exam->enable_anti_tab_switching = $validated['enable_anti_tab_switching'];
            if (isset($validated['enable_copy_protection'])) $exam->enable_copy_protection = $validated['enable_copy_protection'];
            if (isset($validated['randomize_questions'])) $exam->randomize_questions = $validated['randomize_questions'];
            if (isset($validated['randomize_options'])) $exam->randomize_options = $validated['randomize_options'];
            if (isset($validated['show_score'])) $exam->show_score = $validated['show_score'];
            if (isset($validated['show_student_answers'])) $exam->show_student_answers = $validated['show_student_answers'];
            if (isset($validated['show_correct_answers'])) $exam->show_correct_answers = $validated['show_correct_answers'];
            if (isset($validated['show_explanations'])) $exam->show_explanations = $validated['show_explanations'];

            $exam->save();

            if ($request->has('questions') && is_array($request->questions)) {
                $exam->questions()->delete();
                foreach ($request->questions as $qData) {
                    Question::create([
                        'exam_id' => $exam->id,
                        'text' => $qData['text'] ?? '',
                        'image_url' => $qData['image_url'] ?? null,
                        'type' => $qData['type'],
                        'options' => $qData['options'] ?? null,
                        'correct_answer' => $qData['correct_answer'] ?? null,
                        'score' => $qData['score'],
                    ]);
                }
            }

            if ($user && $user->role === 'teacher') {
                \App\Services\TeacherActivityService::logExamUpdated($user, $exam, $request);
            }

            return response()->json([
                'success' => true,
                'message' => 'تم تحديث الامتحان الشهري بنجاح.',
                'exam' => $exam->load(['questions', 'teacher']),
            ]);
        });
    }

    /**
     * Admin / Teacher: Delete a monthly exam.
     */
    public function adminDestroy(Request $request, $id)
    {
        $user = $request->user();
        $query = Exam::where('type', 'monthly_exam');
        if ($user->role === 'teacher') {
            $query->where('teacher_id', $user->id);
        }
        $exam = $query->findOrFail($id);
        $examTitle = $exam->title;

        $hasAttempts = StudentExam::where('exam_id', $exam->id)->exists();
        if ($hasAttempts) {
            // Soft de-activate instead of hard deleting to preserve student records
            $exam->is_active = false;
            $exam->is_published = false;
            $exam->save();

            if ($user && $user->role === 'teacher') {
                \App\Services\TeacherActivityService::logExamUpdated($user, $exam, $request);
            }

            return response()->json([
                'success' => true,
                'message' => 'تم إخفاء الامتحان وتعطيله لوجود محاولات سابقة للطلاب.',
            ]);
        }

        $exam->questions()->delete();
        $exam->delete();

        if ($user && $user->role === 'teacher') {
            \App\Services\TeacherActivityService::logExamDeleted($user, (int)$id, $examTitle, true, $request);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم حذف الامتحان الشهري بنجاح.',
        ]);
    }

    /**
     * Admin / Teacher: List student attempts for a monthly exam.
     */
    public function attempts(Request $request, $id)
    {
        $user = $request->user();
        $query = Exam::where('type', 'monthly_exam');

        if ($user->role === 'teacher') {
            $query->where('teacher_id', $user->id);
        } elseif ($user->role === 'admin') {
            if (!$user->is_super_admin && !$user->is_super && !$user->hasAnyPermission('monthly_exams.view', 'exams.manage')) {
                return response()->json(['message' => 'غير مصرح لك بعرض محاولات هذا الامتحان.'], 403);
            }
        } else {
            return response()->json(['message' => 'غير مصرح.'], 403);
        }

        $exam = $query->findOrFail($id);

        $attempts = StudentExam::where('exam_id', $exam->id)
            ->with([
                'student:id,name,email,phone',
                'unlockedBy:id,name',
            ])
            ->latest()
            ->get();

        $visibilityService = app(\App\Services\ExamResultVisibilityService::class);
        $overrides = $visibilityService->getOverridesForExam($exam);

        $attempts->transform(function ($attempt) use ($exam, $visibilityService, $overrides) {
            $attempt->is_terminated_for_cheating = $attempt->isTerminatedForCheating();
            $attempt->can_view_answers = $attempt->canViewAnswers();
            $attempt->max_score = (float)$exam->max_score;
            $attempt->passing_score = (float)($exam->passing_score ?: ($exam->max_score * 0.5));
            $attempt->percentage = ($exam->max_score > 0 && $attempt->score !== null)
                ? round(($attempt->score / $exam->max_score) * 100, 1)
                : 0;
            $attempt->effective_visibility = $visibilityService->resolveEffectiveVisibility($exam, (int)$attempt->student_id);
            $attempt->override_visibility = $overrides->get($attempt->student_id);
            return $attempt;
        });

        return response()->json([
            'exam' => [
                'id' => $exam->id,
                'title' => $exam->title,
                'month' => $exam->month,
                'grade' => $exam->grade,
                'subject' => $exam->subject,
                'max_score' => (float)$exam->max_score,
                'passing_score' => (float)($exam->passing_score ?: ($exam->max_score * 0.5)),
                'time_limit_minutes' => $exam->time_limit_minutes,
                'show_score' => (bool)($exam->show_score ?? true),
                'show_student_answers' => (bool)($exam->show_student_answers ?? true),
                'show_correct_answers' => (bool)($exam->show_correct_answers ?? true),
                'show_explanations' => (bool)($exam->show_explanations ?? true),
            ],
            'attempts' => $attempts,
        ]);
    }

    /**
     * Admin / Teacher: View detailed student attempt review for a monthly exam.
     */
    public function attemptDetails(Request $request, ...$params)
    {
        if (count($params) >= 2) {
            $id = $params[0];
            $attemptId = $params[1];
        } else {
            $attemptId = $params[0];
            $id = null;
        }

        $user = $request->user();

        $attemptQuery = StudentExam::where('id', $attemptId)
            ->with([
                'student:id,name,email,phone',
                'exam.questions',
                'answers.question',
                'violations',
                'unlockedBy:id,name',
            ]);

        $attempt = $attemptQuery->firstOrFail();
        $exam = $attempt->exam;

        if (!$exam || $exam->type !== 'monthly_exam') {
            return response()->json(['message' => 'هذا الامتحان ليس امتحاناً شهرياً مستقلاً.'], 422);
        }

        if ($id && (int)$exam->id !== (int)$id) {
            return response()->json(['message' => 'المحاولة لا تتبع هذا الامتحان.'], 404);
        }

        if ($user->role === 'teacher') {
            if ($exam->teacher_id !== $user->id) {
                return response()->json(['message' => 'غير مصرح لك بعرض محاولة هذا الامتحان.'], 403);
            }
        } elseif ($user->role === 'admin') {
            if (!$user->is_super_admin && !$user->is_super && !$user->hasAnyPermission('monthly_exams.view', 'exams.manage')) {
                return response()->json(['message' => 'غير مصرح لك بعرض محاولة هذا الامتحان.'], 403);
            }
        } else {
            return response()->json(['message' => 'غير مصرح.'], 403);
        }

        // Map existing answers by question_id
        $answersMap = $attempt->answers->keyBy('question_id');

        // Order questions according to shuffle_mapping if stored, or default exam questions order
        $shuffleMapping = $attempt->shuffle_mapping ?? [];
        $questionOrder = $shuffleMapping['question_order'] ?? $exam->questions->pluck('id')->toArray();
        $optionsMapping = $shuffleMapping['options_mapping'] ?? [];

        $allQuestions = $exam->questions->keyBy('id');
        $reviewQuestions = [];
        $processedQuestionIds = [];

        foreach ($questionOrder as $qId) {
            if (!isset($allQuestions[$qId])) {
                continue;
            }
            $question = $allQuestions[$qId];
            $processedQuestionIds[] = $qId;
            $studentAnswer = $answersMap->get($qId);
            $options = $optionsMapping[$qId] ?? $question->options;

            $isAnswered = ($studentAnswer !== null && $studentAnswer->answer_text !== null && trim((string)$studentAnswer->answer_text) !== '');

            $reviewQuestions[] = [
                'id' => $question->id,
                'text' => $question->text,
                'image_url' => $question->image_url,
                'type' => $question->type,
                'options' => $options,
                'correct_answer' => $question->correct_answer,
                'explanation' => $question->explanation ?? null,
                'score' => (float)$question->score,
                'is_answered' => $isAnswered,
                'student_answer' => $isAnswered ? $studentAnswer->answer_text : null,
                'is_correct' => $isAnswered ? (bool)$studentAnswer->is_correct : false,
                'score_awarded' => $isAnswered ? (float)$studentAnswer->score : 0,
            ];
        }

        // Add any remaining questions not in shuffle order (fallback)
        foreach ($allQuestions as $qId => $question) {
            if (in_array($qId, $processedQuestionIds)) {
                continue;
            }
            $studentAnswer = $answersMap->get($qId);
            $isAnswered = ($studentAnswer !== null && $studentAnswer->answer_text !== null && trim((string)$studentAnswer->answer_text) !== '');

            $reviewQuestions[] = [
                'id' => $question->id,
                'text' => $question->text,
                'image_url' => $question->image_url,
                'type' => $question->type,
                'options' => $question->options,
                'correct_answer' => $question->correct_answer,
                'explanation' => $question->explanation ?? null,
                'score' => (float)$question->score,
                'is_answered' => $isAnswered,
                'student_answer' => $isAnswered ? $studentAnswer->answer_text : null,
                'is_correct' => $isAnswered ? (bool)$studentAnswer->is_correct : false,
                'score_awarded' => $isAnswered ? (float)$studentAnswer->score : 0,
            ];
        }

        $correctCount = 0;
        $incorrectCount = 0;
        $unansweredCount = 0;
        $needsGradingCount = 0;

        foreach ($reviewQuestions as $rq) {
            if ($rq['is_answered']) {
                if ($rq['type'] === 'essay') {
                    if ($attempt->status !== 'graded' && $rq['score_awarded'] === 0.0) {
                        $needsGradingCount++;
                    }
                } elseif ($rq['is_correct']) {
                    $correctCount++;
                } else {
                    $incorrectCount++;
                }
            } else {
                $unansweredCount++;
            }
        }

        // All attempts of this student for this monthly exam
        $allStudentAttempts = StudentExam::where('exam_id', $exam->id)
            ->where('student_id', $attempt->student_id)
            ->orderBy('id', 'asc')
            ->get();

        $latestAttemptId = $allStudentAttempts->last()?->id;

        $attemptsHistory = $allStudentAttempts->values()->map(function ($att, $idx) use ($latestAttemptId, $attempt, $exam) {
            return [
                'id' => $att->id,
                'attempt_number' => $idx + 1,
                'is_current' => $att->id === $attempt->id,
                'is_latest' => $att->id === $latestAttemptId,
                'status' => $att->status,
                'score' => $att->score,
                'max_score' => (float)$exam->max_score,
                'percentage' => ($exam->max_score > 0 && $att->score !== null)
                    ? round(($att->score / $exam->max_score) * 100, 1)
                    : 0,
                'started_at' => $att->started_at?->toIso8601String(),
                'submitted_at' => $att->submitted_at?->toIso8601String(),
                'graded_at' => $att->graded_at?->toIso8601String(),
                'violation_count' => $att->violation_count ?: 0,
                'is_suspicious' => (bool)$att->is_suspicious,
            ];
        });

        $isTerminated = $attempt->isTerminatedForCheating();
        $canView = $attempt->canViewAnswers();

        $durationSeconds = null;
        if ($attempt->started_at && $attempt->submitted_at) {
            $durationSeconds = $attempt->started_at->diffInSeconds($attempt->submitted_at);
        }

        return response()->json([
            'exam' => [
                'id' => $exam->id,
                'title' => $exam->title,
                'month' => $exam->month,
                'stage' => $exam->stage,
                'grade' => $exam->grade,
                'subject' => $exam->subject,
                'max_score' => (float)$exam->max_score,
                'passing_score' => (float)($exam->passing_score ?: ($exam->max_score * 0.5)),
                'time_limit_minutes' => $exam->time_limit_minutes,
            ],
            'student' => [
                'id' => $attempt->student?->id,
                'name' => $attempt->student?->name ?? 'غير معروف',
                'email' => $attempt->student?->email,
                'phone' => $attempt->student?->phone,
            ],
            'attempt' => [
                'id' => $attempt->id,
                'status' => $attempt->status,
                'score' => $attempt->score,
                'max_score' => (float)$exam->max_score,
                'percentage' => ($exam->max_score > 0 && $attempt->score !== null)
                    ? round(($attempt->score / $exam->max_score) * 100, 1)
                    : 0,
                'started_at' => $attempt->started_at?->toIso8601String(),
                'submitted_at' => $attempt->submitted_at?->toIso8601String(),
                'graded_at' => $attempt->graded_at?->toIso8601String(),
                'duration_minutes' => $attempt->duration_minutes,
                'duration_seconds' => $durationSeconds,
                'auto_submitted' => (bool)$attempt->auto_submitted,
                'submission_reason' => $attempt->submission_reason,
                'violation_count' => $attempt->violation_count ?: $attempt->cheat_violations_count ?: 0,
                'cheat_violations_count' => $attempt->cheat_violations_count ?: $attempt->violation_count ?: 0,
                'is_terminated_for_cheating' => $isTerminated,
                'terminated_for_cheating_at' => $attempt->terminated_for_cheating_at?->toIso8601String(),
                'answers_unlocked_at' => $attempt->answers_unlocked_at?->toIso8601String(),
                'answers_unlocked_by' => $attempt->answers_unlocked_by,
                'unlocked_by' => $attempt->unlockedBy ? [
                    'id' => $attempt->unlockedBy->id,
                    'name' => $attempt->unlockedBy->name,
                ] : null,
                'can_student_view_answers' => $canView,
            ],
            'summary' => [
                'total_questions' => count($exam->questions),
                'correct_count' => $correctCount,
                'incorrect_count' => $incorrectCount,
                'unanswered_count' => $unansweredCount,
                'needs_grading_count' => $needsGradingCount,
                'score' => $attempt->score,
                'max_score' => (float)$exam->max_score,
                'percentage' => ($exam->max_score > 0 && $attempt->score !== null)
                    ? round(($attempt->score / $exam->max_score) * 100, 1)
                    : 0,
                'duration_seconds' => $durationSeconds,
            ],
            'questions' => $reviewQuestions,
            'all_attempts' => $attemptsHistory,
            'violations' => $attempt->violations->map(function ($v) {
                return [
                    'id' => $v->id,
                    'violation_type' => $v->violation_type,
                    'time_remaining_seconds' => $v->time_remaining_seconds,
                    'metadata' => $v->metadata,
                    'created_at' => $v->created_at?->toIso8601String(),
                ];
            }),
        ]);
    }

    /**
     * Admin / Teacher: Unlock answers review for a cheating-terminated student attempt.
     */
    public function unlockAnswers(Request $request, ...$params)
    {
        $attemptId = end($params);
        $user = $request->user();
        $attempt = StudentExam::with(['exam', 'student', 'unlockedBy'])->findOrFail($attemptId);

        if ($user->role === 'teacher') {
            if ($attempt->exam && $attempt->exam->teacher_id !== $user->id) {
                return response()->json(['message' => 'غير مصرح لك بتعديل هذا الامتحان.'], 403);
            }
        } elseif ($user->role === 'admin') {
            if (!$user->is_super_admin && !$user->is_super && !$user->hasAnyPermission('exam_security.unlock_answers', 'monthly_exams.manage_security', 'exams.manage')) {
                return response()->json(['message' => 'غير مصرح لك بإلغاء قفل الإجابات لهذا الامتحان.'], 403);
            }
        } else {
            return response()->json(['message' => 'غير مصرح.'], 403);
        }

        $attempt->answers_unlocked_at = Carbon::now();
        $attempt->answers_unlocked_by = $user->id;
        $attempt->save();
        $attempt->load('unlockedBy:id,name');

        if ($user->role === 'teacher' && $attempt->exam && $attempt->student) {
            \App\Services\TeacherActivityService::logExamAnswersUnlocked($user, $attempt->exam, $attempt->student, $request);
        } elseif ($user->role === 'admin') {
            \App\Models\AdminActivityLog::create([
                'admin_id' => $user->id,
                'admin_name' => $user->name,
                'action_type' => 'unlock_exam_answers',
                'target_type' => 'student_exam',
                'target_id' => $attempt->id,
                'description' => "قام المشرف {$user->name} بفتح نموذج الإجابات للمحاولة رقم {$attempt->id} للطالب " . ($attempt->student?->name ?? 'غير معروف') . " في الامتحان " . ($attempt->exam?->title ?? ''),
                'ip_address' => $request->ip(),
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم فتح عرض نموذج الإجابات للطالب بنجاح.',
            'attempt' => $attempt,
        ]);
    }
}
