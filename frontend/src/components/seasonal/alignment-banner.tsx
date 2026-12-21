import Link from "next/link";

export default function AlignmentBanner({
  context,
}: {
  context: "application" | "loan" | "farmer";
}) {
  const text =
    context === "farmer"
      ? "Compare your repayment dates with expected harvest and sale dates. A repayment due before produce sales is a timing risk."
      : "Review whether the proposed repayment falls before the expected agricultural cash inflow. A schedule proposal does not change an approved contract.";

  return (
    <aside className="mb-6 rounded-2xl border border-[#d5e0d8] bg-[#f7f4ec] p-4 text-sm leading-6 text-[#14352b]">
      <p className="font-semibold">Seasonal repayment alignment</p>
      <p className="mt-1">{text}</p>
      <Link href={context === "farmer" ? "/farmer/loans" : "/seasonal"} className="mt-2 inline-block font-semibold text-[#1f7a52]">
        Open seasonal assessment
      </Link>
    </aside>
  );
}
