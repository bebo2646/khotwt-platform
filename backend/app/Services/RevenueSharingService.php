<?php

namespace App\Services;

use App\Models\User;
use App\Models\TeacherSubscription;
use App\Models\TeacherEarning;
use App\Models\PlatformEarning;
use App\Models\PaymentHistory;
use App\Models\PurchaseAuditLog;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class RevenueSharingService
{
    /**
     * Process a purchase or code activation, split revenue from amount_paid in piasters,
     * and record into money_ledger (single source of truth) + legacy tables.
     */
    public static function handlePurchase(
        $studentId,
        $teacherId,
        $amount,
        $courseId = null,
        $packageId = null,
        $lessonId = null,
        $purchaseCodeId = null,
        $paymentMethod = 'wallet',
        $examId = null,
        $originalPrice = null,
        $discountAmount = 0.00
    ) {
        $amount = max(0.0, (float) $amount);
        $amountPiasters = (int) round($amount * 100);

        // Zero-value (free) enrollments are NOT paid financial invoices:
        // record a clean audit log entry without polluting money_ledger / sales invoices / earnings.
        if ($amountPiasters === 0) {
            try {
                $student = $studentId ? User::find($studentId) : null;
                $teacher = $teacherId ? User::find($teacherId) : null;
                PurchaseAuditLog::create([
                    'user_id' => $studentId,
                    'action' => 'تسجيل مجاني في محتوى تعليمي (0 ج.م)',
                    'details' => json_encode([
                        'student_name' => $student ? $student->name : 'Unknown',
                        'teacher_name' => $teacher ? $teacher->name : 'Platform',
                        'amount' => 0.0,
                        'original_price' => $originalPrice !== null ? (float) $originalPrice : 0.0,
                        'discount_amount' => (float) $discountAmount,
                        'commission_percent' => 0.0,
                        'platform_share' => 0.0,
                        'teacher_share' => 0.0,
                        'funding_source' => FinancialReconciliationService::FUNDING_FREE,
                        'course_id' => $courseId,
                        'package_id' => $packageId,
                        'lesson_id' => $lessonId,
                        'exam_id' => $examId,
                        'purchase_code_id' => $purchaseCodeId,
                    ], JSON_UNESCAPED_UNICODE),
                    'ip_address' => request()?->ip(),
                ]);
            } catch (\Exception $e) {
                Log::warning('Failed to log free enrollment audit: ' . $e->getMessage());
            }
            return true;
        }

        try {
            DB::beginTransaction();

            $subscription = $teacherId
                ? TeacherSubscription::where('teacher_id', $teacherId)->with('plan')->first()
                : null;

            // Resolve commission percentage from plan (if revenue_sharing) or platform_settings
            $commissionPercent = MoneyLedgerService::resolveCommissionRate($teacherId ? (int) $teacherId : null);
            $isRevenueShare = $subscription && $subscription->plan && $subscription->plan->billing_type === 'revenue_sharing';
            $autoExpand = $isRevenueShare && (bool) ($subscription->auto_expand_storage ?? true);

            // Compute shares strictly from amount_paid in integer piasters
            if (empty($teacherId)) {
                $platformPiasters = $amountPiasters;
                $teacherPiasters = 0;
                $commissionPercent = $amountPiasters > 0 ? 100.0 : 0.0;
            } else {
                $platformPiasters = (int) round($amountPiasters * ($commissionPercent / 100));
                $teacherPiasters = $amountPiasters - $platformPiasters;
            }

            $platformAmount = round($platformPiasters / 100, 2);
            $teacherAmount = round($teacherPiasters / 100, 2);

            $storedOriginalPrice = $originalPrice !== null ? (float) $originalPrice : $amount;
            $storedDiscountAmount = (float) $discountAmount;

            // 1. Legacy Teacher Earning record
            if ($teacherId) {
                TeacherEarning::create([
                    'teacher_id' => $teacherId,
                    'amount' => $teacherAmount,
                    'course_id' => $courseId,
                    'package_id' => $packageId,
                    'lesson_id' => $lessonId,
                    'exam_id' => $examId,
                    'purchase_code_id' => $purchaseCodeId,
                    'student_id' => $studentId,
                    'source' => $purchaseCodeId ? 'code_activation' : 'direct_purchase',
                    'status' => 'pending',
                ]);
            }

            // 2. Legacy Platform Earning record
            PlatformEarning::create([
                'teacher_id' => $teacherId,
                'amount' => $platformAmount,
                'course_id' => $courseId,
                'package_id' => $packageId,
                'lesson_id' => $lessonId,
                'exam_id' => $examId,
                'purchase_code_id' => $purchaseCodeId,
                'student_id' => $studentId,
                'source' => $purchaseCodeId ? 'code_activation' : 'direct_purchase',
            ]);

            // 3. Payment History record with price snapshot
            $paymentHistory = PaymentHistory::create([
                'student_id' => $studentId,
                'teacher_id' => $teacherId,
                'amount' => $amount,
                'original_price' => $storedOriginalPrice,
                'discount_amount' => $storedDiscountAmount,
                'commission_rate' => $commissionPercent,
                'course_id' => $courseId,
                'package_id' => $packageId,
                'lesson_id' => $lessonId,
                'exam_id' => $examId,
                'purchase_code_id' => $purchaseCodeId,
                'payment_method' => $paymentMethod,
                'status' => 'paid',
            ]);

            // 4. Authoritative Money Ledger entry (teacher_share + platform_share = amount_paid)
            $eventType = 'course_sale';
            if ($purchaseCodeId || $paymentMethod === 'code') {
                $eventType = 'student_code_redemption';
            } elseif ($examId) {
                $eventType = 'exam_sale';
            } elseif ($packageId) {
                $eventType = 'package_sale';
            } elseif ($lessonId) {
                $eventType = 'lesson_sale';
            }

            $fundingSource = (new FinancialReconciliationService())->inferFundingSourceForPurchase(
                $studentId ? (int) $studentId : null,
                (string) $paymentMethod,
                $purchaseCodeId ? (int) $purchaseCodeId : null,
                $amountPiasters
            );

            MoneyLedgerService::recordEvent([
                'event_type' => $eventType,
                'amount_paid_piasters' => $amountPiasters,
                'teacher_share_piasters' => $teacherPiasters,
                'platform_share_piasters' => $platformPiasters,
                'commission_rate' => $commissionPercent,
                'teacher_id' => $teacherId,
                'student_id' => $studentId,
                'course_id' => $courseId,
                'package_id' => $packageId,
                'lesson_id' => $lessonId,
                'exam_id' => $examId,
                'purchase_code_id' => $purchaseCodeId,
                'payment_method' => $paymentMethod,
                'funding_source' => $fundingSource,
                'source_table' => 'payment_histories',
                'source_id' => $paymentHistory->id,
                'description' => $purchaseCodeId
                    ? "تفعيل كود شراء بقيمة {$amount} ج.م"
                    : "شراء مباشر من المحفظة بقيمة {$amount} ج.م",
                'occurred_at' => now(),
            ]);

            // 5. Audit Log
            $student = User::find($studentId);
            $teacher = $teacherId ? User::find($teacherId) : null;
            $actionStr = $purchaseCodeId
                ? "تفعيل كود شراء بقيمة {$amount} ج.م"
                : "شراء مباشر من المحفظة بقيمة {$amount} ج.م";

            PurchaseAuditLog::create([
                'user_id' => $studentId,
                'action' => $actionStr,
                'details' => json_encode([
                    'student_name' => $student ? $student->name : 'Unknown',
                    'teacher_name' => $teacher ? $teacher->name : 'Platform',
                    'amount' => $amount,
                    'original_price' => $storedOriginalPrice,
                    'discount_amount' => $storedDiscountAmount,
                    'commission_percent' => $commissionPercent,
                    'platform_share' => $platformAmount,
                    'teacher_share' => $teacherAmount,
                    'course_id' => $courseId,
                    'package_id' => $packageId,
                    'lesson_id' => $lessonId,
                    'exam_id' => $examId,
                    'purchase_code_id' => $purchaseCodeId,
                ], JSON_UNESCAPED_UNICODE),
                'ip_address' => request()->ip(),
            ]);

            // 6. Storage Auto-expansion logic
            if ($isRevenueShare && $autoExpand && $amount > 0) {
                $gbIncrease = $amount * 0.01;
                $subscription->increment('allocated_storage_from_sales', $gbIncrease);
                Log::info("Storage auto-expanded for Teacher ID {$teacherId} by {$gbIncrease} GB due to sale of amount {$amount}.");
            }

            DB::commit();
            return true;
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error("Error in RevenueSharingService::handlePurchase: " . $e->getMessage(), [
                'trace' => $e->getTraceAsString(),
                'params' => func_get_args(),
            ]);
            return false;
        }
    }
}
