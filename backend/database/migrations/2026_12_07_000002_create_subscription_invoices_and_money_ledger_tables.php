<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. subscription_invoices with idempotency_key and unique (teacher_id, period, kind)
        if (!Schema::hasTable('subscription_invoices')) {
            Schema::create('subscription_invoices', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('teacher_id')->index();
                $table->unsignedBigInteger('teacher_subscription_id')->nullable()->index();
                $table->unsignedBigInteger('plan_id')->nullable();
                $table->string('period', 64); // e.g. '2026-12-01_2026-12-31' or '2026-12'
                $table->string('kind', 32)->default('subscription'); // subscription, overage, renewal
                $table->string('cycle', 16)->default('monthly'); // monthly, annual
                $table->date('period_start');
                $table->date('period_end');
                $table->unsignedInteger('active_students')->default(0);
                $table->unsignedInteger('overage_students')->default(0);
                $table->bigInteger('base_amount_piasters')->default(0);
                $table->bigInteger('overage_amount_piasters')->default(0);
                $table->bigInteger('total_amount_piasters')->default(0);
                $table->bigInteger('paid_amount_piasters')->default(0);
                $table->bigInteger('due_amount_piasters')->default(0);
                $table->string('status', 32)->default('Pending'); // Pending, Paid, Cancelled
                $table->string('idempotency_key', 128)->unique();
                $table->text('notes')->nullable();
                $table->unsignedBigInteger('confirmed_by')->nullable();
                $table->timestamp('paid_at')->nullable();
                $table->timestamps();

                $table->unique(['teacher_id', 'period', 'kind'], 'sub_invoices_teacher_period_kind_unique');
            });
        }

        // 2. money_ledger: single source of truth for all money events with CHECK constraint
        if (!Schema::hasTable('money_ledger')) {
            Schema::create('money_ledger', function (Blueprint $table) {
                $table->id();
                $table->string('event_type', 48)->index(); // course_sale, exam_sale, student_code_redemption, subscription_payment, package_sale, lesson_sale, refund, manual_adjustment
                $table->bigInteger('amount_paid_piasters');
                $table->bigInteger('teacher_share_piasters');
                $table->bigInteger('platform_share_piasters');
                $table->decimal('amount_paid', 12, 2);
                $table->decimal('teacher_share', 12, 2);
                $table->decimal('platform_share', 12, 2);
                $table->decimal('commission_rate', 5, 2)->default(0.00);
                $table->unsignedBigInteger('teacher_id')->nullable()->index();
                $table->unsignedBigInteger('student_id')->nullable()->index();
                $table->unsignedBigInteger('course_id')->nullable()->index();
                $table->unsignedBigInteger('package_id')->nullable();
                $table->unsignedBigInteger('lesson_id')->nullable();
                $table->unsignedBigInteger('exam_id')->nullable();
                $table->unsignedBigInteger('purchase_code_id')->nullable();
                $table->unsignedBigInteger('subscription_payment_id')->nullable();
                $table->unsignedBigInteger('subscription_invoice_id')->nullable();
                $table->string('payment_method', 32)->nullable();
                $table->string('source_table', 64)->nullable();
                $table->unsignedBigInteger('source_id')->nullable();
                $table->string('idempotency_key', 128)->nullable()->unique();
                $table->text('description')->nullable();
                $table->timestamp('occurred_at')->index();
                $table->timestamps();

                $table->unique(['source_table', 'source_id'], 'money_ledger_source_unique');
            });

            $driver = DB::connection()->getDriverName();
            if ($driver === 'pgsql' || $driver === 'mysql') {
                DB::statement('ALTER TABLE money_ledger ADD CONSTRAINT money_ledger_shares_eq_paid_chk CHECK (teacher_share + platform_share = amount_paid)');
                DB::statement('ALTER TABLE money_ledger ADD CONSTRAINT money_ledger_piasters_eq_paid_chk CHECK (teacher_share_piasters + platform_share_piasters = amount_paid_piasters)');
            }
        }

        // 3. Backfill historical money events idempotently into money_ledger
        $this->backfillMoneyLedger();
    }

    private function backfillMoneyLedger(): void
    {
        $now = now();

        // A) payment_histories -> course_sale / package_sale / lesson_sale / exam_sale
        if (Schema::hasTable('payment_histories')) {
            $payments = DB::table('payment_histories')->orderBy('id')->get();
            foreach ($payments as $p) {
                $amountPiasters = (int) round(((float) $p->amount) * 100);
                $commissionRate = (float) ($p->commission_rate ?? 0);
                $platformPiasters = (int) round($amountPiasters * ($commissionRate / 100));
                $teacherPiasters = $amountPiasters - $platformPiasters;

                // If teacher_id is null, platform retains full amount
                if (empty($p->teacher_id)) {
                    $platformPiasters = $amountPiasters;
                    $teacherPiasters = 0;
                }

                $eventType = 'course_sale';
                if (!empty($p->exam_id)) {
                    $eventType = 'exam_sale';
                } elseif (!empty($p->package_id)) {
                    $eventType = 'package_sale';
                } elseif (!empty($p->lesson_id)) {
                    $eventType = 'lesson_sale';
                } elseif (!empty($p->purchase_code_id)) {
                    $eventType = 'student_code_redemption';
                }

                DB::table('money_ledger')->insertOrIgnore([
                    'event_type' => $eventType,
                    'amount_paid_piasters' => $amountPiasters,
                    'teacher_share_piasters' => $teacherPiasters,
                    'platform_share_piasters' => $platformPiasters,
                    'amount_paid' => number_format($amountPiasters / 100, 2, '.', ''),
                    'teacher_share' => number_format($teacherPiasters / 100, 2, '.', ''),
                    'platform_share' => number_format($platformPiasters / 100, 2, '.', ''),
                    'commission_rate' => $commissionRate,
                    'teacher_id' => $p->teacher_id,
                    'student_id' => $p->student_id,
                    'course_id' => $p->course_id,
                    'package_id' => $p->package_id,
                    'lesson_id' => $p->lesson_id,
                    'exam_id' => $p->exam_id,
                    'purchase_code_id' => $p->purchase_code_id,
                    'payment_method' => $p->payment_method ?: 'wallet',
                    'source_table' => 'payment_histories',
                    'source_id' => $p->id,
                    'description' => 'شراء محتوى تعليمي #' . $p->id,
                    'occurred_at' => $p->created_at ?? $now,
                    'created_at' => $p->created_at ?? $now,
                    'updated_at' => $now,
                ]);
            }
        }

        // B) exam_purchases -> exam_sale (if not already recorded via payment_histories)
        if (Schema::hasTable('exam_purchases') && Schema::hasTable('exams')) {
            $examPurchases = DB::table('exam_purchases')->orderBy('id')->get();
            foreach ($examPurchases as $ep) {
                $alreadyInPaymentHistory = DB::table('payment_histories')
                    ->where('student_id', $ep->student_id)
                    ->where('exam_id', $ep->exam_id)
                    ->exists();
                if ($alreadyInPaymentHistory) {
                    continue;
                }

                $exam = DB::table('exams')->where('id', $ep->exam_id)->first();
                if (!$exam || (float) $exam->price <= 0) {
                    continue;
                }

                $amountPiasters = (int) round(((float) $exam->price) * 100);
                $teacherId = $exam->teacher_id;

                // Match existing teacher_earnings / platform_earnings if available and consistent
                $teRow = DB::table('teacher_earnings')
                    ->where('student_id', $ep->student_id)
                    ->where('exam_id', $ep->exam_id)
                    ->first();
                $peRow = DB::table('platform_earnings')
                    ->where('student_id', $ep->student_id)
                    ->where('exam_id', $ep->exam_id)
                    ->first();

                if ($teRow && $peRow) {
                    $teP = (int) round(((float) $teRow->amount) * 100);
                    $peP = (int) round(((float) $peRow->amount) * 100);
                    if ($teP + $peP === $amountPiasters) {
                        $teacherPiasters = $teP;
                        $platformPiasters = $peP;
                    } else {
                        $platformPiasters = $teacherId ? 0 : $amountPiasters;
                        $teacherPiasters = $amountPiasters - $platformPiasters;
                    }
                } elseif (empty($teacherId)) {
                    $teacherPiasters = 0;
                    $platformPiasters = $amountPiasters;
                } else {
                    $platformPiasters = 0;
                    $teacherPiasters = $amountPiasters;
                }

                $commissionRate = $amountPiasters > 0 ? round(($platformPiasters / $amountPiasters) * 100, 2) : 0.00;

                DB::table('money_ledger')->insertOrIgnore([
                    'event_type' => 'exam_sale',
                    'amount_paid_piasters' => $amountPiasters,
                    'teacher_share_piasters' => $teacherPiasters,
                    'platform_share_piasters' => $platformPiasters,
                    'amount_paid' => number_format($amountPiasters / 100, 2, '.', ''),
                    'teacher_share' => number_format($teacherPiasters / 100, 2, '.', ''),
                    'platform_share' => number_format($platformPiasters / 100, 2, '.', ''),
                    'commission_rate' => $commissionRate,
                    'teacher_id' => $teacherId,
                    'student_id' => $ep->student_id,
                    'exam_id' => $ep->exam_id,
                    'payment_method' => 'wallet',
                    'source_table' => 'exam_purchases',
                    'source_id' => $ep->id,
                    'description' => 'شراء امتحان شهري: ' . ($exam->title ?? ('#' . $ep->exam_id)),
                    'occurred_at' => $ep->purchased_at ?? $ep->created_at ?? $now,
                    'created_at' => $ep->created_at ?? $now,
                    'updated_at' => $now,
                ]);
            }
        }

        // C) Student-code course redemptions in wallet_transactions not already in payment_histories
        if (Schema::hasTable('wallet_transactions') && Schema::hasTable('wallets')) {
            $codeTx = DB::table('wallet_transactions')
                ->where('type', 'purchase')
                ->where('description', 'like', '%باستخدام كود%')
                ->orderBy('id')
                ->get();

            foreach ($codeTx as $tx) {
                $wallet = DB::table('wallets')->where('id', $tx->wallet_id)->first();
                $studentId = $wallet->student_id ?? ($wallet->user_id ?? null);
                $courseId = is_numeric($tx->reference_id) ? (int) $tx->reference_id : null;
                $course = $courseId ? DB::table('courses')->where('id', $courseId)->first() : null;
                $teacherId = $course->teacher_id ?? null;

                $amountPiasters = (int) round(((float) $tx->amount) * 100);
                if ($amountPiasters <= 0) {
                    continue;
                }

                if ($teacherId) {
                    $teacherPiasters = $amountPiasters;
                    $platformPiasters = 0;
                    $commissionRate = 0.00;
                } else {
                    $teacherPiasters = 0;
                    $platformPiasters = $amountPiasters;
                    $commissionRate = 100.00;
                }

                DB::table('money_ledger')->insertOrIgnore([
                    'event_type' => 'student_code_redemption',
                    'amount_paid_piasters' => $amountPiasters,
                    'teacher_share_piasters' => $teacherPiasters,
                    'platform_share_piasters' => $platformPiasters,
                    'amount_paid' => number_format($amountPiasters / 100, 2, '.', ''),
                    'teacher_share' => number_format($teacherPiasters / 100, 2, '.', ''),
                    'platform_share' => number_format($platformPiasters / 100, 2, '.', ''),
                    'commission_rate' => $commissionRate,
                    'teacher_id' => $teacherId,
                    'student_id' => $studentId,
                    'course_id' => $course ? $course->id : null,
                    'payment_method' => 'code',
                    'source_table' => 'wallet_transactions',
                    'source_id' => $tx->id,
                    'description' => $tx->description,
                    'occurred_at' => $tx->created_at ?? $now,
                    'created_at' => $tx->created_at ?? $now,
                    'updated_at' => $now,
                ]);
            }
        }

        // D) subscription_payments (Paid) -> subscription_payment (100% platform revenue)
        if (Schema::hasTable('subscription_payments')) {
            $subPayments = DB::table('subscription_payments')
                ->where('payment_status', 'Paid')
                ->orderBy('id')
                ->get();

            foreach ($subPayments as $sp) {
                $sub = DB::table('teacher_subscriptions')->where('id', $sp->teacher_subscription_id)->first();
                $amountPiasters = (int) round(((float) $sp->amount) * 100);
                if ($amountPiasters <= 0) {
                    continue;
                }

                DB::table('money_ledger')->insertOrIgnore([
                    'event_type' => 'subscription_payment',
                    'amount_paid_piasters' => $amountPiasters,
                    'teacher_share_piasters' => 0,
                    'platform_share_piasters' => $amountPiasters,
                    'amount_paid' => number_format($amountPiasters / 100, 2, '.', ''),
                    'teacher_share' => '0.00',
                    'platform_share' => number_format($amountPiasters / 100, 2, '.', ''),
                    'commission_rate' => 100.00,
                    'teacher_id' => $sub->teacher_id ?? null,
                    'subscription_payment_id' => $sp->id,
                    'payment_method' => 'subscription',
                    'source_table' => 'subscription_payments',
                    'source_id' => $sp->id,
                    'description' => $sp->notes ?: ('دفعة اشتراك معلم #' . $sp->id),
                    'occurred_at' => $sp->payment_date ?? $sp->created_at ?? $now,
                    'created_at' => $sp->created_at ?? $now,
                    'updated_at' => $now,
                ]);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('money_ledger');
        Schema::dropIfExists('subscription_invoices');
    }
};
