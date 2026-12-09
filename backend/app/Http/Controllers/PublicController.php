<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Course;
use App\Models\Lesson;
use App\Models\Enrollment;
use App\Models\VideoProgress;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class PublicController extends Controller
{
    /**
     * Get home page statistics and lists.
     */
    public function home()
    {
        // Database statistics
        $teachersCount = User::where('role', 'teacher')->where('status', 'active')->count();
        $coursesCount = Course::where('is_published', true)->count();
        $lessonsCount = Lesson::whereHas('unit.course', function ($q) {
            $q->where('is_published', true);
        })->count();
        $studentsCount = User::where('role', 'student')->where('status', 'active')->count();

        // Featured published courses and bundles (up to 6)
        $featuredCourses = Course::with([
            'teacher',
            'childCourses' => function ($q) {
                $q->withCount(['units', 'lessons']);
            }
        ])
            ->withCount(['units', 'lessons'])
            ->where('is_published', true)
            ->latest()
            ->take(6)
            ->get();

        // Popular teachers (based on student enrollment counts)
        $popularTeachers = User::where('role', 'teacher')
            ->where('status', 'active')
            ->withCount(['courses as students_count' => function ($query) {
                $query->join('enrollments', 'courses.id', '=', 'enrollments.course_id');
            }])
            ->withCount(['courses as published_courses_count' => function ($query) {
                $query->where('is_published', true);
            }])
            ->orderBy('students_count', 'desc')
            ->take(4)
            ->get();

        return response()->json([
            'stats' => [
                'teachers_count' => $teachersCount,
                'courses_count' => $coursesCount,
                'lessons_count' => $lessonsCount,
                'courses_and_lessons_count' => $coursesCount + $lessonsCount,
                'students_count' => $studentsCount,
            ],
            'featured_courses' => $featuredCourses,
            'popular_teachers' => $popularTeachers,
        ]);
    }

    /**
     * Dedicated public statistics endpoint.
     */
    public function statistics()
    {
        $teachersCount = User::where('role', 'teacher')->where('status', 'active')->count();
        $coursesCount = Course::where('is_published', true)->count();
        $lessonsCount = Lesson::whereHas('unit.course', function ($q) {
            $q->where('is_published', true);
        })->count();
        $studentsCount = User::where('role', 'student')->where('status', 'active')->count();

        return response()->json([
            'teachers_count' => $teachersCount,
            'courses_count' => $coursesCount,
            'lessons_count' => $lessonsCount,
            'courses_and_lessons_count' => $coursesCount + $lessonsCount,
            'students_count' => $studentsCount,
        ]);
    }

    /**
     * AJAX Cascading Filter 1: Get subjects for a grade/category based on published courses.
     */
    public function filterSubjects(Request $request)
    {
        $grade = $request->grade;
        $category = $request->category;

        $query = Course::where('is_published', true);

        if ($grade) {
            $query->where('grade', $grade);
        }

        if ($category && $category !== 'all') {
            $query->where(function($q) use ($category) {
                $q->where('category', $category);
                if ($category === 'school' || $category === 'general_education') {
                    $q->orWhereNull('category');
                }
            });
        }

        $subjects = $query->distinct()->pluck('subject');

        return response()->json($subjects);
    }

    /**
     * AJAX Cascading Filter 2: Get teachers teaching a subject in a grade/category.
     */
    public function filterTeachers(Request $request)
    {
        $grade = $request->grade;
        $subject = $request->subject;
        $category = $request->category;

        $teachers = User::where('role', 'teacher')
            ->where('status', 'active')
            ->where(function ($q) use ($grade, $subject, $category) {
                // Either matching course criteria
                $q->whereHas('courses', function ($query) use ($grade, $subject, $category) {
                    if ($grade) {
                        $query->where('grade', $grade);
                    }
                    if ($subject) {
                        $query->where('subject', $subject);
                    }
                    if ($category && $category !== 'all') {
                        $query->where(function($sq) use ($category) {
                            $sq->where('category', $category);
                            if ($category === 'school' || $category === 'general_education') {
                                $sq->orWhereNull('category');
                            }
                        });
                    }
                    $query->where('is_published', true);
                })
                // Or matching explicit profile subject & grade fields
                ->orWhere(function ($query) use ($grade, $subject, $category) {
                    $query->where(function ($sq) use ($subject) {
                        if ($subject) {
                            $sq->where('subject', $subject)
                               ->orWhere('subject', 'LIKE', $subject . ',%')
                               ->orWhere('subject', 'LIKE', '%,' . $subject)
                               ->orWhere('subject', 'LIKE', '%,' . $subject . ',%');
                        }
                    });
                    if ($grade) {
                        $query->whereJsonContains('grades', $grade);
                    }
                    if ($category && $category !== 'all') {
                        $query->where(function($cq) use ($category) {
                            $cq->where('category', $category);
                            if ($category === 'school' || $category === 'general_education') {
                                $cq->orWhereNull('category');
                            }
                        });
                    }
                });
            })
            ->withCount(['courses as published_courses_count' => function ($query) {
                $query->where('is_published', true);
            }])
            ->get();

        return response()->json($teachers);
    }

    /**
     * Get teachers list.
     */
    public function teachers(Request $request)
    {
        $teachingMode = $request->input('teaching_mode');
        $category = $request->input('category');
        $cacheVersion = (int) \Cache::get('public_teachers_cache_version', 1);
        $cacheKey = 'public_teachers_list_v' . $cacheVersion . '_' . ($teachingMode ?: 'all') . '_' . ($category ?: 'all');

        $teachers = \Cache::remember($cacheKey, 300, function() use ($teachingMode, $category) {
            $query = User::where('role', 'teacher')
                ->where('status', 'active');

            if ($category && $category !== 'all') {
                $query->where(function($q) use ($category) {
                    $q->where('category', $category);
                    if ($category === 'school' || $category === 'general_education') {
                        $q->orWhereNull('category');
                    }
                });
            }

            if ($teachingMode) {
                if ($teachingMode === 'online') {
                    $query->whereIn('teaching_mode', ['online', 'both']);
                } elseif ($teachingMode === 'center') {
                    $query->whereIn('teaching_mode', ['center', 'both']);
                } elseif ($teachingMode === 'both') {
                    $query->where('teaching_mode', 'both');
                }
            }

            return $query->withCount(['courses as students_count' => function ($query) {
                    $query->join('enrollments', 'courses.id', '=', 'enrollments.course_id');
                }])
                ->withCount(['courses as published_courses_count' => function ($query) {
                    $query->where('is_published', true);
                }])
                ->get()
                ->makeHidden([
                    'phone',
                    'parent_phone',
                    'wallet_balance',
                    'email',
                    'password',
                    'remember_token',
                    'must_change_password',
                    'current_session_token',
                    'permissions',
                    'rejection_reason',
                    'bunny_storage_used_gb',
                    'bunny_storage_limit_gb',
                ])
                ->toArray();
        });

        return response()->json($teachers);
    }

    /**
     * Helper to normalize Arabic and slug strings for resilient search and SEO matching.
     */
    private function normalizeArabicString(?string $text): string
    {
        if (!$text) return '';
        $text = urldecode($text);
        $text = str_replace(['_', '-'], ' ', $text);
        // Strip common titles so they don't corrupt identity matching
        $text = preg_replace('/^(مستر|استاذ|أستاذ|أ\.|دكتور|د\.|د\/|مهندس|باشمهندس)\s+/u', '', trim($text));
        $text = preg_replace('/[أإآ]/u', 'ا', $text);
        $text = preg_replace('/ة/u', 'ه', $text);
        $text = preg_replace('/ى/u', 'ي', $text);
        $text = preg_replace('/[\x{064B}-\x{065F}]/u', '', $text); // Remove diacritics
        return trim(mb_strtolower($text, 'UTF-8'));
    }

    /**
     * Get a specific teacher's profile.
     */
    public function teacherProfile($id)
    {
        $teacher = null;
        $decoded = urldecode($id);

        if (is_numeric($id)) {
            $teacher = User::where('role', 'teacher')
                ->where('status', 'active')
                ->where('id', (int)$id)
                ->first();
        }

        // 1. Direct slug match
        if (!$teacher) {
            $teacher = User::where('role', 'teacher')
                ->where('status', 'active')
                ->where('slug', $decoded)
                ->first();
        }

        // 2. Normalized slug or title match against active teachers
        if (!$teacher) {
            $normTarget = $this->normalizeArabicString($decoded);
            $activeTeachers = User::where('role', 'teacher')
                ->where('status', 'active')
                ->get();

            // Match normalized slug or normalized name
            $teacher = $activeTeachers->first(function ($t) use ($decoded, $normTarget) {
                if ($t->slug === $decoded) return true;
                if ($this->normalizeArabicString($t->slug) === $normTarget) return true;
                if ($this->normalizeArabicString($t->name) === $normTarget) return true;
                return false;
            });

            // Match containment if target is descriptive (at least 3 characters)
            if (!$teacher && mb_strlen($normTarget, 'UTF-8') >= 3) {
                $teacher = $activeTeachers->first(function ($t) use ($normTarget) {
                    $normName = $this->normalizeArabicString($t->name);
                    return str_contains($normName, $normTarget) || str_contains($normTarget, $normName);
                });
            }

            // Match transliterated English slug (e.g. jomaa-aleyady -> مستر جمعه العيادي)
            if (!$teacher) {
                $cleanEn = strtolower(str_replace(['_', ' '], '-', $decoded));
                $teacher = $activeTeachers->first(function ($t) use ($cleanEn) {
                    if (str_contains($cleanEn, 'jomaa') || str_contains($cleanEn, 'gomaa')) {
                        if (str_contains($cleanEn, 'yady') && str_contains($t->name, 'العيادي')) {
                            return true;
                        }
                    }
                    if (str_contains($cleanEn, 'khaled') && str_contains($t->name, 'خالد')) {
                        return true;
                    }
                    return false;
                });
            }
        }

        if (!$teacher) {
            abort(404, 'Teacher not found');
        }

        // Load relations and counts
        $teacher->loadCount([
            'courses as students_count' => function ($query) {
                $query->join('enrollments', 'courses.id', '=', 'enrollments.course_id');
            },
            'courses as published_courses_count' => function ($query) {
                $query->where('is_published', true);
            }
        ]);

        $teacherId = $teacher->id;

        $authUser = auth('sanctum')->user() ?: request()->user();
        $enrolledCourseIds = [];
        if ($authUser && $authUser->role === 'student') {
            $enrolledCourseIds = \App\Models\Enrollment::where('student_id', $authUser->id)
                ->whereNull('package_id')
                ->whereNull('lesson_id')
                ->pluck('course_id')
                ->toArray();
        }

        $courses = Course::where('teacher_id', $teacherId)
            ->where('is_published', true)
            ->get()
            ->map(function ($c) use ($enrolledCourseIds) {
                $c->is_subscribed = in_array($c->id, $enrolledCourseIds);
                return $c;
            });

        // Get monthly packages created by this teacher
        $packages = \App\Models\Package::whereHas('course', function ($q) use ($teacherId) {
            $q->where('teacher_id', $teacherId);
        })->with(['lessons', 'course'])->withCount('enrollments')->get();

        $teacher->makeHidden([
            'phone',
            'parent_phone',
            'wallet_balance',
            'email',
            'password',
            'remember_token',
            'must_change_password',
            'current_session_token',
            'permissions',
            'rejection_reason',
            'bunny_storage_used_gb',
            'bunny_storage_limit_gb',
        ]);

        return response()->json([
            'teacher' => $teacher,
            'courses' => $courses,
            'packages' => $packages,
            'statistics' => [
                'courses_count' => $courses->count(),
                'students_count' => $teacher->students_count,
            ]
        ]);
    }

    /**
     * Browse all courses with search/filtering.
     */
    public function courses(Request $request)
    {
        $query = Course::with([
            'teacher',
            'childCourses' => function ($q) {
                $q->withCount(['units', 'lessons']);
            }
        ])->withCount(['units', 'lessons'])->where('is_published', true);

        if ($request->has('category') && $request->category && $request->category !== 'all') {
            $category = $request->category;
            $query->where(function($q) use ($category) {
                $q->where('category', $category);
                if ($category === 'school' || $category === 'general_education') {
                    $q->orWhereNull('category');
                }
            });
        }

        if ($request->has('grade') && $request->grade) {
            $grade = $request->grade;
            $query->where(function($q) use ($grade) {
                $q->where('grade', $grade)
                  ->orWhere(function($bq) use ($grade) {
                      $bq->where('is_bundle', true)
                         ->whereHas('childCourses', function($cq) use ($grade) {
                             $cq->where('grade', $grade);
                         });
                  });
            });
        }

        if ($request->has('subject') && $request->subject) {
            $subject = $request->subject;
            $query->where(function($q) use ($subject) {
                $q->where('subject', $subject)
                  ->orWhere(function($bq) use ($subject) {
                      $bq->where('is_bundle', true)
                         ->whereHas('childCourses', function($cq) use ($subject) {
                             $cq->where('subject', $subject);
                         });
                  });
            });
        }

        if ($request->has('teacher_id') && $request->teacher_id) {
            $teacherId = $request->teacher_id;
            $query->where(function($q) use ($teacherId) {
                $q->where('teacher_id', $teacherId)
                  ->orWhere(function($bq) use ($teacherId) {
                      $bq->where('is_bundle', true)
                         ->whereHas('childCourses', function($cq) use ($teacherId) {
                             $cq->where('teacher_id', $teacherId);
                         });
                  });
            });
        }

        if ($request->has('availability') && $request->availability) {
            $query->where('availability', $request->availability);
        }

        if ($request->has('search') && $request->search) {
            $query->where('title', 'ilike', '%' . $request->search . '%');
        }

        $user = Auth::guard('sanctum')->user();
        if ($user && $user->isStudent() && $user->student_type) {
            if ($user->student_type === 'online') {
                $query->orderByRaw("CASE WHEN availability = 'online' THEN 1 WHEN availability = 'both' THEN 2 ELSE 3 END");
            } elseif ($user->student_type === 'center') {
                $query->orderByRaw("CASE WHEN availability = 'center' THEN 1 WHEN availability = 'both' THEN 2 ELSE 3 END");
            }
        }

        $courses = $query->orderBy('created_at', 'desc')->get();

        return response()->json($courses);
    }

    /**
     * Browse all packages with search/filtering.
     */
    public function packages(Request $request)
    {
        $query = \App\Models\Package::with(['course.teacher', 'lessons'])
            ->withCount('enrollments');

        // Apply filters through the associated course
        $query->whereHas('course', function ($q) use ($request) {
            $q->where('is_published', true);

            if ($request->has('grade') && $request->grade) {
                $q->where('grade', $request->grade);
            }

            if ($request->has('subject') && $request->subject) {
                $q->where('subject', $request->subject);
            }

            if ($request->has('teacher_id') && $request->teacher_id) {
                $q->where('teacher_id', $request->teacher_id);
            }
        });

        if ($request->has('search') && $request->search) {
            $query->where('title', 'ilike', '%' . $request->search . '%');
        }

        $packages = $query->latest()->get();

        return response()->json($packages);
    }

    /**
     * View a course detail (Accordion layout structure).
     */
    public function courseDetail($id, Request $request)
    {
        if (str_starts_with($id, 'bundle-')) {
            $packageId = str_replace('bundle-', '', $id);
            $package = \App\Models\Package::with(['lessons.unit.course', 'teacher'])->findOrFail($packageId);

            $course = (object) [
                'id' => 'bundle-' . $package->id,
                'title' => $package->title,
                'description' => $package->description,
                'cover_image' => $package->package_thumbnail ?: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=500',
                'teacher_id' => $package->teacher_id,
                'teacher' => $package->teacher,
                'is_published' => true,
                'created_at' => $package->created_at,
                'updated_at' => $package->updated_at,
                'last_content_updated_at' => $package->updated_at,
            ];

            // Group lessons by unit
            $lessons = $package->lessons()->with(['videos', 'pdfs', 'exams'])->get();
            $units = $lessons->groupBy('unit_id')->map(function ($unitLessons) {
                $firstLesson = $unitLessons->first();
                $originalUnit = $firstLesson->unit;
                return [
                    'id' => $originalUnit->id,
                    'title' => $originalUnit->title . ' (' . $originalUnit->course->title . ')',
                    'course_id' => $originalUnit->course_id,
                    'lessons' => $unitLessons->map(function ($l) {
                        return [
                            'id' => $l->id,
                            'title' => $l->title,
                            'description' => $l->description,
                            'price' => $l->price,
                            'videos' => $l->videos,
                            'pdfs' => $l->pdfs,
                            'exams' => $l->exams,
                        ];
                    }),
                ];
            })->values();

            $isEnrolled = false;
            $user = Auth::guard('sanctum')->user();
            if ($user) {
                if ($user->isAdmin() || ($user->isTeacher() && $package->teacher_id === $user->id)) {
                    $isEnrolled = true;
                } elseif ($user->isStudent()) {
                    $isEnrolled = Enrollment::where('student_id', $user->id)
                        ->where('package_id', $package->id)
                        ->exists();
                }
            }

            return response()->json([
                'course' => $course,
                'units' => $units,
                'packages' => [],
                'is_enrolled' => $isEnrolled,
                'last_watched' => null,
                'availability_message' => null,
                'view_limit_exceeded' => false,
            ]);
        }

        $course = null;
        $decoded = urldecode($id);

        if (is_numeric($id)) {
            $course = Course::with('teacher')->where('is_published', true)->where('id', (int)$id)->first();
        }

        if (!$course) {
            $course = Course::with('teacher')->where('is_published', true)->where('slug', $decoded)->first();
        }

        if (!$course) {
            $normTarget = $this->normalizeArabicString($decoded);
            $publishedCourses = Course::with('teacher')->where('is_published', true)->get();

            $course = $publishedCourses->first(function ($c) use ($decoded, $normTarget) {
                if ($c->slug === $decoded) return true;
                if ($this->normalizeArabicString($c->slug) === $normTarget) return true;
                if ($this->normalizeArabicString($c->title) === $normTarget) return true;
                return false;
            });

            if (!$course && mb_strlen($normTarget, 'UTF-8') >= 3) {
                $course = $publishedCourses->first(function ($c) use ($normTarget) {
                    $normTitle = $this->normalizeArabicString($c->title);
                    return str_contains($normTitle, $normTarget) || str_contains($normTarget, $normTitle);
                });
            }
        }

        if (!$course) {
            abort(404, 'Course not found');
        }

        if ($course->is_bundle) {
            $childCourses = $course->childCourses()
                ->with(['units' => function ($q) {
                    $q->orderBy('order')->with(['lessons' => function ($l) {
                        $l->orderBy('order')->with(['videos', 'pdfs', 'exams']);
                    }]);
                }])
                ->get();

            $isEnrolled = false;
            $user = \Illuminate\Support\Facades\Auth::guard('sanctum')->user();
            if ($user) {
                if ($user->isAdmin() || ($user->isTeacher() && $course->teacher_id === $user->id)) {
                    $isEnrolled = true;
                } elseif ($user->isStudent()) {
                    $isEnrolled = \App\Services\StudentAccessService::hasAccess($user->id, $course->id);
                }
            }

            $isStudent = $user && $user->isStudent();
            $viewLimitExceeded = false;
            $viewLimitDetails = null;
            if ($user && $user->isStudent() && $isEnrolled) {
                if ($course->hasExceededViewLimitForStudent($user->id)) {
                    $viewLimitExceeded = true;
                }
                $viewLimitDetails = $course->getStudentViewLimitDetails($user->id);
            }

            // Fetch progresses if student
            $videoProgresses = collect();
            $pdfProgresses = [];
            $examAttempts = [];
            if ($user && $user->isStudent()) {
                $childIds = \DB::table('course_bundle_items')->where('parent_id', $course->id)->pluck('child_id')->toArray();
                $lessonIds = \App\Models\Lesson::whereIn('unit_id', function ($q) use ($childIds) {
                    $q->select('id')->from('units')->whereIn('course_id', $childIds);
                })->pluck('id');

                $videoIds = \App\Models\Video::whereIn('lesson_id', $lessonIds)->pluck('id');
                $pdfIds = \App\Models\Pdf::whereIn('lesson_id', $lessonIds)->pluck('id');
                $examIds = \App\Models\Exam::whereIn('lesson_id', $lessonIds)->pluck('id');

                $videoProgresses = \App\Models\VideoProgress::where('student_id', $user->id)
                    ->whereIn('video_id', $videoIds)
                    ->get();

                $pdfProgresses = \App\Models\StudentPdfProgress::where('student_id', $user->id)
                    ->where('course_id', $course->id)
                    ->whereIn('pdf_id', $pdfIds)
                    ->get()
                    ->keyBy('pdf_id');

                $examAttempts = \App\Models\StudentExam::where('student_id', $user->id)
                    ->whereIn('exam_id', $examIds)
                    ->get()
                    ->groupBy('exam_id');
            }

            $bundleId = $course->id;
            $formatUnits = function ($units) use ($isEnrolled, $course, $isStudent, $videoProgresses, $pdfProgresses, $examAttempts, $viewLimitDetails, $viewLimitExceeded, $bundleId, $user) {
                return $units->map(function ($unit) use ($isEnrolled, $course, $isStudent, $videoProgresses, $pdfProgresses, $examAttempts, $viewLimitDetails, $viewLimitExceeded, $bundleId, $user) {
                    return [
                        'id' => $unit->id,
                        'title' => $unit->title,
                        'order' => $unit->order,
                        'child_course_id' => $unit->child_course_id ?? null,
                        'child_course_title' => $unit->child_course_title ?? null,
                        'lessons' => $unit->lessons->map(function ($lesson) use ($isEnrolled, $course, $isStudent, $videoProgresses, $pdfProgresses, $examAttempts, $viewLimitDetails, $viewLimitExceeded, $bundleId, $user) {
                            $matchingPackageId = null;
                            $hasLessonAccess = $isEnrolled;
                            $ownsCourse = $isEnrolled;
                            $ownsLessonDirect = false;

                            $lessonData = [
                                'id' => $lesson->id,
                                'title' => $lesson->title,
                                'description' => $lesson->description,
                                'order' => $lesson->order,
                                'owns_course' => $ownsCourse,
                                'owns_lesson_direct' => $ownsLessonDirect,
                                'matching_package_id' => $matchingPackageId,
                                'package_id' => null,
                                'course_id' => $bundleId,
                            ];

                            $isLocked = !$hasLessonAccess;
                            $lessonData['is_locked'] = $isLocked;

                            $lessonData['videos_count'] = $lesson->videos->count();
                            $lessonData['pdfs_count'] = $lesson->pdfs->count();
                            $lessonData['exams_count'] = $lesson->exams->count();

                            $secured = $hasLessonAccess && !$isLocked && !$viewLimitExceeded;

                            $lessonData['videos'] = $lesson->videos->map(function ($video) use ($secured, $course, $isStudent, $videoProgresses, $lesson, $user) {
                                $videoSecured = $secured;
                                
                                // Fetch the actual course of the lesson for view limit tracking!
                                $physicalCourse = $lesson->unit->course;
                                $physicalLimitDetails = $user ? $course->getStudentViewLimitDetails($user->id) : null;

                                $progress = null;
                                if ($user && $physicalLimitDetails) {
                                    $ctxCourseId = $physicalLimitDetails['context_course_id'];
                                    $ctxPackageId = $physicalLimitDetails['context_package_id'];
                                    $progress = $videoProgresses->first(function ($p) use ($video, $ctxCourseId, $ctxPackageId) {
                                        return $p->video_id === $video->id &&
                                               $p->course_id == $ctxCourseId &&
                                               $p->package_id == $ctxPackageId;
                                    });
                                }

                                // Video-specific views used and remaining
                                $limitEnabled = $physicalLimitDetails && $physicalLimitDetails['limit_enabled'];
                                $totalAllowed = $limitEnabled ? (int)($physicalLimitDetails['base_limit'] + $physicalLimitDetails['extra_views']) : -1;
                                
                                $viewsUsed = $progress ? (int)$progress->views_count : 0;
                                $viewsRemaining = $limitEnabled && $totalAllowed !== -1 ? max(0, $totalAllowed - $viewsUsed) : -1;

                                $watchedSeconds = $progress ? (int)$progress->watched_seconds : 0;
                                $watchedPercentage = $progress ? (float)$progress->watched_percentage : 0.00;
                                $completed = $progress ? (bool)$progress->completed : false;
                                $lastPosition = $progress ? (int)$progress->last_position_seconds : 0;
                                $lastWatchedAt = $progress && $progress->updated_at ? $progress->updated_at->toIso8601String() : null;

                                if ($completed) {
                                    $status = 'completed';
                                } elseif ($watchedPercentage > 0) {
                                    $status = 'in_progress';
                                } else {
                                    $status = 'not_started';
                                }

                                return [
                                    'id' => $video->id,
                                    'title' => $video->title,
                                    'duration_seconds' => $video->duration_seconds,
                                    'duration_text' => $video->duration_text,
                                    'is_locked' => !$videoSecured,
                                    'video_url' => $videoSecured ? ($video->bunny_embed_url ?: $video->video_url) : null,
                                    'bunny_id' => $videoSecured ? ($video->bunny_stream_id ?: $video->bunny_video_id) : null,
                                    'bunny_stream_id' => $videoSecured ? ($video->bunny_stream_id ?: $video->bunny_video_id) : null,
                                    'bunny_video_id' => $videoSecured ? ($video->bunny_video_id ?: $video->bunny_stream_id) : null,
                                    'bunny_embed_url' => $videoSecured ? $video->bunny_embed_url : null,
                                    'bunny_thumbnail_url' => $video->bunny_thumbnail_url ?: $video->thumbnail_path,
                                    'bunny_status' => $video->bunny_status,
                                    'progress' => [
                                        'views_used' => $viewsUsed,
                                        'watched_seconds' => $watchedSeconds,
                                        'watched_percentage' => $watchedPercentage,
                                        'completed' => $completed,
                                        'last_position_seconds' => $lastPosition,
                                        'last_watched_at' => $lastWatchedAt,
                                        'views_allowed' => $totalAllowed,
                                        'views_remaining' => $viewsRemaining,
                                        'status' => $status,
                                    ]
                                ];
                            });

                            $lessonData['pdfs'] = $lesson->pdfs->map(function ($pdf) use ($secured, $pdfProgresses) {
                                $progress = isset($pdfProgresses[$pdf->id]) ? $pdfProgresses[$pdf->id] : null;
                                $openCount = $progress ? (int)$progress->open_count : 0;
                                $lastOpenedAt = $progress && $progress->updated_at ? $progress->updated_at->toIso8601String() : null;

                                return [
                                    'id' => $pdf->id,
                                    'title' => $pdf->title,
                                    'file_path' => $secured ? $pdf->file_path : null,
                                    'file_size' => $pdf->file_size,
                                    'page_count' => $pdf->page_count,
                                    'is_locked' => !$secured,
                                    'progress' => [
                                        'open_count' => $openCount,
                                        'last_opened_at' => $lastOpenedAt,
                                        'status' => $openCount > 0 ? 'completed' : 'not_started',
                                    ]
                                ];
                            });

                            $lessonData['exams'] = $lesson->exams->map(function ($exam) use ($secured, $examAttempts) {
                                $attempts = isset($examAttempts[$exam->id]) ? $examAttempts[$exam->id] : collect();
                                $now = \Carbon\Carbon::now();
                                $lastAttempt = $attempts->sortByDesc('id')->first();
                                $lastStatus = $lastAttempt ? $lastAttempt->status : null;

                                if ($lastAttempt && $lastStatus === 'started' && $lastAttempt->expires_at && $now->gt($lastAttempt->expires_at)) {
                                    $lastStatus = 'expired';
                                }

                                if ($lastAttempt && $lastAttempt->isTerminatedForCheating()) {
                                    $lastStatus = 'terminated_for_cheating';
                                }

                                $window = $exam->getAvailabilityWindow();
                                $deadlinePassed = $window['ends_at'] ? $now->gt($window['ends_at']) : false;

                                $attemptsUsed = $attempts->count();
                                $maxAttempts = max(1, (int)($exam->max_attempts ?: 1));
                                $attemptsRemaining = max(0, $maxAttempts - $attemptsUsed);

                                if ($attemptsUsed === 0 && !$lastAttempt) {
                                    $status = $deadlinePassed ? 'expired' : 'not_started';
                                } else {
                                    if ($lastStatus === 'terminated_for_cheating') {
                                        $status = 'terminated_for_cheating';
                                    } elseif ($lastStatus === 'started') {
                                        $status = $deadlinePassed ? 'expired' : 'in_progress';
                                    } elseif ($deadlinePassed && $attemptsRemaining > 0) {
                                        $status = 'expired';
                                    } elseif ($lastStatus === 'graded') {
                                        $status = 'graded';
                                    } elseif ($lastStatus === 'submitted') {
                                        $status = 'submitted';
                                    } elseif ($lastStatus === 'expired') {
                                        $status = 'expired';
                                    } else {
                                        $status = 'not_started';
                                    }
                                }

                                $score = $lastAttempt ? $lastAttempt->score : null;

                                return [
                                    'id' => $exam->id,
                                    'title' => $exam->title,
                                    'type' => $exam->type,
                                    'homework_type' => $exam->homework_type ?: 'normal',
                                    'duration_minutes' => $exam->duration_minutes,
                                    'time_limit_minutes' => $exam->time_limit_minutes,
                                    'questions_count' => $exam->questions()->count(),
                                    'max_score' => $exam->max_score,
                                    'passing_score' => $exam->passing_score,
                                    'max_attempts' => $maxAttempts,
                                    'attempts_count' => $attemptsUsed,
                                    'is_expired' => $deadlinePassed,
                                    'last_attempt' => $lastAttempt ? [
                                        'id' => $lastAttempt->id,
                                        'status' => $lastStatus,
                                        'score' => $lastAttempt->score,
                                        'is_suspicious' => (bool)$lastAttempt->is_suspicious,
                                        'submitted_at' => $lastAttempt->submitted_at?->toIso8601String(),
                                        'created_at' => $lastAttempt->created_at?->toIso8601String(),
                                    ] : null,
                                    'best_attempt' => $attempts->whereNotNull('score')->sortByDesc('score')->first() ? [
                                        'score' => $attempts->whereNotNull('score')->max('score'),
                                    ] : null,
                                    'is_locked' => !$secured,
                                    'progress' => [
                                        'status' => $status,
                                        'score' => $score,
                                        'attempts_count' => $attemptsUsed,
                                        'attempts_used' => $attemptsUsed,
                                        'attempts_remaining' => $attemptsRemaining,
                                        'last_attempt_status' => $lastStatus,
                                        'is_expired' => $deadlinePassed,
                                    ]
                                ];
                            });

                            return $lessonData;
                        })
                    ];
                });
            };

            $flatUnits = collect();
            foreach ($childCourses as $child) {
                foreach ($child->units as $unit) {
                    $unit->child_course_id = $child->id;
                    $unit->child_course_title = $child->title;
                    $flatUnits->push($unit);
                }
            }

            return response()->json([
                'course' => $course,
                'child_courses' => $childCourses,
                'units' => $formatUnits($flatUnits),
                'packages' => [],
                'is_enrolled' => $isEnrolled,
                'last_watched' => null,
                'availability_message' => null,
                'view_limit_exceeded' => $viewLimitExceeded,
                'view_limit_details' => $viewLimitDetails,
            ]);
        }

        $courseId = $course->id;

        $packageId = $request->input('package_id');
        $requestLessonId = $request->input('lesson_id');

        $unitsQuery = \App\Models\Unit::where('course_id', $courseId)
            ->orderBy('order');

        if ($packageId) {
            $packageLessonIds = \DB::table('package_lessons')
                ->where('package_id', $packageId)
                ->pluck('lesson_id')
                ->toArray();

            $unitsQuery->with(['lessons' => function ($query) use ($packageLessonIds) {
                $query->whereIn('id', $packageLessonIds)->orderBy('order');
            }]);
        } elseif ($requestLessonId) {
            $unitsQuery->with(['lessons' => function ($query) use ($requestLessonId) {
                $query->where('id', $requestLessonId)->orderBy('order');
            }]);
        } else {
            $unitsQuery->with(['lessons' => function ($query) {
                $query->orderBy('order');
            }]);
        }

        $units = $unitsQuery->get();

        if ($packageId || $requestLessonId) {
            $units = $units->filter(function ($unit) {
                return $unit->lessons->count() > 0;
            })->values();
        }

        $packages = \App\Models\Package::where('course_id', $courseId)->with('lessons')->withCount('enrollments')->get();

        // Check if student is enrolled (Sanctum auth token might be passed)
        $isEnrolled = false;
        $user = Auth::guard('sanctum')->user();
        $lastWatchedVideo = null;
        $isStudent = true;

        $viewLimitExceeded = false;
        if ($user) {
            if ($user->isAdmin() || ($user->isTeacher() && $course->teacher_id === $user->id)) {
                $isEnrolled = true;
                $isStudent = false;
            } elseif ($user->isStudent()) {
                $isStudent = true;
                
                // Direct course enrollment
                $courseEnroll = \App\Models\Enrollment::where('student_id', $user->id)
                    ->where('course_id', $courseId)
                    ->whereNull('package_id')
                    ->whereNull('lesson_id')
                    ->exists();

                // Direct package enrollment (if package is active)
                $packageEnroll = false;
                if ($packageId) {
                    $packageEnroll = \App\Models\Enrollment::where('student_id', $user->id)
                        ->where('package_id', $packageId)
                        ->exists();
                } else {
                    $allCoursePackageIds = \App\Models\Package::where('course_id', $courseId)->pluck('id');
                    $packageEnroll = \App\Models\Enrollment::where('student_id', $user->id)
                        ->whereIn('package_id', $allCoursePackageIds)
                        ->exists();
                }

                // Direct lesson enrollment (if lesson is active)
                $lessonEnroll = false;
                if ($requestLessonId) {
                    $lessonEnroll = \App\Models\Enrollment::where('student_id', $user->id)
                        ->where('lesson_id', $requestLessonId)
                        ->exists();
                } else {
                    $allCourseLessonIds = \App\Models\Lesson::whereHas('unit', function($q) use ($courseId) {
                        $q->where('course_id', $courseId);
                    })->pluck('id');
                    $lessonEnroll = \App\Models\Enrollment::where('student_id', $user->id)
                        ->whereIn('lesson_id', $allCourseLessonIds)
                        ->exists();
                }

                $isEnrolled = $courseEnroll || $packageEnroll || $lessonEnroll;

                if ($isEnrolled) {
                    $context = \App\Services\StudentAccessService::resolveProgressContext($user->id, $courseId, $packageId, $requestLessonId);
                    $contextCourseId = $context['course_id'];
                    $contextPackageId = $context['package_id'];
                    $contextLessonId = $context['lesson_id'];

                    $contextCourse = \App\Models\Course::find($contextCourseId);
                    if ($contextCourse && $contextCourse->hasExceededViewLimitForStudent($user->id)) {
                        $viewLimitExceeded = true;
                    }

                    // Find last watched video position for "متابعة المشاهدة"
                    $lastWatched = VideoProgress::where('student_id', $user->id)
                        ->whereHas('video.lesson.unit', function ($q) use ($courseId) {
                            $q->where('course_id', $courseId);
                        })
                        ->orderBy('updated_at', 'desc')
                        ->first();

                    if ($lastWatched) {
                        $lastWatched->load('video.lesson');
                        $lastWatchedVideo = [
                            'video_id' => $lastWatched->video_id,
                            'video_title' => $lastWatched->video->title,
                            'lesson_title' => $lastWatched->video->lesson->title,
                            'last_position_seconds' => $lastWatched->last_position_seconds,
                            'formatted_time' => sprintf('%02d:%02d', ($lastWatched->last_position_seconds / 60), ($lastWatched->last_position_seconds % 60)),
                        ];
                    }
                }
            }
        }

        $availabilityMessage = null;
        if ($course->availability === 'center' && $isStudent && !$isEnrolled) {
            $availabilityMessage = 'هذا الكورس مخصص لطلاب السنتر.';
        }

        $videoProgresses = [];
        $pdfProgresses = [];
        $examAttempts = [];
        $viewLimitDetails = null;

        if ($user && $user->isStudent()) {
            $courseIdParam = $request->input('course_id') ?: $request->query('course_id');
            
            // Resolve progress context
            $context = \App\Services\StudentAccessService::resolveProgressContext($user->id, $courseId, $packageId, $requestLessonId);
            $contextCourseId = $context['course_id'];
            $contextPackageId = $context['package_id'];

            // Find all videos, pdfs, and exams in this course
            $lessonIds = \App\Models\Lesson::whereHas('unit', function ($q) use ($courseId) {
                $q->where('course_id', $courseId);
            })->pluck('id');

            $videoIds = \App\Models\Video::whereIn('lesson_id', $lessonIds)->pluck('id');
            $pdfIds = \App\Models\Pdf::whereIn('lesson_id', $lessonIds)->pluck('id');
            $examIds = \App\Models\Exam::whereIn('lesson_id', $lessonIds)->pluck('id');

            $videoProgressQuery = \App\Models\VideoProgress::where('student_id', $user->id)
                ->whereIn('video_id', $videoIds)
                ->where('course_id', $contextCourseId);
            
            if ($contextPackageId) {
                $videoProgressQuery->where('package_id', $contextPackageId);
            } else {
                $videoProgressQuery->whereNull('package_id');
            }

            $videoProgresses = $videoProgressQuery->get()->keyBy('video_id');

            $pdfProgressQuery = \App\Models\StudentPdfProgress::where('student_id', $user->id)
                ->where('course_id', $contextCourseId)
                ->whereIn('pdf_id', $pdfIds);
            
            if ($contextPackageId) {
                $pdfProgressQuery->where('package_id', $contextPackageId);
            } else {
                $pdfProgressQuery->whereNull('package_id');
            }

            $pdfProgresses = $pdfProgressQuery->get()->keyBy('pdf_id');

            $examAttempts = \App\Models\StudentExam::where('student_id', $user->id)
                ->whereIn('exam_id', $examIds)
                ->get()
                ->groupBy('exam_id');

            if ($isEnrolled) {
                $contextCourse = \App\Models\Course::find($contextCourseId);
                if ($contextCourse) {
                    $viewLimitDetails = $contextCourse->getStudentViewLimitDetails($user->id);
                }
            }
        }

        // Clean lesson data if NOT enrolled or if view limit is exceeded
        $unitsFormatted = $units->map(function ($unit) use ($isEnrolled, $course, $isStudent, $viewLimitExceeded, $videoProgresses, $pdfProgresses, $examAttempts, $viewLimitDetails, $courseId, $packageId, $requestLessonId) {
            return [
                'id' => $unit->id,
                'title' => $unit->title,
                'order' => $unit->order,
                'lessons' => $unit->lessons->map(function ($lesson) use ($isEnrolled, $course, $isStudent, $viewLimitExceeded, $videoProgresses, $pdfProgresses, $examAttempts, $viewLimitDetails, $courseId, $packageId, $requestLessonId) {
                    $matchingPackageId = null;
                    $hasLessonAccess = false;
                    $ownsCourse = false;
                    $ownsLessonDirect = false;

                    $user = \Illuminate\Support\Facades\Auth::guard('sanctum')->user();
                    
                    if ($user && $user->isStudent()) {
                        $hasLessonAccess = \App\Services\StudentAccessService::hasAccess($user->id, $courseId, $packageId, $lesson->id);
                        $ownsCourse = \App\Services\StudentAccessService::hasAccess($user->id, $courseId);

                        if (!$ownsCourse) {
                            $ownsLessonDirect = Enrollment::where('student_id', $user->id)
                                ->where('lesson_id', $lesson->id)
                                ->exists();

                            if (!$ownsLessonDirect) {
                                $ownedPackageEnrollment = Enrollment::where('student_id', $user->id)
                                    ->whereNotNull('package_id')
                                    ->whereIn('package_id', function($subQuery) use ($lesson) {
                                        $subQuery->select('package_id')
                                            ->from('package_lessons')
                                            ->where('lesson_id', $lesson->id);
                                    })
                                    ->first();

                                if ($ownedPackageEnrollment) {
                                    $matchingPackageId = $ownedPackageEnrollment->package_id;
                                }
                            }
                        }
                    } elseif ($user && ($user->isAdmin() || ($user->isTeacher() && $course->teacher_id === $user->id))) {
                        $hasLessonAccess = true;
                        $ownsCourse = true;
                    }

                    $lessonData = [
                        'id' => $lesson->id,
                        'title' => $lesson->title,
                        'description' => $lesson->description,
                        'order' => $lesson->order,
                        'owns_course' => $ownsCourse,
                        'owns_lesson_direct' => $ownsLessonDirect,
                        'matching_package_id' => $matchingPackageId,
                        'package_id' => $packageId ? (int)$packageId : $matchingPackageId,
                        'course_id' => $courseId,
                    ];

                    $isLocked = false;
                    if ($user && $user->isStudent()) {
                        // Locked if previous lesson is not completed (only in Course context)
                        $isLocked = !$hasLessonAccess || ($ownsCourse && $lesson->isLockedForStudent($user->id));
                    } else {
                        $isLocked = !$hasLessonAccess;
                    }
                    $lessonData['is_locked'] = $isLocked;

                    // Attach content counts to visitor
                    $lessonData['videos_count'] = $lesson->videos->count();
                    $lessonData['pdfs_count'] = $lesson->pdfs->count();
                    $lessonData['exams_count'] = $lesson->exams->count();

                    $secured = $hasLessonAccess && !$isLocked && !$viewLimitExceeded;

                    $lessonData['videos'] = $lesson->videos->map(function ($video) use ($secured, $course, $isStudent, $videoProgresses, $viewLimitDetails) {
                        $videoSecured = $secured;
                        
                        $progress = isset($videoProgresses[$video->id]) ? $videoProgresses[$video->id] : null;
                        
                        $watchedSeconds = $progress ? (int)$progress->watched_seconds : 0;
                        $watchedPercentage = $progress ? (float)$progress->watched_percentage : 0.00;
                        $completed = $progress ? (bool)$progress->completed : false;
                        $lastPosition = $progress ? (int)$progress->last_position_seconds : 0;
                        $lastWatchedAt = $progress && $progress->updated_at ? $progress->updated_at->toIso8601String() : null;

                        // Video-specific views used and remaining
                        $limitEnabled = $viewLimitDetails && $viewLimitDetails['limit_enabled'];
                        $totalAllowed = $limitEnabled ? (int)($viewLimitDetails['base_limit'] + $viewLimitDetails['extra_views']) : -1;
                        
                        $viewsUsed = $progress ? (int)$progress->views_count : 0;
                        $viewsRemaining = $limitEnabled && $totalAllowed !== -1 ? max(0, $totalAllowed - $viewsUsed) : -1;

                        // Determine status
                        if ($completed) {
                            $status = 'completed'; // مكتمل
                        } elseif ($watchedPercentage > 0) {
                            $status = 'in_progress'; // قيد المشاهدة
                        } else {
                            $status = 'not_started'; // لم يبدأ
                        }

                        return [
                            'id' => $video->id,
                            'title' => $video->title,
                            'duration_seconds' => $video->duration_seconds,
                            'duration_text' => $video->duration_text,
                            'is_locked' => !$videoSecured,
                            'video_url' => $videoSecured ? ($video->bunny_embed_url ?: $video->video_url) : null,
                            'bunny_id' => $videoSecured ? ($video->bunny_stream_id ?: $video->bunny_video_id) : null,
                            'bunny_stream_id' => $videoSecured ? ($video->bunny_stream_id ?: $video->bunny_video_id) : null,
                            'bunny_video_id' => $videoSecured ? ($video->bunny_video_id ?: $video->bunny_stream_id) : null,
                            'bunny_embed_url' => $videoSecured ? $video->bunny_embed_url : null,
                            'bunny_thumbnail_url' => $video->bunny_thumbnail_url ?: $video->thumbnail_path,
                            'bunny_status' => $video->bunny_status,
                            'progress' => [
                                'views_used' => $viewsUsed,
                                'watched_seconds' => $watchedSeconds,
                                'watched_percentage' => $watchedPercentage,
                                'completed' => $completed,
                                'last_position_seconds' => $lastPosition,
                                'last_watched_at' => $lastWatchedAt,
                                'views_allowed' => $totalAllowed,
                                'views_remaining' => $viewsRemaining,
                                'status' => $status,
                            ]
                        ];
                    });

                    $lessonData['pdfs'] = $lesson->pdfs->map(function ($pdf) use ($secured, $pdfProgresses) {
                        $progress = isset($pdfProgresses[$pdf->id]) ? $pdfProgresses[$pdf->id] : null;
                        
                        $openCount = $progress ? (int)$progress->open_count : 0;
                        $lastOpenedAt = $progress && $progress->last_opened_at ? $progress->last_opened_at->toIso8601String() : null;
                        
                        $status = $openCount > 0 ? 'completed' : 'not_started';

                        return [
                            'id' => $pdf->id,
                            'title' => $pdf->title,
                            'page_count' => $pdf->page_count,
                            'file_size' => $pdf->file_size,
                            'is_locked' => !$secured,
                            'file_path' => $secured ? $pdf->file_path : null,
                            'progress' => [
                                'open_count' => $openCount,
                                'last_opened_at' => $lastOpenedAt,
                                'status' => $status,
                            ]
                        ];
                    });

                    $lessonData['exams'] = $lesson->exams->map(function ($exam) use ($secured, $examAttempts) {
                        $attempts = isset($examAttempts[$exam->id]) ? $examAttempts[$exam->id] : collect([]);
                        
                        $now = \Carbon\Carbon::now();
                        $lastAttempt = $attempts->sortByDesc('id')->first();
                        $lastStatus = $lastAttempt ? $lastAttempt->status : null; // started, submitted, graded

                        if ($lastAttempt && $lastStatus === 'started' && $lastAttempt->expires_at && $now->gt($lastAttempt->expires_at)) {
                            $lastStatus = 'expired';
                        }

                        if ($lastAttempt && $lastAttempt->isTerminatedForCheating()) {
                            $lastStatus = 'terminated_for_cheating';
                        }
                        
                        // Calculate highest score or last attempt score
                        $score = $lastAttempt ? $lastAttempt->score : null;
                        
                        $isHomework = $exam->type === 'homework';
                        
                        // Check if deadline has passed
                        $window = $exam->getAvailabilityWindow();
                        $deadlinePassed = $window['ends_at'] ? $now->gt($window['ends_at']) : false;

                        $attemptsUsed = $attempts->count();
                        $maxAttempts = max(1, (int)($exam->max_attempts ?: 1));
                        $attemptsRemaining = max(0, $maxAttempts - $attemptsUsed);

                        // Determine status
                        if ($attemptsUsed === 0 && !$lastAttempt) {
                            if ($deadlinePassed) {
                                $status = 'expired'; // انتهى الموعد
                            } else {
                                $status = 'not_started'; // لم يبدأ
                            }
                        } else {
                            if ($lastStatus === 'terminated_for_cheating') {
                                $status = 'terminated_for_cheating';
                            } elseif ($lastStatus === 'started') {
                                if ($deadlinePassed) {
                                    $status = 'expired'; // انتهى الموعد
                                } else {
                                    $status = 'in_progress'; // جاري الحل
                                }
                            } elseif ($deadlinePassed && $attemptsRemaining > 0) {
                                $status = 'expired'; // انتهى الموعد مع بقاء محاولات غير مستخدمة
                            } elseif ($lastStatus === 'graded') {
                                $status = 'graded'; // تم التصحيح / تمت المراجعة
                            } elseif ($lastStatus === 'submitted') {
                                $status = 'submitted'; // تم التسليم / قيد التصحيح
                            } elseif ($lastStatus === 'expired') {
                                $status = 'expired';
                            } else {
                                $status = 'not_started';
                            }
                        }

                        return [
                            'id' => $exam->id,
                            'title' => $exam->title,
                            'type' => $exam->type,
                            'homework_type' => $exam->homework_type ?: 'normal',
                            'is_locked' => !$secured,
                            'time_limit_minutes' => $exam->time_limit_minutes,
                            'questions_count' => $exam->questions()->count(),
                            'max_score' => $exam->max_score,
                            'passing_score' => $exam->passing_score,
                            'max_attempts' => $maxAttempts,
                            'attempts_count' => $attemptsUsed,
                            'is_expired' => $deadlinePassed,
                            'last_attempt' => $lastAttempt ? [
                                'id' => $lastAttempt->id,
                                'status' => $lastStatus,
                                'score' => $lastAttempt->score,
                                'is_suspicious' => (bool)$lastAttempt->is_suspicious,
                                'submitted_at' => $lastAttempt->submitted_at?->toIso8601String(),
                                'created_at' => $lastAttempt->created_at?->toIso8601String(),
                            ] : null,
                            'best_attempt' => $attempts->whereNotNull('score')->sortByDesc('score')->first() ? [
                                'score' => $attempts->whereNotNull('score')->max('score'),
                            ] : null,
                            'open_date' => $exam->open_date ? $exam->open_date->toDateString() : ($exam->start_date ? $exam->start_date->toDateString() : null),
                            'close_date' => $exam->close_date ? $exam->close_date->toDateString() : ($exam->end_date ? $exam->end_date->toDateString() : null),
                            'open_time' => $exam->open_time ?: ($exam->start_time ?: null),
                            'close_time' => $exam->close_time ?: ($exam->end_time ?: null),
                            'progress' => [
                                'attempts_count' => $attemptsUsed,
                                'attempts_used' => $attemptsUsed,
                                'attempts_remaining' => $attemptsRemaining,
                                'last_attempt_status' => $lastStatus,
                                'score' => $score,
                                'status' => $status,
                                'is_expired' => $deadlinePassed,
                            ]
                        ];
                    });

                    return $lessonData;
                }),
            ];
        });

        $viewLimitDetails = null;
        if ($user && $user->isStudent() && $isEnrolled) {
            $viewLimitDetails = $course->getStudentViewLimitDetails($user->id);
        }

        return response()->json([
            'course' => $course,
            'units' => $unitsFormatted,
            'packages' => $packages,
            'is_enrolled' => $isEnrolled,
            'last_watched' => $lastWatchedVideo,
            'availability_message' => $availabilityMessage,
            'view_limit_exceeded' => $viewLimitExceeded,
            'view_limit_message' => $viewLimitExceeded ? 'لقد انتهى عدد مرات مشاهدة هذا الكورس. يرجى شراء كود جديد لاستعادة الوصول.' : null,
            'view_limit_details' => $viewLimitDetails,
        ]);
    }

    /**
     * Get system configuration status.
     */
    public function config()
    {
        $libraryId = config('services.bunny.library_id');
        $apiKey = config('services.bunny.api_key');
        $isConfigured = !empty($libraryId) && !empty($apiKey);
        $settings = \App\Models\PlatformSetting::first();

        return response()->json([
            'development_mode' => filter_var(env('DEVELOPMENT_MODE', false), FILTER_VALIDATE_BOOLEAN),
            'bunny_stream_configured' => $isConfigured,
            'bunny_enabled' => $isConfigured,
            'maintenance' => $settings ? (bool)$settings->maintenance_mode : false,
            'maintenance_message' => $settings ? $settings->maintenance_message : null,
            'maintenance_eta' => $settings ? $settings->maintenance_eta : null,
        ]);
    }
}

