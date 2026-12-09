<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Add only the missing columns to subscription_plans
        Schema::table('subscription_plans', function (Blueprint $table) {
            if (!Schema::hasColumn('subscription_plans', 'student_cap')) {
                $table->unsignedInteger('student_cap')->default(20);
            }
            if (!Schema::hasColumn('subscription_plans', 'extra_student_price_piasters')) {
                $table->unsignedBigInteger('extra_student_price_piasters')->default(0);
            }
            if (!Schema::hasColumn('subscription_plans', 'annual_discount_percent')) {
                $table->unsignedTinyInteger('annual_discount_percent')->default(0);
            }
            if (!Schema::hasColumn('subscription_plans', 'video_gb_limit')) {
                $table->decimal('video_gb_limit', 10, 2)->default(0);
            }
            if (!Schema::hasColumn('subscription_plans', 'storage_gb_limit')) {
                $table->decimal('storage_gb_limit', 10, 2)->default(0);
            }
            if (!Schema::hasColumn('subscription_plans', 'features')) {
                $table->json('features')->nullable();
            }
            if (!Schema::hasColumn('subscription_plans', 'is_recommended')) {
                $table->boolean('is_recommended')->default(false);
            }
            if (!Schema::hasColumn('subscription_plans', 'sort_order')) {
                $table->integer('sort_order')->default(0);
            }
        });

        // 2. Add video_gb_used to teacher_subscriptions (starting at 0)
        Schema::table('teacher_subscriptions', function (Blueprint $table) {
            if (!Schema::hasColumn('teacher_subscriptions', 'video_gb_used')) {
                $table->decimal('video_gb_used', 10, 2)->default(0);
            }
        });

        // 3. Add platform_commission_percentage to platform_settings
        Schema::table('platform_settings', function (Blueprint $table) {
            if (!Schema::hasColumn('platform_settings', 'platform_commission_percentage')) {
                $table->decimal('platform_commission_percentage', 5, 2)->default(0.00);
            }
        });

        // 4. Populate the 4 existing plans with exact specified values without changing prices (except Pro 649.95 -> 650.00)
        $planConfigs = [
            'starter' => [
                'extra_student_price_piasters' => 1000, // 10 EGP
                'annual_discount_percent' => 20,
                'is_recommended' => false,
                'features' => [
                    'لوحة تحكم كاملة لإدارة الكورسات والمحاضرات',
                    'حماية متقدمة للفيديوهات عبر Bunny Stream',
                    'نظام اختبارات إلكترونية وتصحيح تلقائي فوري',
                    'تقارير متابعة الطلاب والنتائج',
                    'دعم فني عبر المنصة',
                ],
            ],
            'pro' => [
                'fix_price' => 650.00,
                'extra_student_price_piasters' => 1000, // 10 EGP
                'annual_discount_percent' => 20,
                'is_recommended' => true,
                'features' => [
                    'جميع مميزات باقة Starter',
                    'سعة طلاب ومساحة فيديو أكبر للنمو',
                    'امتحانات شهرية شاملة بنظام منع الغش',
                    'نظام أكواد الشحن والتفعيل المخصصة',
                    'تقارير مالية وإيرادات تفصيلية',
                ],
            ],
            'academy' => [
                'extra_student_price_piasters' => 1200, // 12 EGP
                'annual_discount_percent' => 25,
                'is_recommended' => false,
                'features' => [
                    'جميع مميزات باقة Pro',
                    'استيعاب حتى 60 طالب نشط مع إمكانية التوسع',
                    '60 جيجابايت تخزين واستهلاك فيديو',
                    'باقات مجمعة وعروض خصومات للكورسات',
                    'أولوية في الدعم الفني والمتابعة',
                ],
            ],
            'vip' => [
                'extra_student_price_piasters' => 1200, // 12 EGP
                'annual_discount_percent' => 25,
                'is_recommended' => false,
                'features' => [
                    'جميع مميزات باقة Academy',
                    'استيعاب حتى 100 طالب نشط مع مرونة كاملة',
                    '80 جيجابايت تخزين واستهلاك فيديو عالي السرعة',
                    'ربط تنبيهات تليجرام وإشعارات مخصصة للطلاب',
                    'دعم فني مخصص على مدار الساعة',
                ],
            ],
        ];

        $plans = DB::table('subscription_plans')->get();
        foreach ($plans as $plan) {
            $slugKey = strtolower(trim((string) ($plan->slug ?: $plan->name)));
            $cfg = $planConfigs[$slugKey] ?? null;

            $studentCap = (int) ($plan->student_codes ?: $plan->included_codes ?: $plan->max_codes_limit ?: 20);
            $storageGb = (float) ($plan->video_storage_gb ?: $plan->max_storage_gb ?: $plan->default_storage_gb ?: 20);

            $updateData = [
                'student_cap' => $studentCap,
                'video_gb_limit' => $storageGb,
                'storage_gb_limit' => $storageGb,
                'is_recommended' => $cfg ? $cfg['is_recommended'] : (bool) ($plan->recommended ?? false),
            ];

            if ($cfg) {
                $updateData['extra_student_price_piasters'] = $cfg['extra_student_price_piasters'];
                $updateData['annual_discount_percent'] = $cfg['annual_discount_percent'];
                if (empty($plan->features)) {
                    $updateData['features'] = json_encode($cfg['features'], JSON_UNESCAPED_UNICODE);
                }

                $monthlyEgp = isset($cfg['fix_price']) ? $cfg['fix_price'] : (float) ($plan->price ?: $plan->price_egp ?: 0);
                if (isset($cfg['fix_price'])) {
                    $updateData['price'] = $cfg['fix_price'];
                    $updateData['price_egp'] = $cfg['fix_price'];
                    $updateData['finalPrice'] = $cfg['fix_price'];
                }

                // Sync billing_options.yearly to match annual_discount_percent
                $billingOptions = $plan->billing_options ? json_decode($plan->billing_options, true) : [];
                if (!is_array($billingOptions)) {
                    $billingOptions = [];
                }
                $billingOptions['monthly'] = [
                    'enabled' => true,
                    'price' => $monthlyEgp,
                    'discount' => 0,
                ];
                $billingOptions['yearly'] = [
                    'enabled' => true,
                    'price' => round($monthlyEgp * 12, 2),
                    'discount' => $cfg['annual_discount_percent'],
                ];
                $updateData['billing_options'] = json_encode($billingOptions, JSON_UNESCAPED_UNICODE);
            }

            DB::table('subscription_plans')->where('id', $plan->id)->update($updateData);
        }
    }

    public function down(): void
    {
        Schema::table('subscription_plans', function (Blueprint $table) {
            $cols = array_filter([
                'student_cap',
                'extra_student_price_piasters',
                'annual_discount_percent',
                'video_gb_limit',
                'storage_gb_limit',
                'features',
                'is_recommended',
            ], fn ($c) => Schema::hasColumn('subscription_plans', $c));
            if (!empty($cols)) {
                $table->dropColumn($cols);
            }
        });

        Schema::table('teacher_subscriptions', function (Blueprint $table) {
            if (Schema::hasColumn('teacher_subscriptions', 'video_gb_used')) {
                $table->dropColumn('video_gb_used');
            }
        });

        Schema::table('platform_settings', function (Blueprint $table) {
            if (Schema::hasColumn('platform_settings', 'platform_commission_percentage')) {
                $table->dropColumn('platform_commission_percentage');
            }
        });
    }
};
