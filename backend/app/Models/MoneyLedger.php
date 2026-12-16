<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MoneyLedger extends Model
{
    protected $table = 'money_ledger';

    protected $fillable = [
        'event_type',
        'amount_paid_piasters',
        'teacher_share_piasters',
        'platform_share_piasters',
        'amount_paid',
        'teacher_share',
        'platform_share',
        'commission_rate',
        'teacher_id',
        'student_id',
        'course_id',
        'package_id',
        'lesson_id',
        'exam_id',
        'purchase_code_id',
        'subscription_payment_id',
        'subscription_invoice_id',
        'payment_method',
        'funding_source',
        'is_test',
        'is_void',
        'void_reason',
        'voided_by',
        'voided_at',
        'source_table',
        'source_id',
        'idempotency_key',
        'description',
        'occurred_at',
    ];

    protected $casts = [
        'amount_paid_piasters' => 'integer',
        'teacher_share_piasters' => 'integer',
        'platform_share_piasters' => 'integer',
        'amount_paid' => 'decimal:2',
        'teacher_share' => 'decimal:2',
        'platform_share' => 'decimal:2',
        'commission_rate' => 'decimal:2',
        'is_test' => 'boolean',
        'is_void' => 'boolean',
        'voided_at' => 'datetime',
        'occurred_at' => 'datetime',
    ];

    public function teacher()
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function student()
    {
        return $this->belongsTo(User::class, 'student_id');
    }

    public function course()
    {
        return $this->belongsTo(Course::class, 'course_id');
    }

    public function package()
    {
        return $this->belongsTo(Package::class, 'package_id');
    }

    public function lesson()
    {
        return $this->belongsTo(Lesson::class, 'lesson_id');
    }

    public function exam()
    {
        return $this->belongsTo(Exam::class, 'exam_id');
    }
}
