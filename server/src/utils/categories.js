import mongoose from 'mongoose';
import { Category } from '../models/index.js';

// Adds `path` ("Electronics › Laptops") to each category and sorts parents before their subcategories.
export function withPaths(cats) {
  const byId = new Map(cats.map((c) => [String(c._id), c]));
  const out = cats.map((c) => {
    const parent = c.parent ? byId.get(String(c.parent)) : null;
    return { ...c, parentName: parent?.name, path: parent ? `${parent.name} › ${c.name}` : c.name };
  });
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

// A category id plus its subcategories, so filtering by a parent also shows its children's products/requests.
export async function categoryFilter(id) {
  if (!mongoose.isValidObjectId(id)) return id;
  const children = await Category.find({ parent: id }).distinct('_id');
  return children.length ? { $in: [new mongoose.Types.ObjectId(String(id)), ...children] } : id;
}
