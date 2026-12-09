<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class UserApprovalService
{
    public const STATUS_MAP = [
        'approved' => 'active',
        'pending' => 'pending',
        'rejected' => 'rejected',
        'disabled' => 'disabled',
    ];

    /**
     * Single canonical writer for users.approval_status and legacy users.status.
     * Writes both columns atomically inside a single transaction so they cannot drift.
     */
    public static function setApprovalStatus(User $user, string $value, ?string $reason = null): User
    {
        if (!array_key_exists($value, self::STATUS_MAP)) {
            throw new InvalidArgumentException("Invalid approval_status value: {$value}");
        }

        $legacyStatus = self::STATUS_MAP[$value];

        $saved = DB::transaction(function () use ($user, $value, $legacyStatus, $reason) {
            $user->approval_status = $value;
            $user->status = $legacyStatus;

            if ($value === 'approved') {
                $user->rejection_reason = null;
                $user->rejected_at = null;
            } elseif ($value === 'rejected') {
                if ($reason !== null) {
                    $user->rejection_reason = $reason;
                }
                $user->rejected_at = now();
            }

            $user->save();

            return $user;
        });

        // Immediately invalidate public teacher listings cache when a teacher's status changes
        if ($saved->role === 'teacher') {
            $nextVersion = ((int) Cache::get('public_teachers_cache_version', 1)) + 1;
            Cache::forever('public_teachers_cache_version', $nextVersion);
            Cache::forget('public_teachers_list_all_all');
        }

        return $saved;
    }
}
