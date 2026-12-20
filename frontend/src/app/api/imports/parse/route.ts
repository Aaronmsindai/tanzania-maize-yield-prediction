import { NextResponse } from "next/server";
import { parseImportFile } from "@/lib/imports/tabular";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (hasSupabasePublicConfig()) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims?.sub) {
      return NextResponse.json({ error: "Sign in before importing a workbook." }, { status: 401 });
    }
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose a CSV or Excel file." }, { status: 400 });
  }

  try {
    const sheet = parseImportFile(file.name, Buffer.from(await file.arrayBuffer()));
    return NextResponse.json(sheet);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to read this file." },
      { status: 400 },
    );
  }
}
