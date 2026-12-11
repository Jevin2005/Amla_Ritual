import type { Metadata } from "next";
import { HomePage } from "@/widgets/home/home-page";
import { getFeaturedJudgemeReviews } from "@/lib/judgeme/featured-reviews";
import { Suspense } from "react";
import { VideoReviewsSection } from "@/widgets/home/video-reviews-section";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

async function FeaturedReviews() {
  const featuredReviews = await getFeaturedJudgemeReviews();
  return <VideoReviewsSection featuredReviews={featuredReviews} />;
}

export default function HomeRoute() {
  return <HomePage reviewsSection={
    <Suspense fallback={<VideoReviewsSection />}>
      <FeaturedReviews />
    </Suspense>
  } />;
}
