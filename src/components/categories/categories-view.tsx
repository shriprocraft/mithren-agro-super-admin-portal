"use client";

import * as React from "react";
import { Pencil, Plus } from "lucide-react";
import { ApiImage } from "@/components/admin/api-image";
import { ApiView } from "@/components/admin/api-state";
import { DataTable, type Column } from "@/components/admin/data-table";
import { Field } from "@/components/admin/field";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, InlineAlert, PageHeader, StatusBadge } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { categoriesApi } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { Category, CategoryInput } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";

export function CategoriesView() {
  const { attempt, confirm, confirmDialog, toast } = useAdmin();
  const [query, setQuery] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [linkedFilter, setLinkedFilter] = React.useState("");
  const [editing, setEditing] = React.useState<Category | "new" | null>(null);
  const list = useApi(() => categoriesApi.list(), []);
  const categories = list.data ?? [];

  const rows = categories.filter((c) => {
    if (linkedFilter === "with" && !c.linked_products && !c.linked_bundles) return false;
    if (linkedFilter === "none" && (c.linked_products || c.linked_bundles)) return false;
    return (!status || c.status === status) && matchesSearch(query, [c.name, c.slug, c.description]);
  });

  const toggle = (c: Category) => {
    if (c.status === "active") {
      confirm({
        title: `Deactivate “${c.name}”?`,
        description: "The category, and everything in it, stops showing on the Customer App: menus, search, filters and product pages.",
        confirmLabel: "Deactivate category",
        tone: "danger",
        details:
          c.linked_products || c.linked_bundles ? (
            <InlineAlert tone="warning" title={`${c.linked_products} product(s) and ${c.linked_bundles} bundle(s) are linked to this category`}>
              While the category is inactive, these products and combo boxes are hidden from the storefront too, including their search results and product pages. Their own approval and listing are not changed, so reactivating the category brings them back.
            </InlineAlert>
          ) : (
            <InlineAlert tone="info">No products or bundles are linked to this category.</InlineAlert>
          ),
        onConfirm: () => attempt(() => categoriesApi.setStatus(c.id, "inactive"), `“${c.name}” is inactive.`, list.reload),
      });
    } else {
      confirm({
        title: `Reactivate “${c.name}”?`,
        description: "The category shows on the storefront again.",
        confirmLabel: "Reactivate",
        onConfirm: () => attempt(() => categoriesApi.setStatus(c.id, "active"), `“${c.name}” is active again.`, list.reload),
      });
    }
  };

  const columns: Column<Category>[] = [
    {
      key: "name",
      header: "Category",
      sortValue: (c) => c.name,
      cell: (c) => (
        <div className="flex items-center gap-3">
          <ApiImage src={c.image_src} alt="" className="size-10 shrink-0 rounded-lg border border-border" />
          <div>
            <p className="font-medium">{c.name}</p>
            <p className="text-xs text-muted-foreground">/{c.slug}</p>
          </div>
        </div>
      ),
    },
    { key: "description", header: "Description", cell: (c) => <span className="line-clamp-2 max-w-sm text-muted-foreground">{c.description || "—"}</span> },
    { key: "position", header: "Order", align: "right", sortValue: (c) => c.position, cell: (c) => c.position },
    { key: "products", header: "Products", align: "right", sortValue: (c) => c.linked_products, cell: (c) => c.linked_products },
    { key: "bundles", header: "Bundles", align: "right", sortValue: (c) => c.linked_bundles, cell: (c) => c.linked_bundles },
    { key: "created", header: "Created", sortValue: (c) => c.created_at, cell: (c) => formatDate(c.created_at) },
    { key: "status", header: "Status", sortValue: (c) => c.status, cell: (c) => <StatusBadge domain="category" value={c.status} /> },
    {
      key: "actions",
      header: "Actions",
      srOnlyHeader: true,
      align: "right",
      cell: (c) => (
        <div className="flex justify-end gap-1.5">
          <Button size="icon-sm" variant="ghost" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}>
            <Pencil />
          </Button>
          <Button size="sm" variant={c.status === "active" ? "destructive" : "outline"} onClick={() => toggle(c)}>
            {c.status === "active" ? "Deactivate" : "Reactivate"}
            <span className="sr-only"> {c.name}</span>
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Categories"
        description="Storefront categories in display order, with the products and bundles linked to them. Deletion isn't offered because its rules aren't specified."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus aria-hidden="true" />
            New category
          </Button>
        }
      />
      <Card>
        <Toolbar>
          <SearchField label="Search categories" placeholder="Name, slug or description" value={query} onChange={setQuery} />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={statusOptions("category")} />
          <FilterSelect label="Linked products" value={linkedFilter} onChange={setLinkedFilter} options={[{ value: "with", label: "Has products or bundles" }, { value: "none", label: "Nothing linked" }]} allLabel="Any" />
          <ClearFilters active={Boolean(query || status || linkedFilter)} onClear={() => { setQuery(""); setStatus(""); setLinkedFilter(""); }} />
        </Toolbar>
        <ApiView state={list} label="Loading categories…">
          {() => <DataTable caption="Categories" rows={rows} columns={columns} getRowId={(c) => c.id} initialSort={{ key: "position", direction: "asc" }} resetKey={`${query}|${status}|${linkedFilter}`} minWidth={860} />}
        </ApiView>
      </Card>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing !== null && (
          <CategoryForm
            key={editing === "new" ? "new" : editing.id}
            category={editing === "new" ? null : editing}
            onSave={async (input) => {
              try {
                const saved = editing === "new" ? await categoriesApi.create(input) : await categoriesApi.update(editing.id, input);
                toast.success(editing === "new" ? `Category “${saved.name}” created.` : `Category “${saved.name}” saved.`);
                setEditing(null);
                list.reload();
                return null;
              } catch (error) {
                return errorMessage(error);
              }
            }}
            onCancel={() => setEditing(null)}
          />
        )}
      </Dialog>
      {confirmDialog}
    </>
  );
}

