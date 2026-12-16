<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TeacherPlanChangeHistory extends Model
{
    protected $table = 'teacher_plan_change_histories';

    protected $fillable = [
        'teacher_id',
        'from_plan_id',
        'to_plan_id',
        'from_plan_name',
        'to_plan_name',
        'from_billing_type',
        'to_billing_type',
        'from_cycle',
        'to_cycle',
        'from_commission_percentage',
        'to_commission_percentage',
        'changed_by_id',
        'changed_by_name',
        'approval_mode',
        'reason',
        'effective_at',
    ];

    protected $casts = [
        'from_commission_percentage' => 'decimal:2',
        'to_commission_percentage' => 'decimal:2',
        'effective_at' => 'datetime',
    ];

    public function teacher()
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function fromPlan()
    {
        return $this->belongsTo(SubscriptionPlan::class, 'from_plan_id');
    }

    public function toPlan()
    {
        return $this->belongsTo(SubscriptionPlan::class, 'to_plan_id');
    }
}
