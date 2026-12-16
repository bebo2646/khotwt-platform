<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. money_ledger: test/void flags & funding category (additive, safe)
        if (Schema::hasTable('money_ledger')) {
            Schema::table('money_ledger', function (Blueprint $table) {
                if (!Schema::hasColumn('money_ledger', 'is_test')) {
                    $table->boolean('is_test')->default(false)->after('funding_source')->index();
                }
                if (!Schema::hasColumn('money_ledger', 'is_void')) {
                    $table->boolean('is_void')->default(false)->after('is_test')->index();
                }
                if (!Schema::hasColumn('money_ledger', 'void_reason')) {
                    $table->string('void_reason', 255)->nullable()->after('is_void');
                }
                if (!Schema::hasColumn('money_ledger', 'voided_by')) {
                    $table->unsignedBigInteger('voided_by')->nullable()->after('void_reason');
                }
                if (!Schema::hasColumn('money_ledger', 'voided_at')) {
                    $table->timestamp('voided_at')->nullable()->after('voided_by');
                }
            });
        }

        // 2. wallet_transactions: immutable balance transparency columns
        if (Schema::hasTable('wallet_transactions')) {
            Schema::table('wallet_transactions', function (Blueprint $table) {
                if (!Schema::hasColumn('wallet_transactions', 'balance_before')) {
                    $table->decimal('balance_before', 12, 2)->nullable()->after('amount');
                }
                if (!Schema::hasColumn('wallet_transactions', 'balance_after')) {
                    $table->decimal('balance_after', 12, 2)->nullable()->after('balance_before');
                }
                if (!Schema::hasColumn('wallet_transactions', 'source_type')) {
                    $table->string('source_type', 48)->nullable()->after('type')->index();
                }
                if (!Schema::hasColumn('wallet_transactions', 'cash_status')) {
                    $table->string('cash_status', 24)->nullable()->after('source_type')->index();
                }
                if (!Schema::hasColumn('wallet_transactions', 'category')) {
                    $table->string('category', 48)->nullable()->after('cash_status');
                }
                if (!Schema::hasColumn('wallet_transactions', 'reason')) {
                    $table->text('reason')->nullable()->after('description');
                }
                if (!Schema::hasColumn('wallet_transactions', 'receipt_reference')) {
                    $table->string('receipt_reference', 128)->nullable()->after('reason');
                }
                if (!Schema::hasColumn('wallet_transactions', 'admin_id')) {
                    $table->unsignedBigInteger('admin_id')->nullable()->after('receipt_reference')->index();
                }
                if (!Schema::hasColumn('wallet_transactions', 'admin_name')) {
                    $table->string('admin_name', 120)->nullable()->after('admin_id');
                }
                if (!Schema::hasColumn('wallet_transactions', 'related_transaction_id')) {
                    $table->unsignedBigInteger('related_transaction_id')->nullable()->after('reference_id');
                }
            });
        }

        // 3. courses: soft deletes so courses with sales/ledger rows can never be orphaned
        if (Schema::hasTable('courses') && !Schema::hasColumn('courses', 'deleted_at')) {
            Schema::table('courses', function (Blueprint $table) {
                $table->softDeletes();
            });
        }

        // 4. teacher_resource_overrides: per-teacher commission & max_courses overrides
        if (Schema::hasTable('teacher_resource_overrides')) {
            Schema::table('teacher_resource_overrides', function (Blueprint $table) {
                if (!Schema::hasColumn('teacher_resource_overrides', 'commission_percentage')) {
                    $table->decimal('commission_percentage', 5, 2)->nullable()->after('extra_student_codes');
                }
                if (!Schema::hasColumn('teacher_resource_overrides', 'max_courses_override')) {
                    $table->integer('max_courses_override')->nullable()->after('commission_percentage');
                }
            });
        }

        // 5. subscription_invoices: confirmation metadata + non-cash / test labeling
        if (Schema::hasTable('subscription_invoices')) {
            Schema::table('subscription_invoices', function (Blueprint $table) {
                if (!Schema::hasColumn('subscription_invoices', 'payment_method')) {
                    $table->string('payment_method', 32)->nullable()->after('status');
                }
                if (!Schema::hasColumn('subscription_invoices', 'is_non_cash')) {
                    $table->boolean('is_non_cash')->default(false)->after('payment_method')->index();
                }
                if (!Schema::hasColumn('subscription_invoices', 'is_test')) {
                    $table->boolean('is_test')->default(false)->after('is_non_cash')->index();
                }
                if (!Schema::hasColumn('subscription_invoices', 'receipt_reference')) {
                    $table->string('receipt_reference', 128)->nullable()->after('is_test');
                }
                if (!Schema::hasColumn('subscription_invoices', 'confirmed_by_name')) {
                    $table->string('confirmed_by_name', 120)->nullable()->after('confirmed_by');
                }
                if (!Schema::hasColumn('subscription_invoices', 'rejected_reason')) {
                    $table->text('rejected_reason')->nullable()->after('notes');
                }
            });
        }

        // 6. subscription_payments: payment method + non-cash / test labeling
        if (Schema::hasTable('subscription_payments')) {
            Schema::table('subscription_payments', function (Blueprint $table) {
                if (!Schema::hasColumn('subscription_payments', 'payment_method')) {
                    $table->string('payment_method', 32)->nullable()->after('payment_status');
                }
                if (!Schema::hasColumn('subscription_payments', 'is_non_cash')) {
                    $table->boolean('is_non_cash')->default(false)->after('payment_method')->index();
                }
                if (!Schema::hasColumn('subscription_payments', 'is_test')) {
                    $table->boolean('is_test')->default(false)->after('is_non_cash')->index();
                }
                if (!Schema::hasColumn('subscription_payments', 'receipt_reference')) {
                    $table->string('receipt_reference', 128)->nullable()->after('is_test');
                }
            });
        }

        // 7. platform_settings: auto_approve_plan_changes & large wallet adjustment threshold
        if (Schema::hasTable('platform_settings')) {
            Schema::table('platform_settings', function (Blueprint $table) {
                if (!Schema::hasColumn('platform_settings', 'auto_approve_plan_changes')) {
                    $table->boolean('auto_approve_plan_changes')->default(false);
                }
                if (!Schema::hasColumn('platform_settings', 'large_wallet_adjustment_threshold')) {
                    $table->decimal('large_wallet_adjustment_threshold', 12, 2)->default(500.00);
                }
            });
        }

        // 8. teacher_plan_change_histories: permanent audit trail of Model A <-> Model B changes
        if (!Schema::hasTable('teacher_plan_change_histories')) {
            Schema::create('teacher_plan_change_histories', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('teacher_id')->index();
                $table->unsignedBigInteger('from_plan_id')->nullable();
                $table->unsignedBigInteger('to_plan_id')->nullable();
                $table->string('from_plan_name', 120)->nullable();
                $table->string('to_plan_name', 120)->nullable();
                $table->string('from_billing_type', 32)->nullable();
                $table->string('to_billing_type', 32)->nullable();
                $table->string('from_cycle', 32)->nullable();
                $table->string('to_cycle', 32)->nullable();
                $table->decimal('from_commission_percentage', 5, 2)->nullable();
                $table->decimal('to_commission_percentage', 5, 2)->nullable();
                $table->unsignedBigInteger('changed_by_id')->nullable();
                $table->string('changed_by_name', 120)->nullable();
                $table->string('approval_mode', 32)->default('admin_approved'); // admin_approved, auto_approved, admin_assigned
                $table->text('reason')->nullable();
                $table->timestamp('effective_at')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('teacher_plan_change_histories');

        if (Schema::hasTable('platform_settings')) {
            Schema::table('platform_settings', function (Blueprint $table) {
                $cols = array_values(array_filter(
                    ['auto_approve_plan_changes', 'large_wallet_adjustment_threshold'],
                    fn ($c) => Schema::hasColumn('platform_settings', $c)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('subscription_payments')) {
            Schema::table('subscription_payments', function (Blueprint $table) {
                if (Schema::hasColumn('subscription_payments', 'is_non_cash')) {
                    try { $table->dropIndex(['is_non_cash']); } catch (\Throwable $e) {}
                }
                if (Schema::hasColumn('subscription_payments', 'is_test')) {
                    try { $table->dropIndex(['is_test']); } catch (\Throwable $e) {}
                }
                $cols = array_values(array_filter(
                    ['payment_method', 'is_non_cash', 'is_test', 'receipt_reference'],
                    fn ($c) => Schema::hasColumn('subscription_payments', $c)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('subscription_invoices')) {
            Schema::table('subscription_invoices', function (Blueprint $table) {
                if (Schema::hasColumn('subscription_invoices', 'is_non_cash')) {
                    try { $table->dropIndex(['is_non_cash']); } catch (\Throwable $e) {}
                }
                if (Schema::hasColumn('subscription_invoices', 'is_test')) {
                    try { $table->dropIndex(['is_test']); } catch (\Throwable $e) {}
                }
                $cols = array_values(array_filter(
                    ['payment_method', 'is_non_cash', 'is_test', 'receipt_reference', 'confirmed_by_name', 'rejected_reason'],
                    fn ($c) => Schema::hasColumn('subscription_invoices', $c)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('teacher_resource_overrides')) {
            Schema::table('teacher_resource_overrides', function (Blueprint $table) {
                $cols = array_values(array_filter(
                    ['commission_percentage', 'max_courses_override'],
                    fn ($c) => Schema::hasColumn('teacher_resource_overrides', $c)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('courses') && Schema::hasColumn('courses', 'deleted_at')) {
            Schema::table('courses', function (Blueprint $table) {
                $table->dropSoftDeletes();
            });
        }

        if (Schema::hasTable('wallet_transactions')) {
            Schema::table('wallet_transactions', function (Blueprint $table) {
                foreach (['source_type', 'cash_status', 'admin_id'] as $idxCol) {
                    if (Schema::hasColumn('wallet_transactions', $idxCol)) {
                        try { $table->dropIndex([$idxCol]); } catch (\Throwable $e) {}
                    }
                }
                $cols = array_values(array_filter(
                    ['balance_before', 'balance_after', 'source_type', 'cash_status', 'category', 'reason', 'receipt_reference', 'admin_id', 'admin_name', 'related_transaction_id'],
                    fn ($c) => Schema::hasColumn('wallet_transactions', $c)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('money_ledger')) {
            Schema::table('money_ledger', function (Blueprint $table) {
                foreach (['is_test', 'is_void'] as $idxCol) {
                    if (Schema::hasColumn('money_ledger', $idxCol)) {
                        try { $table->dropIndex([$idxCol]); } catch (\Throwable $e) {}
                    }
                }
                $cols = array_values(array_filter(
                    ['is_test', 'is_void', 'void_reason', 'voided_by', 'voided_at'],
                    fn ($c) => Schema::hasColumn('money_ledger', $c)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }
    }
};
