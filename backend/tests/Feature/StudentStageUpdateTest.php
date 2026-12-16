<?php

namespace Tests\Feature;

use App\Models\AcademicGrade;
use App\Models\AcademicStage;
use App\Models\Course;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StudentStageUpdateTest extends TestCase
{
    use RefreshDatabase;

    private function seedTaxonomy(): array
    {
        $primary = AcademicStage::updateOrCreate(['slug' => 'primary'], ['name' => 'المرحلة الابتدائية', 'sector' => 'school', 'order' => 1, 'is_active' => true]);
        $prep = AcademicStage::updateOrCreate(['slug' => 'preparatory'], ['name' => 'المرحلة الإعدادية', 'sector' => 'school', 'order' => 2, 'is_active' => true]);
        $sec = AcademicStage::updateOrCreate(['slug' => 'secondary'], ['name' => 'المرحلة الثانوية', 'sector' => 'school', 'order' => 3, 'is_active' => true]);
        $uni = AcademicStage::updateOrCreate(['slug' => 'faclty'], ['name' => 'المرحلة الجامعيه', 'sector' => 'university', 'order' => 4, 'is_active' => true]);

        $prep3 = AcademicGrade::updateOrCreate(['slug' => 'third_preparatory'], ['stage_id' => $prep->id, 'name' => 'الصف الثالث الإعدادي', 'order' => 3, 'is_active' => true]);
        $sec2 = AcademicGrade::updateOrCreate(['slug' => 'second_secondary'], ['stage_id' => $sec->id, 'name' => 'الصف الثاني الثانوي', 'order' => 2, 'is_active' => true]);
        $sec3 = AcademicGrade::updateOrCreate(['slug' => 'third_secondary'], ['stage_id' => $sec->id, 'name' => 'الصف الثالث الثانوي', 'order' => 3, 'is_active' => true]);
        $bak = AcademicGrade::updateOrCreate(['slug' => 'alsf-alaol-bkalorya'], ['stage_id' => $sec->id, 'name' => 'الصف الأول بكالوريا', 'order' => 4, 'is_active' => true]);
        $uni1 = AcademicGrade::updateOrCreate(['slug' => 'alfrkh-alaoly'], ['stage_id' => $uni->id, 'name' => 'الفرقة الأولى', 'order' => 1, 'is_active' => true]);

        return compact('primary', 'prep', 'sec', 'uni', 'prep3', 'sec2', 'sec3', 'bak', 'uni1');
    }

    public function test_student_can_change_stage_and_grade_and_recommended_courses_updates_immediately()
    {
        $tax = $this->seedTaxonomy();
        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active']);
        $student = User::factory()->create([
            'role' => 'student',
            'grades' => ['second_secondary'],
            'category' => 'school',
            'status' => 'active',
            'approval_status' => 'approved',
        ]);

        Course::create(['teacher_id' => $teacher->id, 'title' => 'Secondary Course', 'price' => 100, 'grade' => 'second_secondary', 'subject' => 'math', 'is_published' => true]);
        Course::create(['teacher_id' => $teacher->id, 'title' => 'Prep 3 Course', 'price' => 100, 'grade' => 'third_preparatory', 'subject' => 'math', 'is_published' => true]);

        // Switch BOTH stage & grade: Secondary -> Preparatory (third_preparatory)
        $res = $this->actingAs($student)->postJson('/api/student/profile/stage', [
            'stage' => 'preparatory',
            'stage_id' => $tax['prep']->id,
            'grade' => 'third_preparatory',
        ])->assertStatus(200)->json();

        $this->assertEquals('third_preparatory', $res['profile_info']['grade_key']);
        $this->assertEquals('preparatory', $res['profile_info']['stage_slug']);
        $this->assertEquals('المرحلة الإعدادية', $res['profile_info']['stage_name']);
        $this->assertEquals(['third_preparatory'], $student->fresh()->grades);
        $this->assertEquals('school', $student->fresh()->category);

        $feed = $this->actingAs($student)->getJson('/api/student/recommended-courses')->assertStatus(200)->json();
        $this->assertCount(1, $feed['courses']);
        $this->assertEquals('Prep 3 Course', $feed['courses'][0]['title']);

        // Switch to University (normalizes typo "المرحلة الجامعيه" -> "المرحلة الجامعية" and sets category = university)
        $uniRes = $this->actingAs($student)->postJson('/api/student/profile/stage', [
            'stage' => 'faclty',
            'stage_id' => $tax['uni']->id,
            'grade' => 'alfrkh-alaoly',
        ])->assertStatus(200)->json();

        $this->assertEquals('المرحلة الجامعية', $uniRes['profile_info']['stage_name']);
        $this->assertTrue($uniRes['profile_info']['is_university']);
        $this->assertEquals('university', $student->fresh()->category);

        // Switch back from University -> Secondary Bakaloria (category resets to school!)
        $bakRes = $this->actingAs($student)->postJson('/api/student/profile/stage', [
            'stage' => 'secondary',
            'stage_id' => $tax['sec']->id,
            'grade' => 'alsf-alaol-bkalorya',
        ])->assertStatus(200)->json();

        $this->assertEquals('alsf-alaol-bkalorya', $bakRes['profile_info']['grade_key']);
        $this->assertFalse($bakRes['profile_info']['is_university']);
        $this->assertEquals('school', $student->fresh()->category);
    }

    public function test_mismatched_stage_and_grade_or_unknown_grade_is_rejected_with_422()
    {
        $tax = $this->seedTaxonomy();
        $student = User::factory()->create([
            'role' => 'student',
            'grades' => ['second_secondary'],
            'category' => 'school',
            'status' => 'active',
            'approval_status' => 'approved',
        ]);

        // Mismatched stage (preparatory) + grade (second_secondary) -> 422
        $this->actingAs($student)->postJson('/api/student/profile/stage', [
            'stage' => 'preparatory',
            'stage_id' => $tax['prep']->id,
            'grade' => 'second_secondary',
        ])->assertStatus(422);

        // Unknown grade -> 422
        $this->actingAs($student)->postJson('/api/student/profile/stage', [
            'stage' => 'primary',
            'stage_id' => $tax['primary']->id,
            'grade' => 'nonexistent_grade',
        ])->assertStatus(422);

        // Missing grade -> 422
        $this->actingAs($student)->postJson('/api/student/profile/stage', [
            'stage' => 'preparatory',
        ])->assertStatus(422);

        // Student's stored grade MUST remain unchanged
        $this->assertEquals(['second_secondary'], $student->fresh()->grades);
    }
}
