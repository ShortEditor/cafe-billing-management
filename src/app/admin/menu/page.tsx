'use client';

import React, { useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Upload,
  FolderPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { useAuth } from '@/providers/auth-provider';
import { useRealtimeMenu } from '@/hooks/use-restaurant-realtime';
import { apiFetch } from '@/lib/client/api';
import { uploadRestaurantAsset } from '@/lib/client/storage';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { MenuCategory, MenuItem, MenuModifier, MenuVariant } from '@/types';

export default function MenuManagementPage() {
  const { user, restaurant } = useAuth();
  const currency = restaurant?.settings?.currency || 'INR';
  const { categories, items } = useRealtimeMenu(user?.restaurantId);

  const [search, setSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<MenuCategory | null>(null);
  const [catForm, setCatForm] = useState({
    name: '',
    description: '',
    displayOrder: 0,
    active: true,
  });

  // Item modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [itemForm, setItemForm] = useState<{
    name: string;
    description: string;
    categoryId: string;
    imageUrl: string | null;
    price: number;
    taxRate: number;
    available: boolean;
    preparationTime: number;
    variants: MenuVariant[];
    modifiers: MenuModifier[];
  }>({
    name: '',
    description: '',
    categoryId: '',
    imageUrl: null,
    price: 0,
    taxRate: restaurant?.settings?.defaultTaxRate ?? 5,
    available: true,
    preparationTime: 15,
    variants: [],
    modifiers: [],
  });

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.data.filter((item) => {
      const catOk =
        selectedCategoryId === 'all' || item.categoryId === selectedCategoryId;
      const searchOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [items.data, search, selectedCategoryId]);

  const categoryNameMap = useMemo(() => {
    return new Map(categories.data.map((c) => [c.categoryId, c.name]));
  }, [categories.data]);

  function openNewCategory() {
    setEditingCategory(null);
    setCatForm({
      name: '',
      description: '',
      displayOrder: categories.data.length,
      active: true,
    });
    setCatModalOpen(true);
  }

  function openEditCategory(cat: MenuCategory) {
    setEditingCategory(cat);
    setCatForm({
      name: cat.name,
      description: cat.description,
      displayOrder: cat.displayOrder,
      active: cat.active,
    });
    setCatModalOpen(true);
  }

  async function saveCategory() {
    try {
      if (editingCategory) {
        await apiFetch(
          `/api/restaurant/menu/categories/${editingCategory.categoryId}`,
          {
            method: 'PATCH',
            body: JSON.stringify(catForm),
          }
        );
        toast.success('Category updated.');
      } else {
        await apiFetch('/api/restaurant/menu/categories', {
          method: 'POST',
          body: JSON.stringify(catForm),
        });
        toast.success('Category created.');
      }
      setCatModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save category.');
    }
  }

  async function deleteCategory(categoryId: string) {
    try {
      await apiFetch(`/api/restaurant/menu/categories/${categoryId}`, {
        method: 'DELETE',
      });
      toast.success('Category deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  function openNewItem() {
    setEditingItem(null);
    setItemForm({
      name: '',
      description: '',
      categoryId: categories.data[0]?.categoryId || '',
      imageUrl: null,
      price: 100,
      taxRate: restaurant?.settings?.defaultTaxRate ?? 5,
      available: true,
      preparationTime: 15,
      variants: [],
      modifiers: [],
    });
    setItemModalOpen(true);
  }

  function openEditItem(item: MenuItem) {
    setEditingItem(item);
    setItemForm({
      name: item.name,
      description: item.description,
      categoryId: item.categoryId,
      imageUrl: item.imageUrl,
      price: item.price,
      taxRate: item.taxRate,
      available: item.available,
      preparationTime: item.preparationTime,
      variants: item.variants || [],
      modifiers: item.modifiers || [],
    });
    setItemModalOpen(true);
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !user?.restaurantId) return;
    setUploadingImage(true);
    try {
      const url = await uploadRestaurantAsset(user.restaurantId, 'menu', file);
      setItemForm((f) => ({ ...f, imageUrl: url }));
      toast.success('Image uploaded.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  }

  async function saveItem() {
    try {
      if (!itemForm.categoryId) {
        toast.error('Please create and select a category first.');
        return;
      }
      if (editingItem) {
        await apiFetch(`/api/restaurant/menu/items/${editingItem.itemId}`, {
          method: 'PATCH',
          body: JSON.stringify(itemForm),
        });
        toast.success('Menu item updated.');
      } else {
        await apiFetch('/api/restaurant/menu/items', {
          method: 'POST',
          body: JSON.stringify(itemForm),
        });
        toast.success('Menu item created.');
      }
      setItemModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save item.');
    }
  }

  async function toggleItemAvailability(item: MenuItem) {
    try {
      await apiFetch(`/api/restaurant/menu/items/${item.itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ available: !item.available }),
      });
      toast.success(
        `${item.name} marked ${!item.available ? 'available' : 'unavailable'}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function deleteItem(itemId: string) {
    try {
      await apiFetch(`/api/restaurant/menu/items/${itemId}`, {
        method: 'DELETE',
      });
      toast.success('Menu item deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  return (
    <RoleGuard allowedRoles={['super_admin', 'restaurant_admin']}>
      <AppShell title="Menu & Categories">
        <Tabs defaultValue="items">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <TabsList>
              <TabsTrigger value="items">
                Menu Items ({items.data.length})
              </TabsTrigger>
              <TabsTrigger value="categories">
                Categories ({categories.data.length})
              </TabsTrigger>
            </TabsList>

            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={openNewCategory}>
                <FolderPlus className="h-4 w-4" />
                Add Category
              </Button>
              <Button onClick={openNewItem}>
                <Plus className="h-4 w-4" />
                Add Menu Item
              </Button>
            </div>
          </div>

          <TabsContent value="items" className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-stone-400" />
                <Input
                  placeholder="Search menu items..."
                  className="pl-8"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="h-9 rounded-lg border border-stone-300 bg-white px-3 text-sm"
              >
                <option value="all">All Categories</option>
                {categories.data.map((c) => (
                  <option key={c.categoryId} value={c.categoryId}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {filteredItems.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-sm text-stone-500">
                  No menu items found. Create a category and add your first menu item.
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredItems.map((item) => (
                  <Card key={item.itemId} className="flex flex-col justify-between">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <Badge variant="secondary" className="mb-1.5">
                            {categoryNameMap.get(item.categoryId) || 'Uncategorized'}
                          </Badge>
                          <CardTitle className="text-base">{item.name}</CardTitle>
                        </div>
                        <span className="text-base font-bold tabular-nums text-amber-800">
                          {formatCurrency(item.price, currency)}
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-xs text-stone-500 line-clamp-2">
                          {item.description}
                        </p>
                      )}
                    </CardHeader>
                    <CardContent className="pt-0 space-y-3">
                      <div className="flex flex-wrap gap-1.5 text-[11px] text-stone-500">
                        <span>Tax: {item.taxRate}%</span>
                        <span>• Prep: {item.preparationTime}m</span>
                        {item.variants?.length > 0 && (
                          <span>• {item.variants.length} variants</span>
                        )}
                        {item.modifiers?.length > 0 && (
                          <span>• {item.modifiers.length} modifiers</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between border-t border-stone-100 pt-3">
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={item.available}
                            onCheckedChange={() => toggleItemAvailability(item)}
                          />
                          <span className="text-xs font-medium text-stone-700">
                            {item.available ? 'Available' : 'Unavailable'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditItem(item)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteItem(item.itemId)}
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="categories">
            <Card>
              <CardContent className="p-0">
                {categories.data.length === 0 ? (
                  <p className="py-10 text-center text-sm text-stone-500">
                    No categories created yet.
                  </p>
                ) : (
                  <div className="divide-y divide-stone-100">
                    {categories.data.map((cat) => (
                      <div
                        key={cat.categoryId}
                        className="flex items-center justify-between p-4"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-stone-900">
                              {cat.name}
                            </span>
                            <Badge variant={cat.active ? 'success' : 'secondary'}>
                              {cat.active ? 'Active' : 'Inactive'}
                            </Badge>
                            <span className="text-xs text-stone-400">
                              Order #{cat.displayOrder}
                            </span>
                          </div>
                          {cat.description && (
                            <p className="mt-0.5 text-xs text-stone-500">
                              {cat.description}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditCategory(cat)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteCategory(cat.categoryId)}
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Category Modal */}
        <Dialog open={catModalOpen} onOpenChange={setCatModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingCategory ? 'Edit Category' : 'Create Category'}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Category Name</Label>
                <Input
                  value={catForm.name}
                  onChange={(e) =>
                    setCatForm((f) => ({ ...f, name: e.target.value }))
                  }
                  placeholder="Hot Beverages"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Description</Label>
                <Textarea
                  value={catForm.description}
                  onChange={(e) =>
                    setCatForm((f) => ({ ...f, description: e.target.value }))
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Display Order</Label>
                  <Input
                    type="number"
                    value={catForm.displayOrder}
                    onChange={(e) =>
                      setCatForm((f) => ({
                        ...f,
                        displayOrder: Number(e.target.value) || 0,
                      }))
                    }
                  />
                </div>
                <div className="flex items-center gap-2 pt-6">
                  <Switch
                    checked={catForm.active}
                    onCheckedChange={(checked) =>
                      setCatForm((f) => ({ ...f, active: checked }))
                    }
                  />
                  <Label>Active</Label>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCatModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={saveCategory}>Save Category</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Menu Item Modal */}
        <Dialog open={itemModalOpen} onOpenChange={setItemModalOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {editingItem ? 'Edit Menu Item' : 'Create Menu Item'}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Item Name</Label>
                  <Input
                    value={itemForm.name}
                    onChange={(e) =>
                      setItemForm((f) => ({ ...f, name: e.target.value }))
                    }
                    placeholder="Cappuccino"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <select
                    value={itemForm.categoryId}
                    onChange={(e) =>
                      setItemForm((f) => ({ ...f, categoryId: e.target.value }))
                    }
                    className="h-9 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm"
                  >
                    {categories.data.map((c) => (
                      <option key={c.categoryId} value={c.categoryId}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Description</Label>
                <Textarea
                  value={itemForm.description}
                  onChange={(e) =>
                    setItemForm((f) => ({ ...f, description: e.target.value }))
                  }
                  placeholder="Rich espresso with steamed milk foam"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label>Base Price</Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={itemForm.price}
                    onChange={(e) =>
                      setItemForm((f) => ({
                        ...f,
                        price: Number(e.target.value) || 0,
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Tax Rate (%)</Label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    value={itemForm.taxRate}
                    onChange={(e) =>
                      setItemForm((f) => ({
                        ...f,
                        taxRate: Number(e.target.value) || 0,
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Prep Time (min)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={itemForm.preparationTime}
                    onChange={(e) =>
                      setItemForm((f) => ({
                        ...f,
                        preparationTime: Number(e.target.value) || 10,
                      }))
                    }
                  />
                </div>
              </div>

              {/* Image upload */}
              <div className="space-y-1.5">
                <Label>Item Image (Firebase Storage)</Label>
                <div className="flex items-center gap-3">
                  <Input
                    value={itemForm.imageUrl ?? ''}
                    onChange={(e) =>
                      setItemForm((f) => ({
                        ...f,
                        imageUrl: e.target.value || null,
                      }))
                    }
                    placeholder="https://... or upload below"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium hover:bg-stone-50 shrink-0">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingImage ? 'Uploading...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleImageUpload}
                    />
                  </label>
                </div>
              </div>

              {/* Variants */}
              <div className="space-y-2 rounded-lg border border-stone-200 p-3">
                <div className="flex items-center justify-between">
                  <Label>Variants (e.g. Regular, Large)</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setItemForm((f) => ({
                        ...f,
                        variants: [
                          ...f.variants,
                          {
                            id: `var_${Date.now()}`,
                            name: '',
                            price: f.price,
                          },
                        ],
                      }))
                    }
                  >
                    + Add Variant
                  </Button>
                </div>
                {itemForm.variants.map((v, idx) => (
                  <div key={v.id} className="flex items-center gap-2">
                    <Input
                      placeholder="Variant name"
                      value={v.name}
                      onChange={(e) => {
                        const next = [...itemForm.variants];
                        next[idx] = { ...v, name: e.target.value };
                        setItemForm((f) => ({ ...f, variants: next }));
                      }}
                    />
                    <Input
                      type="number"
                      className="w-28"
                      placeholder="Price"
                      value={v.price}
                      onChange={(e) => {
                        const next = [...itemForm.variants];
                        next[idx] = {
                          ...v,
                          price: Number(e.target.value) || 0,
                        };
                        setItemForm((f) => ({ ...f, variants: next }));
                      }}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() =>
                        setItemForm((f) => ({
                          ...f,
                          variants: f.variants.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                ))}
              </div>

              {/* Modifiers */}
              <div className="space-y-2 rounded-lg border border-stone-200 p-3">
                <div className="flex items-center justify-between">
                  <Label>Optional Modifiers (e.g. Oat Milk, Extra Shot)</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setItemForm((f) => ({
                        ...f,
                        modifiers: [
                          ...f.modifiers,
                          { id: `mod_${Date.now()}`, name: '', price: 0 },
                        ],
                      }))
                    }
                  >
                    + Add Modifier
                  </Button>
                </div>
                {itemForm.modifiers.map((m, idx) => (
                  <div key={m.id} className="flex items-center gap-2">
                    <Input
                      placeholder="Modifier name"
                      value={m.name}
                      onChange={(e) => {
                        const next = [...itemForm.modifiers];
                        next[idx] = { ...m, name: e.target.value };
                        setItemForm((f) => ({ ...f, modifiers: next }));
                      }}
                    />
                    <Input
                      type="number"
                      className="w-28"
                      placeholder="Extra +"
                      value={m.price}
                      onChange={(e) => {
                        const next = [...itemForm.modifiers];
                        next[idx] = {
                          ...m,
                          price: Number(e.target.value) || 0,
                        };
                        setItemForm((f) => ({ ...f, modifiers: next }));
                      }}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() =>
                        setItemForm((f) => ({
                          ...f,
                          modifiers: f.modifiers.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setItemModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={saveItem}>Save Menu Item</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </AppShell>
    </RoleGuard>
  );
}
