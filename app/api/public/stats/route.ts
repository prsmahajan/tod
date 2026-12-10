import { prisma } from "@/lib/db";
import { reportingMonth, reportingMonthBounds } from "@/lib/donations/public-month";
import { respondWithPublicData } from "@/lib/public-data/availability";

export async function GET(request: Request) {
  const month = new URL(request.url).searchParams.get("month") ?? reportingMonth();
  const bounds = reportingMonthBounds(month);
  if (!bounds) return Response.json({ error: "Choose a valid month." }, { status: 400 });

  return respondWithPublicData(async () => {
    const [start, end] = bounds;
    const [totals] = await prisma.$queryRaw<{
      gross: number;
      paymentCount: number;
      earliest: string | null;
    }[]>`
      SELECT
        COALESCE(sum(amount) FILTER (WHERE paid_at >= ${start} AND paid_at < ${end}), 0)::float8 AS gross,
        count(*) FILTER (WHERE paid_at >= ${start} AND paid_at < ${end})::int AS "paymentCount",
        min(paid_at) AS earliest
      FROM (
        SELECT (payload->>'amount')::numeric AS amount, payload->>'paymentDate' AS paid_at
        FROM tod_records
        WHERE collection = 'transactions'
          AND payload @> '{"currency":"INR","status":"success"}'::jsonb
          AND nullif(payload->>'razorpayPaymentId', '') IS NOT NULL
          AND jsonb_typeof(payload->'amount') = 'number'
          AND payload->>'paymentDate' IS NOT NULL
      ) AS verified
    `;
    return {
      month,
      currency: "INR",
      gross: totals.gross,
      paymentCount: totals.paymentCount,
      firstMonth: totals.earliest ? reportingMonth(new Date(totals.earliest)) : month,
    };
  }, "Monthly contributions could not be loaded.", error => console.error("Public monthly contributions unavailable", error));
}
