-- Task 4.2 / 7.4: library cards that are matched from typed text only.
-- The two OD-2 scenarios (outing_conflict, declined_task) stay the only ones the picker offers.
-- Cards for other situations ("Restless late in the day", "Asks the same question again") use
-- other_situation. They are never picked from a list; the keyword matcher finds them.
-- Push after the previous migration. No data changes.

alter type public.scenario_key add value if not exists 'other_situation';
