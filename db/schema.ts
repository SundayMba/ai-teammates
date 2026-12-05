import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core"

// Starter table: an AI teammate owned by a signed-in Clerk user.
export const teammates = pgTable(
  "teammates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Clerk user ID (from auth().userId)
    ownerId: text("owner_id").notNull(),
    name: text("name").notNull(),
    role: text("role"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("teammates_owner_id_idx").on(table.ownerId)]
)

export type Teammate = typeof teammates.$inferSelect
export type NewTeammate = typeof teammates.$inferInsert

// Simple todo list: each todo belongs to a signed-in Clerk user.
export const todos = pgTable(
  "todos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Clerk user ID (from auth().userId)
    ownerId: text("owner_id").notNull(),
    title: text("title").notNull(),
    completed: boolean("completed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("todos_owner_id_idx").on(table.ownerId)]
)

export type Todo = typeof todos.$inferSelect
export type NewTodo = typeof todos.$inferInsert
