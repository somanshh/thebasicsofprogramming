-- Local/staging test data only. Every name is prefixed [TEST]. Never run against production.
INSERT INTO testimonials (full_name, display_pref, email, college_or_company, course_and_year, taught_from, taught_to, topics, format, rating, story, linkedin_url, consent_public, status, featured, approved_at) VALUES
('[TEST] Asha Verma', 'full', 'test1@example.com', '[TEST] Example College', 'B.Tech CSE, 2nd year', '2024-01', '2024-04', '["Python","DSA"]', 'one_on_one', 5, '[TEST] Recursion never clicked for me until we traced it with a stack of plates. Now I can read recursive code without panicking.', NULL, 1, 'pending', 0, NULL),
('[TEST] Rahul Mehta', 'first_initial', 'test2@example.com', '[TEST] Example Company', NULL, '2023-08', NULL, '["C++"]', 'group', 4, '[TEST] Pointers finally made sense once we drew memory as numbered lockers. The group sessions were relaxed and I could ask anything.', NULL, 1, 'pending', 0, NULL),
('[TEST] Neha Iyer', 'full', 'test3@example.com', '[TEST] Example University', 'BCA, final year', '2025-02', '2025-03', '["Java","UNIX"]', 'one_on_one', 5, '[TEST] I memorised commands before. Now I understand what the shell is actually doing, and I can figure out new commands myself.', 'https://www.linkedin.com/in/example', 1, 'pending', 0, NULL);
INSERT INTO contact_messages (name, email, subject, message) VALUES
('[TEST] Visitor', 'visitor@example.com', 'General question', '[TEST] Do you teach on weekends?'),
('[TEST] Learner', 'learner@example.com', 'Mentorship request: 1:1 Session', '[TEST] I would like help with Python basics.');
