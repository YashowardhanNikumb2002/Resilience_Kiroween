import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
// Spike preview for shadcn/ui (Button and Dialog on our tokens). Not available in production.
export default function ShadcnPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">shadcn/ui spike</h1>
      <div className="flex flex-wrap gap-2">
        <Button>Save</Button>
        <Button variant="outline">Cancel</Button>
        <Button variant="secondary">Later</Button>
        <Button variant="ghost">More</Button>
        <Button variant="destructive">Remove</Button>
        <Button variant="link">Link</Button>
        <Button disabled>Disabled</Button>
      </div>
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline">Open confirmation</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm this change</DialogTitle>
            <DialogDescription>
              Preview only. Nothing is saved.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button>Confirm</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