function CategoryForm({ category, onSave, onCancel }: { category: Category | null; onSave: (input: CategoryInput) => Promise<string | null>; onCancel: () => void }) {
  const [name, setName] = React.useState(category?.name ?? "");
  const [description, setDescription] = React.useState(category?.description ?? "");
  const [imageSrc, setImageSrc] = React.useState(category?.image_src ?? "");
  const [imageAlt, setImageAlt] = React.useState(category?.image_alt ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!name.trim()) return setError("Category name is required.");
    if (name.trim().length > 60) return setError("Keep the name to 60 characters or fewer.");
    setSaving(true);
    const input: CategoryInput = { name: name.trim(), description: description.trim() };
    if (imageSrc.trim()) input.image_src = imageSrc.trim();
    if (imageAlt.trim()) input.image_alt = imageAlt.trim();
    setError(await onSave(input));
    setSaving(false);
  };
  return (
    <DialogContent>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <DialogHeader>
          <DialogTitle>{category ? `Edit ${category.name}` : "New category"}</DialogTitle>
          <DialogDescription>{category ? "Changes show on the storefront straight away." : "New categories are added at the end of the display order."}</DialogDescription>
        </DialogHeader>
        {error && <InlineAlert tone="danger" title="Not saved">{error}</InlineAlert>}
        <Field label="Name" required>
          <Input value={name} onChange={(e) => { setName(e.target.value); setError(null); }} maxLength={60} placeholder="e.g. Leafy Greens" />
        </Field>
        <Field label="Description" hint="Optional, up to 200 characters.">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} placeholder="What belongs in this category" />
        </Field>
        <Field label="Image URL" hint={category ? "Leave as is to keep the current image." : "Optional: a default image is used when left empty."}>
          <Input value={imageSrc} onChange={(e) => setImageSrc(e.target.value)} maxLength={2048} placeholder="https://… or /images/…" />
        </Field>
        <Field label="Image description (alt text)" hint="Describe the image for screen readers.">
          <Input value={imageAlt} onChange={(e) => setImageAlt(e.target.value)} maxLength={200} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {category ? "Save changes" : "Create category"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
