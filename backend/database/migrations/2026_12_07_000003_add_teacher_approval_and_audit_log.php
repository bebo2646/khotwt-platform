<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (!Schema::hasColumn('users', 'approval_status')) {
                $table->string('approval_status', 20)->nullable()->index()->after('status');
            }
            if (!Schema::hasColumn('users', 'approved_at')) {
                $table->timestamp('approved_at')->nullable()->after('approval_status');
            }
            if (!Schema::hasColumn('users', 'approved_by')) {
                $table->unsignedBigInteger('approved_by')->nullable()->index()->after('approved_at');
            }
            if (!Schema::hasColumn('users', 'rejected_at')) {
                $table->timestamp('rejected_at')->nullable()->after('approved_by');
            }
        });

        // Backfill existing rows from legacy users.status
        DB::table('users')
            ->whereNull('approval_status')
            ->where('status', 'active')
            ->update(['approval_status' => 'approved']);

        DB::table('users')
            ->whereNull('approval_status')
            ->where('status', 'pending')
            ->update(['approval_status' => 'pending']);

        DB::table('users')
            ->whereNull('approval_status')
            ->where('status', 'rejected')
            ->update(['approval_status' => 'rejected']);

        DB::table('users')
            ->whereNull('approval_status')
            ->where('status', 'disabled')
            ->update(['approval_status' => 'disabled']);

        if (!Schema::hasTable('teacher_approval_audit_logs')) {
            Schema::create('teacher_approval_audit_logs', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('teacher_id')->index();
                $table->string('teacher_name');
                $table->string('teacher_email');
                $table->unsignedBigInteger('admin_id')->index();
                $table->string('admin_name');
                $table->string('admin_email');
                $table->string('action', 20)->index(); // approved | rejected
                $table->text('reason')->nullable();
                $table->string('ip_address', 45)->nullable();
                $table->string('user_agent', 500)->nullable();
                $table->timestamp('acted_at')->useCurrent()->index();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        // Additive-only production safety: do not drop columns or audit history on rollback.
    }
};
