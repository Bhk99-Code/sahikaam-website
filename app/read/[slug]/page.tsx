import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { findProduct, getUser, ownsProduct, getProgress, pickEdition } from "@/lib/data";
import { passBooks, passPage, passReads, YEAR_SLUG } from "@/lib/pass";
import { passSettings } from "@/lib/passSettings";
import { Reader } from "./Reader";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reader", robots: { index: false } };

export default async function ReadPage({ params, searchParams }: { params: { slug: string }; searchParams: { part?: string; lang?: string } }) {
  const product = findProduct(params.slug);
  if (!product) notFound();
  if (product.type === "download") redirect("/library");
  const user = await getUser();
  if (!user) redirect(`/login?next=/read/${product.slug}`);
  const owns = await ownsProduct(user.id, product.slug), byMonth = !owns && (await passReads(user.id, product.slug));
  if (!owns && !byMonth) redirect(`/book/${product.slug}`);
  // Pages turn by a swipe for holders of a pass; other readers keep the reader they know.
  const turn = byMonth || (passSettings().on && passBooks().includes(product.slug) && (await ownsProduct(user.id, YEAR_SLUG)));

  const edition = pickEdition(product, searchParams.lang);
  if (!edition) redirect("/library");
  const progress = byMonth ? await passPage(user.id, product.slug) : await getProgress(user.id, product.slug);
  const languages = product.editions.filter((e) => !e.coming_soon).map((e) => ({ lang: e.lang, label: e.label }));
  const parts = (edition.parts ?? []).map((p) => p.title);
  const part = Math.min(Math.max(0, Number(searchParams.part ?? 0) || 0), Math.max(0, parts.length - 1));
  // progress is saved per book for single-file books; chapter books start each chapter at page 1
  return (
    <Reader key={`${edition.lang}-${part}`} slug={product.slug} title={product.title} lang={edition.lang} languages={languages}
      turn={turn} parts={parts} part={part} startPage={parts.length ? 1 : Math.max(1, progress || 1)} />
  );
}
