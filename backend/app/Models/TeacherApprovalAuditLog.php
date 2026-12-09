<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TeacherApprovalAuditLog extends Model
{
    protected $table = 'teacher_approval_audit_logs';

    protected $fillable = [
        'teacher_id',
        'teacher_name',
        'teacher_email',
        'admin_id',
        'admin_name',
        'admin_email',
        'action',
        'reason',
        'ip_address',
        'user_agent',
        'acted_at',
    ];

    protected $casts = [
        'acted_at' => 'datetime',
    ];

    public function teacher()
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function admin()
    {
        return $this->belongsTo(User::class, 'admin_id');
    }
}
