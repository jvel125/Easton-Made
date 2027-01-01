export type BudgetLine = { id: number; category: string; planned: number; sort: number };
export type Purchase = { id: number; date: string; vendor: string; item: string; category: string; amount: number };
export type Sale = { id: number; date: string; item: string; qty: number; amount: number; channel: string; material_cost: number; customer?: string; product_id?: number | null; source?: string };
export type Product = { id: number; name: string; price: number; material_cost: number; active: boolean; sort: number };
export type Task = { id: number; task: string; when_label: string; done: boolean; sort: number; due_date: string | null; starred: boolean };

export type Idea = { id: number; idea: string; created_at: string };

export type ShopData = {
  cap: number;
  budget: BudgetLine[];
  purchases: Purchase[];
  sales: Sale[];
  tasks: Task[];
  products: Product[];
  ideas: Idea[];
};
