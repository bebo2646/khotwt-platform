<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('platform_settings', function (Blueprint $table) {
            if (!Schema::hasColumn('platform_settings', 'courses_page_heading')) {
                $table->string('courses_page_heading')->nullable()->default('كورسات منصة خطوتك');
            }
            if (!Schema::hasColumn('platform_settings', 'courses_page_description')) {
                $table->text('courses_page_description')->nullable()->default('اختار الكورس اللي يناسبك وابدأ رحلتك.. خطوتك الجاية أهم');
            }
        });

        // Initialize defaults in existing platform settings record
        DB::table('platform_settings')->where('id', 1)->update([
            'courses_page_heading' => 'كورسات منصة خطوتك',
            'courses_page_description' => 'اختار الكورس اللي يناسبك وابدأ رحلتك.. خطوتك الجاية أهم',
        ]);

        // Ensure tech department exists
        if (!DB::table('departments')->where('slug', 'tech')->exists()) {
            DB::table('departments')->insert([
                'name' => 'تكنولوجيا',
                'slug' => 'tech',
                'description' => 'كورسات التكنولوجيا، الشبكات، ونظم المعلومات المتقدمة',
                'icon' => 'Code',
                'badge' => 'تكنولوجيا',
                'order' => 3,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        // Align department Arabic display names and display order
        DB::table('departments')->where('slug', 'school')->update(['name' => 'مناهج مدرسية', 'order' => 1]);
        DB::table('departments')->where('slug', 'programming')->update(['name' => 'برمجة', 'order' => 2]);
        DB::table('departments')->where('slug', 'tech')->update(['name' => 'تكنولوجيا', 'order' => 3]);
        DB::table('departments')->where('slug', 'business')->update(['name' => 'تجارة', 'order' => 4]);
        DB::table('departments')->where('slug', 'design')->update(['name' => 'تصميم', 'order' => 5]);
        DB::table('departments')->where('slug', 'languages')->update(['name' => 'لغات', 'order' => 6]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('platform_settings', function (Blueprint $table) {
            if (Schema::hasColumn('platform_settings', 'courses_page_heading')) {
                $table->dropColumn('courses_page_heading');
            }
            if (Schema::hasColumn('platform_settings', 'courses_page_description')) {
                $table->dropColumn('courses_page_description');
            }
        });
    }
};
