<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\NotificationRead;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class NotificationService
{
    /**
     * Send a notification to specific recipients.
     */
    public function sendNotification($title, $message, $recipientType, $recipientId = null, $senderId = null, $important = false, $sendToAdmin = false)
    {
        $senderId = $senderId ?? (auth()->check() ? auth()->id() : null);

        // Prevent duplicate notifications in the database within a short window (e.g., 5 seconds)
        $duplicate = Notification::where('title', $title)
            ->where('message', $message)
            ->where('recipient_type', $recipientType)
            ->where('recipient_id', $recipientId)
            ->where('sender_id', $senderId)
            ->where('created_at', '>=', Carbon::now()->subSeconds(5))
            ->first();

        if ($duplicate) {
            return $duplicate;
        }

        // Save to database
        $notification = Notification::create([
            'title' => $title,
            'message' => $message,
            'recipient_type' => $recipientType, // all, students, teachers, specific_teacher, specific_student
            'recipient_id' => $recipientId,
            'sender_id' => $senderId,
            'important' => $important,
            'send_to_admin' => $sendToAdmin,
        ]);

        return $notification;
    }

    /**
     * Get notifications visible to a specific user.
     */
    public function getNotificationsForUser(User $user)
    {
        $query = Notification::query();

        // Exclude own notifications unless send_to_admin is true
        $query->where(function ($q) use ($user) {
            $q->whereNull('sender_id')
              ->orWhere('sender_id', '!=', $user->id)
              ->orWhere('send_to_admin', true);
        });

        $query->where(function ($q) use ($user) {
            // Broadcast notifications only apply if created on or after the user registered
            $q->where(function ($broadcast) use ($user) {
                $broadcast->where(function ($types) use ($user) {
                    $types->where('recipient_type', 'all');

                    if ($user->isStudent()) {
                        $types->orWhere('recipient_type', 'students');
                    } elseif ($user->isTeacher()) {
                        $types->orWhere('recipient_type', 'teachers');
                    } elseif ($user->isAdmin() || $user->is_super_admin || $user->is_super) {
                        $types->orWhere('recipient_type', 'teachers')
                              ->orWhere('recipient_type', 'students')
                              ->orWhere('recipient_type', 'admin');
                    }
                });

                if ($user->created_at) {
                    $broadcast->where('notifications.created_at', '>=', $user->created_at);
                }
            });

            // Direct user-targeted notifications always apply
            if ($user->isStudent()) {
                $q->orWhere(function ($sub) use ($user) {
                    $sub->where('recipient_type', 'specific_student')
                        ->where('recipient_id', $user->id);
                });
            } elseif ($user->isTeacher()) {
                $q->orWhere(function ($sub) use ($user) {
                    $sub->where('recipient_type', 'specific_teacher')
                        ->where('recipient_id', $user->id);
                });
            }
        });

        // Add read status
        $notifications = $query->leftJoin('notification_reads', function ($join) use ($user) {
                $join->on('notifications.id', '=', 'notification_reads.notification_id')
                     ->where('notification_reads.user_id', '=', $user->id);
            })
            ->select(
                'notifications.*', 
                DB::raw('notification_reads.read_at is not null as is_read'),
                DB::raw('coalesce(notification_reads.is_seen, false) as is_seen'),
                'notification_reads.seen_at'
            )
            ->orderBy('notifications.created_at', 'desc')
            ->get();

        return $notifications->unique('id')->values();
    }

    /**
     * Get the unread notification count for a user.
     */
    public function getUnreadCountForUser(User $user)
    {
        $query = Notification::query();

        // Exclude own notifications unless send_to_admin is true
        $query->where(function ($q) use ($user) {
            $q->whereNull('sender_id')
              ->orWhere('sender_id', '!=', $user->id)
              ->orWhere('send_to_admin', true);
        });

        $query->where(function ($q) use ($user) {
            // Broadcast notifications only count if created on or after the user registered
            $q->where(function ($broadcast) use ($user) {
                $broadcast->where(function ($types) use ($user) {
                    $types->where('recipient_type', 'all');

                    if ($user->isStudent()) {
                        $types->orWhere('recipient_type', 'students');
                    } elseif ($user->isTeacher()) {
                        $types->orWhere('recipient_type', 'teachers');
                    } elseif ($user->isAdmin() || $user->is_super_admin || $user->is_super) {
                        $types->orWhere('recipient_type', 'admin')
                              ->orWhere('recipient_type', 'teachers')
                              ->orWhere('recipient_type', 'students');
                    }
                });

                if ($user->created_at) {
                    $broadcast->where('notifications.created_at', '>=', $user->created_at);
                }
            });

            // Direct user-targeted notifications always count
            if ($user->isStudent()) {
                $q->orWhere(function ($sub) use ($user) {
                    $sub->where('recipient_type', 'specific_student')
                        ->where('recipient_id', $user->id);
                });
            } elseif ($user->isTeacher()) {
                $q->orWhere(function ($sub) use ($user) {
                    $sub->where('recipient_type', 'specific_teacher')
                        ->where('recipient_id', $user->id);
                });
            }
        });

        // Exclude read notifications
        $query->whereNotExists(function ($subQuery) use ($user) {
            $subQuery->select(DB::raw(1))
                ->from('notification_reads')
                ->whereColumn('notification_reads.notification_id', 'notifications.id')
                ->where('notification_reads.user_id', $user->id)
                ->whereNotNull('notification_reads.read_at');
        });

        return $query->count();
    }

    /**
     * Mark a specific notification as read for a user.
     */
    public function markAsRead(User $user, $notificationId)
    {
        $exists = NotificationRead::where('notification_id', $notificationId)
            ->where('user_id', $user->id)
            ->exists();

        if (!$exists) {
            NotificationRead::create([
                'notification_id' => $notificationId,
                'user_id' => $user->id,
                'read_at' => Carbon::now(),
            ]);
        }

        return true;
    }

    /**
     * Mark all visible notifications as read for a user.
     */
    public function markAllAsRead(User $user)
    {
        $notifications = $this->getNotificationsForUser($user);

        foreach ($notifications as $notification) {
            if (!$notification->is_read) {
                $exists = NotificationRead::where('notification_id', $notification->id)
                    ->where('user_id', $user->id)
                    ->exists();

                if (!$exists) {
                    NotificationRead::create([
                        'notification_id' => $notification->id,
                        'user_id' => $user->id,
                        'read_at' => Carbon::now(),
                    ]);
                }
            }
        }

        return true;
    }

    /**
     * Mark a specific notification as seen (dismissed) for a user.
     */
    public function markAsSeen(User $user, $notificationId)
    {
        $read = NotificationRead::where('notification_id', $notificationId)
            ->where('user_id', $user->id)
            ->first();

        if ($read) {
            $read->update([
                'is_seen' => true,
                'seen_at' => Carbon::now(),
            ]);
        } else {
            NotificationRead::create([
                'notification_id' => $notificationId,
                'user_id' => $user->id,
                'is_seen' => true,
                'seen_at' => Carbon::now(),
            ]);
        }

        return true;
    }
}
