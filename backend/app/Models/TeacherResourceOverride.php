<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TeacherResourceOverride extends Model
{
    protected $table = 'teacher_resource_overrides';

    protected $fillable = [
        'teacher_id',
        'extra_storage_gb',
        'extra_student_codes',
        'commission_percentage',
        'max_courses_override',
        'created_by',
        'updated_by',
    ];

    protected $casts = [
        'extra_storage_gb' => 'float',
        'extra_student_codes' => 'integer',
        'commission_percentage' => 'decimal:2',
        'max_courses_override' => 'integer',
    ];

    public function teacher()
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater()
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
