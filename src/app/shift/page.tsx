import { redirect } from "next/navigation";
// The shift start screen is now the top of Today (the tabs went from six to five). This route
// stays so old links and bookmarks still work. /shift/handoff is unchanged.
export default function ShiftPage() {
  redirect("/today");
}
