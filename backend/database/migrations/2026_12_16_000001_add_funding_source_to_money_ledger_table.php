<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('money_ledger') && !Schema::hasColumn('money_ledger', 'funding_source')) {
            Schema::table('money_ledger', function (Blueprint $table) {
                $table->string('funding_source', 32)->nullable()->after('payment_method')->index();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('money_ledger') && Schema::hasColumn('money_ledger', 'funding_source')) {
            Schema::table('money_ledger', function (Blueprint $table) {
                try {
                    $table->dropIndex(['funding_source']);
                } catch (\Throwable $e) {
                }
                $table->dropColumn('funding_source');
            });
        }
    }
};
