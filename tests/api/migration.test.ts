import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

type Mig = { name: string; queries: string[] };
const e = env as unknown as { DB: D1Database; TEST_MIGRATIONS: Mig[] };

// Checks the final schema, then replays 0001 against 0000-shaped tables with rows in them.
// Storage is isolated per test file, so dropping tables here doesn't affect other tests.
describe("migration 0001 (free demo + bank transfer)", () => {
  it("has the new columns and constraints", async () => {
    const cols = await e.DB.prepare("SELECT name FROM pragma_table_info('bookings')").all<{ name: string }>();
    const names = cols.results.map((c) => c.name);
    for (const c of ["payment_method", "email_norm", "phone_norm", "scheduled_for", "bank_details_sends"]) expect(names).toContain(c);
    const fk = await e.DB.prepare("SELECT \"table\" FROM pragma_foreign_key_list('payments')").all<{ table: string }>();
    expect(fk.results.map((r) => r.table)).toEqual(["bookings"]);
  });
  it("replaying 0001 over 0000-shaped data keeps every row", async () => {
    const m0 = e.TEST_MIGRATIONS.find((m) => m.name.startsWith("0000"))!;
    const m1 = e.TEST_MIGRATIONS.find((m) => m.name.startsWith("0001"))!;
    await e.DB.batch(["DROP TABLE payments", "DROP TABLE bookings"].map((q) => e.DB.prepare(q)));
    const zeroBookingSql = m0.queries.filter((q) => /CREATE (TABLE|UNIQUE INDEX|INDEX)[^;]*`?(bookings|payments)`?/.test(q) && !/contact_messages|testimonials|resources/.test(q));
    for (const q of zeroBookingSql) await e.DB.prepare(q).run();
    await e.DB.prepare("INSERT INTO bookings (ref, service_slug, tier, amount_inr, name, email, country, preferred_slots, notes, status) VALUES ('TBOP-OLD222','one-on-one','standard',1500,'Old Row','Old@Example.com','India','Mon','notes','pending_payment'), ('TBOP-OLD333','one-on-one','free_seat',0,'Free Row','f@example.com','India','Tue','notes','free_seat_requested')").run();
    await e.DB.prepare("INSERT INTO payments (booking_id, provider, amount_inr, utr, status) VALUES (1,'upi_manual',1500,'999988887777','submitted')").run();
    for (const q of m1.queries) await e.DB.prepare(q).run();
    const b = await e.DB.prepare("SELECT ref, payment_method, email_norm FROM bookings ORDER BY ref").all();
    const p = await e.DB.prepare("SELECT utr FROM payments").all();
    expect(b.results).toEqual([
      { ref: "TBOP-OLD222", payment_method: "upi", email_norm: "old@example.com" },
      { ref: "TBOP-OLD333", payment_method: "none", email_norm: "f@example.com" },
    ]);
    expect(p.results).toEqual([{ utr: "999988887777" }]);
    const before = { bookings: 2, payments: 1 };
    const after = await e.DB.prepare("SELECT (SELECT count(*) FROM bookings) AS bookings, (SELECT count(*) FROM payments) AS payments").first();
    expect(after).toEqual(before);
  });
});
