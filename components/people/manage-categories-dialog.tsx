"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PersonCategory } from "@/lib/people-types";
import {
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from "@/server/actions/people";

function CategoryRow({
  category,
  onChanged,
}: {
  category: PersonCategory;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const [description, setDescription] = useState(category.description ?? "");
  const [errors, setErrors] = useState<{ categoryName?: string; description?: string }>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const isSystem = Boolean(category.systemKey);

  function save() {
    startTransition(async () => {
      const result = await updateCategoryAction({
        categoryId: category.id,
        categoryName: name,
        description,
      });
      if (result.ok) {
        toast.success(result.message ?? "Category updated.");
        setErrors({});
        setEditing(false);
        onChanged();
        return;
      }
      setErrors({
        categoryName: result.fieldErrors?.categoryName,
        description: result.fieldErrors?.description,
      });
      toast.error(result.message);
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteCategoryAction({ categoryId: category.id });
      if (result.ok) {
        toast.success(result.message ?? "Category deleted.");
        onChanged();
        return;
      }
      toast.error(result.message);
      setConfirmDelete(false);
    });
  }

  if (editing) {
    return (
      <div className="space-y-3 rounded-lg border border-primary/25 bg-brand-lavender/30 p-3">
        <div className="space-y-1.5">
          <Label htmlFor={`cat-name-${category.id}`}>Category name</Label>
          <Input
            id={`cat-name-${category.id}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={Boolean(errors.categoryName)}
          />
          <FieldError message={errors.categoryName} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`cat-desc-${category.id}`}>Description</Label>
          <Textarea
            id={`cat-desc-${category.id}`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={2}
          />
          <FieldError message={errors.description} />
        </div>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setEditing(false);
              setName(category.name);
              setDescription(category.description ?? "");
              setErrors({});
            }}
          >
            Cancel
          </Button>
          <Button type="button" size="sm" disabled={pending} onClick={save}>
            {pending ? <Loader2 className="size-3.5 animate-spin" /> : null}
            Save
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium text-foreground">{category.name}</p>
          {isSystem ? (
            <Badge
              variant="secondary"
              className="bg-brand-lavender font-normal text-brand-purple"
            >
              Standard
            </Badge>
          ) : null}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {category.description || "No description."}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {confirmDelete ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={pending}
              onClick={remove}
            >
              {pending ? <Loader2 className="size-3.5 animate-spin" /> : null}
              Confirm delete
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => setConfirmDelete(false)}
            >
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setEditing(true)}
              aria-label={`Rename ${category.name}`}
            >
              <Pencil className="size-3.5" />
              Edit
            </Button>
            {!isSystem ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => setConfirmDelete(true)}
                aria-label={`Delete ${category.name}`}
              >
                <Trash2 className="size-3.5" />
              </Button>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

export function ManageCategoriesDialog({
  categories,
}: {
  categories: PersonCategory[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<{ categoryName?: string; description?: string }>({});
  const [pending, startTransition] = useTransition();

  function addCategory() {
    startTransition(async () => {
      const result = await createCategoryAction({
        categoryName: name,
        description,
      });
      if (result.ok) {
        toast.success(result.message ?? "Category added.");
        setName("");
        setDescription("");
        setErrors({});
        router.refresh();
        return;
      }
      setErrors({
        categoryName: result.fieldErrors?.categoryName,
        description: result.fieldErrors?.description,
      });
      toast.error(result.message);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Tags className="size-4" />
          Manage categories
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Manage person categories</DialogTitle>
          <DialogDescription>
            Categories help the church group people for ministry follow-up.
            Standard categories can be renamed but not deleted. Membership
            status is managed separately on each person&apos;s profile.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
          <p className="text-sm font-medium text-foreground">Add a category</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="new-category-name">Category name</Label>
              <Input
                id="new-category-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Youth ministry contact"
                aria-invalid={Boolean(errors.categoryName)}
              />
              <FieldError message={errors.categoryName} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-category-description">Description (optional)</Label>
              <Input
                id="new-category-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What this category means"
              />
              <FieldError message={errors.description} />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="button" size="sm" disabled={pending} onClick={addCategory}>
              {pending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Plus className="size-3.5" />
              )}
              Add category
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          {categories.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No categories have been configured yet.
            </p>
          ) : (
            categories.map((category) => (
              <CategoryRow
                key={category.id}
                category={category}
                onChanged={() => router.refresh()}
              />
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
