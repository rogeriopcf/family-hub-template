-- Optional sample for a brand-new database only.
-- The Parker Family: Leo & Maya, parents Sam & Alex, Oakwood Primary.
-- Do not load this into a database that already has a real family's rows.

INSERT INTO family_kids (child, year, class_name, teacher, school, notes, created_by) VALUES
  ('Leo', 'Year 4', 'Oak', 'Ms Green', 'Oakwood Primary', 'Likes space facts and football.', 'seed'),
  ('Maya', 'Year 2', 'Willow', 'Mr Brooks', 'Oakwood Primary', 'Working on telling the time.', 'seed');

INSERT INTO family_events (title, start_date, end_date, category, child, location, notes, created_by) VALUES
  ('Inset day', '2026-12-07', NULL, 'school', 'Both', 'Oakwood Primary', 'No school.', 'seed'),
  ('Winter fair', '2026-12-12', NULL, 'school', 'Both', 'School hall', 'Cakes from home welcome.', 'seed'),
  ('Winter break', '2026-12-19', '2027-01-04', 'holiday', 'Both', NULL, 'Back on the first Monday of January.', 'seed'),
  ('Spring term starts', '2027-01-05', NULL, 'term', 'Both', 'Oakwood Primary', NULL, 'seed');

INSERT INTO family_items (type, title, child, date, time, end_time, recurrence, weekdays, status, location, created_by) VALUES
  ('club', 'Football', 'Leo', '2026-11-24', '16:00', '17:00', 'weekly', 'tue', 'todo', 'Oakwood field', 'seed'),
  ('club', 'Art club', 'Maya', '2026-11-26', '15:30', '16:30', 'weekly', 'thu', 'todo', 'Art room', 'seed');

INSERT INTO family_items (type, title, child, due_date, subject, words, status, created_by) VALUES
  ('homework', 'Spellings', 'Leo', '2026-12-02', 'spelling', '["planet","orbit","rocket","gravity"]', 'todo', 'seed'),
  ('homework', 'Spellings', 'Maya', '2026-12-03', 'spelling', '["ship","shop","fish","shell"]', 'todo', 'seed');

INSERT INTO family_items (type, title, child, date, time, amount_cents, due_date, status, location, notes, created_by) VALUES
  ('trip', 'Town museum morning', 'Both', '2026-12-10', '09:15', 850, '2026-12-05', 'todo', 'Town museum', 'Packed lunch. Form is on the kitchen shelf.', 'seed');

INSERT INTO family_routines (title, kind, child, weekdays, frequency, details, created_by) VALUES
  ('PE kit', 'rule', 'Both', 'fri', 'weekly', 'Kit stays at school on Fridays.', 'seed');

INSERT INTO family_challenges (title, emoji, description, prize, steps, kids, progress, due_date, status, created_by) VALUES
  ('Five storybooks', '📚', 'Read five books together before the winter break.', 'A picnic in the park',
   '[{"id":1,"title":"Book 1"},{"id":2,"title":"Book 2"},{"id":3,"title":"Book 3"},{"id":4,"title":"Book 4"},{"id":5,"title":"Book 5"}]',
   '["Leo","Maya"]', '{"Leo":[1],"Maya":[1,2]}', '2026-12-18', 'active', 'seed');

INSERT INTO family_reading (child, date, book, pages, page_count, comment, reader, author, read_time, created_by) VALUES
  ('Leo', '2026-11-26', 'The Wild Robot', '1-18', 18, 'Read the first chapter together.', 'S', 'Peter Brown', '19:10', 'seed'),
  ('Maya', '2026-11-25', 'A Dog Called Bear', '1-12', 12, 'Maya read the names of the animals.', 'A', 'Helen Dunmore', '18:40', 'seed');

INSERT INTO family_notes (title, body, pinned, pin_scope, created_by) VALUES
  ('PE kit', 'Fridays: kit stays at school. Spare socks are in the blue bag.', 1, 'shared', 'seed'),
  ('Museum form', 'Sign the permission slip on the kitchen shelf before Thursday.', 1, 'shared', 'seed');

INSERT INTO family_info (category, label, value, notes, created_by) VALUES
  ('school', 'School', 'Oakwood Primary', 'Main entrance, ask at reception.', 'seed'),
  ('contact', 'Office', 'office@family.example', 'Term-time, weekday mornings.', 'seed');

INSERT INTO family_contacts (name, role, email, child, sort, created_by) VALUES
  ('School office', 'Reception', 'office@family.example', 'Both', 0, 'seed');

INSERT INTO family_links (title, url, sort, created_by) VALUES
  ('Oakwood Primary', 'https://family.example/oakwood', 0, 'seed');

INSERT INTO family_wall (sender_email, sender_name, body, created_at) VALUES
  ('sam@family.example', 'Sam', 'Museum form is on the kitchen shelf.', '2026-11-26T18:05:00Z'),
  ('alex@family.example', 'Alex', 'I will sign it after dinner.', '2026-11-26T18:12:00Z');
