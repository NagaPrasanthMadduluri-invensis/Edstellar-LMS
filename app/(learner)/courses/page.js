import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Star } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";

const courses = [
  {
    name: "PMP Certification Prep",
    hours: 35,
    modules: 8,
    rating: 4.8,
    stars: 4,
    price: "₹49,999",
    tier: "gold",
    tierBg: "bg-navy",
    gradient: "bg-navy",
  },
  {
    name: "ITIL 4 Foundation",
    hours: 24,
    modules: 6,
    rating: 4.6,
    stars: 4,
    price: "₹34,999",
    tier: "silver",
    tierBg: "bg-ink/45",
    gradient: "bg-navy",
  },
  {
    name: "Scrum Master (CSM)",
    hours: 20,
    modules: 5,
    rating: 4.5,
    stars: 4,
    price: "₹19,999",
    tier: "bronze",
    tierBg: "bg-navy",
    gradient: "bg-navy",
  },
  {
    name: "Six Sigma Green Belt",
    hours: 30,
    modules: 7,
    rating: 4.7,
    stars: 5,
    price: "₹39,999",
    tier: "gold",
    tierBg: "bg-navy",
    gradient: "bg-navy",
  },
  {
    name: "PRINCE2 Foundation",
    hours: 22,
    modules: 6,
    rating: 4.4,
    stars: 4,
    price: "₹29,999",
    tier: "silver",
    tierBg: "bg-ink/45",
    gradient: "bg-navy",
  },
  {
    name: "PMI-ACP Certification",
    hours: 28,
    modules: 7,
    rating: 4.6,
    stars: 4,
    price: "₹44,999",
    tier: "gold",
    tierBg: "bg-navy",
    gradient: "bg-navy",
  },
];

function StarRating({ filled, total = 5 }) {
  return (
    <Box className="inline-flex gap-0.5">
      {Array.from({ length: total }).map((_, i) => (
        <Star
          key={i}
          className={`h-3 w-3 ${i < filled ? "fill-navy text-ink/70" : "fill-ink/45 text-paper"}`}
        />
      ))}
    </Box>
  );
}

export default async function CourseCatalogPage() {
  const t = await getTranslations("courses.catalogMock");
  return (
    <Box className="space-y-5">
      <PageHeader
        eyebrow={t("header.eyebrow")}
        title={t("header.title")}
        emphasis={t("header.emphasis")}
        summary={t("header.summary")}
      />

      {/* ── Filters ── */}
      <Box className="flex items-center gap-3 flex-wrap">
        <Select defaultValue="all">
          <SelectTrigger className="w-[180px] h-9 text-xs bg-white">
            <SelectValue placeholder={t("categories.all")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("categories.all")}</SelectItem>
            <SelectItem value="pm">{t("categories.pm")}</SelectItem>
            <SelectItem value="it">{t("categories.it")}</SelectItem>
            <SelectItem value="agile">{t("categories.agile")}</SelectItem>
            <SelectItem value="quality">{t("categories.quality")}</SelectItem>
          </SelectContent>
        </Select>

        <Select defaultValue="all">
          <SelectTrigger className="w-[140px] h-9 text-xs bg-white">
            <SelectValue placeholder={t("tiers.all")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("tiers.all")}</SelectItem>
            <SelectItem value="gold">{t("tiers.gold")}</SelectItem>
            <SelectItem value="silver">{t("tiers.silver")}</SelectItem>
            <SelectItem value="bronze">{t("tiers.bronze")}</SelectItem>
          </SelectContent>
        </Select>

        <Select defaultValue="low">
          <SelectTrigger className="w-[170px] h-9 text-xs bg-white">
            <SelectValue placeholder={t("sort.placeholder")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="low">{t("sort.low")}</SelectItem>
            <SelectItem value="high">{t("sort.high")}</SelectItem>
            <SelectItem value="popular">{t("sort.popular")}</SelectItem>
            <SelectItem value="rating">{t("sort.rating")}</SelectItem>
          </SelectContent>
        </Select>

        <Input
          placeholder={t("search")}
          className="w-[200px] h-9 text-xs bg-white"
        />
      </Box>

      {/* ── Course Grid ── */}
      <Box className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {courses.map((course) => (
          <Card key={course.name} className="p-0 overflow-hidden">
            {/* Banner */}
            <Box className={`relative h-28 `}>
              <Badge className={`absolute top-2 end-2 text-[10px] text-white border-0 ${course.tierBg}`}>
                {t(`tiers.${course.tier}`)}
              </Badge>
            </Box>

            {/* Info */}
            <Box className="p-3.5">
              <Text as="p" className="text-sm font-semibold">{course.name}</Text>
              <Box className="flex items-center gap-1.5 mt-1">
                <Text as="span" className="text-[11px] text-muted-foreground">
                  {t("hours", { n: course.hours })} · {t("modules", { count: course.modules })} ·
                </Text>
                <StarRating filled={course.stars} />
                <Text as="span" className="text-[11px] text-muted-foreground">
                  {course.rating}
                </Text>
              </Box>
            </Box>

            {/* Footer */}
            <Box className="flex items-center justify-between px-3.5 py-2.5 border-t">
              <Text as="span" className="font-bold text-sm text-navy">
                {course.price}
              </Text>
              <Button size="sm" className="text-xs h-7 px-3 bg-navy hover:bg-navy-soft text-paper">
                {t("enrol")}
              </Button>
            </Box>
          </Card>
        ))}
      </Box>
    </Box>
  );
}
