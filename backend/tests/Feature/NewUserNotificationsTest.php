<?php

namespace Tests\Feature;

use App\Models\Notification;
use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class NewUserNotificationsTest extends TestCase
{
    use DatabaseTransactions;

    public function test_brand_new_student_does_not_receive_pre_registration_broadcasts_as_unread(): void
    {
        $oldTimestamp = Carbon::now()->subDays(5);

        $oldBroadcastAll = Notification::create([
            'title' => 'Old broadcast to all',
            'message' => 'Sent before student registered',
            'recipient_type' => 'all',
        ]);
        $oldBroadcastAll->forceFill(['created_at' => $oldTimestamp, 'updated_at' => $oldTimestamp])->save();

        $oldBroadcastStudents = Notification::create([
            'title' => 'Old broadcast to students',
            'message' => 'Also sent before student registered',
            'recipient_type' => 'students',
        ]);
        $oldBroadcastStudents->forceFill(['created_at' => $oldTimestamp, 'updated_at' => $oldTimestamp])->save();

        $student = User::create([
            'name' => 'Brand New Student',
            'email' => 'new_student_' . rand(10000, 99999) . '@test.com',
            'password' => bcrypt('password123'),
            'role' => 'student',
            'status' => 'active',
        ]);

        $service = app(NotificationService::class);

        $this->assertSame(0, $service->getUnreadCountForUser($student));
        $this->assertCount(0, $service->getNotificationsForUser($student));

        // New broadcast created after registration SHOULD appear and count as unread
        $newTimestamp = Carbon::now()->addSeconds(5);
        $newBroadcast = Notification::create([
            'title' => 'New announcement',
            'message' => 'Sent after registration',
            'recipient_type' => 'students',
        ]);
        $newBroadcast->forceFill(['created_at' => $newTimestamp, 'updated_at' => $newTimestamp])->save();

        // Direct notification to this student SHOULD also appear
        $directNotif = Notification::create([
            'title' => 'Welcome',
            'message' => 'Direct welcome message',
            'recipient_type' => 'specific_student',
            'recipient_id' => $student->id,
        ]);
        $directNotif->forceFill(['created_at' => $newTimestamp, 'updated_at' => $newTimestamp])->save();

        $this->assertSame(2, $service->getUnreadCountForUser($student));
        $this->assertCount(2, $service->getNotificationsForUser($student));
    }
}
