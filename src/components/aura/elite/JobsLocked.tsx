// src/components/aura/jobs/JobsLocked.tsx
import { Link } from "@tanstack/react-router";
import { Briefcase, Lock } from "lucide-react";
import { usePlans } from "@/lib/usePlans";
import { jobsCss } from "./jobsTheme";
import { useI18n } from "@/lib/i18n";
import { DiscountTimer, OldPrice } from "@/components/aura/PlanPrice";

// Change these paths if your routes are named differently.
const UPGRADE_PATH = "/pricing";
const LOGIN_PATH = "/login";

export default function JobsLocked({ signedOut = false }: { signedOut?: boolean }) {
  const { t } = useI18n();
  // Live plans (not the static defaults), so the locked page shows the same price as the pricing page.
  const { plans } = usePlans();
  const basic = plans.find((p) => p.id === "low");

  return (
    <div className="fj-root">
      <style>{jobsCss}</style>
      <div className="fj-wrap">
        <div className="fj-lock">
          <span className="fj-lock-icon">
            <Briefcase className="size-8" aria-hidden />
          </span>
          <h1 className="fj-title fj-chrome" style={{ fontSize: "clamp(1.8rem,6vw,2.4rem)" }}>
            {signedOut ? t("jl.signTitle") : t("jl.unlock")}
          </h1>
          <span className="fj-rule" aria-hidden />
          <p className="fj-sub" style={{ fontSize: ".98rem" }}>
            {signedOut
              ? t("jl.signBody")
                : t("jl.planBody")}
          </p>
          {!signedOut && basic && (
            <p style={{ marginTop: 14, fontSize: 12, letterSpacing: ".2em", textTransform: "uppercase", color: "rgba(255,255,255,.5)" }}>
              {t("jl.plansFrom", { price: basic.priceLabel })}
              {basic.originalAmountCents !== undefined && (
                <>
                  {" "}
                  <OldPrice plan={basic} className="text-[11px]" />
                </>
              )}
            </p>
          )}
          {!signedOut && basic && basic.originalAmountCents !== undefined && (
            <DiscountTimer plan={basic} className="mt-1" />
          )}

          <Link to={signedOut ? LOGIN_PATH : UPGRADE_PATH} className="fj-btn fj-btn-chrome" style={{ marginTop: 26, height: 52, padding: "0 30px" }}>
            <Lock className="size-4" aria-hidden />
            {signedOut ? t("jl.signIn") : t("jl.viewPlans")}
          </Link>
        </div>
      </div>
    </div>
  );
}