<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SubscriptionInvoice extends Model
{
    protected $table = 'subscription_invoices';

    protected $fillable = [
        'teacher_id',
        'teacher_subscription_id',
        'plan_id',
        'period',
        'kind',
        'cycle',
        'period_start',
        'period_end',
        'active_students',
        'overage_students',
        'base_amount_piasters',
        'overage_amount_piasters',
        'total_amount_piasters',
        'paid_amount_piasters',
        'due_amount_piasters',
        'status',
        'payment_method',
        'is_non_cash',
        'is_test',
        'receipt_reference',
        'idempotency_key',
        'notes',
        'rejected_reason',
        'confirmed_by',
        'confirmed_by_name',
        'paid_at',
    ];

    protected $casts = [
        'period_start' => 'date',
        'period_end' => 'date',
        'active_students' => 'integer',
        'overage_students' => 'integer',
        'base_amount_piasters' => 'integer',
        'overage_amount_piasters' => 'integer',
        'total_amount_piasters' => 'integer',
        'paid_amount_piasters' => 'integer',
        'due_amount_piasters' => 'integer',
        'is_non_cash' => 'boolean',
        'is_test' => 'boolean',
        'paid_at' => 'datetime',
    ];

    public function teacher()
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function subscription()
    {
        return $this->belongsTo(TeacherSubscription::class, 'teacher_subscription_id');
    }

    public function plan()
    {
        return $this->belongsTo(SubscriptionPlan::class, 'plan_id');
    }
}
