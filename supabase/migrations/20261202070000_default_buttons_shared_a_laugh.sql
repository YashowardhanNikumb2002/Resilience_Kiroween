-- Log a moment buttons shown first by default (task 7.10). Nishita, 2026-12-02
-- (docs/decisions/nishita-answers-2026-12-02.md): "Shared a laugh" replaces "Felt close" in the
-- default eight. Still five concern and three positive tags. "Felt close" stays under "More".
--
-- This changes only the default for circles created from now on (fill_default_bar() reads
-- on_default_bar). Existing circles keep their buttons: they change only when the owner saves
-- them (R14.2, Property 27). The demo circle is recreated by reset_demo(), so it gets the new
-- default at the next reset.
update public.behavior_tags set on_default_bar = false where key = 'felt_close';
update public.behavior_tags set on_default_bar = true where key = 'shared_a_laugh';
