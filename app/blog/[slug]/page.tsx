import type { Metadata } from "next";
import { getPublicSiteBranding } from "@/lib/server/site-branding";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { draftMode } from "next/headers";

import { isSanityConfigured, sanityFetch } from "@/lib/sanity/client";
import { urlForImage } from "@/lib/sanity/image";
import { buildSiteMetadata } from "@/lib/seo/metadata";
import {
  QUERY_POST_BY_SLUG,
  QUERY_POST_SLUGS,
  QUERY_RELATED_POSTS,
} from "@/lib/sanity/queries";
import type { PostDetail, PostSummary } from "@/lib/sanity/types";

import { PostBody } from "@/components/blog/PostBody";
import { AuthorCard } from "@/components/blog/AuthorCard";
import { PostCard } from "@/components/blog/PostCard";
import { DraftModeBanner } from "@/components/blog/DraftModeBanner";
import { BlogShare } from "@/components/blog/BlogShare";
import { formatPostDate, estimateReadingMinutes } from "@/components/blog/utils";
import { getPublicCenterTimezone } from "@/lib/datetime/center-timezone";
import { absoluteUrl } from "@/lib/seo/urls";

export const revalidate = 3600;

export async function generateStaticParams() {
  if (!isSanityConfigured()) return [];
  // Si Sanity está inalcanzable en build, ISR los generará en demand al volver.
  const slugs =
    (await sanityFetch<string[]>(QUERY_POST_SLUGS, {}, { revalidate: 300 }).catch(() => [])) ?? [];
  return slugs.map((slug) => ({ slug }));
}

type Params = { slug: string };

export async function generateMetadata(
  { params }: { params: Promise<Params> },
): Promise<Metadata> {
  if (!isSanityConfigured()) return {};
  const { slug } = await params;
  const post = await sanityFetch<PostDetail | null>(
    QUERY_POST_BY_SLUG,
    { slug },
    { tags: [`post:${slug}`] },
  ).catch(() => null);
  if (!post) return {};

  const title = post.seo?.metaTitle ?? post.title;
  const description = post.seo?.metaDescription ?? post.excerpt;
  const ogImage = urlForImage(post.seo?.ogImage ?? post.coverImage) ?? undefined;

  const base = await buildSiteMetadata({
    path: `/blog/${slug}`,
    title: `${title} — ${(await getPublicSiteBranding()).centerName}`,
    description,
    image: ogImage ?? null,
    type: "article",
  });

  return {
    ...base,
    openGraph: {
      ...base.openGraph,
      type: "article",
      publishedTime: post.publishedAt,
      authors: [post.author.name],
    },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<Params> }) {
  if (!isSanityConfigured()) notFound();
  const { slug } = await params;
  const { isEnabled: isDraft } = await draftMode();

  // Sanity caído en build/SSR: devolvemos 404 (ISR lo recupera al volver la conexión).
  const post = await sanityFetch<PostDetail | null>(
    QUERY_POST_BY_SLUG,
    { slug },
    { tags: [`post:${slug}`], draft: isDraft },
  ).catch(() => null);
  if (!post) notFound();

  const primaryCategory = post.categories?.[0];
  const categoryIds = (post.categories ?? []).map((c) => c._id).filter(Boolean);

  const relatedPosts = categoryIds.length
    ? (await sanityFetch<PostSummary[]>(
        QUERY_RELATED_POSTS,
        { slug, categoryIds },
        { tags: ["posts"] },
      ).catch(() => [] as PostSummary[])) ?? []
    : [];

  const coverUrl = urlForImage(post.coverImage) ?? "";
  const minutes = estimateReadingMinutes(post.body, post.readingMinutes);
  const tz = await getPublicCenterTimezone();
  const shareUrl = absoluteUrl(`/blog/${slug}`);

  return (
    <article className="pb-[var(--space-20)]">
      {isDraft ? <DraftModeBanner /> : null}

      <header className="relative mx-auto max-w-3xl px-[var(--space-6)] pb-[var(--space-10)] pt-[var(--space-12)] text-center md:px-[var(--space-10)] md:pt-[var(--space-16)]">
        <div className="absolute right-[var(--space-6)] top-[var(--space-6)] md:right-[var(--space-10)] md:top-[var(--space-8)]">
          <BlogShare variant="icon" url={shareUrl} title={post.title} />
        </div>

        <Link
          href="/blog"
          className="mb-[var(--space-8)] inline-flex items-center gap-2 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        >
          <span aria-hidden="true">←</span> Volver al blog
        </Link>

        <div className="mb-[var(--space-6)] flex items-center justify-center gap-3 text-xs text-[var(--color-text-muted)]">
          {primaryCategory ? (
            <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--color-secondary)]">
              {primaryCategory.name}
            </span>
          ) : null}
          <span aria-hidden="true">·</span>
          <span>{minutes} min de lectura</span>
          <span aria-hidden="true">·</span>
          <span>{formatPostDate(post.publishedAt, tz)}</span>
        </div>

        <h1 className="font-display text-4xl leading-[1.05] tracking-tight text-[var(--color-primary)] md:text-5xl lg:text-6xl">
          {post.title}
        </h1>
        <p className="mx-auto mt-[var(--space-6)] max-w-2xl font-display text-xl italic leading-snug text-[var(--color-text-muted)] md:text-2xl">
          {post.excerpt}
        </p>
      </header>

      {coverUrl ? (
        <div className="mx-auto mb-[var(--space-12)] max-w-5xl px-[var(--space-6)] md:px-[var(--space-10)]">
          <figure>
            <div className="relative aspect-[16/9] overflow-hidden rounded-2xl">
              <Image
                src={coverUrl}
                alt={post.coverImage.alt ?? post.title}
                fill
                sizes="(max-width: 1024px) 100vw, 1024px"
                priority
                className="object-cover"
              />
            </div>
            {post.coverImage.caption ? (
              <figcaption className="mt-3 text-center text-sm italic text-[var(--color-text-muted)]">
                {post.coverImage.caption}
              </figcaption>
            ) : null}
          </figure>
        </div>
      ) : null}

      <div className="px-[var(--space-6)] md:px-[var(--space-10)]">
        <PostBody value={post.body} />
      </div>

      <div className="mx-auto mt-[var(--space-12)] flex max-w-[42rem] flex-col items-center gap-[var(--space-4)] border-t border-[var(--color-border)] px-[var(--space-6)] pt-[var(--space-12)] text-center">
        <p className="font-display text-2xl italic text-[var(--color-primary)]">
          ¿Te gustó? Compártelo
        </p>
        <BlogShare variant="cta" url={shareUrl} title={post.title} />
      </div>

      <div className="px-[var(--space-6)] md:px-[var(--space-10)]">
        <AuthorCard author={post.author} />
      </div>

      {relatedPosts.length > 0 && primaryCategory ? (
        <section className="mx-auto mt-[var(--space-16)] max-w-[52rem] px-[var(--space-6)] md:px-[var(--space-10)]">
          <h3 className="mb-[var(--space-6)] font-display text-2xl text-[var(--color-primary)]">
            Sigue leyendo en {primaryCategory.name}
          </h3>
          <div className="grid grid-cols-1 gap-[var(--space-6)] md:grid-cols-3">
            {relatedPosts.map((p) => (
              <PostCard key={p._id} post={p} tz={tz} />
            ))}
          </div>
        </section>
      ) : null}
    </article>
  );
}
