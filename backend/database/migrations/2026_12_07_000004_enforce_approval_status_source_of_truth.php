<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Step 1 (Additive): add approval_status as nullable if missing
        if (!Schema::hasColumn('users', 'approval_status')) {
            Schema::table('users', function (Blueprint $table) {
                $table->string('approval_status', 20)->nullable()->index()->after('status');
            });
        }

        // Step 2 (Backfill): populate approval_status from legacy users.status
        DB::table('users')
            ->where(function ($q) {
                $q->whereNull('approval_status')->orWhere('approval_status', '');
            })
            ->where('status', 'active')
            ->update(['approval_status' => 'approved']);

        DB::table('users')
            ->where(function ($q) {
                $q->whereNull('approval_status')->orWhere('approval_status', '');
            })
            ->where('status', 'pending')
            ->update(['approval_status' => 'pending']);

        DB::table('users')
            ->where(function ($q) {
                $q->whereNull('approval_status')->orWhere('approval_status', '');
            })
            ->where('status', 'rejected')
            ->update(['approval_status' => 'rejected']);

        // Ensure previously disabled accounts are reflected as disabled
        DB::table('users')
            ->where('status', 'disabled')
            ->where(function ($q) {
                $q->whereNull('approval_status')
                    ->orWhere('approval_status', '')
                    ->orWhere('approval_status', 'approved');
            })
            ->update(['approval_status' => 'disabled']);

        // Fallback any remaining NULL/empty rows to 'pending'
        DB::table('users')
            ->whereNull('approval_status')
            ->orWhere('approval_status', '')
            ->update(['approval_status' => 'pending']);

        // Step 3 (Constrain): enforce NOT NULL with default 'pending' (no column drops/renames)
        if (DB::getDriverName() === 'pgsql') {
            DB::statement("ALTER TABLE users ALTER COLUMN approval_status SET DEFAULT 'pending'");
            DB::statement('ALTER TABLE users ALTER COLUMN approval_status SET NOT NULL');
        } else {
            Schema::table('users', function (Blueprint $table) {
                $table->string('approval_status', 20)->default('pending')->nullable(false)->change();
            });
        }
    }

    public function down(): void
    {
        // Non-destructive rollback: relax NOT NULL and default without dropping columns or data
        if (Schema::hasColumn('users', 'approval_status')) {
            if (DB::getDriverName() === 'pgsql') {
                DB::statement('ALTER TABLE users ALTER COLUMN approval_status DROP NOT NULL');
                DB::statement('ALTER TABLE users ALTER COLUMN approval_status DROP DEFAULT');
            } else {
                Schema::table('users', function (Blueprint $table) {
                    $table->string('approval_status', 20)->nullable()->default(null)->change();
                });
            }
        }
    }
};
